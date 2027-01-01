/**
 * Hospital Management (HMS) — IPD (in-patient department) data access.
 *
 * Tenant scoping
 *   Every query filters `organization_id`. `organizationId === null` means
 *   "administrator, all organizations" and is the ONLY case the filter is
 *   skipped. The controller resolves this; the service never reads an
 *   organization id out of a request body.
 *
 * Occupancy is derived, never stored
 *   A bed is occupied when an `hms_admissions` row with `status = 'admitted'`
 *   points at it. Nothing writes an "occupied" flag onto the bed, so the two
 *   cannot drift. `hms_beds.status` is the bed's own serviceability
 *   (available / reserved / maintenance / blocked), which is a different fact.
 *
 * Double allocation
 *   Two partial unique indexes do the real work:
 *     idx_hms_admissions_one_active_per_bed      -- one patient per bed
 *     idx_hms_admissions_one_active_per_patient  -- one open stay per patient
 *   The service still checks first so the usual path returns a readable
 *   message, but the check is advisory: two simultaneous admissions to the
 *   same bed both pass it, and the loser is rejected by the index. That 23505
 *   is translated below into the same 409 the check would have produced, so
 *   the race and the ordinary case are indistinguishable to the caller.
 *   Postgres is the authority here because PostgREST has no transactions.
 *
 * Query shape
 *   * List endpoints are paginated and ask for `{ count: 'exact' }`.
 *   * Occupancy never fans out per row: a ward page costs four queries and a
 *     bed page two, whatever the page size.
 *   * Ordering is restricted to indexed columns.
 */
import {
  DEFAULT_PAGE_SIZE,
  paginate,
  resolvePage,
  sanitizeSearchTerm,
  ServiceError,
} from '../utils/serviceHelpers.js';
import { supabase } from '../config/database.js';
import { amount, fail, instant } from '../utils/inputChecks.js';
import { indiaClock } from '../utils/shiftDay.js';
import { firstEmbedded } from './hospitalAppointmentService.js';
import type { HmsPaginatedResult } from '../types/hospital.js';
import type {
  HmsAdmission,
  HmsAdmissionDetail,
  HmsAdmissionListQuery,
  HmsAdmissionWithTransfers,
  HmsAdmitInput,
  HmsBed,
  HmsBedInput,
  HmsBedListQuery,
  HmsBedStatus,
  HmsBedTransferDetail,
  HmsBedWithOccupancy,
  HmsDischargeInput,
  HmsIpdSummary,
  HmsTransferInput,
  HmsWard,
  HmsWardInput,
  HmsWardListQuery,
  HmsWardType,
  HmsWardWithOccupancy,
} from '../types/hospitalIpd.js';

export class HospitalIpdError extends ServiceError {
  constructor(message: string, status = 400) {
    super(message, status);
    this.name = 'HospitalIpdError';
  }
}

/** Postgres unique-violation. PostgREST passes the SQLSTATE through as `code`. */
const UNIQUE_VIOLATION = '23505';

/**
 * Deliberately NOT a type predicate. Declaring `error is { code: string }`
 * made TypeScript narrow the NEGATIVE branch of every call site to `never`,
 * because Supabase's PostgrestError already satisfies that shape -- so the
 * ordinary `throw new HospitalIpdError(error.message)` after the check
 * stopped compiling. A plain boolean leaves the error type alone.
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === UNIQUE_VIOLATION
  );
}

/**
 * Turn the index that fired into the message the user needs.
 *
 * Without this a lost admission race surfaces as a raw
 * "duplicate key value violates unique constraint" 500.
 */
function translateAdmissionConflict(error: unknown): never {
  if (isUniqueViolation(error)) {
    const detail = String((error as { message?: string }).message ?? '');
    if (detail.includes('one_active_per_bed')) {
      throw new HospitalIpdError('That bed was just taken by another admission', 409);
    }
    if (detail.includes('one_active_per_patient')) {
      throw new HospitalIpdError('This patient already has an open admission', 409);
    }
    if (detail.includes('admissions_org_no')) {
      throw new HospitalIpdError('That admission number is already in use', 409);
    }
  }
  throw error;
}

/** The bed board shows a whole hospital at once, so beds page larger than other lists. */
const MAX_BEDS_PER_PAGE = 500;
/** Above this many ids an `in.(...)` filter risks exceeding the URL limit. */
const MAX_IDS_IN_FILTER = 100;
/** PostgREST's default row cap for one response. */
const MAX_ROWS = 1000;

function applyScope<T extends { eq: (column: string, value: string) => T }>(
  query: T,
  organizationId: string | null
): T {
  return organizationId ? query.eq('organization_id', organizationId) : query;
}

/** Whole days between two instants, floored, never negative. */
function daysBetween(fromIso: string, toIso: string): number {
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  return Math.max(0, Math.floor((to - from) / 86_400_000));
}

function requireOrganization(organizationId: string | null): string {
  if (!organizationId) {
    throw new HospitalIpdError(
      'An organization must be selected before creating IPD records',
      400
    );
  }
  return organizationId;
}

// ---------------------------------------------------------------------------
// row shapes as PostgREST returns them
// ---------------------------------------------------------------------------

