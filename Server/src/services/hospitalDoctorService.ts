import { sanitizeSearchTerm, ServiceError } from '../utils/serviceHelpers.js';
import { supabase } from '../config/database.js';
import type {
  HmsAvailabilityStatus,
  HmsAvailabilityType,
  HmsConsultationMode,
  HmsDoctor,
  HmsDoctorAvailability,
  HmsDoctorWithUser,
  HmsPaginatedResult,
  HmsSlot,
} from '../types/hospital.js';

/**
 * Doctors and their availability for the Hospital Management module.
 *
 * A doctor is NOT a separate identity: it is a row in the shared `users` table
 * plus one `hms_doctors` row holding the clinical profile. Name, email, phone
 * and avatar are always read from `users` through an embedded join, never
 * duplicated onto `hms_doctors`.
 *
 * Every query is tenant scoped. A `null` organizationId means "no tenant
 * filter" and is only ever passed by the controller for an `administrator` who
 * did not name an organization.
 */

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const FALLBACK_SLOT_MINUTES = 15;
const MIN_SLOT_MINUTES = 5;
const MAX_SLOT_MINUTES = 240;

/** Statuses that release a booked time again. */
const RELEASED_APPOINTMENT_STATUSES = '(cancelled,no_show)';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/;

/**
 * One embedded select resolves the doctor, the user identity and the
 * department name together -- no N+1 follow-up queries.
 */
const DOCTOR_SELECT =
  '*, user:users!hms_doctors_user_id_fkey(id,name,email,phone,profile_image), department:hms_departments!hms_doctors_department_id_fkey(id,name)';

/** Same embed, but an inner join so the list can filter on the user's name. */
const DOCTOR_SELECT_INNER_USER =
  '*, user:users!hms_doctors_user_id_fkey!inner(id,name,email,phone,profile_image), department:hms_departments!hms_doctors_department_id_fkey(id,name)';

const AVAILABILITY_TYPES: readonly HmsAvailabilityType[] = ['recurring', 'slot', 'leave'];
const AVAILABILITY_STATUSES: readonly HmsAvailabilityStatus[] = [
  'available',
  'booked',
  'blocked',
  'cancelled',
];
const CONSULTATION_MODES: readonly HmsConsultationMode[] = ['opd', 'online', 'both'];

export class HospitalDoctorServiceError extends ServiceError {
  constructor(message: string, statusCode = 400) {
    super(message, statusCode);
    this.name = 'HospitalDoctorServiceError';
  }
}

export interface DoctorListFilters {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  departmentId?: string | undefined;
  specialization?: string | undefined;
  isActive?: boolean | undefined;
}

interface EmbeddedUser {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  profile_image: string | null;
}

interface EmbeddedDepartment {
  id: string;
  name: string | null;
}

type DoctorRow = HmsDoctor & {
  user?: EmbeddedUser | EmbeddedUser[] | null;
  department?: EmbeddedDepartment | EmbeddedDepartment[] | null;
};

interface Interval {
  start: number;
  end: number;
}

/** Clinical profile columns a client may write. Identity columns are excluded. */
const DOCTOR_WRITABLE_FIELDS = [
  'department_id',
  'registration_no',
  'specialization',
  'qualifications',
  'experience_years',
  'consultation_fee',
  'follow_up_fee',
  'follow_up_window_days',
  'default_slot_minutes',
  'languages',
  'bio',
  'is_active',
] as const;

const AVAILABILITY_WRITABLE_FIELDS = [
  'record_type',
  'day_of_week',
  'start_date',
  'end_date',
  'start_time',
  'end_time',
  'slot_minutes',
  'consultation_mode',
  'location',
  'status',
  'max_patients',
  'booked_count',
  'reason',
  'parent_schedule_id',
] as const;

// ---------------------------------------------------------------------------
// Small parsing / validation helpers
// ---------------------------------------------------------------------------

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

function readString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function optionalText(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') {
    throw new HospitalDoctorServiceError(`${field} must be a string`, 400);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function nonNegativeNumber(value: unknown, field: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new HospitalDoctorServiceError(`${field} must be a number of 0 or more`, 400);
  }
  return parsed;
}

function integerInRange(value: unknown, field: string, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new HospitalDoctorServiceError(`${field} must be a whole number between ${min} and ${max}`, 400);
  }
  return parsed;
}

function isIsoDate(value: string): boolean {
  if (!ISO_DATE_PATTERN.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed);
}

