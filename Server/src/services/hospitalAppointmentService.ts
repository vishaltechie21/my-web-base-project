/**
 * Hospital Management (HMS) — appointment data access.
 *
 * Tenant scoping
 *   Every query filters `organization_id`. `organizationId === null` means
 *   "administrator, all organizations" and is the ONLY case where the filter is
 *   skipped. The caller (controller) resolves this; the service never reads an
 *   organization id out of a request body.
 *
 * Query shape
 *   * List endpoints are always paginated and always ask for `{ count: 'exact' }`.
 *   * Patient / doctor / department names come back through embedded selects in
 *     the SAME round trip (see HMS_APPOINTMENT_DETAIL_SELECT) — never a lookup
 *     inside a loop.
 *   * Ordering is restricted to columns that the schema actually indexes
 *     (`idx_hms_appointments_org_scheduled`, `idx_hms_appointments_org_live`).
 */
import { paginate, ServiceError } from '../utils/serviceHelpers.js';
import { amount } from '../utils/inputChecks.js';
import { supabase } from '../config/database.js';
import { HospitalBillingService } from './hospitalBillingService.js';
import type {
  HmsAppointment,
  HmsAppointmentDetail,
  HmsAppointmentStatus,
  HmsListQuery,
  HmsPaginatedResult,
} from '../types/hospital.js';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Service error carrying the HTTP status the controller should answer with. */
export class HospitalAppointmentError extends ServiceError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = 'HospitalAppointmentError';
  }
}

// ---------------------------------------------------------------------------
// Query / input shapes
// ---------------------------------------------------------------------------

/** `HmsListQuery` with every member explicitly undefined-able (exactOptionalPropertyTypes). */
type LooseListQuery = { [K in keyof HmsListQuery]?: HmsListQuery[K] | undefined };

export type HospitalAppointmentListFilters = LooseListQuery;

export interface HospitalTodayFilters {
  /** `YYYY-MM-DD`. Defaults to the server's current day. */
  date?: string | undefined;
  doctorId?: string | undefined;
  departmentId?: string | undefined;
  /** Include cancelled / completed / no-show rows. Defaults to false. */
  includeClosed?: boolean | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export type HospitalAppointmentAction =
  | 'confirm'
  | 'check_in'
  | 'start'
  | 'complete'
  | 'no_show';

export interface HospitalRescheduleInput {
  scheduled_at?: unknown;
  doctor_id?: unknown;
  department_id?: unknown;
  duration_minutes?: unknown;
  appointment_type?: unknown;
  consultation_mode?: unknown;
  reason?: unknown;
  symptoms?: unknown;
  consultation_fee?: unknown;
  /** Reason recorded on the appointment being replaced. */
  cancellation_reason?: unknown;
}

export interface HospitalRescheduleResult {
  appointment: HmsAppointmentDetail;
  cancelled_appointment_id: string;
}

// ---------------------------------------------------------------------------
// Embedded selects — one round trip, no N+1
// ---------------------------------------------------------------------------

/**
 * Appointment + patient + doctor (including the `users` row behind
 * `hms_doctors.user_id`) + department, resolved by PostgREST in one query.
 * The FK hints are required because several of these tables reference `users`
 * more than once.
 */
export const HMS_APPOINTMENT_DETAIL_SELECT = `
  *,
  patient:hms_patients!hms_appointments_patient_id_fkey(id,full_name,uhid,mobile),
  doctor:hms_doctors!hms_appointments_doctor_id_fkey(
    id,user_id,specialization,
    user:users!hms_doctors_user_id_fkey(id,name)
  ),
  department:hms_departments!hms_appointments_department_id_fkey(id,name)
`;

type Embedded<T> = T | T[] | null | undefined;

interface EmbeddedPatient {
  id: string;
  full_name: string | null;
  uhid: string | null;
  mobile: string | null;
}

interface EmbeddedUser {
  id: string;
  name: string | null;
}

interface EmbeddedDoctor {
  id: string;
  user_id: string | null;
  specialization: string | null;
  user?: Embedded<EmbeddedUser>;
}

interface EmbeddedDepartment {
  id: string;
  name: string | null;
}

/** A `hms_appointments` row selected with HMS_APPOINTMENT_DETAIL_SELECT. */
export type HmsAppointmentRow = HmsAppointment & {
  patient?: Embedded<EmbeddedPatient>;
  doctor?: Embedded<EmbeddedDoctor>;
  department?: Embedded<EmbeddedDepartment>;
};

/** PostgREST returns a to-one embed as an object, but tolerate an array too. */
export function firstEmbedded<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) {
    return (value as T[])[0] ?? null;
  }
  return (value as T | null | undefined) ?? null;
}