interface EmbeddedWard {
  id: string;
  name: string;
  ward_type: HmsWardType;
}
interface EmbeddedPatient {
  id: string;
  full_name: string;
  uhid: string;
  mobile: string | null;
}
interface EmbeddedBed {
  id: string;
  bed_number: string;
  ward: EmbeddedWard | EmbeddedWard[] | null;
}

interface AdmissionRow extends HmsAdmission {
  patient?: EmbeddedPatient | EmbeddedPatient[] | null;
  bed?: EmbeddedBed | EmbeddedBed[] | null;
  doctor?:
    | { id: string; user?: { id: string; name: string } | { id: string; name: string }[] | null }
    | { id: string; user?: { id: string; name: string } | { id: string; name: string }[] | null }[]
    | null;
  department?: { id: string; name: string } | { id: string; name: string }[] | null;
}

const ADMISSION_DETAIL_SELECT = `
  *,
  patient:hms_patients!hms_admissions_patient_id_fkey(id,full_name,uhid,mobile),
  bed:hms_beds!hms_admissions_bed_id_fkey(
    id,bed_number,
    ward:hms_wards!hms_beds_ward_id_fkey(id,name,ward_type)
  ),
  doctor:hms_doctors!hms_admissions_admitting_doctor_id_fkey(
    id,
    user:users!hms_doctors_user_id_fkey(id,name)
  ),
  department:hms_departments!hms_admissions_department_id_fkey(id,name)
`;

/** Flatten the embeds onto the flat `HmsAdmissionDetail` contract. */
function toAdmissionDetail(row: AdmissionRow): HmsAdmissionDetail {
  const patient = firstEmbedded(row.patient);
  const bed = firstEmbedded(row.bed);
  const ward = bed ? firstEmbedded(bed.ward) : null;
  const doctor = firstEmbedded(row.doctor);
  const doctorUser = doctor ? firstEmbedded(doctor.user) : null;
  const department = firstEmbedded(row.department);

  const {
    patient: _p,
    bed: _b,
    doctor: _d,
    department: _dep,
    ...admission
  } = row;

  return {
    ...admission,
    patient_name: patient?.full_name ?? null,
    patient_uhid: patient?.uhid ?? null,
    patient_mobile: patient?.mobile ?? null,
    bed_number: bed?.bed_number ?? null,
    ward_id: ward?.id ?? null,
    ward_name: ward?.name ?? null,
    doctor_name: doctorUser?.name ?? null,
    department_name: department?.name ?? null,
    length_of_stay_days: daysBetween(
      admission.admitted_at,
      admission.discharged_at ?? new Date().toISOString()
    ),
  };
}

export class HospitalIpdService {
  // =========================================================================
  // Wards
  // =========================================================================

  /**
   * Wards with live occupancy.
   *
   * Four queries, whatever the page size: the wards, their beds, the open
   * admissions sitting in those beds, and the count. Computing occupancy per
   * ward row would be a query per ward.
   */
  static async listWards(
    organizationId: string | null,
    input: HmsWardListQuery = {}
  ): Promise<HmsPaginatedResult<HmsWardWithOccupancy>> {
    const { page, limit, from, to } = resolvePage(input);

    let query = supabase
      .from('hms_wards')
      .select('*, department:hms_departments!hms_wards_department_id_fkey(id,name)', {
        count: 'exact',
      });
    query = applyScope(query, organizationId);

    if (input.search) {
      const term = sanitizeSearchTerm(input.search);
      if (term) query = query.or(`name.ilike.%${term}%,code.ilike.%${term}%`);
    }
    if (input.wardType) query = query.eq('ward_type', input.wardType);
    if (input.departmentId) query = query.eq('department_id', input.departmentId);
    if (typeof input.isActive === 'boolean') query = query.eq('is_active', input.isActive);

    const { data, error, count } = await query.order('name', { ascending: true }).range(from, to);
    if (error) throw new HospitalIpdError(error.message, 500);

    const rows = (data ?? []) as Array<
      HmsWard & { department?: { id: string; name: string } | { id: string; name: string }[] | null }
    >;
    const wardIds = rows.map((ward) => ward.id);

    const occupancy = await HospitalIpdService.occupancyByWard(organizationId, wardIds);

    const result: HmsWardWithOccupancy[] = rows.map((row) => {
      const { department, ...ward } = row;
      const stats = occupancy.get(ward.id) ?? {
        total: 0,
        occupied: 0,
        unavailable: 0,
      };
      const available = Math.max(0, stats.total - stats.occupied - stats.unavailable);
      return {
        ...ward,
        department_name: firstEmbedded(department)?.name ?? null,
        total_beds: stats.total,
        occupied_beds: stats.occupied,
        available_beds: available,
        unavailable_beds: stats.unavailable,
        occupancy_rate:
          stats.total > 0 ? Math.round((stats.occupied / stats.total) * 1000) / 10 : 0,
      };
    });

    return paginate(result, count ?? result.length, { page, limit });
  }