function optionalDate(value: unknown, field: string): string | null {
  const text = optionalText(value, field);
  if (text === null) return null;
  if (!isIsoDate(text)) {
    throw new HospitalDoctorServiceError(`${field} must be a date in YYYY-MM-DD format`, 400);
  }
  return text;
}

function optionalTime(value: unknown, field: string): string | null {
  const text = optionalText(value, field);
  if (text === null) return null;
  if (timeToOffsetMs(text) === null) {
    throw new HospitalDoctorServiceError(`${field} must be a time in HH:MM or HH:MM:SS format`, 400);
  }
  return text;
}

/** Converts a Postgres `time` value into milliseconds from midnight. */
function timeToOffsetMs(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] === undefined ? 0 : Number(match[3]);
  if (
    !Number.isFinite(hours) ||
    !Number.isFinite(minutes) ||
    !Number.isFinite(seconds) ||
    hours < 0 ||
    hours > 24 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

function clampSlotMinutes(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.min(Math.max(Math.trunc(parsed), MIN_SLOT_MINUTES), MAX_SLOT_MINUTES);
}

function toConsultationMode(value: unknown): HmsConsultationMode {
  return CONSULTATION_MODES.includes(value as HmsConsultationMode)
    ? (value as HmsConsultationMode)
    : 'opd';
}

function firstEmbedded<T>(value: T | T[] | null | undefined): T | undefined {
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

/** Flattens the embedded user / department onto the `HmsDoctorWithUser` shape. */
function mapDoctor(row: DoctorRow): HmsDoctorWithUser {
  const { user, department, ...doctor } = row;
  const embeddedUser = firstEmbedded(user);
  const embeddedDepartment = firstEmbedded(department);

  // Kept nested to match the client's HmsDoctor contract. PostgREST returns an
  // embed as an object or a single-element array depending on the relationship
  // it infers, which is what firstEmbedded() normalises.
  return {
    ...(doctor as HmsDoctor),
    user: embeddedUser
      ? {
          id: embeddedUser.id,
          name: embeddedUser.name ?? null,
          email: embeddedUser.email ?? null,
          phone: embeddedUser.phone ?? null,
          profile_image: embeddedUser.profile_image ?? null,
        }
      : null,
    department: embeddedDepartment
      ? { id: embeddedDepartment.id, name: embeddedDepartment.name ?? null }
      : null,
  };
}

function buildDoctorPayload(body: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const field of DOCTOR_WRITABLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    const raw = body[field];

    switch (field) {
      case 'qualifications': {
        if (raw === null || raw === undefined) {
          payload[field] = [];
          break;
        }
        if (!Array.isArray(raw)) {
          throw new HospitalDoctorServiceError('qualifications must be an array', 400);
        }
        payload[field] = raw;
        break;
      }
      case 'languages': {
        if (raw === null || raw === undefined) {
          payload[field] = [];
          break;
        }
        if (!Array.isArray(raw) || raw.some((item) => typeof item !== 'string')) {
          throw new HospitalDoctorServiceError('languages must be an array of strings', 400);
        }
        payload[field] = raw;
        break;
      }
      case 'experience_years':
        payload[field] = raw === null || raw === undefined ? null : integerInRange(raw, field, 0, 80);
        break;
      case 'default_slot_minutes':
        payload[field] = integerInRange(raw, field, MIN_SLOT_MINUTES, MAX_SLOT_MINUTES);
        break;
      case 'follow_up_window_days':
        payload[field] = integerInRange(raw, field, 0, 3650);
        break;
      case 'consultation_fee':
      case 'follow_up_fee':
        payload[field] = nonNegativeNumber(raw, field);
        break;
      case 'is_active':
        if (typeof raw !== 'boolean') {
          throw new HospitalDoctorServiceError('is_active must be a boolean', 400);
        }
        payload[field] = raw;
        break;
      default:
        payload[field] = optionalText(raw, field);
        break;
    }
  }

  return payload;
}

function buildAvailabilityPayload(
  body: Record<string, unknown>,
  partial: boolean
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const field of AVAILABILITY_WRITABLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    const raw = body[field];

    switch (field) {
      case 'record_type': {
        if (!AVAILABILITY_TYPES.includes(raw as HmsAvailabilityType)) {
          throw new HospitalDoctorServiceError(
            `record_type must be one of ${AVAILABILITY_TYPES.join(', ')}`,
            400
          );
        }
        payload[field] = raw;
        break;
      }
      case 'status': {
        if (!AVAILABILITY_STATUSES.includes(raw as HmsAvailabilityStatus)) {
          throw new HospitalDoctorServiceError(
            `status must be one of ${AVAILABILITY_STATUSES.join(', ')}`,
            400
          );
        }
        payload[field] = raw;
        break;
      }
      case 'consultation_mode': {
        if (!CONSULTATION_MODES.includes(raw as HmsConsultationMode)) {
          throw new HospitalDoctorServiceError(
            `consultation_mode must be one of ${CONSULTATION_MODES.join(', ')}`,
            400
          );
        }
        payload[field] = raw;
        break;
      }
      case 'day_of_week':
        payload[field] = raw === null || raw === undefined ? null : integerInRange(raw, field, 0, 6);
        break;
      case 'start_date':
      case 'end_date':
        payload[field] = optionalDate(raw, field);
        break;
      case 'start_time':
      case 'end_time':
        payload[field] = optionalTime(raw, field);
        break;
      case 'slot_minutes':
        payload[field] =
          raw === null || raw === undefined
            ? null
            : integerInRange(raw, field, MIN_SLOT_MINUTES, MAX_SLOT_MINUTES);
        break;
      case 'max_patients':
        payload[field] = integerInRange(raw, field, 1, 1000);
        break;
      case 'booked_count':
        payload[field] = integerInRange(raw, field, 0, 1000);
        break;
      default:
        payload[field] = optionalText(raw, field);
        break;
    }
  }

  const recordType = payload['record_type'] as HmsAvailabilityType | undefined;

  if (!partial) {
    if (!recordType) {
      throw new HospitalDoctorServiceError('record_type is required', 400);
    }
    if (recordType === 'recurring' && typeof payload['day_of_week'] !== 'number') {
      throw new HospitalDoctorServiceError(
        'day_of_week is required for a recurring availability template (0 = Sunday .. 6 = Saturday)',
        400
      );
    }
    if (recordType !== 'recurring' && typeof payload['start_date'] !== 'string') {
      throw new HospitalDoctorServiceError(`start_date is required for a ${recordType} record`, 400);
    }
  }

  const startTime = payload['start_time'];
  const endTime = payload['end_time'];
  if (typeof startTime === 'string' && typeof endTime === 'string') {
    const startMs = timeToOffsetMs(startTime);
    const endMs = timeToOffsetMs(endTime);
    if (startMs !== null && endMs !== null && endMs <= startMs) {
      throw new HospitalDoctorServiceError('end_time must be later than start_time', 400);
    }
  }

  const startDate = payload['start_date'];
  const endDate = payload['end_date'];
  if (typeof startDate === 'string' && typeof endDate === 'string' && endDate < startDate) {
    throw new HospitalDoctorServiceError('end_date must not be earlier than start_date', 400);
  }

  return payload;
}

