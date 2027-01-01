import { ServiceError } from '../utils/serviceHelpers.js';
import { supabase } from '../config/database.js';
import { toServiceError } from '../utils/databaseErrors.js';
import { LAB_MIGRATION } from './hospitalLabService.js';
import type {
  HmsPaginatedResult,
  HmsPrescription,
  HmsPrescriptionItem,
  HmsPrescriptionLabOrder,
  HmsPrescriptionStatus,
  HmsPrescriptionWithItems,
} from '../types/hospital.js';

/**
 * Prescriptions for the Hospital Management module.
 *
 * A prescription is always a HEADER + ITEMS pair. `hms_prescription_items` is a
 * real table rather than a jsonb blob, so medication lines can be indexed,
 * reported on and joined to pharmacy stock.
 *
 * Every query is tenant scoped: `organizationId` is the tenant root id. A `null`
 * organizationId means "no tenant filter" and is only ever passed by the
 * controller for an `administrator` who did not name an organization.
 *
 * The Supabase JS client has no transaction support, so every write that spans
 * the header and its items uses a COMPENSATING DELETE / RESTORE: if the item
 * write fails, the header just created is deleted (or the previous lines are put
 * back), because a prescription must never be left without its items.
 */

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** Attempts at allocating a unique prescription_no before giving up. */
const NUMBER_ATTEMPTS = 3;

export const PRESCRIPTION_STATUSES: readonly HmsPrescriptionStatus[] = [
  'draft',
  'active',
  'completed',
  'cancelled',
] as const;

export class HospitalPrescriptionServiceError extends ServiceError {
  constructor(message: string, statusCode = 400) {
    super(message, statusCode);
    this.name = 'HospitalPrescriptionServiceError';
  }
}

const EMPTY_PRESCRIPTION = 'Add at least one medicine or lab test';

/** Patients a search may match; their ids travel in the request URL. */
const MAX_PATIENT_MATCHES = 100;

/**
 * ONE embedded select pulls the header, every item and the patient / doctor
 * names. Listing headers and then fetching items per row is the N+1 this module
 * exists to avoid, so there is no per-row follow-up query anywhere below.
 *
 * `users` is reached through `hms_doctors` because staff identity lives on the
 * shared users table. The FK is always named explicitly: both `hms_prescriptions`
 * and `hms_doctors` reference `users` more than once (organization_id plus
 * created_by / user_id), so PostgREST cannot pick the join on its own.
 */
const PRESCRIPTION_SELECT = `
  *,
  items:hms_prescription_items(*),
  patient:hms_patients!hms_prescriptions_patient_id_fkey(id, full_name, uhid, mobile, allergies, chronic_conditions, current_medications),
  doctor:hms_doctors!hms_prescriptions_doctor_id_fkey(
    id,
    specialization,
    registration_no,
    user:users!hms_doctors_user_id_fkey(id, name)
  )
`;

// ---------------------------------------------------------------------------
// Input shapes. types/hospital.ts describes stored rows; these describe what a
// client is allowed to send.
// ---------------------------------------------------------------------------
export interface PrescriptionItemInput {
  inventory_item_id?: string | null | undefined;
  drug_name: string;
  strength?: string | null | undefined;
  form?: string | null | undefined;
  dosage?: string | null | undefined;
  frequency?: string | null | undefined;
  route?: string | null | undefined;
  duration_days?: number | null | undefined;
  quantity?: number | null | undefined;
  instructions?: string | null | undefined;
  is_dispensed?: boolean | undefined;
}

export interface CreatePrescriptionInput {
  patient_id?: string | undefined;
  doctor_id?: string | null | undefined;
  appointment_id?: string | null | undefined;
  prescribed_on?: string | null | undefined;
  diagnosis?: string | null | undefined;
  condition_name?: string | null | undefined;
  symptoms?: string | null | undefined;
  advice?: string | null | undefined;
  instructions?: string | null | undefined;
  follow_up_days?: number | null | undefined;
  follow_up_date?: string | null | undefined;
  status?: HmsPrescriptionStatus | undefined;
  items?: PrescriptionItemInput[] | undefined;
  /** Tests to order when the prescription is finished; a draft keeps them. */
  lab_test_ids?: string[] | undefined;
}