  /**
   * Bed totals per ward for the given wards, in two queries.
   *
   * Returns an empty map for an empty ward list rather than querying for
   * `in.()`, which PostgREST rejects.
   */
  private static async occupancyByWard(
    organizationId: string | null,
    wardIds: string[]
  ): Promise<Map<string, { total: number; occupied: number; unavailable: number }>> {
    const stats = new Map<string, { total: number; occupied: number; unavailable: number }>();
    if (wardIds.length === 0) return stats;

    let bedQuery = supabase
      .from('hms_beds')
      .select('id, ward_id, status')
      .in('ward_id', wardIds)
      .eq('is_active', true);
    bedQuery = applyScope(bedQuery, organizationId);

    const { data: bedData, error: bedError } = await bedQuery;
    if (bedError) throw new HospitalIpdError(bedError.message, 500);

    const beds = (bedData ?? []) as Array<{ id: string; ward_id: string; status: HmsBedStatus }>;
    const bedToWard = new Map<string, string>();

    for (const bed of beds) {
      bedToWard.set(bed.id, bed.ward_id);
      const entry = stats.get(bed.ward_id) ?? { total: 0, occupied: 0, unavailable: 0 };
      entry.total += 1;
      if (bed.status === 'maintenance' || bed.status === 'blocked') entry.unavailable += 1;
      stats.set(bed.ward_id, entry);
    }

    if (beds.length === 0) return stats;

    const occupants = await HospitalIpdService.occupantsByBed(
      organizationId,
      beds.map((bed) => bed.id)
    );
    for (const bedId of occupants.keys()) {
      const wardId = bedToWard.get(bedId);
      const entry = wardId ? stats.get(wardId) : undefined;
      if (entry) entry.occupied += 1;
    }

    return stats;
  }

  static async getWard(organizationId: string | null, id: string): Promise<HmsWardWithOccupancy> {
    let query = supabase.from('hms_wards').select('*').eq('id', id);
    query = applyScope(query, organizationId);
    const { data, error } = await query.maybeSingle();
    if (error) throw new HospitalIpdError(error.message, 500);
    if (!data) throw new HospitalIpdError('Ward not found', 404);

    const ward = data as HmsWard;
    const stats = (await HospitalIpdService.occupancyByWard(organizationId, [ward.id])).get(
      ward.id
    ) ?? { total: 0, occupied: 0, unavailable: 0 };

    return {
      ...ward,
      total_beds: stats.total,
      occupied_beds: stats.occupied,
      available_beds: Math.max(0, stats.total - stats.occupied - stats.unavailable),
      unavailable_beds: stats.unavailable,
      occupancy_rate: stats.total > 0 ? Math.round((stats.occupied / stats.total) * 1000) / 10 : 0,
    };
  }

  static async createWard(organizationId: string | null, input: HmsWardInput): Promise<HmsWard> {
    const orgId = requireOrganization(organizationId);
    const name = input.name?.trim();
    if (!name) throw new HospitalIpdError('Ward name is required');
    await HospitalIpdService.assertInOrg('hms_departments', orgId, input.department_id, 'Department');

    const { data, error } = await supabase
      .from('hms_wards')
      .insert({
        organization_id: orgId,
        name,
        code: input.code?.trim() || null,
        ward_type: input.ward_type ?? 'general',
        floor: input.floor?.trim() || null,
        department_id: input.department_id || null,
        nurse_station_phone: input.nurse_station_phone?.trim() || null,
        notes: input.notes?.trim() || null,
        is_active: input.is_active ?? true,
      })
      .select()
      .single();

    if (error) {
      if (isUniqueViolation(error)) {
        throw new HospitalIpdError('A ward with that name or code already exists', 409);
      }
      throw new HospitalIpdError(error.message, 500);
    }
    return data as HmsWard;
  }

  static async updateWard(
    organizationId: string | null,
    id: string,
    input: Partial<HmsWardInput>
  ): Promise<HmsWard> {
    const patch: Record<string, unknown> = {};
    if (input.name !== undefined) {
      const name = input.name?.trim();
      if (!name) throw new HospitalIpdError('Ward name cannot be empty');
      patch['name'] = name;
    }
    if (input.code !== undefined) patch['code'] = input.code?.trim() || null;
    if (input.ward_type !== undefined) patch['ward_type'] = input.ward_type;
    if (input.floor !== undefined) patch['floor'] = input.floor?.trim() || null;
    if (input.department_id !== undefined) patch['department_id'] = input.department_id || null;
    if (input.nurse_station_phone !== undefined) {
      patch['nurse_station_phone'] = input.nurse_station_phone?.trim() || null;
    }
    if (input.notes !== undefined) patch['notes'] = input.notes?.trim() || null;
    if (input.is_active !== undefined) patch['is_active'] = input.is_active;

    if (Object.keys(patch).length === 0) {
      throw new HospitalIpdError('Nothing to update');
    }
    await HospitalIpdService.assertInOrg('hms_departments', organizationId, input.department_id, 'Department');

    let query = supabase.from('hms_wards').update(patch).eq('id', id);
    query = applyScope(query, organizationId);

    const { data, error } = await query.select().maybeSingle();
    if (error) {
      if (isUniqueViolation(error)) {
        throw new HospitalIpdError('A ward with that name or code already exists', 409);
      }
      throw new HospitalIpdError(error.message, 500);
    }
    if (!data) throw new HospitalIpdError('Ward not found', 404);
    return data as HmsWard;
  }