// ---------------------------------------------------------------------------
// Slot expansion helpers (pure TypeScript -- no database access)
// ---------------------------------------------------------------------------

/**
 * Availability `time` values are wall-clock values with no zone of their own.
 * They are anchored to the requested date in UTC so that a generated
 * `start_at` and a stored `hms_appointments.scheduled_at` compare directly.
 */
function expandRecurring(
  row: HmsDoctorAvailability,
  dayStartMs: number,
  fallbackMinutes: number
): HmsSlot[] {
  if (row.status !== 'available') return [];

  const startOffset = timeToOffsetMs(row.start_time);
  const endOffset = timeToOffsetMs(row.end_time);
  if (startOffset === null || endOffset === null || endOffset <= startOffset) return [];

  const minutes = clampSlotMinutes(row.slot_minutes) ?? fallbackMinutes;
  const step = minutes * MS_PER_MINUTE;
  if (step <= 0) return [];

  const slots: HmsSlot[] = [];
  for (let cursor = startOffset; cursor + step <= endOffset; cursor += step) {
    slots.push({
      start_at: new Date(dayStartMs + cursor).toISOString(),
      end_at: new Date(dayStartMs + cursor + step).toISOString(),
      slot_minutes: minutes,
      is_available: true,
      consultation_mode: toConsultationMode(row.consultation_mode),
      availability_id: row.id,
    });
  }
  return slots;
}

