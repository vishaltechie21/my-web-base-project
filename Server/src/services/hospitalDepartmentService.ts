import { supabase } from '../config/database.js';
import type { HmsDepartment, HmsPaginatedResult } from '../types/hospital.js';

/**
 * Clinical departments for the Hospital Management module.
 *
 * Every query is tenant scoped: `organizationId` is the tenant root id.
 * A `null` organizationId means "no tenant filter" and is only ever passed by
 * the controller for an `administrator` who did not name an organization.
 */

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** Live appointment statuses -- cancelled / no-show rows free the slot again. */
const LIVE_APPOINTMENT_STATUSES = '(cancelled,no_show)';

export class HospitalDepartmentServiceError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'HospitalDepartmentServiceError';
    this.statusCode = statusCode;
  }
}

export interface DepartmentListFilters {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  isActive?: boolean | undefined;
}

/** A single department plus the number of doctors attached to it. */
export interface HmsDepartmentDetail extends HmsDepartment {
  doctor_count: number;
}

/** Columns a client is allowed to write. `organization_id` is never one of them. */
const WRITABLE_FIELDS = [
  'name',
  'code',
  'description',
  'phone',
  'location',
  'head_doctor_id',
  'consultation_fee',
  'is_active',
] as const;

type WritableField = (typeof WRITABLE_FIELDS)[number];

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

/** Strips characters that would break PostgREST's `or(...)` filter grammar. */
function sanitizeSearchTerm(term: string): string {
  return term.replace(/[,()*\\]/g, ' ').trim();
}

function optionalText(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') {
    throw new HospitalDepartmentServiceError(`${field} must be a string`, 400);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function nonNegativeNumber(value: unknown, field: string): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new HospitalDepartmentServiceError(`${field} must be a number of 0 or more`, 400);
  }
  return parsed;
}

function buildPayload(body: Record<string, unknown>, partial: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const field of WRITABLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    const raw = body[field as WritableField];

    switch (field) {
      case 'name': {
        const name = optionalText(raw, 'name');
        if (!name) throw new HospitalDepartmentServiceError('name is required', 400);
        payload['name'] = name;
        break;
      }
      case 'consultation_fee':
        payload['consultation_fee'] = nonNegativeNumber(raw, 'consultation_fee');
        break;
      case 'is_active':
        if (typeof raw !== 'boolean') {
          throw new HospitalDepartmentServiceError('is_active must be a boolean', 400);
        }
        payload['is_active'] = raw;
        break;
      case 'head_doctor_id':
        payload['head_doctor_id'] = optionalText(raw, 'head_doctor_id');
        break;
      default:
        payload[field] = optionalText(raw, field);
        break;
    }
  }

  if (!partial && typeof payload['name'] !== 'string') {
    throw new HospitalDepartmentServiceError('name is required', 400);
  }

  return payload;
}

/** PostgREST returns an embedded aggregate as `[{ count: n }]`. */
function readEmbeddedCount(value: unknown): number {
  if (typeof value === 'number') return value;
  if (Array.isArray(value)) {
    const first = value[0];
    if (first && typeof first === 'object' && typeof (first as { count?: unknown }).count === 'number') {
      return (first as { count: number }).count;
    }
    return 0;
  }
  if (value && typeof value === 'object' && typeof (value as { count?: unknown }).count === 'number') {
    return (value as { count: number }).count;
  }
  return 0;
}