  /**
   * Soft delete. Refused while anyone is still in the ward — deactivating it
   * would hide beds that currently hold patients.
   */
  static async deactivateWard(organizationId: string | null, id: string): Promise<HmsWard> {
    const stats = (await HospitalIpdService.occupancyByWard(organizationId, [id])).get(id);
    if (stats && stats.occupied > 0) {
      throw new HospitalIpdError(
        `This ward still has ${stats.occupied} occupied bed${stats.occupied === 1 ? '' : 's'}. Discharge or transfer those patients first.`,
        409
      );
    }
    return HospitalIpdService.updateWard(organizationId, id, { is_active: false });
  }

  // =========================================================================
  // Beds
  // =========================================================================

  /** Beds with their current occupant, in two queries plus the count. */
  static async listBeds(
    organizationId: string | null,
    input: HmsBedListQuery = {}
  ): Promise<HmsPaginatedResult<HmsBedWithOccupancy>> {
    const { page } = resolvePage({ page: input.page });
    const limit = Math.min(
      Math.max(1, Math.floor(Number(input.limit) || DEFAULT_PAGE_SIZE)),
      MAX_BEDS_PER_PAGE
    );
    const offset = (page - 1) * limit;
    /**
     * `occupied` is derived from another table, so it cannot go in the query.
     * It is applied to every matching bed BEFORE paging; filtering one page
     * would hide free beds that happen to sit on the next one.
     */
    const filterOccupied = typeof input.occupied === 'boolean';

    let query = supabase
      .from('hms_beds')
      .select('*, ward:hms_wards!hms_beds_ward_id_fkey(id,name,ward_type)', { count: 'exact' });
    query = applyScope(query, organizationId);

    if (input.wardId) query = query.eq('ward_id', input.wardId);
    if (input.status) query = query.eq('status', input.status);
    if (typeof input.isActive === 'boolean') query = query.eq('is_active', input.isActive);

    const { data, error, count } = await query
      .order('bed_number', { ascending: true })
      .order('id', { ascending: true })
      .range(filterOccupied ? 0 : offset, filterOccupied ? MAX_ROWS - 1 : offset + limit - 1);
    if (error) throw new HospitalIpdError(error.message, 500);

    const rows = (data ?? []) as Array<
      HmsBed & { ward?: EmbeddedWard | EmbeddedWard[] | null }
    >;

    const occupants = await HospitalIpdService.occupantsByBed(
      organizationId,
      rows.map((bed) => bed.id)
    );

    const result: HmsBedWithOccupancy[] = rows.map((row) => {
      const { ward, ...bed } = row;
      const embeddedWard = firstEmbedded(ward);
      const occupant = occupants.get(bed.id) ?? null;
      return {
        ...bed,
        ward_name: embeddedWard?.name ?? null,
        ward_type: embeddedWard?.ward_type ?? null,
        is_occupied: occupant !== null,
        current_admission_id: occupant?.admissionId ?? null,
        current_patient_id: occupant?.patientId ?? null,
        current_patient_name: occupant?.patientName ?? null,
        current_patient_uhid: occupant?.patientUhid ?? null,
      };
    });

    if (filterOccupied) {
      const matching = result.filter((bed) => bed.is_occupied === input.occupied);
      return paginate(matching.slice(offset, offset + limit), matching.length, { page, limit });
    }

    return paginate(result, count ?? result.length, { page, limit });
  }

  /** Who is in each of these beds right now. One query. */
  private static async occupantsByBed(
    organizationId: string | null,
    bedIds: string[]
  ): Promise<
    Map<
      string,
      { admissionId: string; patientId: string; patientName: string | null; patientUhid: string | null }
    >
  > {
    const map = new Map<
      string,
      { admissionId: string; patientId: string; patientName: string | null; patientUhid: string | null }
    >();
    if (bedIds.length === 0) return map;

    let query = supabase
      .from('hms_admissions')
      .select(
        'id, bed_id, patient_id, patient:hms_patients!hms_admissions_patient_id_fkey(id,full_name,uhid)'
      )
      .eq('status', 'admitted')
      .not('bed_id', 'is', null);
    // Past the URL limit, read every open stay in scope; callers look up by id.
    if (bedIds.length <= MAX_IDS_IN_FILTER) query = query.in('bed_id', bedIds);
    // Inline rather than applyScope: this select is too deep for its generic.
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query;
    if (error) throw new HospitalIpdError(error.message, 500);

    for (const row of (data ?? []) as Array<{
      id: string;
      bed_id: string | null;
      patient_id: string;
      patient?: EmbeddedPatient | EmbeddedPatient[] | null;
    }>) {
      if (!row.bed_id) continue;
      const patient = firstEmbedded(row.patient);
      map.set(row.bed_id, {
        admissionId: row.id,
        patientId: row.patient_id,
        patientName: patient?.full_name ?? null,
        patientUhid: patient?.uhid ?? null,
      });
    }

    return map;
  }