/** A `slot` row is one concrete bookable slot, not a window to subdivide. */
function toConcreteSlot(
  row: HmsDoctorAvailability,
  dayStartMs: number,
  fallbackMinutes: number
): HmsSlot | null {
  const startOffset = timeToOffsetMs(row.start_time);
  if (startOffset === null) return null;

  const endOffset = timeToOffsetMs(row.end_time);
  const hasExplicitEnd = endOffset !== null && endOffset > startOffset;
  const minutes = clampSlotMinutes(row.slot_minutes) ?? fallbackMinutes;

  const startMs = dayStartMs + startOffset;
  const endMs = hasExplicitEnd ? dayStartMs + (endOffset as number) : startMs + minutes * MS_PER_MINUTE;

  return {
    start_at: new Date(startMs).toISOString(),
    end_at: new Date(endMs).toISOString(),
    slot_minutes: Math.max(1, Math.round((endMs - startMs) / MS_PER_MINUTE)),
    is_available: row.status === 'available' && row.booked_count < row.max_patients,
    consultation_mode: toConsultationMode(row.consultation_mode),
    availability_id: row.id,
  };
}

/**
 * A leave row that carries start_time / end_time is a half-day block: only that
 * interval is removed. Without times the whole day is blocked.
 */
function toLeaveInterval(row: HmsDoctorAvailability, dayStartMs: number): Interval {
  const startOffset = timeToOffsetMs(row.start_time);
  const endOffset = timeToOffsetMs(row.end_time);

  const start = startOffset === null ? dayStartMs : dayStartMs + startOffset;
  const end = endOffset === null ? dayStartMs + MS_PER_DAY : dayStartMs + endOffset;

  return { start, end: Math.max(end, start) };
}

function overlaps(start: number, end: number, interval: Interval): boolean {
  return interval.start < end && start < interval.end;
}

/**
 * Turns a Postgres constraint violation into a client error. The hms_* tables
 * carry shape / range CHECK constraints that a bad payload can still trip
 * after the field-level validation above.
 */