export type UpdatePrescriptionInput = CreatePrescriptionInput;

export interface PrescriptionListFilters {
  page?: number | undefined;
  limit?: number | undefined;
  patientId?: string | undefined;
  doctorId?: string | undefined;
  status?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  search?: string | undefined;
}

/** A row as PostgREST returns it, with the embedded relations attached. */
interface PrescriptionRow extends HmsPrescription {
  items?: HmsPrescriptionItem[] | null;
  patient?: {
    id: string;
    full_name: string | null;
    uhid: string | null;
    mobile: string | null;
    allergies?: string | null;
    chronic_conditions?: string | null;
    current_medications?: string | null;
  } | null;
  doctor?: {
    id: string;
    specialization?: string | null;
    registration_no?: string | null;
    user?: { id: string; name: string | null } | null;
  } | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Tenant scoping. `administrator` may name one organization explicitly and sees
 * every organization when the param is omitted (null = no tenant filter).
 * Everyone else is pinned to their own tenant.
 */
export function resolvePrescriptionScope(
  userRole: string | undefined,
  userId: string,
  userOrganizationId?: string | null | undefined,
  requestedOrganizationId?: string | null | undefined
): string | null {
  if (userRole === 'administrator') {
    return requestedOrganizationId ? String(requestedOrganizationId) : null;
  }
  return userOrganizationId || userId;
}

export function isPrescriptionStatus(value: unknown): value is HmsPrescriptionStatus {
  return typeof value === 'string' && (PRESCRIPTION_STATUSES as readonly string[]).includes(value);
}

function resolvePagination(
  page?: number | undefined,
  limit?: number | undefined
): { page: number; limit: number; from: number; to: number } {
  const requestedLimit = Math.trunc(limit ?? DEFAULT_PAGE_SIZE) || DEFAULT_PAGE_SIZE;
  const safeLimit = Math.min(Math.max(requestedLimit, 1), MAX_PAGE_SIZE);
  const safePage = Math.max(Math.trunc(page ?? 1) || 1, 1);
  const from = (safePage - 1) * safeLimit;
  return { page: safePage, limit: safeLimit, from, to: from + safeLimit - 1 };
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) {
    throw new HospitalPrescriptionServiceError(`Invalid date: ${date}`, 400);
  }
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function detectAllergyMatches(
  allergiesText: string | null | undefined,
  items: Array<{ drug_name?: string | null }>
): string[] {
  if (!allergiesText || !allergiesText.trim()) return [];
  const tokens = allergiesText
    .toLowerCase()
    .split(/[,;/\n]+/)
    .map((t) => t.replace(/\b(allergy|allergic|to|intolerance|reaction)\b/g, '').trim())
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return [];
  const hits: string[] = [];
  for (const item of items) {
    const drug = (item.drug_name || '').toLowerCase();
    if (!drug) continue;
    for (const tok of tokens) {
      if (drug.includes(tok) || tok.includes(drug.split(/\s+/)[0] || '___')) {
        if (item.drug_name && !hits.includes(item.drug_name)) hits.push(item.drug_name);
        break;
      }
    }
  }
  return hits;
}

/** Prescriptions read for suggestions; also the most rows PostgREST returns at once. */
const TERM_SOURCE_ROWS = 1000;
const MAX_TERMS = 300;
const MAX_TERM_LENGTH = 60;

export interface UsedTerm {
  name: string;
  uses: number;
}

export interface UsedTerms {
  diagnosis: UsedTerm[];
  condition: UsedTerm[];
  symptoms: UsedTerm[];
}

/** Counts the entries, ignoring case. The newest spelling is the one offered. */
function countTerms(entries: string[]): UsedTerm[] {
  const counts = new Map<string, UsedTerm>();
  for (const entry of entries) {
    const name = entry.replace(/\s+/g, ' ').trim();
    if (name.length < 3 || name.length > MAX_TERM_LENGTH) continue;
    // A run of digits is a phone or record number, not a clinical term.
    if (/\d{5,}/.test(name)) continue;
    const key = name.toLowerCase();
    const term = counts.get(key);
    if (term) term.uses += 1;
    else counts.set(key, { name, uses: 1 });
  }
  return [...counts.values()].sort((a, b) => b.uses - a.uses).slice(0, MAX_TERMS);
}

const splitEntries = (text: string) => text.split(/[,;\n]+/);

/** "cough × 3 days" is the symptom "cough"; how long is particular to one patient. */
const withoutDuration = (text: string) =>
  text.replace(/\s*(?:[×*-]|\s(?:x|for|since))?\s*\d+\s*(?:days?|weeks?|months?|years?|hours?|hrs?|d|w)\b.*$/i, '');

function mapPrescription(row: PrescriptionRow): HmsPrescriptionWithItems {
  const { items, patient, doctor, ...header } = row;
  const sortedItems = [...(items || [])].sort((a, b) => a.line_no - b.line_no);
  const allergyAlerts = detectAllergyMatches(patient?.allergies, sortedItems);
  return {
    ...header,
    items: sortedItems,
    patient_name: patient?.full_name ?? null,
    patient_uhid: patient?.uhid ?? null,
    patient_mobile: patient?.mobile ?? null,
    patient_allergies: patient?.allergies ?? null,
    patient_chronic_conditions: patient?.chronic_conditions ?? null,
    patient_current_medications: patient?.current_medications ?? null,
    doctor_name: doctor?.user?.name ?? null,
    doctor_registration_no: doctor?.registration_no ?? null,
    doctor_specialization: doctor?.specialization ?? null,
    allergy_alerts: allergyAlerts,
  } as HmsPrescriptionWithItems;
}

function buildItemRows(
  items: PrescriptionItemInput[],
  prescriptionId: string,
  organizationId: string,
  requireComplete = false
): Record<string, unknown>[] {
  return items.map((item, index) => {
    const drugName = typeof item?.drug_name === 'string' ? item.drug_name.trim() : '';
    if (!drugName) {
      throw new HospitalPrescriptionServiceError(`Item ${index + 1}: medicine name is required`, 400);
    }

    const dosage = typeof item?.dosage === 'string' ? item.dosage.trim() : '';
    const frequency = typeof item?.frequency === 'string' ? item.frequency.trim() : '';
    const durationDays =
      item?.duration_days !== null && item?.duration_days !== undefined
        ? Number(item.duration_days)
        : NaN;

    if (requireComplete) {
      if (!dosage) {
        throw new HospitalPrescriptionServiceError(`Item ${index + 1} (${drugName}): dosage is required`, 400);
      }
      if (!frequency) {
        throw new HospitalPrescriptionServiceError(`Item ${index + 1} (${drugName}): frequency is required`, 400);
      }
      if (!Number.isFinite(durationDays) || durationDays <= 0) {
        throw new HospitalPrescriptionServiceError(`Item ${index + 1} (${drugName}): duration (days) must be greater than 0`, 400);
      }
    }

    return {
      organization_id: organizationId,
      prescription_id: prescriptionId,
      // Renumbered from 1 on every write; UNIQUE (prescription_id, line_no).
      line_no: index + 1,
      inventory_item_id: item.inventory_item_id ?? null,
      drug_name: drugName,
      strength: item.strength ?? null,
      form: item.form ?? null,
      dosage: dosage || null,
      frequency: frequency || null,
      route: item.route ?? null,
      duration_days: Number.isFinite(durationDays) && durationDays > 0 ? Math.floor(durationDays) : null,
      quantity: item.quantity ?? null,
      instructions: item.instructions ?? null,
      is_dispensed: item.is_dispensed ?? false,
    };
  });
}

export class HospitalPrescriptionService {
  /**
   * `RX` + YYYYMMDD + a 4-digit per-day sequence, unique per organization.
   *
   * The sequence is derived from today's row count. Two concurrent writers can
   * compute the same number, so the caller does NOT pre-check with a SELECT
   * (which races): it leans on UNIQUE (organization_id, prescription_no) and
   * retries on Postgres error 23505. `attempt` nudges the sequence forward so a
   * retry does not simply recompute the number that just collided.
   */
  private static async nextPrescriptionNo(
    organizationId: string,
    attempt: number
  ): Promise<string> {
    const today = todayIso();

    const { count, error } = await supabase
      .from('hms_prescriptions')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', `${today}T00:00:00.000Z`)
      .lt('created_at', `${addDays(today, 1)}T00:00:00.000Z`);

    if (error) {
      throw new HospitalPrescriptionServiceError(
        `Failed to generate prescription number: ${error.message}`,
        500
      );
    }

    const sequence = (count || 0) + 1 + attempt;
    return `RX${today.replace(/-/g, '')}${String(sequence).padStart(4, '0')}`;
  }

