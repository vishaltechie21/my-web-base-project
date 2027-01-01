/**
 * Hospital Management (HMS) — patient data access.
 *
 * Tenant scoping
 *   Every query filters `organization_id`. `organizationId === null` means
 *   "administrator, all organizations" and is the ONLY case where the filter is
 *   skipped. The controller resolves this; the service never reads an
 *   organization id out of a request body.
 *
 * Age
 *   `computed_age` is derived at read time — `date_of_birth` is the source of
 *   truth and `age_years` is only the walk-in fallback. Nothing is stored.
 *
 * Query shape
 *   * List endpoints are always paginated and always ask for `{ count: 'exact' }`.
 *   * Name search uses `ilike '%term%'`, which the GIN trigram index
 *     `idx_hms_patients_name_trgm` serves.
 *   * Ordering is restricted to indexed columns (`idx_hms_patients_org_created`,
 *     `idx_hms_patients_org_mobile`).
 *   * Medical history fans out into four parallel queries — never one per row.
 */
import { hasOwn, sanitizeSearchTerm, paginate, ServiceError } from '../utils/serviceHelpers.js';
import { date, fail, wholeNumber } from '../utils/inputChecks.js';
import { indiaClock } from '../utils/shiftDay.js';
import { supabase } from '../config/database.js';
import {
  HMS_APPOINTMENT_DETAIL_SELECT,
  firstEmbedded,
  toAppointmentDetail,
  type HmsAppointmentRow,
} from './hospitalAppointmentService.js';
import type {
  HmsAppointmentDetail,
  HmsInvoice,
  HmsLabOrder,
  HmsLabOrderItem,
  HmsLabOrderWithItems,
  HmsListQuery,
  HmsPaginatedResult,
  HmsPatient,
  HmsPatientContact,
  HmsPatientWithAge,
  HmsPrescription,
  HmsPrescriptionItem,
  HmsPrescriptionWithItems,
} from '../types/hospital.js';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Service error carrying the HTTP status the controller should answer with. */
export class HospitalPatientError extends ServiceError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = 'HospitalPatientError';
  }
}

// ---------------------------------------------------------------------------
// Query / result shapes
// ---------------------------------------------------------------------------

/** `HmsListQuery` with every member explicitly undefined-able (exactOptionalPropertyTypes). */
type LooseListQuery = { [K in keyof HmsListQuery]?: HmsListQuery[K] | undefined };

export type HospitalPatientListFilters = LooseListQuery & {
  /** `true` (default) active only, `false` soft-deleted only, `'all'` for both. */
  isActive?: boolean | 'all' | undefined;
};

export interface HmsPatientDetail extends HmsPatientWithAge {
  contacts: HmsPatientContact[];
}

export interface HospitalMedicalHistory {
  patient: HmsPatientWithAge;
  appointments: HmsAppointmentDetail[];
  prescriptions: HmsPrescriptionWithItems[];
  lab_orders: HmsLabOrderWithItems[];
  invoices: HmsInvoice[];
}

// ---------------------------------------------------------------------------
// Embedded selects — one round trip per resource, no N+1
// ---------------------------------------------------------------------------

const PATIENT_WITH_CONTACTS_SELECT = `
  *,
  contacts:hms_patient_contacts(*)
`;

const PRESCRIPTION_HISTORY_SELECT = `
  *,
  items:hms_prescription_items(*),
  doctor:hms_doctors!hms_prescriptions_doctor_id_fkey(
    id,user:users!hms_doctors_user_id_fkey(id,name)
  )
`;

const LAB_ORDER_HISTORY_SELECT = `
  *,
  items:hms_lab_order_items(*),
  doctor:hms_doctors!hms_lab_orders_doctor_id_fkey(
    id,user:users!hms_doctors_user_id_fkey(id,name)
  )
`;

type Embedded<T> = T | T[] | null | undefined;