export class HospitalDepartmentService {
  /**
   * Paginated department list. One query, ordered by `name` which is covered by
   * the `(organization_id, name)` unique index.
   */
  static async list(
    organizationId: string | null,
    filters: DepartmentListFilters
  ): Promise<HmsPaginatedResult<HmsDepartment>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);

    let query = supabase
      .from('hms_departments')
      .select('*', { count: 'exact' })
      .order('name', { ascending: true })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (typeof filters.isActive === 'boolean') query = query.eq('is_active', filters.isActive);

    if (filters.search) {
      const term = sanitizeSearchTerm(filters.search);
      if (term.length > 0) {
        query = query.or(`name.ilike.%${term}%,code.ilike.%${term}%,location.ilike.%${term}%`);
      }
    }

    const { data, error, count } = await query;
    if (error) throw new HospitalDepartmentServiceError(error.message, 500);

    const total = count ?? 0;
    return {
      data: (data ?? []) as unknown as HmsDepartment[],
      total,
      page,
      limit,
      totalPages: total > 0 ? Math.ceil(total / limit) : 0,
    };
  }

  /** One department plus its doctor count, resolved in a single embedded query. */
  static async getById(organizationId: string | null, id: string): Promise<HmsDepartmentDetail> {
    let query = supabase
      .from('hms_departments')
      .select('*, doctor_count:hms_doctors!hms_doctors_department_id_fkey(count)')
      .eq('id', id);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) throw new HospitalDepartmentServiceError(error.message, 500);
    if (!data) throw new HospitalDepartmentServiceError('Department not found', 404);

    const { doctor_count, ...department } = data as Record<string, unknown>;
    return {
      ...(department as unknown as HmsDepartment),
      doctor_count: readEmbeddedCount(doctor_count),
    };
  }

  static async create(organizationId: string, body: Record<string, unknown>): Promise<HmsDepartment> {
    const payload = buildPayload(body, false);

    const { data, error } = await supabase
      .from('hms_departments')
      .insert({ ...payload, organization_id: organizationId })
      .select('*')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new HospitalDepartmentServiceError(
          'A department with this name or code already exists in this organization',
          409
        );
      }
      throw new HospitalDepartmentServiceError(error.message, 500);
    }

    return data as unknown as HmsDepartment;
  }

  static async update(
    organizationId: string | null,
    id: string,
    body: Record<string, unknown>
  ): Promise<HmsDepartment> {
    const payload = buildPayload(body, true);
    if (Object.keys(payload).length === 0) {
      throw new HospitalDepartmentServiceError('No updatable department fields were supplied', 400);
    }

    let query = supabase
      .from('hms_departments')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select('*').maybeSingle();

    if (error) {
      if (error.code === '23505') {
        throw new HospitalDepartmentServiceError(
          'A department with this name or code already exists in this organization',
          409
        );
      }
      throw new HospitalDepartmentServiceError(error.message, 500);
    }
    if (!data) throw new HospitalDepartmentServiceError('Department not found', 404);

    return data as unknown as HmsDepartment;
  }

  /**
   * Soft delete. A department that still has upcoming appointments is refused
   * with 409 rather than silently orphaning the queue.
   */
  static async deactivate(organizationId: string | null, id: string): Promise<HmsDepartment> {
    let existingQuery = supabase.from('hms_departments').select('id, is_active').eq('id', id);
    if (organizationId) existingQuery = existingQuery.eq('organization_id', organizationId);

    const { data: existing, error: existingError } = await existingQuery.maybeSingle();
    if (existingError) throw new HospitalDepartmentServiceError(existingError.message, 500);
    if (!existing) throw new HospitalDepartmentServiceError('Department not found', 404);

    let appointmentQuery = supabase
      .from('hms_appointments')
      .select('id', { count: 'exact', head: true })
      .eq('department_id', id)
      .gte('scheduled_at', new Date().toISOString())
      .not('status', 'in', LIVE_APPOINTMENT_STATUSES);

    if (organizationId) appointmentQuery = appointmentQuery.eq('organization_id', organizationId);

    const { count, error: appointmentError } = await appointmentQuery;
    if (appointmentError) throw new HospitalDepartmentServiceError(appointmentError.message, 500);

    const upcoming = count ?? 0;
    if (upcoming > 0) {
      throw new HospitalDepartmentServiceError(
        `Cannot deactivate this department: ${upcoming} upcoming appointment(s) still reference it`,
        409
      );
    }

    let updateQuery = supabase
      .from('hms_departments')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (organizationId) updateQuery = updateQuery.eq('organization_id', organizationId);

    const { data, error } = await updateQuery.select('*').maybeSingle();
    if (error) throw new HospitalDepartmentServiceError(error.message, 500);
    if (!data) throw new HospitalDepartmentServiceError('Department not found', 404);

    return data as unknown as HmsDepartment;
  }
}