  static async createBed(organizationId: string | null, input: HmsBedInput): Promise<HmsBed> {
    const orgId = requireOrganization(organizationId);
    const bedNumber = input.bed_number?.trim();
    if (!input.ward_id) throw new HospitalIpdError('A ward is required');
    if (!bedNumber) throw new HospitalIpdError('Bed number is required');
    await HospitalIpdService.assertInOrg('hms_wards', orgId, input.ward_id, 'Ward');

    const { data, error } = await supabase
      .from('hms_beds')
      .insert({
        organization_id: orgId,
        ward_id: input.ward_id,
        bed_number: bedNumber,
        status: input.status ?? 'available',
        daily_charge: amount(input.daily_charge, 'The daily charge', 2),
        notes: input.notes?.trim() || null,
        is_active: input.is_active ?? true,
      })
      .select()
      .single();

    if (error) {
      if (isUniqueViolation(error)) {
        throw new HospitalIpdError('That bed number already exists in this ward', 409);
      }
      throw new HospitalIpdError(error.message, 500);
    }
    return data as HmsBed;
  }

  static async updateBed(
    organizationId: string | null,
    id: string,
    input: Partial<HmsBedInput>
  ): Promise<HmsBed> {
    const patch: Record<string, unknown> = {};
    if (input.ward_id !== undefined) patch['ward_id'] = input.ward_id;
    if (input.bed_number !== undefined) {
      const bedNumber = input.bed_number?.trim();
      if (!bedNumber) throw new HospitalIpdError('Bed number cannot be empty');
      patch['bed_number'] = bedNumber;
    }
    if (input.status !== undefined) patch['status'] = input.status;
    if (input.daily_charge !== undefined) patch['daily_charge'] = amount(input.daily_charge, 'The daily charge', 2);
    if (input.notes !== undefined) patch['notes'] = input.notes?.trim() || null;
    if (input.is_active !== undefined) patch['is_active'] = input.is_active;

    if (Object.keys(patch).length === 0) throw new HospitalIpdError('Nothing to update');
    await HospitalIpdService.assertInOrg('hms_wards', organizationId, input.ward_id, 'Ward');

    /**
     * Taking a bed out of service while someone is in it would leave the
     * patient in a bed the ward board reports as unavailable.
     */
    const goingOutOfService =
      patch['status'] === 'maintenance' ||
      patch['status'] === 'blocked' ||
      patch['is_active'] === false;

    if (goingOutOfService) {
      const occupants = await HospitalIpdService.occupantsByBed(organizationId, [id]);
      if (occupants.has(id)) {
        throw new HospitalIpdError(
          'This bed is occupied. Discharge or transfer the patient first.',
          409
        );
      }
    }

    let query = supabase.from('hms_beds').update(patch).eq('id', id);
    query = applyScope(query, organizationId);

    const { data, error } = await query.select().maybeSingle();
    if (error) {
      if (isUniqueViolation(error)) {
        throw new HospitalIpdError('That bed number already exists in this ward', 409);
      }
      throw new HospitalIpdError(error.message, 500);
    }
    if (!data) throw new HospitalIpdError('Bed not found', 404);
    return data as HmsBed;
  }

  static async deactivateBed(organizationId: string | null, id: string): Promise<HmsBed> {
    return HospitalIpdService.updateBed(organizationId, id, { is_active: false });
  }

  // =========================================================================
  // Admissions
  // =========================================================================

  static async listAdmissions(
    organizationId: string | null,
    input: HmsAdmissionListQuery = {}
  ): Promise<HmsPaginatedResult<HmsAdmissionDetail>> {
    const { page, limit, from, to } = resolvePage(input);

    let query = supabase.from('hms_admissions').select(ADMISSION_DETAIL_SELECT, { count: 'exact' });
    query = applyScope(query, organizationId);

    if (input.patientId) query = query.eq('patient_id', input.patientId);
    if (input.doctorId) query = query.eq('admitting_doctor_id', input.doctorId);
    if (input.status) query = query.eq('status', input.status);
    if (input.admissionType) query = query.eq('admission_type', input.admissionType);
    if (input.from) query = query.gte('admitted_at', input.from);
    if (input.to) query = query.lte('admitted_at', input.to);

    /**
     * Ward is a property of the bed, so it is resolved to a bed list first.
     * Filtering through an embedded resource is possible in PostgREST but
     * changes the count semantics; two plain queries are easier to reason about.
     */
    if (input.wardId) {
      let bedQuery = supabase.from('hms_beds').select('id').eq('ward_id', input.wardId);
      bedQuery = applyScope(bedQuery, organizationId);
      const { data: bedRows, error: bedError } = await bedQuery;
      if (bedError) throw new HospitalIpdError(bedError.message, 500);

      const bedIds = ((bedRows ?? []) as Array<{ id: string }>).map((bed) => bed.id);
      if (bedIds.length === 0) return paginate([], 0, { page, limit });
      query = query.in('bed_id', bedIds);
    }

    /**
     * Search covers the admission number and the patient's name or UHID. The
     * patient half resolves to ids first for the same reason as ward above.
     */
    if (input.search) {
      const term = sanitizeSearchTerm(input.search);
      if (term) {
        let patientQuery = supabase
          .from('hms_patients')
          .select('id')
          .or(`full_name.ilike.%${term}%,uhid.ilike.%${term}%`)
          .limit(200);
        patientQuery = applyScope(patientQuery, organizationId);
        const { data: patientRows, error: patientError } = await patientQuery;
        if (patientError) throw new HospitalIpdError(patientError.message, 500);

        const patientIds = ((patientRows ?? []) as Array<{ id: string }>).map((row) => row.id);
        const clauses = [`admission_no.ilike.%${term}%`];
        if (patientIds.length > 0) clauses.push(`patient_id.in.(${patientIds.join(',')})`);
        query = query.or(clauses.join(','));
      }
    }

    const { data, error, count } = await query
      .order('admitted_at', { ascending: false })
      .range(from, to);
    if (error) throw new HospitalIpdError(error.message, 500);

    const rows = ((data ?? []) as unknown as AdmissionRow[]).map(toAdmissionDetail);
    return paginate(rows, count ?? rows.length, { page, limit });
  }