interface EmbeddedDoctorUser {
  id: string;
  user?: Embedded<{ id: string; name: string | null }>;
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
/** Every try lets at least one registration through, so this is how many can start together. */
const MAX_UHID_ATTEMPTS = 12;
const MAX_RETRY_WAIT_MS = 40;
const MAX_AGE = 130;
const GENDERS = ['male', 'female', 'other', 'unknown'];
const UHID_PREFIX = 'UH';
const UHID_DIGITS = 6;

/**
 * Only columns the schema indexes behind `organization_id`. `uhid` qualifies
 * through the UNIQUE (organization_id, uhid) constraint. `full_name` does NOT:
 * its only index is a trigram one, which serves ILIKE search and does nothing
 * for ordering, so sorting by it would sort the whole filtered set in memory.
 */
const SORTABLE_COLUMNS = new Set(['created_at', 'mobile', 'uhid']);

/** Columns a client may set on a patient. Identity columns are deliberately absent. */
const PATIENT_WRITABLE_COLUMNS = [
  'user_id',
  'full_name',
  'date_of_birth',
  'age_years',
  'gender',
  'blood_group',
  'mobile',
  'alternate_mobile',
  'whatsapp_number',
  'email',
  'address_line',
  'city',
  'district',
  'state',
  'country',
  'postal_code',
  'marital_status',
  'occupation',
  'height_cm',
  'weight_kg',
  'allergies',
  'chronic_conditions',
  'current_medications',
  'previous_surgeries',
  'family_medical_history',
  'insurance_provider',
  'insurance_policy_number',
  'referred_by',
  'profile_image_url',
  'notes',
  'is_active',
] as const;

const CONTACT_WRITABLE_COLUMNS = ['name', 'phone', 'relation', 'is_primary', 'address'] as const;

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { code?: unknown }).code === '23505';
}

function resolvePagination(page?: number, limit?: number): {
  page: number;
  limit: number;
  offset: number;
} {
  const rawLimit = Number(limit);
  const safeLimit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), MAX_LIMIT)
      : DEFAULT_LIMIT;

  const rawPage = Number(page);
  const safePage = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;

  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function rangeStart(value: string): string {
  return DATE_ONLY.test(value) ? `${value}T00:00:00.000Z` : value;
}

function rangeEnd(value: string): string {
  return DATE_ONLY.test(value) ? `${value}T23:59:59.999Z` : value;
}

/**
 * PostgREST `or=(...)` is a comma/parenthesis delimited string, so strip the
 * characters that would change its meaning (and the LIKE wildcards) before
 * interpolating a user supplied term.
 */
function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HospitalPatientError(`${field} is required`, 400);
  }
  return value.trim();
}

function validatePatientName(name: string): string {
  const cleaned = name.trim();
  if (cleaned.length < 2) {
    throw new HospitalPatientError('Patient name must be at least 2 characters', 400);
  }
  if (/\d/.test(cleaned)) {
    throw new HospitalPatientError('Patient name cannot contain numbers', 400);
  }
  if (!/^[a-zA-Z\u0900-\u097F\s.'-]+$/.test(cleaned)) {
    throw new HospitalPatientError('Patient name contains invalid characters', 400);
  }
  return cleaned;
}

function validatePhone(value: string, fieldLabel: string): string {
  const digits = value.replace(/\D/g, '');
  const normalized = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(normalized)) {
    throw new HospitalPatientError(`${fieldLabel} must be a valid 10-digit mobile number`, 400);
  }
  return value.trim();
}

function validatePostalCode(value: unknown): void {
  if (value === null || value === undefined || value === '') return;
  const cleaned = String(value).trim();
  if (!/^\d{6}$/.test(cleaned)) {
    throw new HospitalPatientError('PIN code must be exactly 6 digits', 400);
  }
}

/** Checks the age, birth date and gender that are in `payload`. A blank is kept as `null`. */
function checkPerson(payload: Record<string, unknown>): void {
  if (hasOwn(payload, 'date_of_birth')) {
    const born = date(payload['date_of_birth'], 'The date of birth');
    if (born && born > indiaClock(new Date()).date) fail('The date of birth is in the future');
    payload['date_of_birth'] = born;
  }
  if (hasOwn(payload, 'age_years')) {
    const age = payload['age_years'];
    payload['age_years'] = age === null || age === undefined || age === '' ? null : wholeNumber(age, 'Age', MAX_AGE);
  }
  if (hasOwn(payload, 'gender')) {
    payload['gender'] ||= 'unknown';
    if (!GENDERS.includes(String(payload['gender']))) fail('Choose the gender from the list');
  }
}