/** Flatten the embedded rows onto the flat `HmsAppointmentDetail` contract. */
export function toAppointmentDetail(row: HmsAppointmentRow): HmsAppointmentDetail {
  const { patient, doctor, department, ...appointment } = row;
  const patientRow = firstEmbedded(patient);
  const doctorRow = firstEmbedded(doctor);
  const departmentRow = firstEmbedded(department);

  return {
    ...appointment,
    patient_name: patientRow?.full_name ?? null,
    patient_uhid: patientRow?.uhid ?? null,
    patient_mobile: patientRow?.mobile ?? null,
    doctor_name: firstEmbedded(doctorRow?.user)?.name ?? null,
    department_name: departmentRow?.name ?? null,
  };
}

// ---------------------------------------------------------------------------
// Local helpers
// ---------------------------------------------------------------------------

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;
const MAX_NUMBER_ATTEMPTS = 12;

/** Only columns the schema indexes behind `organization_id`. */
const SORTABLE_COLUMNS = new Set(['scheduled_at']);

/** Statuses that are "live" — matches `idx_hms_appointments_org_live`. */
const LIVE_STATUSES: HmsAppointmentStatus[] = [
  'scheduled',
  'confirmed',
  'checked_in',
  'in_consultation',
];

const CLOSED_STATUSES: HmsAppointmentStatus[] = ['completed', 'cancelled', 'no_show'];

const ALL_STATUSES: HmsAppointmentStatus[] = [...LIVE_STATUSES, ...CLOSED_STATUSES];

/** Columns a client may set when booking or editing. Lifecycle columns are not here. */
const WRITABLE_COLUMNS = [
  'patient_id',
  'doctor_id',
  'department_id',
  'scheduled_at',
  'duration_minutes',
  'appointment_type',
  'consultation_mode',
  'reason',
  'symptoms',
  'weight_kg',
  'blood_pressure',
  'temperature_c',
  'pulse_bpm',
  'consultation_fee',
] as const;

interface ActionRule {
  to: HmsAppointmentStatus;
  from: HmsAppointmentStatus[];
  stamp?: 'checked_in_at' | 'started_at' | 'completed_at';
}

/**
 * The appointment state machine. Anything not listed is rejected with 422 —
 * e.g. completing an appointment that was already cancelled.
 */
const ACTION_RULES: Record<HospitalAppointmentAction, ActionRule> = {
  confirm: { to: 'confirmed', from: ['scheduled'] },
  check_in: { to: 'checked_in', from: ['scheduled', 'confirmed'], stamp: 'checked_in_at' },
  start: {
    to: 'in_consultation',
    from: ['scheduled', 'confirmed', 'checked_in'],
    stamp: 'started_at',
  },
  complete: {
    to: 'completed',
    from: ['checked_in', 'in_consultation'],
    stamp: 'completed_at',
  },
  no_show: { to: 'no_show', from: ['scheduled', 'confirmed', 'checked_in'] },
};

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  return (error as { code?: unknown }).code === '23505';
}

/** Pull the constraint / index name out of a Postgres unique-violation message. */
function violatedConstraint(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const candidate = error as { message?: unknown; details?: unknown };
  const message = typeof candidate.message === 'string' ? candidate.message : '';
  const details = typeof candidate.details === 'string' ? candidate.details : '';
  const match = `${message} ${details}`.match(/"([^"]+)"/);
  return match?.[1] ?? null;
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

/** `YYYYMMDD` in UTC, so the daily sequence is deterministic across servers. */
function toCompactDay(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new HospitalAppointmentError('scheduled_at is not a valid date/time', 400);
  }
  const year = parsed.getUTCFullYear();
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HospitalAppointmentError(`${field} is required`, 400);
  }
  return value.trim();
}

/** The fee, when one is sent. */
function checkFee(payload: Record<string, unknown>): void {
  if (payload['consultation_fee'] !== undefined) {
    payload['consultation_fee'] = amount(payload['consultation_fee'], 'The consultation fee', 2);
  }
}

function optionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isAppointmentStatus(value: string): value is HmsAppointmentStatus {
  return (ALL_STATUSES as string[]).includes(value);
}

/** Keep only the columns a client is allowed to write. */
function pickWritable(input: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const column of WRITABLE_COLUMNS) {
    if (Object.prototype.hasOwnProperty.call(input, column)) {
      payload[column] = input[column];
    }
  }
  return payload;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class HospitalAppointmentService {
  /**
   * Paginated appointment list.
   * Filters: status (single or comma separated), doctorId, departmentId,
   * patientId, scheduled_at range.
   */
  static async listAppointments(
    organizationId: string | null,
    filters: HospitalAppointmentListFilters
  ): Promise<HmsPaginatedResult<HmsAppointmentDetail>> {
    const { page, limit, offset } = resolvePagination(filters.page, filters.limit);

    let query = supabase
      .from('hms_appointments')
      .select(HMS_APPOINTMENT_DETAIL_SELECT, { count: 'exact' });

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    if (filters.status) {
      const statuses = String(filters.status)
        .split(',')
        .map((value) => value.trim())
        .filter((value) => isAppointmentStatus(value));

      if (statuses.length === 1) {
        query = query.eq('status', statuses[0]);
      } else if (statuses.length > 1) {
        query = query.in('status', statuses);
      }
    }

    if (filters.doctorId) query = query.eq('doctor_id', filters.doctorId);
    if (filters.departmentId) query = query.eq('department_id', filters.departmentId);
    if (filters.patientId) query = query.eq('patient_id', filters.patientId);
    if (filters.from) query = query.gte('scheduled_at', rangeStart(String(filters.from)));
    if (filters.to) query = query.lte('scheduled_at', rangeEnd(String(filters.to)));

    const sortBy =
      filters.sortBy && SORTABLE_COLUMNS.has(filters.sortBy) ? filters.sortBy : 'scheduled_at';
    const ascending = filters.sortOrder === 'asc';

    const { data, error, count } = await query
      .order(sortBy, { ascending })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const rows = ((data as HmsAppointmentRow[] | null) ?? []).map(toAppointmentDetail);
    return paginate(rows, count ?? rows.length, { page, limit });
  }

  /**
   * Today's queue, ordered by `scheduled_at` ascending.
   * Defaults to live statuses so the partial index `idx_hms_appointments_org_live`
   * can serve it.
   */
  static async listTodayQueue(
    organizationId: string | null,
    filters: HospitalTodayFilters
  ): Promise<HmsPaginatedResult<HmsAppointmentDetail>> {
    const { page, limit, offset } = resolvePagination(filters.page, filters.limit);

    const base = filters.date && DATE_ONLY.test(filters.date) ? new Date(`${filters.date}T00:00:00`) : new Date();
    if (Number.isNaN(base.getTime())) {
      throw new HospitalAppointmentError('date must be formatted as YYYY-MM-DD', 400);
    }

    // Local-day window expressed as instants, so "today" means the hospital's day.
    const dayStart = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 0, 0, 0, 0);
    const dayEnd = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1, 0, 0, 0, 0);

    let query = supabase
      .from('hms_appointments')
      .select(HMS_APPOINTMENT_DETAIL_SELECT, { count: 'exact' })
      .gte('scheduled_at', dayStart.toISOString())
      .lt('scheduled_at', dayEnd.toISOString());

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }
    if (!filters.includeClosed) {
      query = query.in('status', LIVE_STATUSES);
    }
    if (filters.doctorId) query = query.eq('doctor_id', filters.doctorId);
    if (filters.departmentId) query = query.eq('department_id', filters.departmentId);

    const { data, error, count } = await query
      .order('scheduled_at', { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) throw error;

    const rows = ((data as HmsAppointmentRow[] | null) ?? []).map(toAppointmentDetail);
    return paginate(rows, count ?? rows.length, { page, limit });
  }

  /** One appointment with patient, doctor and department names. Null when out of scope. */
  static async getAppointmentById(
    organizationId: string | null,
    id: string
  ): Promise<HmsAppointmentDetail | null> {
    let query = supabase
      .from('hms_appointments')
      .select(HMS_APPOINTMENT_DETAIL_SELECT)
      .eq('id', id);

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) return null;

    return toAppointmentDetail(data as HmsAppointmentRow);
  }

  /**
   * Book an appointment.
   *
   * The double-booking guard is the partial unique index
   * `idx_hms_appointments_no_double_book`. We deliberately do NOT pre-check with
   * a SELECT (that races) — we insert and translate `23505` into a 409.
   * `appointment_no` collisions under concurrency are retried instead.
   */
  static async createAppointment(
    organizationId: string | null,
    actorId: string | null,
    input: Record<string, unknown>,
    options?: { rescheduleOf?: string }
  ): Promise<HmsAppointmentDetail> {
    const patientId = requireString(input['patient_id'], 'patient_id');
    const scheduledAt = requireString(input['scheduled_at'], 'scheduled_at');

    if (Number.isNaN(new Date(scheduledAt).getTime())) {
      throw new HospitalAppointmentError('scheduled_at is not a valid date/time', 400);
    }
    if (new Date(scheduledAt).getTime() < Date.now() - 2 * 60 * 1000) {
      throw new HospitalAppointmentError(
        'Cannot book an appointment in the past. Please choose a current or upcoming time slot.',
        400
      );
    }

    // The patient row decides the tenant: an administrator booking without an
    // explicit organizationId still lands in the patient's own organization.
    const resolvedOrgId = await this.resolvePatientOrganization(organizationId, patientId);

    const doctorId = optionalString(input['doctor_id']);
    const departmentId = optionalString(input['department_id']);
    await this.assertRelatedRowsInOrg(resolvedOrgId, doctorId, departmentId);

    const payload = pickWritable(input);
    payload['patient_id'] = patientId;
    payload['scheduled_at'] = scheduledAt;
    payload['doctor_id'] = doctorId;
    payload['department_id'] = departmentId;
    payload['organization_id'] = resolvedOrgId;
    payload['created_by'] = actorId;
    payload['updated_at'] = new Date().toISOString();
    checkFee(payload);

    // Auto-fill consultation_fee from the doctor profile when omitted or zero
    const providedFee = Number(input['consultation_fee']);
    if (doctorId && (!Number.isFinite(providedFee) || providedFee <= 0)) {
      const { data: docFee } = await supabase
        .from('hms_doctors')
        .select('consultation_fee, follow_up_fee')
        .eq('id', doctorId)
        .eq('organization_id', resolvedOrgId)
        .maybeSingle();
      if (docFee) {
        const isFollowUp = payload['appointment_type'] === 'follow_up';
        const fallbackFee =
          isFollowUp && Number(docFee.follow_up_fee) > 0
            ? Number(docFee.follow_up_fee)
            : Number(docFee.consultation_fee ?? 0);
        if (Number.isFinite(fallbackFee) && fallbackFee >= 0) {
          payload['consultation_fee'] = fallbackFee;
        }
      }
    }

    if (options?.rescheduleOf) {
      payload['reschedule_of'] = options.rescheduleOf;
    }

    for (let attempt = 0; attempt < MAX_NUMBER_ATTEMPTS; attempt += 1) {
      payload['appointment_no'] = await this.nextAppointmentNo(resolvedOrgId, scheduledAt);

      const { data, error } = await supabase
        .from('hms_appointments')
        .insert(payload)
        .select(HMS_APPOINTMENT_DETAIL_SELECT)
        .single();

      if (!error && data) {
        return toAppointmentDetail(data as HmsAppointmentRow);
      }

      if (!isUniqueViolation(error)) throw error;

      const constraint = violatedConstraint(error);
      if (constraint && constraint.includes('no_double_book')) {
        throw new HospitalAppointmentError(
          'That doctor already has an appointment at this exact time. Choose another slot.',
          409
        );
      }

      // appointment_no raced with a concurrent booking — regenerate and retry.
      if (attempt === MAX_NUMBER_ATTEMPTS - 1) {
        throw new HospitalAppointmentError(
          'Could not allocate an appointment number, or the slot is already taken. Please retry.',
          409
        );
      }
    }

    throw new HospitalAppointmentError('Could not create the appointment', 409);
  }

  /**
   * Update an appointment. Status is NOT writable here — it moves through
   * `changeStatus`, `cancelAppointment` and `rescheduleAppointment` so the
   * transition rules always apply.
   */
  static async updateAppointment(
    organizationId: string | null,
    id: string,
    input: Record<string, unknown>
  ): Promise<HmsAppointmentDetail> {
    const current = await this.requireAppointment(organizationId, id);

    if (CLOSED_STATUSES.includes(current.status)) {
      throw new HospitalAppointmentError(
        `Cannot edit an appointment that is already ${current.status}`,
        422
      );
    }

    const payload = pickWritable(input);
    if (Object.keys(payload).length === 0) {
      throw new HospitalAppointmentError('No updatable fields were supplied', 400);
    }
    checkFee(payload);

    if (typeof payload['scheduled_at'] === 'string') {
      if (Number.isNaN(new Date(payload['scheduled_at']).getTime())) {
        throw new HospitalAppointmentError('scheduled_at is not a valid date/time', 400);
      }
    }

    const hasDoctor = Object.prototype.hasOwnProperty.call(payload, 'doctor_id');
    const hasDepartment = Object.prototype.hasOwnProperty.call(payload, 'department_id');
    const nextDoctorId = hasDoctor ? optionalString(payload['doctor_id']) : null;
    const nextDepartmentId = hasDepartment ? optionalString(payload['department_id']) : null;

    if (hasDoctor) payload['doctor_id'] = nextDoctorId;
    if (hasDepartment) payload['department_id'] = nextDepartmentId;

    await this.assertRelatedRowsInOrg(current.organization_id, nextDoctorId, nextDepartmentId);

    payload['updated_at'] = new Date().toISOString();

    let query = supabase.from('hms_appointments').update(payload).eq('id', id);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select(HMS_APPOINTMENT_DETAIL_SELECT).maybeSingle();

    if (error) {
      if (isUniqueViolation(error)) {
        const constraint = violatedConstraint(error);
        if (!constraint || constraint.includes('no_double_book')) {
          throw new HospitalAppointmentError(
            'That doctor already has an appointment at this exact time. Choose another slot.',
            409
          );
        }
      }
      throw error;
    }

    if (!data) {
      throw new HospitalAppointmentError('Appointment not found', 404);
    }

    return toAppointmentDetail(data as HmsAppointmentRow);
  }

  /**
   * Move an appointment through the lifecycle and stamp the matching timestamp
   * column. Invalid transitions are rejected with 422.
   */
  static async changeStatus(
    organizationId: string | null,
    id: string,
    action: string,
    actorId?: string | null
  ): Promise<HmsAppointmentDetail & { auto_invoice_id?: string | null; auto_invoice_no?: string | null }> {
    const rule = (ACTION_RULES as Record<string, ActionRule | undefined>)[action];
    if (!rule) {
      throw new HospitalAppointmentError(
        `Unknown action '${action}'. Expected one of: ${Object.keys(ACTION_RULES).join(', ')}`,
        400
      );
    }

    const current = await this.requireAppointment(organizationId, id);

    if (current.status === rule.to) {
      throw new HospitalAppointmentError(
        `Appointment is already ${rule.to}`,
        422
      );
    }

    if (!rule.from.includes(current.status)) {
      throw new HospitalAppointmentError(
        `Cannot ${action} an appointment that is ${current.status}. Allowed from: ${rule.from.join(', ')}`,
        422
      );
    }

    const now = new Date().toISOString();
    const payload: Record<string, unknown> = { status: rule.to, updated_at: now };

    if (rule.stamp) {
      payload[rule.stamp] = now;
    }
    // Starting straight from 'scheduled' still records the arrival time.
    if (action === 'start' && !current.checked_in_at) {
      payload['checked_in_at'] = now;
    }

    let query = supabase.from('hms_appointments').update(payload).eq('id', id);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select(HMS_APPOINTMENT_DETAIL_SELECT).maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalAppointmentError('Appointment not found', 404);

    const detail = toAppointmentDetail(data as HmsAppointmentRow);
    let autoInvoiceId: string | null = null;
    let autoInvoiceNo: string | null = null;

    if (action === 'complete' && Number(detail.consultation_fee) > 0) {
      try {
        const { data: existingInv } = await supabase
          .from('hms_invoices')
          .select('id, invoice_no')
          .eq('organization_id', detail.organization_id)
          .eq('appointment_id', detail.id)
          .neq('payment_status', 'cancelled')
          .limit(1)
          .maybeSingle();

        if (existingInv) {
          autoInvoiceId = String(existingInv.id);
          autoInvoiceNo = String(existingInv.invoice_no);
        } else {
          const invoice = await HospitalBillingService.createInvoice(
            { organizationId: detail.organization_id, actorId: actorId ?? detail.created_by ?? detail.organization_id },
            {
              patient_id: detail.patient_id,
              doctor_id: detail.doctor_id,
              appointment_id: detail.id,
              encounter_type: 'opd',
              notes: `Auto-generated draft invoice for ${detail.appointment_no}`,
              items: [
                {
                  item_type: 'consultation',
                  source_id: detail.id,
                  description: `Consultation Fee — ${detail.doctor_name || 'Doctor'} (${detail.appointment_no})`,
                  quantity: 1,
                  unit_price: Number(detail.consultation_fee),
                },
              ],
            }
          );
          autoInvoiceId = invoice.id;
          autoInvoiceNo = invoice.invoice_no;
        }
      } catch (invErr) {
        console.warn('[HospitalAppointmentService] Auto-invoice creation skipped:', invErr);
      }
    }

    return {
      ...detail,
      auto_invoice_id: autoInvoiceId,
      auto_invoice_no: autoInvoiceNo,
    };
  }

  /** Cancel an appointment, freeing its slot (the double-book index skips cancelled rows). */
  static async cancelAppointment(
    organizationId: string | null,
    id: string,
    reason: string | null
  ): Promise<HmsAppointmentDetail> {
    const current = await this.requireAppointment(organizationId, id);

    if (CLOSED_STATUSES.includes(current.status)) {
      throw new HospitalAppointmentError(
        `Cannot cancel an appointment that is already ${current.status}`,
        422
      );
    }

    const now = new Date().toISOString();
    let query = supabase
      .from('hms_appointments')
      .update({
        status: 'cancelled',
        cancelled_at: now,
        cancellation_reason: reason,
        updated_at: now,
      })
      .eq('id', id);

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.select(HMS_APPOINTMENT_DETAIL_SELECT).maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalAppointmentError('Appointment not found', 404);

    return toAppointmentDetail(data as HmsAppointmentRow);
  }

  /**
   * Reschedule: insert a replacement row pointing at the original through
   * `reschedule_of`, then cancel the original.
   *
   * Order matters — the replacement is created FIRST so that a double-booking
   * conflict leaves the original booking untouched.
   */
  static async rescheduleAppointment(
    organizationId: string | null,
    id: string,
    actorId: string | null,
    input: HospitalRescheduleInput
  ): Promise<HospitalRescheduleResult> {
    const original = await this.requireAppointment(organizationId, id);

    if (CLOSED_STATUSES.includes(original.status)) {
      throw new HospitalAppointmentError(
        `Cannot reschedule an appointment that is already ${original.status}`,
        422
      );
    }

    const scheduledAt = requireString(input.scheduled_at, 'scheduled_at');
    if (Number.isNaN(new Date(scheduledAt).getTime())) {
      throw new HospitalAppointmentError('scheduled_at is not a valid date/time', 400);
    }
    if (new Date(scheduledAt).getTime() < Date.now() - 2 * 60 * 1000) {
      throw new HospitalAppointmentError(
        'Cannot reschedule an appointment into the past. Please choose a future time slot.',
        400
      );
    }

    const nextDoctorId =
      input.doctor_id === undefined ? original.doctor_id : optionalString(input.doctor_id);

    if (
      nextDoctorId === original.doctor_id &&
      new Date(scheduledAt).getTime() === new Date(original.scheduled_at).getTime()
    ) {
      throw new HospitalAppointmentError(
        'Reschedule must change the doctor or the scheduled time',
        422
      );
    }

    const replacementInput: Record<string, unknown> = {
      patient_id: original.patient_id,
      doctor_id: nextDoctorId,
      department_id:
        input.department_id === undefined
          ? original.department_id
          : optionalString(input.department_id),
      scheduled_at: scheduledAt,
      duration_minutes:
        input.duration_minutes === undefined ? original.duration_minutes : input.duration_minutes,
      appointment_type:
        input.appointment_type === undefined ? original.appointment_type : input.appointment_type,
      consultation_mode:
        input.consultation_mode === undefined
          ? original.consultation_mode
          : input.consultation_mode,
      reason: input.reason === undefined ? original.reason : input.reason,
      symptoms: input.symptoms === undefined ? original.symptoms : input.symptoms,
      consultation_fee:
        input.consultation_fee === undefined ? original.consultation_fee : input.consultation_fee,
    };

    const replacement = await this.createAppointment(
      original.organization_id,
      actorId,
      replacementInput,
      { rescheduleOf: original.id }
    );

    const now = new Date().toISOString();
    const { error: cancelError } = await supabase
      .from('hms_appointments')
      .update({
        status: 'cancelled',
        cancelled_at: now,
        cancellation_reason:
          optionalString(input.cancellation_reason) ??
          `Rescheduled to ${replacement.appointment_no}`,
        updated_at: now,
      })
      .eq('id', original.id);

    if (cancelError) {
      throw new HospitalAppointmentError(
        `Replacement appointment ${replacement.appointment_no} was created, but the original could not be cancelled: ${cancelError.message}`,
        500
      );
    }

    return { appointment: replacement, cancelled_appointment_id: original.id };
  }

  // -------------------------------------------------------------------------
  // Internals
  // -------------------------------------------------------------------------

  /** Load the lifecycle columns of one in-scope appointment, or throw 404. */
  private static async requireAppointment(
    organizationId: string | null,
    id: string
  ): Promise<HmsAppointment> {
    let query = supabase.from('hms_appointments').select('*').eq('id', id);
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw new HospitalAppointmentError('Appointment not found', 404);

    return data as HmsAppointment;
  }

  /** Resolve (and tenant-check) the organization an appointment belongs in. */
  private static async resolvePatientOrganization(
    organizationId: string | null,
    patientId: string
  ): Promise<string> {
    let query = supabase
      .from('hms_patients')
      .select('id, organization_id, is_active')
      .eq('id', patientId);

    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) {
      throw new HospitalAppointmentError('Patient not found in this organization', 404);
    }
    if (data.is_active === false) {
      throw new HospitalAppointmentError(
        'Patient is inactive and cannot be booked for an appointment',
        422
      );
    }

    return String(data.organization_id);
  }

  /** Doctor and department must belong to the same tenant. Two checks, one round trip. */
  private static async assertRelatedRowsInOrg(
    organizationId: string,
    doctorId: string | null,
    departmentId: string | null
  ): Promise<void> {
    if (!doctorId && !departmentId) return;

    const [doctorResult, departmentResult] = await Promise.all([
      doctorId
        ? supabase
            .from('hms_doctors')
            .select('id')
            .eq('id', doctorId)
            .eq('organization_id', organizationId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      departmentId
        ? supabase
            .from('hms_departments')
            .select('id')
            .eq('id', departmentId)
            .eq('organization_id', organizationId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (doctorResult.error) throw doctorResult.error;
    if (departmentResult.error) throw departmentResult.error;

    if (doctorId && !doctorResult.data) {
      throw new HospitalAppointmentError('Doctor not found in this organization', 404);
    }
    if (departmentId && !departmentResult.data) {
      throw new HospitalAppointmentError('Department not found in this organization', 404);
    }
  }

  /**
   * `APP` + YYYYMMDD + a 4-digit per-day sequence, scoped to the organization.
   * Zero padding keeps the text ordering numeric, so the highest existing number
   * is a single indexed lookup against `hms_appointments_org_no_key`.
   */
  private static async nextAppointmentNo(
    organizationId: string,
    scheduledAt: string
  ): Promise<string> {
    const prefix = `APP${toCompactDay(scheduledAt)}`;

    const { data, error } = await supabase
      .from('hms_appointments')
      .select('appointment_no')
      .eq('organization_id', organizationId)
      .like('appointment_no', `${prefix}%`)
      .order('appointment_no', { ascending: false })
      .limit(1);

    if (error) throw error;

    const rows = (data as Array<{ appointment_no: string }> | null) ?? [];
    const last = rows[0]?.appointment_no ?? null;

    let next = 1;
    if (last && last.length > prefix.length) {
      const parsed = Number.parseInt(last.slice(prefix.length), 10);
      if (Number.isFinite(parsed)) next = parsed + 1;
    }

    return `${prefix}${String(next).padStart(4, '0')}`;
  }
}