  /** One admission with its move history, newest move first. */
  static async getAdmission(
    organizationId: string | null,
    id: string
  ): Promise<HmsAdmissionWithTransfers> {
    let query = supabase.from('hms_admissions').select(ADMISSION_DETAIL_SELECT).eq('id', id);
    query = applyScope(query, organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) throw new HospitalIpdError(error.message, 500);
    if (!data) throw new HospitalIpdError('Admission not found', 404);

    const detail = toAdmissionDetail(data as unknown as AdmissionRow);
    const transfers = await HospitalIpdService.listTransfers(organizationId, id);
    return { ...detail, transfers };
  }

  static async listTransfers(
    organizationId: string | null,
    admissionId: string
  ): Promise<HmsBedTransferDetail[]> {
    let query = supabase
      .from('hms_bed_transfers')
      .select(
        `*,
         from_bed:hms_beds!hms_bed_transfers_from_bed_id_fkey(
           id,bed_number,ward:hms_wards!hms_beds_ward_id_fkey(id,name,ward_type)
         ),
         to_bed:hms_beds!hms_bed_transfers_to_bed_id_fkey(
           id,bed_number,ward:hms_wards!hms_beds_ward_id_fkey(id,name,ward_type)
         )`
      )
      .eq('admission_id', admissionId);
    query = applyScope(query, organizationId);

    const { data, error } = await query.order('moved_at', { ascending: false });
    if (error) throw new HospitalIpdError(error.message, 500);

    return ((data ?? []) as Array<
      HmsBedTransferDetail & {
        from_bed?: EmbeddedBed | EmbeddedBed[] | null;
        to_bed?: EmbeddedBed | EmbeddedBed[] | null;
      }
    >).map((row) => {
      const { from_bed, to_bed, ...transfer } = row;
      const fromBed = firstEmbedded(from_bed);
      const toBed = firstEmbedded(to_bed);
      return {
        ...transfer,
        from_bed_number: fromBed?.bed_number ?? null,
        from_ward_name: fromBed ? firstEmbedded(fromBed.ward)?.name ?? null : null,
        to_bed_number: toBed?.bed_number ?? null,
        to_ward_name: toBed ? firstEmbedded(toBed.ward)?.name ?? null : null,
      };
    });
  }

  /**
   * Admit a patient, optionally straight into a bed.
   *
   * The checks here produce readable errors on the ordinary path; the unique
   * indexes are what actually prevent a double allocation when two requests
   * arrive together. See the file header.
   */
  static async admit(
    organizationId: string | null,
    input: HmsAdmitInput
  ): Promise<HmsAdmissionDetail> {
    const orgId = requireOrganization(organizationId);
    if (!input.patient_id) throw new HospitalIpdError('A patient is required');
    const admitted = instant(input.admitted_at, 'The admission') ?? new Date();
    const expected = instant(input.expected_discharge_at, 'The expected discharge');
    // The form sends a day without a time, so the same day is fine.
    if (expected && indiaClock(expected).date < indiaClock(admitted).date) fail('The expected discharge is before the admission');

    await Promise.all([
      HospitalIpdService.assertInOrg('hms_patients', orgId, input.patient_id, 'Patient'),
      HospitalIpdService.assertInOrg('hms_doctors', orgId, input.admitting_doctor_id, 'Doctor'),
      HospitalIpdService.assertInOrg('hms_departments', orgId, input.department_id, 'Department'),
    ]);

    const open = await HospitalIpdService.findOpenAdmission(orgId, input.patient_id);
    if (open) {
      throw new HospitalIpdError(
        `This patient is already admitted (${open.admission_no}). Discharge that stay first.`,
        409
      );
    }

    if (input.bed_id) {
      await HospitalIpdService.assertBedAssignable(orgId, input.bed_id);
    }

    const admissionNo = await HospitalIpdService.nextAdmissionNo(orgId);
    const admittedAt = admitted.toISOString();

    const { data, error } = await supabase
      .from('hms_admissions')
      .insert({
        organization_id: orgId,
        admission_no: admissionNo,
        patient_id: input.patient_id,
        bed_id: input.bed_id || null,
        admitting_doctor_id: input.admitting_doctor_id || null,
        department_id: input.department_id || null,
        admitted_at: admittedAt,
        expected_discharge_at: expected?.toISOString() ?? null,
        status: 'admitted',
        admission_type: input.admission_type ?? 'planned',
        reason: input.reason?.trim() || null,
        diagnosis: input.diagnosis?.trim() || null,
      })
      .select('id')
      .single();

    if (error) translateAdmissionConflict(error);

    const created = data as { id: string };

    /** The first bed is the opening entry of the move log. */
    if (input.bed_id) {
      await supabase.from('hms_bed_transfers').insert({
        organization_id: orgId,
        admission_id: created.id,
        from_bed_id: null,
        to_bed_id: input.bed_id,
        moved_at: admittedAt,
        reason: 'Admission',
      });
    }

    return HospitalIpdService.getAdmission(organizationId, created.id);
  }