/** Keep only the columns a client is allowed to write. */
function pickColumns(
  input: Record<string, unknown>,
  columns: ReadonlyArray<string>
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const column of columns) {
    if (Object.prototype.hasOwnProperty.call(input, column)) {
      payload[column] = input[column];
    }
  }
  return payload;
}

/**
 * Age from `date_of_birth` when it is known, otherwise the stored `age_years`
 * fallback. Never written back to the database.
 */
export function computeAge(
  dateOfBirth: string | null | undefined,
  ageYears: number | null | undefined
): number | null {
  if (typeof dateOfBirth === 'string' && dateOfBirth.length > 0) {
    const dob = new Date(dateOfBirth);
    if (!Number.isNaN(dob.getTime())) {
      const now = new Date();
      let age = now.getUTCFullYear() - dob.getUTCFullYear();
      const monthDelta = now.getUTCMonth() - dob.getUTCMonth();
      if (monthDelta < 0 || (monthDelta === 0 && now.getUTCDate() < dob.getUTCDate())) {
        age -= 1;
      }
      if (age >= 0) return age;
    }
  }
  return typeof ageYears === 'number' ? ageYears : null;
}

function withComputedAge(row: HmsPatient): HmsPatientWithAge {
  return { ...row, computed_age: computeAge(row.date_of_birth, row.age_years) };
}