function toWriteError(error: { code?: string; message: string }): HospitalDoctorServiceError {
  if (error.code === '23514') {
    return new HospitalDoctorServiceError(
      `This availability record breaks a schema rule: ${error.message}`,
      400
    );
  }
  if (error.code === '23503') {
    return new HospitalDoctorServiceError('A referenced record does not exist', 400);
  }
  return new HospitalDoctorServiceError(error.message, 500);
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class HospitalDoctorService {
  /**
   * Paginated doctor list. One embedded select carries the user identity and
   * the department name, so N doctors still cost exactly one query.
   */
  static async list(
    organizationId: string | null,
    filters: DoctorListFilters
  ): Promise<HmsPaginatedResult<HmsDoctorWithUser>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);
    const searchTerm = filters.search ? sanitizeSearchTerm(filters.search) : '';
    const useInnerUserJoin = searchTerm.length > 0;

    let query = supabase
      .from('hms_doctors')
      .select(useInnerUserJoin ? DOCTOR_SELECT_INNER_USER : DOCTOR_SELECT, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (filters.departmentId) query = query.eq('department_id', filters.departmentId);
    if (typeof filters.isActive === 'boolean') query = query.eq('is_active', filters.isActive);
    if (filters.specialization) {
      query = query.ilike('specialization', `%${sanitizeSearchTerm(filters.specialization)}%`);
    }
    if (useInnerUserJoin) {
      // Filters against the embedded resource use its alias.
      query = query.ilike('user.name', `%${searchTerm}%`);
    }

    const { data, error, count } = await query;
    if (error) throw new HospitalDoctorServiceError(error.message, 500);

    const total = count ?? 0;
    return {
      data: ((data ?? []) as unknown as DoctorRow[]).map(mapDoctor),
      total,
      page,
      limit,
      totalPages: total > 0 ? Math.ceil(total / limit) : 0,
    };
  }

  static async getById(organizationId: string | null, id: string): Promise<HmsDoctorWithUser> {
    let query = supabase.from('hms_doctors').select(DOCTOR_SELECT).eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    if (!data) throw new HospitalDoctorServiceError('Doctor not found', 404);

    return mapDoctor(data as unknown as DoctorRow);
  }

  /** The clinical profile behind a signed-in user, or null if they are not a doctor. */
  static async findByUser(userId: string): Promise<HmsDoctorWithUser | null> {
    const { data, error } = await supabase
      .from('hms_doctors')
      .select(DOCTOR_SELECT)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    return data ? mapDoctor(data as unknown as DoctorRow) : null;
  }

  /** Whether a schedule row belongs to this doctor. */
  static async ownsAvailability(doctorId: string, availabilityId: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('hms_doctor_availability')
      .select('id')
      .eq('id', availabilityId)
      .eq('doctor_id', doctorId)
      .maybeSingle();
    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    return data !== null;
  }

  /**
   * Attaches a clinical profile to an EXISTING user. This never inserts into
   * `users`: identity is created by the user module, not here.
   */
  static async createForUser(
    organizationId: string | null,
    body: Record<string, unknown>
  ): Promise<HmsDoctorWithUser> {
    const userId = readString(body['user_id']);
    if (!userId) {
      throw new HospitalDoctorServiceError(
        'user_id is required: a doctor is an existing user account with a clinical profile attached',
        400
      );
    }

    const { data: userRow, error: userError } = await supabase
      .from('users')
      .select('id, organization_id')
      .eq('id', userId)
      .maybeSingle();

    if (userError) throw new HospitalDoctorServiceError(userError.message, 500);
    if (!userRow) throw new HospitalDoctorServiceError('User not found', 404);

    // An organization root user is its own tenant, so it has no organization_id.
    const userOrganizationId =
      (userRow.organization_id as string | null) ?? (userRow.id as string);
    const targetOrganizationId = organizationId ?? userOrganizationId;

    if (userOrganizationId !== targetOrganizationId) {
      throw new HospitalDoctorServiceError('This user belongs to a different organization', 403);
    }

    const { data: existing, error: existingError } = await supabase
      .from('hms_doctors')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (existingError) throw new HospitalDoctorServiceError(existingError.message, 500);
    if (existing) {
      throw new HospitalDoctorServiceError('This user already has a doctor profile', 409);
    }

    const payload = buildDoctorPayload(body);
    const departmentId = payload['department_id'];
    if (typeof departmentId === 'string') {
      await HospitalDoctorService.assertDepartmentInOrganization(targetOrganizationId, departmentId);
    }

    const { data, error } = await supabase
      .from('hms_doctors')
      .insert({
        ...payload,
        user_id: userId,
        organization_id: targetOrganizationId,
      })
      .select(DOCTOR_SELECT)
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new HospitalDoctorServiceError(
          'This user already has a doctor profile, or the registration number is already in use',
          409
        );
      }
      throw toWriteError(error);
    }

    return mapDoctor(data as unknown as DoctorRow);
  }

  static async update(
    organizationId: string | null,
    id: string,
    body: Record<string, unknown>
  ): Promise<HmsDoctorWithUser> {
    const payload = buildDoctorPayload(body);
    if (Object.keys(payload).length === 0) {
      throw new HospitalDoctorServiceError('No updatable doctor fields were supplied', 400);
    }

    const existing = await HospitalDoctorService.loadDoctorRow(organizationId, id);

    const departmentId = payload['department_id'];
    if (typeof departmentId === 'string') {
      await HospitalDoctorService.assertDepartmentInOrganization(existing.organization_id, departmentId);
    }

    const { data, error } = await supabase
      .from('hms_doctors')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('organization_id', existing.organization_id)
      .select(DOCTOR_SELECT)
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        throw new HospitalDoctorServiceError('That registration number is already in use', 409);
      }
      throw new HospitalDoctorServiceError(error.message, 500);
    }
    if (!data) throw new HospitalDoctorServiceError('Doctor not found', 404);

    return mapDoctor(data as unknown as DoctorRow);
  }

  /** Soft delete -- the `users` row and its login are untouched. */
  static async deactivate(organizationId: string | null, id: string): Promise<HmsDoctorWithUser> {
    const existing = await HospitalDoctorService.loadDoctorRow(organizationId, id);

    const { data, error } = await supabase
      .from('hms_doctors')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('organization_id', existing.organization_id)
      .select(DOCTOR_SELECT)
      .maybeSingle();

    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    if (!data) throw new HospitalDoctorServiceError('Doctor not found', 404);

    return mapDoctor(data as unknown as DoctorRow);
  }

  static async listAvailability(
    organizationId: string | null,
    doctorId: string,
    recordType?: string | undefined
  ): Promise<HmsDoctorAvailability[]> {
    const doctor = await HospitalDoctorService.loadDoctorRow(organizationId, doctorId);

    if (recordType && !AVAILABILITY_TYPES.includes(recordType as HmsAvailabilityType)) {
      throw new HospitalDoctorServiceError(
        `record_type must be one of ${AVAILABILITY_TYPES.join(', ')}`,
        400
      );
    }

    let query = supabase
      .from('hms_doctor_availability')
      .select('*')
      .eq('organization_id', doctor.organization_id)
      .eq('doctor_id', doctorId)
      .order('record_type', { ascending: true })
      .order('day_of_week', { ascending: true, nullsFirst: false })
      .order('start_date', { ascending: true, nullsFirst: false })
      .order('start_time', { ascending: true, nullsFirst: false });

    if (recordType) query = query.eq('record_type', recordType);

    const { data, error } = await query;
    if (error) throw new HospitalDoctorServiceError(error.message, 500);

    return (data ?? []) as unknown as HmsDoctorAvailability[];
  }

  static async createAvailability(
    organizationId: string | null,
    doctorId: string,
    body: Record<string, unknown>
  ): Promise<HmsDoctorAvailability> {
    const doctor = await HospitalDoctorService.loadDoctorRow(organizationId, doctorId);
    const payload = buildAvailabilityPayload(body, false);

    const { data, error } = await supabase
      .from('hms_doctor_availability')
      .insert({
        ...payload,
        doctor_id: doctorId,
        organization_id: doctor.organization_id,
      })
      .select('*')
      .single();

    if (error) throw toWriteError(error);
    return data as unknown as HmsDoctorAvailability;
  }

  static async updateAvailability(
    organizationId: string | null,
    availabilityId: string,
    body: Record<string, unknown>
  ): Promise<HmsDoctorAvailability> {
    const payload = buildAvailabilityPayload(body, true);
    if (Object.keys(payload).length === 0) {
      throw new HospitalDoctorServiceError('No updatable availability fields were supplied', 400);
    }

    let query = supabase
      .from('hms_doctor_availability')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', availabilityId);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select('*').maybeSingle();
    if (error) throw toWriteError(error);
    if (!data) throw new HospitalDoctorServiceError('Availability record not found', 404);

    return data as unknown as HmsDoctorAvailability;
  }

  static async deleteAvailability(
    organizationId: string | null,
    availabilityId: string
  ): Promise<void> {
    let query = supabase
      .from('hms_doctor_availability')
      .delete()
      .eq('id', availabilityId);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select('id').maybeSingle();
    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    if (!data) throw new HospitalDoctorServiceError('Availability record not found', 404);
  }

  /**
   * Bookable slots for one doctor on one date.
   *
   * Exactly three database queries, no matter how many slots come back:
   *   1. the doctor row (tenant check + `default_slot_minutes` fallback)
   *   2. every availability row that can affect this date, in one `.or()`
   *   3. the appointments already holding time on this date
   * Everything after that is pure TypeScript.
   */
  static async getSlots(
    organizationId: string | null,
    doctorId: string,
    date: string
  ): Promise<HmsSlot[]> {
    if (!isIsoDate(date)) {
      throw new HospitalDoctorServiceError('date is required in YYYY-MM-DD format', 400);
    }

    // Anchor day start in India Standard Time (+05:30) so 09:00 recurring slots
    // render as 9:00 AM IST rather than 09:00 UTC (2:30 PM IST).
    const dayStartMs = Date.parse(`${date}T00:00:00+05:30`);
    const dayEndMs = dayStartMs + MS_PER_DAY;
    const dayOfWeek = new Date(Date.parse(`${date}T00:00:00.000Z`)).getUTCDay();

    // --- Query 1: the doctor -------------------------------------------------
    let doctorQuery = supabase
      .from('hms_doctors')
      .select('id, organization_id, default_slot_minutes, is_active')
      .eq('id', doctorId);

    if (organizationId) doctorQuery = doctorQuery.eq('organization_id', organizationId);

    const { data: doctor, error: doctorError } = await doctorQuery.maybeSingle();
    if (doctorError) throw new HospitalDoctorServiceError(doctorError.message, 500);
    if (!doctor) throw new HospitalDoctorServiceError('Doctor not found', 404);
    if (doctor.is_active === false) return [];

    const doctorOrganizationId = doctor.organization_id as string;
    const fallbackMinutes = clampSlotMinutes(doctor.default_slot_minutes) ?? FALLBACK_SLOT_MINUTES;

    // --- Query 2: every availability row that can affect this date -----------
    const availabilityFilter = [
      `and(record_type.eq.recurring,day_of_week.eq.${dayOfWeek},or(start_date.is.null,start_date.lte.${date}),or(end_date.is.null,end_date.gte.${date}))`,
      `and(record_type.eq.slot,start_date.eq.${date})`,
      `and(record_type.eq.leave,start_date.lte.${date},or(end_date.is.null,end_date.gte.${date}))`,
    ].join(',');

    const { data: availabilityData, error: availabilityError } = await supabase
      .from('hms_doctor_availability')
      .select('*')
      .eq('organization_id', doctorOrganizationId)
      .eq('doctor_id', doctorId)
      .neq('status', 'cancelled')
      .or(availabilityFilter);

    if (availabilityError) throw new HospitalDoctorServiceError(availabilityError.message, 500);
    const availabilityRows = (availabilityData ?? []) as unknown as HmsDoctorAvailability[];

    // --- Query 3: time already taken by live appointments --------------------
    const { data: appointmentData, error: appointmentError } = await supabase
      .from('hms_appointments')
      .select('scheduled_at, duration_minutes')
      .eq('organization_id', doctorOrganizationId)
      .eq('doctor_id', doctorId)
      .gte('scheduled_at', new Date(dayStartMs).toISOString())
      .lt('scheduled_at', new Date(dayEndMs).toISOString())
      .not('status', 'in', RELEASED_APPOINTMENT_STATUSES);

    if (appointmentError) throw new HospitalDoctorServiceError(appointmentError.message, 500);

    // --- Expansion in TypeScript --------------------------------------------
    const blocking: Interval[] = [];

    for (const appointment of (appointmentData ?? []) as Array<{
      scheduled_at: string | null;
      duration_minutes: number | null;
    }>) {
      const start = appointment.scheduled_at ? Date.parse(appointment.scheduled_at) : Number.NaN;
      if (Number.isNaN(start)) continue;
      const minutes = clampSlotMinutes(appointment.duration_minutes) ?? fallbackMinutes;
      blocking.push({ start, end: start + minutes * MS_PER_MINUTE });
    }

    const slotsByStart = new Map<number, HmsSlot>();

    // Recurring templates first, so a concrete slot row can override one.
    for (const row of availabilityRows) {
      if (row.record_type !== 'recurring') continue;
      for (const slot of expandRecurring(row, dayStartMs, fallbackMinutes)) {
        slotsByStart.set(Date.parse(slot.start_at), slot);
      }
    }

    for (const row of availabilityRows) {
      if (row.record_type !== 'slot') continue;
      const slot = toConcreteSlot(row, dayStartMs, fallbackMinutes);
      if (slot) slotsByStart.set(Date.parse(slot.start_at), slot);
    }

    for (const row of availabilityRows) {
      if (row.record_type !== 'leave') continue;
      blocking.push(toLeaveInterval(row, dayStartMs));
    }

    const slots = [...slotsByStart.values()].sort((a, b) => a.start_at.localeCompare(b.start_at));

    for (const slot of slots) {
      if (!slot.is_available) continue;
      const start = Date.parse(slot.start_at);
      const end = Date.parse(slot.end_at);
      if (blocking.some((interval) => overlaps(start, end, interval))) {
        slot.is_available = false;
      }
    }

    return slots;
  }

  /**
   * Public, unauthenticated doctor profile for shareable `/dr/:id` pages.
   * Only exposes clinic-safe display fields — never personal email or phone.
   */
  static async getPublicProfile(doctorId: string): Promise<{
    id: string;
    name: string;
    profile_image: string | null;
    specialization: string | null;
    department_name: string | null;
    registration_no: string | null;
    qualifications: Array<{ degree: string; institution?: string; year?: number }>;
    experience_years: number | null;
    consultation_fee: number;
    follow_up_fee: number;
    follow_up_window_days: number;
    default_slot_minutes: number;
    languages: string[];
    bio: string | null;
    hospital: {
      name: string;
      profile_image: string | null;
      phone: string | null;
      email: string | null;
    };
    weekly_schedule: Array<{
      id: string;
      day_of_week: number;
      start_time: string | null;
      end_time: string | null;
      consultation_mode: HmsConsultationMode;
      location: string | null;
    }>;
  }> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(doctorId)) {
      throw new HospitalDoctorServiceError('Doctor not found', 404);
    }

    const PUBLIC_DOCTOR_SELECT =
      'id,organization_id,registration_no,specialization,qualifications,experience_years,consultation_fee,follow_up_fee,follow_up_window_days,default_slot_minutes,languages,bio,is_active,' +
      'user:users!hms_doctors_user_id_fkey(name,profile_image),' +
      'department:hms_departments!hms_doctors_department_id_fkey(name)';

    const { data, error } = await supabase
      .from('hms_doctors')
      .select(PUBLIC_DOCTOR_SELECT)
      .eq('id', doctorId)
      .eq('is_active', true)
      .maybeSingle();

    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    if (!data) throw new HospitalDoctorServiceError('Doctor not found', 404);

    const row = data as unknown as DoctorRow & { organization_id: string };
    const embeddedUser = Array.isArray(row.user) ? row.user[0] : row.user;
    const embeddedDept = Array.isArray(row.department) ? row.department[0] : row.department;

    const todayIst = new Date(Date.now() + 330 * MS_PER_MINUTE).toISOString().slice(0, 10);

    const [orgResult, scheduleResult] = await Promise.all([
      supabase
        .from('users')
        .select('name,profile_image,phone,email')
        .eq('id', row.organization_id)
        .maybeSingle(),
      supabase
        .from('hms_doctor_availability')
        .select('id,day_of_week,start_time,end_time,consultation_mode,location')
        .eq('organization_id', row.organization_id)
        .eq('doctor_id', doctorId)
        .eq('record_type', 'recurring')
        .eq('status', 'available')
        // Timings that have ended give no slots, so they are not advertised.
        .or(`end_date.is.null,end_date.gte.${todayIst}`)
        .order('day_of_week', { ascending: true })
        .order('start_time', { ascending: true }),
    ]);

    const org = orgResult.data as
      | { name?: string | null; profile_image?: string | null; phone?: string | null; email?: string | null }
      | null;

    const scheduleRows = (scheduleResult.data ?? []) as Array<{
      id: string;
      day_of_week: number | null;
      start_time: string | null;
      end_time: string | null;
      consultation_mode: string | null;
      location: string | null;
    }>;

    const qualifications = Array.isArray(row.qualifications) ? row.qualifications : [];
    const languages = Array.isArray(row.languages) ? row.languages : [];

    return {
      id: row.id,
      name: embeddedUser?.name?.trim() || 'Doctor',
      profile_image: embeddedUser?.profile_image?.trim() || null,
      specialization: row.specialization ?? null,
      department_name: embeddedDept?.name?.trim() || null,
      registration_no: row.registration_no ?? null,
      qualifications,
      experience_years: row.experience_years ?? null,
      consultation_fee: Number(row.consultation_fee ?? 0),
      follow_up_fee: Number(row.follow_up_fee ?? 0),
      follow_up_window_days: Number(row.follow_up_window_days ?? 0),
      default_slot_minutes: Number(row.default_slot_minutes ?? FALLBACK_SLOT_MINUTES),
      languages,
      bio: row.bio ?? null,
      hospital: {
        name: org?.name?.trim() || 'Hospital',
        profile_image: org?.profile_image?.trim() || null,
        phone: org?.phone?.trim() || null,
        email: org?.email?.trim() || null,
      },
      weekly_schedule: scheduleRows
        .filter((item) => typeof item.day_of_week === 'number')
        .map((item) => ({
          id: item.id,
          day_of_week: item.day_of_week as number,
          start_time: item.start_time ?? null,
          end_time: item.end_time ?? null,
          consultation_mode: toConsultationMode(item.consultation_mode),
          location: item.location ?? null,
        })),
    };
  }

  /**
   * Public, unauthenticated slot lookup for `/dr/:id`.
   * Returns only availability timing + mode (never patient details).
   */
  static async getPublicSlots(
    doctorId: string,
    date: string
  ): Promise<
    Array<{
      start_at: string;
      end_at: string;
      slot_minutes: number;
      is_available: boolean;
      consultation_mode: HmsConsultationMode;
    }>
  > {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(doctorId)) {
      throw new HospitalDoctorServiceError('Doctor not found', 404);
    }

    const slots = await HospitalDoctorService.getSlots(null, doctorId, date);
    const now = Date.now();
    return slots.map(({ start_at, end_at, slot_minutes, is_available, consultation_mode }) => ({
      start_at,
      end_at,
      slot_minutes,
      // A time that has already started today cannot be booked.
      is_available: is_available && Date.parse(start_at) > now,
      consultation_mode,
    }));
  }

  /** Loads the doctor's id + organization so later writes stay tenant scoped. */
  private static async loadDoctorRow(
    organizationId: string | null,
    doctorId: string
  ): Promise<{ id: string; organization_id: string }> {
    let query = supabase
      .from('hms_doctors')
      .select('id, organization_id')
      .eq('id', doctorId);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    if (!data) throw new HospitalDoctorServiceError('Doctor not found', 404);

    return { id: data.id as string, organization_id: data.organization_id as string };
  }

  private static async assertDepartmentInOrganization(
    organizationId: string,
    departmentId: string
  ): Promise<void> {
    const { data, error } = await supabase
      .from('hms_departments')
      .select('id')
      .eq('id', departmentId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) throw new HospitalDoctorServiceError(error.message, 500);
    if (!data) {
      throw new HospitalDoctorServiceError(
        'department_id does not belong to this organization',
        400
      );
    }
  }
}