  /** Move an admitted patient to another bed and log the move. */
  static async transfer(
    organizationId: string | null,
    admissionId: string,
    input: HmsTransferInput
  ): Promise<HmsAdmissionDetail> {
    const orgId = requireOrganization(organizationId);
    if (!input.to_bed_id) throw new HospitalIpdError('A destination bed is required');

    let currentQuery = supabase
      .from('hms_admissions')
      .select('id, bed_id, status')
      .eq('id', admissionId);
    currentQuery = applyScope(currentQuery, organizationId);

    const { data: currentData, error: currentError } = await currentQuery.maybeSingle();
    if (currentError) throw new HospitalIpdError(currentError.message, 500);
    if (!currentData) throw new HospitalIpdError('Admission not found', 404);

    const current = currentData as { id: string; bed_id: string | null; status: string };
    if (current.status !== 'admitted') {
      throw new HospitalIpdError('Only an admitted patient can be transferred', 409);
    }
    if (current.bed_id === input.to_bed_id) {
      throw new HospitalIpdError('The patient is already in that bed', 400);
    }

    await HospitalIpdService.assertBedAssignable(orgId, input.to_bed_id);

    const movedAt = input.moved_at ?? new Date().toISOString();

    let updateQuery = supabase
      .from('hms_admissions')
      .update({ bed_id: input.to_bed_id })
      .eq('id', admissionId)
      .eq('status', 'admitted');
    updateQuery = applyScope(updateQuery, organizationId);

    const { data: updated, error: updateError } = await updateQuery.select('id').maybeSingle();
    if (updateError) translateAdmissionConflict(updateError);
    if (!updated) throw new HospitalIpdError('Admission is no longer open', 409);

    await supabase.from('hms_bed_transfers').insert({
      organization_id: orgId,
      admission_id: admissionId,
      from_bed_id: current.bed_id,
      to_bed_id: input.to_bed_id,
      moved_at: movedAt,
      reason: input.reason?.trim() || null,
    });

    return HospitalIpdService.getAdmission(organizationId, admissionId);
  }

  /**
   * Close a stay. The bed frees itself: occupancy is derived from
   * `status = 'admitted'`, so there is no bed row to write back.
   */
  static async discharge(
    organizationId: string | null,
    admissionId: string,
    input: HmsDischargeInput = {}
  ): Promise<HmsAdmissionDetail> {
    const discharged = instant(input.discharged_at, 'The discharge') ?? new Date();
    const stay = await HospitalIpdService.getAdmission(organizationId, admissionId);
    if (discharged < new Date(stay.admitted_at)) fail('The discharge is before the admission');
    const dischargedAt = discharged.toISOString();

    const patch: Record<string, unknown> = {
      status: input.status ?? 'discharged',
      discharged_at: dischargedAt,
    };
    if (input.discharge_notes !== undefined) {
      patch['discharge_notes'] = input.discharge_notes?.trim() || null;
    }
    if (input.diagnosis !== undefined) patch['diagnosis'] = input.diagnosis?.trim() || null;

    /**
     * `.eq('status', 'admitted')` makes this idempotent under a double click:
     * the second request matches no row and is told so, instead of silently
     * overwriting the first discharge's timestamp.
     */
    let query = supabase
      .from('hms_admissions')
      .update(patch)
      .eq('id', admissionId)
      .eq('status', 'admitted');
    query = applyScope(query, organizationId);

    const { data, error } = await query.select('id').maybeSingle();
    if (error) throw new HospitalIpdError(error.message, 500);
    if (!data) {
      throw new HospitalIpdError('This admission is not open, or does not exist', 409);
    }

    return HospitalIpdService.getAdmission(organizationId, admissionId);
  }

  /** Assign a bed to an admission that was admitted without one. */
  static async assignBed(
    organizationId: string | null,
    admissionId: string,
    bedId: string
  ): Promise<HmsAdmissionDetail> {
    return HospitalIpdService.transfer(organizationId, admissionId, {
      to_bed_id: bedId,
      reason: 'Bed assigned',
    });
  }

  // =========================================================================
  // helpers and summary
  // =========================================================================

  /**
   * A foreign key only proves a row exists, not whose it is. Without this a
   * caller could admit another organization's patient by id and read their
   * name back from the response.
   */
  private static async assertInOrg(
    table: 'hms_patients' | 'hms_doctors' | 'hms_departments' | 'hms_wards',
    organizationId: string | null,
    id: string | null | undefined,
    label: string
  ): Promise<void> {
    if (!id) return;
    let query = supabase.from(table).select('id').eq('id', id);
    query = applyScope(query, organizationId);
    const { data, error } = await query.maybeSingle();
    if (error) throw new HospitalIpdError(error.message, 500);
    if (!data) throw new HospitalIpdError(`${label} not found`, 404);
  }