function doctorNameOf(doctor: Embedded<EmbeddedDoctorUser>): string | null {
  return firstEmbedded(firstEmbedded(doctor)?.user)?.name ?? null;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

/** Which parts of a patient's history the caller may see. */
export interface MedicalHistorySections {
  appointments: boolean;
  prescriptions: boolean;
  labOrders: boolean;
  invoices: boolean;
}

export class HospitalPatientService {
  /**
   * Paginated patient list.
   * Filters: free-text search over name / mobile / UHID, active flag,
   * `created_at` range.
   */
  static async listPatients(
    organizationId: string | null,
    filters: HospitalPatientListFilters
  ): Promise<HmsPaginatedResult<HmsPatientWithAge>> {
    const { page, limit, offset } = resolvePagination(filters.page, filters.limit);

    let query = supabase.from('hms_patients').select('*', { count: 'exact' });

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    // Soft deletes stay hidden unless asked for explicitly.
    if (filters.isActive !== 'all') {
      query = query.eq('is_active', filters.isActive === false ? false : true);
    }

    if (typeof filters.search === 'string') {
      const term = sanitizeSearchTerm(filters.search);
      if (term.length > 0) {
        query = query.or(
          `full_name.ilike.%${term}%,mobile.ilike.%${term}%,uhid.ilike.%${term}%`
        );
      }
    }

    if (filters.from) query = query.gte('created_at', rangeStart(String(filters.from)));
    if (filters.to) query = query.lte('created_at', rangeEnd(String(filters.to)));

    const sortBy =
      filters.sortBy && SORTABLE_COLUMNS.has(filters.sortBy) ? filters.sortBy : 'created_at';
    const ascending = filters.sortOrder === 'asc';

    const { data, error, count } = await query
      .order(sortBy, { ascending })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const rows = ((data as HmsPatient[] | null) ?? []).map(withComputedAge);
    return paginate(rows, count ?? rows.length, { page, limit });
  }

  /** One patient with emergency contacts embedded and `computed_age`. Null when out of scope. */
  static async getPatientById(
    organizationId: string | null,
    id: string
  ): Promise<HmsPatientDetail | null> {
    let query = supabase.from('hms_patients').select(PATIENT_WITH_CONTACTS_SELECT).eq('id', id);

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) return null;

    const { contacts, ...patient } = data as HmsPatient & {
      contacts?: HmsPatientContact[] | null;
    };

    return { ...withComputedAge(patient), contacts: contacts ?? [] };
  }

  /**
   * Register a patient.
   *
   * UHID is `UH` + a 6-digit per-organization sequence. The sequence is derived
   * from the current maximum inside the insert path and the UNIQUE
   * (organization_id, uhid) violation (`23505`) is retried, so two concurrent
   * registrations cannot both claim the same number.
   */
  static async createPatient(
    organizationId: string,
    actorId: string | null,
    input: Record<string, unknown>
  ): Promise<HmsPatientWithAge> {
    const fullName = validatePatientName(requireString(input['full_name'], 'full_name'));
    const mobile = validatePhone(requireString(input['mobile'], 'mobile'), 'Mobile number');
    if (typeof input['alternate_mobile'] === 'string' && input['alternate_mobile'].trim()) {
      validatePhone(input['alternate_mobile'], 'Alternate mobile');
    }
    if (typeof input['whatsapp_number'] === 'string' && input['whatsapp_number'].trim()) {
      validatePhone(input['whatsapp_number'], 'WhatsApp number');
    }
    validatePostalCode(input['postal_code']);

    const dateOfBirth = input['date_of_birth'];
    const ageYears = input['age_years'];
    const hasDob = typeof dateOfBirth === 'string' && dateOfBirth.trim().length > 0;
    const hasAge = ageYears !== null && ageYears !== undefined && ageYears !== '';

    if (!hasDob && !hasAge) {
      throw new HospitalPatientError(
        'Either date_of_birth or age_years is required',
        400
      );
    }

    const payload = pickColumns(input, PATIENT_WRITABLE_COLUMNS);
    payload['full_name'] = fullName;
    payload['mobile'] = mobile;
    checkPerson(payload);
    payload['organization_id'] = organizationId;
    payload['registered_by'] = actorId;
    payload['updated_at'] = new Date().toISOString();

    const suppliedUhid =
      typeof input['uhid'] === 'string' && input['uhid'].trim().length > 0
        ? input['uhid'].trim()
        : null;

    for (let attempt = 0; attempt < MAX_UHID_ATTEMPTS; attempt += 1) {
      payload['uhid'] = suppliedUhid ?? (await this.nextUhid(organizationId));

      const { data, error } = await supabase
        .from('hms_patients')
        .insert(payload)
        .select('*')
        .single();

      if (!error && data) {
        return withComputedAge(data as HmsPatient);
      }

      if (!isUniqueViolation(error)) throw error;

      if (suppliedUhid) {
        throw new HospitalPatientError(
          `UHID ${suppliedUhid} is already used in this organization`,
          409
        );
      }

      // Another registration took the number between the read and the insert.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * MAX_RETRY_WAIT_MS));
      if (attempt === MAX_UHID_ATTEMPTS - 1) {
        throw new HospitalPatientError(
          'Could not allocate a UHID because of concurrent registrations. Please retry.',
          409
        );
      }
    }

    throw new HospitalPatientError('Could not register the patient', 409);
  }

  /** Update a patient. Identity columns (`uhid`, `organization_id`) are not writable. */
  static async updatePatient(
    organizationId: string | null,
    id: string,
    input: Record<string, unknown>
  ): Promise<HmsPatientWithAge> {
    const payload = pickColumns(input, PATIENT_WRITABLE_COLUMNS);
    if (Object.keys(payload).length === 0) {
      throw new HospitalPatientError('No updatable fields were supplied', 400);
    }

    if (Object.prototype.hasOwnProperty.call(payload, 'full_name')) {
      payload['full_name'] = validatePatientName(requireString(payload['full_name'], 'full_name'));
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'mobile')) {
      payload['mobile'] = validatePhone(requireString(payload['mobile'], 'mobile'), 'Mobile number');
    }
    if (typeof payload['alternate_mobile'] === 'string' && payload['alternate_mobile'].trim()) {
      validatePhone(payload['alternate_mobile'], 'Alternate mobile');
    }
    if (typeof payload['whatsapp_number'] === 'string' && payload['whatsapp_number'].trim()) {
      validatePhone(payload['whatsapp_number'], 'WhatsApp number');
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'postal_code')) {
      validatePostalCode(payload['postal_code']);
    }
    checkPerson(payload);

    payload['updated_at'] = new Date().toISOString();

    let query = supabase.from('hms_patients').update(payload).eq('id', id);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select('*').maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalPatientError('Patient not found', 404);

    return withComputedAge(data as HmsPatient);
  }

  /**
   * Soft delete — flips `is_active` to false. Patient rows are never hard
   * deleted: appointments, prescriptions, invoices and the stock ledger all
   * reference them.
   */
  static async deactivatePatient(
    organizationId: string | null,
    id: string
  ): Promise<HmsPatientWithAge> {
    let query = supabase
      .from('hms_patients')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select('*').maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalPatientError('Patient not found', 404);

    return withComputedAge(data as HmsPatient);
  }

  /**
   * Medical history: appointments, prescriptions (with items), lab orders (with
   * items) and invoices.
   *
   * Four bounded queries issued in parallel, each ordered along the index that
   * leads with `patient_id`. Related names arrive through embedded selects, so
   * there is no per-row lookup anywhere in here. A section the caller may not
   * see is never queried and comes back empty.
   */
  static async getMedicalHistory(
    organizationId: string | null,
    patientId: string,
    limit: number | undefined,
    sections: MedicalHistorySections
  ): Promise<HospitalMedicalHistory> {
    const patient = await this.getPatientById(organizationId, patientId);
    if (!patient) {
      throw new HospitalPatientError('Patient not found', 404);
    }

    const { limit: safeLimit } = resolvePagination(1, limit);
    const scopedOrgId = organizationId ?? patient.organization_id;

    const [appointments, prescriptions, labOrders, invoices] = await Promise.all([
      sections.appointments &&
        supabase
          .from('hms_appointments')
          .select(HMS_APPOINTMENT_DETAIL_SELECT)
          .eq('patient_id', patientId)
          .eq('organization_id', scopedOrgId)
          .order('scheduled_at', { ascending: false })
          .limit(safeLimit),
      sections.prescriptions &&
        supabase
          .from('hms_prescriptions')
          .select(PRESCRIPTION_HISTORY_SELECT)
          .eq('patient_id', patientId)
          .eq('organization_id', scopedOrgId)
          .order('prescribed_on', { ascending: false })
          .limit(safeLimit),
      sections.labOrders &&
        supabase
          .from('hms_lab_orders')
          .select(LAB_ORDER_HISTORY_SELECT)
          .eq('patient_id', patientId)
          .eq('organization_id', scopedOrgId)
          .order('ordered_at', { ascending: false })
          .limit(safeLimit),
      sections.invoices &&
        supabase
          .from('hms_invoices')
          .select('*')
          .eq('patient_id', patientId)
          .eq('organization_id', scopedOrgId)
          .order('invoice_date', { ascending: false })
          .limit(safeLimit),
    ]);

    const rowsOf = <T>(result: false | { data: unknown; error: unknown }): T[] => {
      if (!result) return [];
      if (result.error) throw result.error;
      return (result.data as T[] | null) ?? [];
    };

    const { contacts: _contacts, ...patientWithAge } = patient;

    type PrescriptionRow = HmsPrescription & {
      items?: HmsPrescriptionItem[] | null;
      doctor?: Embedded<EmbeddedDoctorUser>;
    };
    type LabOrderRow = HmsLabOrder & {
      items?: HmsLabOrderItem[] | null;
      doctor?: Embedded<EmbeddedDoctorUser>;
    };

    return {
      patient: patientWithAge,
      appointments: rowsOf<HmsAppointmentRow>(appointments).map(toAppointmentDetail),
      prescriptions: rowsOf<PrescriptionRow>(prescriptions).map((row) => {
        const { items, doctor, ...prescription } = row;
        return {
          ...prescription,
          items: items ?? [],
          patient_name: patientWithAge.full_name,
          doctor_name: doctorNameOf(doctor),
        };
      }),
      lab_orders: rowsOf<LabOrderRow>(labOrders).map((row) => {
        const { items, doctor, ...labOrder } = row;
        return {
          ...labOrder,
          items: items ?? [],
          patient_name: patientWithAge.full_name,
          doctor_name: doctorNameOf(doctor),
        };
      }),
      invoices: rowsOf<HmsInvoice>(invoices),
    };
  }

  // -------------------------------------------------------------------------
  // Emergency contacts
  // -------------------------------------------------------------------------

  /**
   * Add an emergency contact. `idx_hms_patient_contacts_primary` allows at most
   * one primary per patient; the violation is translated rather than pre-checked.
   */
  static async addContact(
    organizationId: string | null,
    patientId: string,
    input: Record<string, unknown>
  ): Promise<HmsPatientContact> {
    const resolvedOrgId = await this.resolvePatientOrganization(organizationId, patientId);

    const payload = pickColumns(input, CONTACT_WRITABLE_COLUMNS);
    payload['name'] = requireString(input['name'], 'name');
    payload['phone'] = requireString(input['phone'], 'phone');
    payload['relation'] = requireString(input['relation'], 'relation');
    payload['patient_id'] = patientId;
    payload['organization_id'] = resolvedOrgId;
    payload['updated_at'] = new Date().toISOString();

    const { data, error } = await supabase
      .from('hms_patient_contacts')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      if (isUniqueViolation(error)) {
        throw new HospitalPatientError(
          'This patient already has a primary contact. Clear it before setting another.',
          409
        );
      }
      throw error;
    }

    return data as HmsPatientContact;
  }

  /** Update an emergency contact, tenant-scoped by `organization_id`. */
  static async updateContact(
    organizationId: string | null,
    contactId: string,
    input: Record<string, unknown>
  ): Promise<HmsPatientContact> {
    const payload = pickColumns(input, CONTACT_WRITABLE_COLUMNS);
    if (Object.keys(payload).length === 0) {
      throw new HospitalPatientError('No updatable fields were supplied', 400);
    }

    for (const field of ['name', 'phone', 'relation'] as const) {
      if (Object.prototype.hasOwnProperty.call(payload, field)) {
        payload[field] = requireString(payload[field], field);
      }
    }

    payload['updated_at'] = new Date().toISOString();

    let query = supabase.from('hms_patient_contacts').update(payload).eq('id', contactId);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select('*').maybeSingle();

    if (error) {
      if (isUniqueViolation(error)) {
        throw new HospitalPatientError(
          'This patient already has a primary contact. Clear it before setting another.',
          409
        );
      }
      throw error;
    }

    if (!data) throw new HospitalPatientError('Contact not found', 404);
    return data as HmsPatientContact;
  }

  /** Delete an emergency contact, tenant-scoped by `organization_id`. */
  static async deleteContact(organizationId: string | null, contactId: string): Promise<string> {
    let query = supabase.from('hms_patient_contacts').delete().eq('id', contactId);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select('id').maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalPatientError('Contact not found', 404);

    return String((data as { id: string }).id);
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  /** Confirm the patient is inside the caller's tenant and return its organization. */
  private static async resolvePatientOrganization(
    organizationId: string | null,
    patientId: string
  ): Promise<string> {
    let query = supabase.from('hms_patients').select('id, organization_id').eq('id', patientId);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalPatientError('Patient not found', 404);

    return String(data.organization_id);
  }

  /**
   * `UH` + a 6-digit zero-padded per-organization sequence.
   * The zero padding keeps text ordering numeric, so the current maximum is a
   * single indexed lookup against `hms_patients_org_uhid_key` rather than a scan.
   */
  private static async nextUhid(organizationId: string): Promise<string> {
    const { data, error } = await supabase
      .from('hms_patients')
      .select('uhid')
      .eq('organization_id', organizationId)
      .like('uhid', `${UHID_PREFIX}%`)
      .order('uhid', { ascending: false })
      .limit(1);

    if (error) throw error;

    const rows = (data as Array<{ uhid: string }> | null) ?? [];
    const last = rows[0]?.uhid ?? null;

    let next = 1;
    if (last && last.length > UHID_PREFIX.length) {
      const parsed = Number.parseInt(last.slice(UHID_PREFIX.length), 10);
      if (Number.isFinite(parsed)) next = parsed + 1;
    }

    return `${UHID_PREFIX}${String(next).padStart(UHID_DIGITS, '0')}`;
  }
}