  /**
   * Paginated list. Items and names come back in the same round trip.
   * Ordered on (organization_id, created_at DESC) -- idx_hms_prescriptions_org_created.
   */
  static async listPrescriptions(
    filters: PrescriptionListFilters,
    organizationId: string | null
  ): Promise<HmsPaginatedResult<HmsPrescriptionWithItems>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);

    let query = supabase
      .from('hms_prescriptions')
      .select(PRESCRIPTION_SELECT, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (filters.patientId) query = query.eq('patient_id', filters.patientId);
    if (filters.doctorId) query = query.eq('doctor_id', filters.doctorId);
    if (filters.status) query = query.eq('status', filters.status);
    if (filters.from) query = query.gte('prescribed_on', filters.from);
    if (filters.to) query = query.lte('prescribed_on', filters.to);
    if (filters.search) {
      const cleaned = filters.search.replace(/[%_,()\\*]/g, ' ').trim();
      if (cleaned) {
        const clauses = ['prescription_no', 'diagnosis', 'condition_name'].map(
          (column) => `${column}.ilike.%${cleaned}%`
        );

        // The patient's name lives in another table, so it resolves to ids first.
        let patientQuery = supabase
          .from('hms_patients')
          .select('id')
          .or(`full_name.ilike.%${cleaned}%,uhid.ilike.%${cleaned}%,mobile.ilike.%${cleaned}%`)
          .order('created_at', { ascending: false })
          .limit(MAX_PATIENT_MATCHES);
        if (organizationId) patientQuery = patientQuery.eq('organization_id', organizationId);

        const { data: patients, error: patientError } = await patientQuery;
        if (patientError) {
          throw new HospitalPrescriptionServiceError(
            `Failed to search patients: ${patientError.message}`,
            500
          );
        }
        if (patients?.length) {
          clauses.push(`patient_id.in.(${patients.map((patient) => patient.id).join(',')})`);
        }

        query = query.or(clauses.join(','));
      }
    }

    const { data, error, count } = await query;
    if (error) {
      throw new HospitalPrescriptionServiceError(
        `Failed to list prescriptions: ${error.message}`,
        500
      );
    }

    const rows = (data as unknown as PrescriptionRow[]) || [];
    const total = count || 0;

    return {
      data: rows.map(mapPrescription),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Prescriptions whose follow-up has come due (follow_up_date <= today).
   * Dispensing the medicines does not end the follow-up, so 'completed' counts
   * too; a partly dispensed prescription is still 'active'.
   */
  static async listFollowUps(
    filters: PrescriptionListFilters,
    organizationId: string | null
  ): Promise<HmsPaginatedResult<HmsPrescriptionWithItems>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);
    const dueOn = filters.to || todayIso();

    let query = supabase
      .from('hms_prescriptions')
      .select(PRESCRIPTION_SELECT, { count: 'exact' })
      .in('status', ['active', 'completed'])
      .not('follow_up_date', 'is', null)
      .lte('follow_up_date', dueOn)
      .order('follow_up_date', { ascending: true })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (filters.from) query = query.gte('follow_up_date', filters.from);
    if (filters.patientId) query = query.eq('patient_id', filters.patientId);
    if (filters.doctorId) query = query.eq('doctor_id', filters.doctorId);

    const { data, error, count } = await query;
    if (error) {
      throw new HospitalPrescriptionServiceError(
        `Failed to list follow-ups: ${error.message}`,
        500
      );
    }

    const rows = (data as unknown as PrescriptionRow[]) || [];
    const total = count || 0;

    return {
      data: rows.map(mapPrescription),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * What this hospital writes as diagnosis, condition and symptoms, most used
   * first. Read from its latest prescriptions, so there is no list to maintain.
   */
  static async listUsedTerms(organizationId: string | null): Promise<UsedTerms> {
    // Free text belongs to one hospital: never mix it across all of them.
    if (!organizationId) return { diagnosis: [], condition: [], symptoms: [] };

    const { data, error } = await supabase
      .from('hms_prescriptions')
      .select('diagnosis, condition_name, symptoms')
      .eq('organization_id', organizationId)
      .in('status', ['active', 'completed'])
      .order('created_at', { ascending: false })
      .limit(TERM_SOURCE_ROWS);
    if (error) {
      throw new HospitalPrescriptionServiceError(
        `Failed to load suggestions: ${error.message}`,
        500
      );
    }

    const rows = data || [];
    return {
      diagnosis: countTerms(rows.map((row) => row.diagnosis ?? '')),
      condition: countTerms(rows.flatMap((row) => splitEntries(row.condition_name ?? ''))),
      symptoms: countTerms(
        rows.flatMap((row) => splitEntries(row.symptoms ?? '').map(withoutDuration))
      ),
    };
  }

  /** One prescription with its items, patient name and doctor name. */
  static async getPrescriptionById(
    id: string,
    organizationId: string | null
  ): Promise<HmsPrescriptionWithItems | null> {
    let query = supabase.from('hms_prescriptions').select(PRESCRIPTION_SELECT).eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new HospitalPrescriptionServiceError(
        `Failed to load prescription: ${error.message}`,
        500
      );
    }
    if (!data) return null;

    // Attach dispensed quantities from hms_stock_movements so UI can display
    // exact "Partially Dispensed (5 / 20)" progress without any new DB column.
    const mapped = mapPrescription(data as unknown as PrescriptionRow);
    const [{ data: mvRows }, labOrders] = await Promise.all([
      supabase
        .from('hms_stock_movements')
        .select('item_id, quantity')
        .eq('organization_id', mapped.organization_id)
        .eq('reference_id', mapped.id)
        .in('movement_type', ['dispense', 'return']),
      this.listLabOrders(mapped.id, mapped.organization_id),
    ]);

    const dispensedByItemId = new Map<string, number>();
    for (const mv of mvRows ?? []) {
      const key = String(mv.item_id);
      dispensedByItemId.set(key, (dispensedByItemId.get(key) ?? 0) - Number(mv.quantity || 0));
    }

    let anyDispensed = false;
    let allDispensed = mapped.items.length > 0;
    const enrichedItems = mapped.items.map((item) => {
      const dispensedQty = item.inventory_item_id ? dispensedByItemId.get(item.inventory_item_id) ?? 0 : 0;
      const effectiveDispensed = item.is_dispensed && dispensedQty === 0 && item.quantity ? Number(item.quantity) : dispensedQty;
      if (effectiveDispensed > 0 || item.is_dispensed) anyDispensed = true;
      const targetQty = item.quantity ? Number(item.quantity) : 0;
      const fullyDone = item.is_dispensed || (targetQty > 0 && effectiveDispensed >= targetQty);
      if (!fullyDone) allDispensed = false;
      return {
        ...item,
        dispensed_quantity: Math.round(effectiveDispensed * 100) / 100,
        remaining_quantity: targetQty > 0 ? Math.max(0, Math.round((targetQty - effectiveDispensed) * 100) / 100) : 0,
      };
    });

    return {
      ...mapped,
      items: enrichedItems,
      lab_orders: labOrders,
      is_partially_dispensed: anyDispensed && !allDispensed,
    } as HmsPrescriptionWithItems;
  }

  /** Lab orders raised from a prescription. */
  static async listLabOrders(id: string, organizationId: string): Promise<HmsPrescriptionLabOrder[]> {
    const { data } = await supabase
      .from('hms_lab_orders')
      .select('id, order_no, status, items:hms_lab_order_items(line_no, test_name, package_name)')
      .eq('organization_id', organizationId)
      .eq('prescription_id', id)
      .neq('status', 'cancelled')
      .order('ordered_at', { ascending: true });
    // Nothing comes back until the database has old migration 104, and the
    // prescription must still open.
    return (data ?? []).map(({ items, ...order }) => {
      const lines = [...items].sort((a, b) => a.line_no - b.line_no);
      return { ...order, tests: [...new Set(lines.map((line) => line.package_name ?? line.test_name))] };
    });
  }

  /** Insert the header, then every item in ONE batched insert. */
  static async createPrescription(
    input: CreatePrescriptionInput,
    organizationId: string,
    userId: string
  ): Promise<HmsPrescriptionWithItems | null> {
    const patientId = typeof input.patient_id === 'string' ? input.patient_id.trim() : '';
    if (!patientId) {
      throw new HospitalPrescriptionServiceError('patient_id is required', 400);
    }
    const labTestIds = input.lab_test_ids ?? [];
    const pendingItems = input.items ?? [];
    if (pendingItems.length === 0 && labTestIds.length === 0) {
      throw new HospitalPrescriptionServiceError(EMPTY_PRESCRIPTION, 400);
    }
    if (input.status !== undefined && !isPrescriptionStatus(input.status)) {
      throw new HospitalPrescriptionServiceError(
        `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
        400
      );
    }

    const prescribedOn = input.prescribed_on || todayIso();
    const followUpDays = input.follow_up_days ?? null;
    let followUpDate = input.follow_up_date ?? null;
    // follow_up_date is derived when only follow_up_days was supplied.
    if (!followUpDate && followUpDays && followUpDays > 0) {
      followUpDate = addDays(prescribedOn, followUpDays);
    }

    let header: HmsPrescription | null = null;

    for (let attempt = 0; attempt < NUMBER_ATTEMPTS; attempt += 1) {
      const prescriptionNo = await this.nextPrescriptionNo(organizationId, attempt);

      const { data, error } = await supabase
        .from('hms_prescriptions')
        .insert({
          organization_id: organizationId,
          prescription_no: prescriptionNo,
          patient_id: patientId,
          doctor_id: input.doctor_id ?? null,
          appointment_id: input.appointment_id ?? null,
          prescribed_on: prescribedOn,
          diagnosis: input.diagnosis ?? null,
          condition_name: input.condition_name ?? null,
          symptoms: input.symptoms ?? null,
          advice: input.advice ?? null,
          instructions: input.instructions ?? null,
          follow_up_days: followUpDays,
          follow_up_date: followUpDate,
          status: input.status || 'active',
          ...(labTestIds.length > 0 && { lab_test_ids: labTestIds }),
          created_by: userId,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (!error && data) {
        header = data as HmsPrescription;
        break;
      }

      // 23505 = unique violation on (organization_id, prescription_no): another
      // writer took that number. Recompute and retry rather than pre-check.
      if (error && error.code === '23505' && attempt < NUMBER_ATTEMPTS - 1) continue;
      if (error && labTestIds.length > 0) throw toServiceError(error, LAB_MIGRATION);

      throw new HospitalPrescriptionServiceError(
        `Failed to create prescription: ${error?.message || 'unknown error'}`,
        500
      );
    }

    if (!header) {
      throw new HospitalPrescriptionServiceError(
        'Failed to create prescription: could not allocate a prescription number',
        409
      );
    }

    const created = header;
    const isActiveWrite = (input.status || 'active') !== 'draft';
    // Items can only be built once the header id exists, so a malformed line is
    // caught here and the header taken away again.
    let itemRows: Record<string, unknown>[];
    try {
      itemRows = buildItemRows(pendingItems, created.id, organizationId, isActiveWrite);
    } catch (validationError) {
      await supabase
        .from('hms_prescriptions')
        .delete()
        .eq('id', created.id)
        .eq('organization_id', organizationId);
      throw validationError;
    }

    const { error: itemsError } =
      itemRows.length > 0 ? await supabase.from('hms_prescription_items').insert(itemRows) : { error: null };

    if (itemsError) {
      // No transactions in the Supabase JS client, so compensate: delete the
      // header just created rather than leave a prescription with no items.
      await supabase
        .from('hms_prescriptions')
        .delete()
        .eq('id', created.id)
        .eq('organization_id', organizationId);
      throw new HospitalPrescriptionServiceError(
        `Failed to create prescription items: ${itemsError.message}`,
        500
      );
    }

    return this.getPrescriptionById(created.id, organizationId);
  }

  /**
   * Update the header and REPLACE the items: existing lines are deleted and the
   * new set is inserted with line_no renumbered from 1.
   */
  static async updatePrescription(
    id: string,
    input: UpdatePrescriptionInput,
    organizationId: string | null
  ): Promise<HmsPrescriptionWithItems | null> {
    const existing = await this.getPrescriptionById(id, organizationId);
    if (!existing) return null;

    if (input.status !== undefined && !isPrescriptionStatus(input.status)) {
      throw new HospitalPrescriptionServiceError(
        `status must be one of: ${PRESCRIPTION_STATUSES.join(', ')}`,
        400
      );
    }

    const ownerOrganizationId = existing.organization_id;
    const prescribedOn = input.prescribed_on || existing.prescribed_on;

    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (input.patient_id !== undefined) patch.patient_id = input.patient_id;
    if (input.doctor_id !== undefined) patch.doctor_id = input.doctor_id;
    if (input.appointment_id !== undefined) patch.appointment_id = input.appointment_id;
    if (input.prescribed_on !== undefined) patch.prescribed_on = prescribedOn;
    if (input.diagnosis !== undefined) patch.diagnosis = input.diagnosis;
    if (input.condition_name !== undefined) patch.condition_name = input.condition_name;
    if (input.symptoms !== undefined) patch.symptoms = input.symptoms;
    if (input.advice !== undefined) patch.advice = input.advice;
    if (input.instructions !== undefined) patch.instructions = input.instructions;
    if (input.follow_up_days !== undefined) patch.follow_up_days = input.follow_up_days;
    if (input.status !== undefined) patch.status = input.status;
    if (input.lab_test_ids?.length || (input.lab_test_ids && existing.lab_test_ids?.length)) {
      patch.lab_test_ids = input.lab_test_ids;
    }

    // Same derivation as create: follow_up_date wins when sent, otherwise it is
    // computed from follow_up_days.
    if (input.follow_up_date) {
      patch.follow_up_date = input.follow_up_date;
    } else if (input.follow_up_days) {
      patch.follow_up_date = addDays(prescribedOn, input.follow_up_days);
    } else if (input.follow_up_date === null) {
      patch.follow_up_date = null;
    }

    // Items are validated before the header is touched.
    const effectiveStatus = input.status ?? existing.status;
    const itemRows = Array.isArray(input.items)
      ? buildItemRows(input.items, id, ownerOrganizationId, effectiveStatus !== 'draft')
      : null;

    const hasTests = Boolean((input.lab_test_ids ?? existing.lab_test_ids)?.length || existing.lab_orders?.length);
    if (itemRows !== null && itemRows.length === 0 && !hasTests) {
      throw new HospitalPrescriptionServiceError(EMPTY_PRESCRIPTION, 400);
    }

    let headerQuery = supabase.from('hms_prescriptions').update(patch).eq('id', id);
    if (organizationId) headerQuery = headerQuery.eq('organization_id', organizationId);

    const { error: headerError } = await headerQuery;
    if (headerError) {
      if (patch.lab_test_ids) throw toServiceError(headerError, LAB_MIGRATION);
      throw new HospitalPrescriptionServiceError(
        `Failed to update prescription: ${headerError.message}`,
        500
      );
    }

    if (itemRows !== null) {
      const previousItems = existing.items;

      const { error: deleteError } = await supabase
        .from('hms_prescription_items')
        .delete()
        .eq('prescription_id', id)
        .eq('organization_id', ownerOrganizationId);

      if (deleteError) {
        throw new HospitalPrescriptionServiceError(
          `Failed to replace prescription items: ${deleteError.message}`,
          500
        );
      }

      const { error: insertError } =
        itemRows.length > 0 ? await supabase.from('hms_prescription_items').insert(itemRows) : { error: null };

      if (insertError) {
        // Compensating restore, for the same reason as createPrescription: the
        // header must never be left without its items.
        if (previousItems.length > 0) {
          await supabase.from('hms_prescription_items').insert(previousItems);
        }
        throw new HospitalPrescriptionServiceError(
          `Failed to replace prescription items: ${insertError.message}`,
          500
        );
      }
    }

    return this.getPrescriptionById(id, organizationId);
  }

  /** Change status: draft / active / completed / cancelled. */
  static async updatePrescriptionStatus(
    id: string,
    status: HmsPrescriptionStatus,
    organizationId: string | null
  ): Promise<HmsPrescription | null> {
    let query = supabase
      .from('hms_prescriptions')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select().maybeSingle();
    if (error) {
      throw new HospitalPrescriptionServiceError(
        `Failed to update prescription status: ${error.message}`,
        500
      );
    }
    if (!data) return null;

    return data as HmsPrescription;
  }
}