  private static async findOpenAdmission(
    organizationId: string,
    patientId: string
  ): Promise<{ id: string; admission_no: string } | null> {
    const { data, error } = await supabase
      .from('hms_admissions')
      .select('id, admission_no')
      .eq('organization_id', organizationId)
      .eq('patient_id', patientId)
      .eq('status', 'admitted')
      .maybeSingle();

    if (error) throw new HospitalIpdError(error.message, 500);
    return (data as { id: string; admission_no: string } | null) ?? null;
  }

  /** Refuse a bed that is out of service, inactive, or already holding someone. */
  private static async assertBedAssignable(organizationId: string, bedId: string): Promise<void> {
    const { data, error } = await supabase
      .from('hms_beds')
      .select('id, status, is_active, bed_number')
      .eq('organization_id', organizationId)
      .eq('id', bedId)
      .maybeSingle();

    if (error) throw new HospitalIpdError(error.message, 500);
    if (!data) throw new HospitalIpdError('Bed not found', 404);

    const bed = data as { id: string; status: HmsBedStatus; is_active: boolean; bed_number: string };
    if (!bed.is_active) throw new HospitalIpdError(`Bed ${bed.bed_number} is not in service`, 409);
    if (bed.status === 'maintenance' || bed.status === 'blocked') {
      throw new HospitalIpdError(`Bed ${bed.bed_number} is marked ${bed.status}`, 409);
    }

    const occupants = await HospitalIpdService.occupantsByBed(organizationId, [bedId]);
    const occupant = occupants.get(bedId);
    if (occupant) {
      throw new HospitalIpdError(
        `Bed ${bed.bed_number} is occupied by ${occupant.patientName ?? 'another patient'}`,
        409
      );
    }
  }

  /**
   * Next admission number, `IP` + zero-padded counter.
   *
   * Read-then-write, so two admissions in the same instant can pick the same
   * number. The `(organization_id, admission_no)` unique constraint catches
   * that and the caller gets a 409 rather than a duplicate. A sequence would
   * be better; PostgREST cannot call one without an RPC.
   */
  private static async nextAdmissionNo(organizationId: string): Promise<string> {
    const { count, error } = await supabase
      .from('hms_admissions')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId);

    if (error) throw new HospitalIpdError(error.message, 500);
    return `IP${String((count ?? 0) + 1).padStart(6, '0')}`;
  }

  /**
   * The IPD dashboard tiles. Counts only — `head: true` means no rows travel.
   *
   * Written out one query at a time rather than through a helper: the shapes
   * differ enough that a generic wrapper needed casts that defeated the point.
   */
  static async summary(organizationId: string | null): Promise<HmsIpdSummary> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const dayStart = startOfDay.toISOString();

    const bedsBase = () => {
      const q = supabase.from('hms_beds').select('id', { count: 'exact', head: true });
      return applyScope(q, organizationId);
    };
    const admissionsBase = () => {
      const q = supabase.from('hms_admissions').select('id', { count: 'exact', head: true });
      return applyScope(q, organizationId);
    };

    const [
      totalBedsRes,
      unavailableBedsRes,
      currentAdmissionsRes,
      admissionsTodayRes,
      dischargesTodayRes,
      awaitingBedRes,
    ] = await Promise.all([
      bedsBase().eq('is_active', true),
      bedsBase().eq('is_active', true).in('status', ['maintenance', 'blocked']),
      admissionsBase().eq('status', 'admitted'),
      admissionsBase().gte('admitted_at', dayStart),
      admissionsBase().gte('discharged_at', dayStart),
      // Admitted but not yet in a bed. Taken from the admissions table, not
      // from "beds minus occupants", which is wrong whenever a bed is out of
      // service.
      admissionsBase().eq('status', 'admitted').is('bed_id', null),
    ]);

    for (const result of [
      totalBedsRes,
      unavailableBedsRes,
      currentAdmissionsRes,
      admissionsTodayRes,
      dischargesTodayRes,
      awaitingBedRes,
    ]) {
      if (result.error) throw new HospitalIpdError(result.error.message, 500);
    }

    const totalBeds = totalBedsRes.count ?? 0;
    const unavailableBeds = unavailableBedsRes.count ?? 0;
    const currentAdmissions = currentAdmissionsRes.count ?? 0;
    const awaitingBed = awaitingBedRes.count ?? 0;

    const occupiedBeds = Math.max(0, currentAdmissions - awaitingBed);
    const availableBeds = Math.max(0, totalBeds - occupiedBeds - unavailableBeds);

    return {
      total_beds: totalBeds,
      occupied_beds: occupiedBeds,
      available_beds: availableBeds,
      unavailable_beds: unavailableBeds,
      occupancy_rate: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 1000) / 10 : 0,
      current_admissions: currentAdmissions,
      admissions_today: admissionsTodayRes.count ?? 0,
      discharges_today: dischargesTodayRes.count ?? 0,
      awaiting_bed: awaitingBed,
    };
  }
}
