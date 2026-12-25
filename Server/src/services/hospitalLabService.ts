import { sanitizeSearchTerm, ServiceError } from '../utils/serviceHelpers.js';
import { supabase } from '../config/database.js';
import type {
  HmsLabOrder,
  HmsLabOrderItem,
  HmsLabOrderStatus,
  HmsLabOrderWithItems,
  HmsLabPriority,
  HmsLabTest,
  HmsPaginatedResult,
} from '../types/hospital.js';

/**
 * Laboratory for the Hospital Management module: test catalog, orders and
 * per-test results.
 *
 * A lab order is always a HEADER + ITEMS pair. `hms_lab_order_items` is a real
 * table, so each ordered test carries its own status, result and price snapshot.
 *
 * Every query is tenant scoped: `organizationId` is the tenant root id. A `null`
 * organizationId means "no tenant filter" and is only ever passed by the
 * controller for an `administrator` who did not name an organization.
 *
 * The Supabase JS client has no transaction support, so the order write uses a
 * COMPENSATING DELETE: if the item insert fails, the header just created is
 * deleted, because an order must never be left without its tests.
 */

const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** Attempts at allocating a unique order_no before giving up. */
const NUMBER_ATTEMPTS = 3;

export const LAB_ORDER_STATUSES: readonly HmsLabOrderStatus[] = [
  'ordered',
  'sample_collected',
  'in_progress',
  'completed',
  'cancelled',
] as const;

export const LAB_PRIORITIES: readonly HmsLabPriority[] = ['routine', 'urgent', 'stat'] as const;

/** Statuses on the pending worklist -- matches idx_hms_lab_orders_pending. */
const WORKLIST_STATUSES: readonly HmsLabOrderStatus[] = [
  'ordered',
  'sample_collected',
  'in_progress',
] as const;

/** An order is finished once no line is left open. Cancelled lines do not block it. */
const OPEN_ITEM_STATUSES = '(completed,cancelled)';

/** Clinical urgency, highest first. Plain text sorts alphabetically, which is wrong. */
const PRIORITY_RANK: Record<string, number> = { stat: 0, urgent: 1, routine: 2 };

export class HospitalLabServiceError extends ServiceError {
  constructor(message: string, statusCode = 400) {
    super(message, statusCode);
    this.name = 'HospitalLabServiceError';
  }
}

/**
 * ONE embedded select pulls the header, every ordered test and the patient /
 * doctor names, so a list of orders never fans out into a query per row.
 *
 * The FK is named explicitly because both `hms_lab_orders` and `hms_doctors`
 * reference `users` more than once (organization_id plus created_by / user_id).
 */
const LAB_ORDER_SELECT = `
  *,
  items:hms_lab_order_items(*),
  patient:hms_patients!hms_lab_orders_patient_id_fkey(id, full_name, uhid, mobile),
  doctor:hms_doctors!hms_lab_orders_doctor_id_fkey(
    id,
    specialization,
    user:users!hms_doctors_user_id_fkey(id, name)
  )
`;

/** Columns a client may write on a catalog test. organization_id is never one. */
const TEST_WRITABLE_FIELDS = [
  'name',
  'code',
  'category',
  'sample_type',
  'description',
  'price',
  'turnaround_hours',
  'reference_range',
  'unit',
  'is_active',
] as const;

type TestWritableField = (typeof TEST_WRITABLE_FIELDS)[number];

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------
export interface LabTestListFilters {
  page?: number | undefined;
  limit?: number | undefined;
  search?: string | undefined;
  category?: string | undefined;
  isActive?: boolean | undefined;
}

export interface LabOrderListFilters {
  page?: number | undefined;
  limit?: number | undefined;
  patientId?: string | undefined;
  doctorId?: string | undefined;
  status?: string | undefined;
  priority?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}

export interface LabOrderItemInput {
  lab_test_id?: string | null | undefined;
  test_name?: string | null | undefined;
  price?: number | null | undefined;
}

export interface CreateLabOrderInput {
  patient_id?: string | undefined;
  doctor_id?: string | null | undefined;
  appointment_id?: string | null | undefined;
  prescription_id?: string | null | undefined;
  priority?: HmsLabPriority | undefined;
  ordered_at?: string | null | undefined;
  notes?: string | null | undefined;
  items?: LabOrderItemInput[] | undefined;
}

export interface LabResultInput {
  result_value?: string | null | undefined;
  result_unit?: string | null | undefined;
  reference_range?: string | null | undefined;
  is_abnormal?: boolean | null | undefined;
  result_notes?: string | null | undefined;
}

export interface LabResultOutcome {
  item: HmsLabOrderItem;
  /** True when this result closed the last open line and completed the order. */
  order_completed: boolean;
}

/** A row as PostgREST returns it, with the embedded relations attached. */
interface LabOrderRow extends HmsLabOrder {
  items?: HmsLabOrderItem[] | null;
  patient?: { id: string; full_name: string | null; uhid: string | null } | null;
  doctor?: { id: string; user?: { id: string; name: string | null } | null } | null;
}

interface PreparedLabItem {
  lab_test_id: string | null;
  test_name: string;
  price: number;
  reference_range: string | null;
  result_unit: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Tenant scoping. `administrator` may name one organization explicitly and sees
 * every organization when the param is omitted (null = no tenant filter).
 * Everyone else is pinned to their own tenant.
 */
export function resolveLabScope(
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

export function isLabOrderStatus(value: unknown): value is HmsLabOrderStatus {
  return typeof value === 'string' && (LAB_ORDER_STATUSES as readonly string[]).includes(value);
}

export function isLabPriority(value: unknown): value is HmsLabPriority {
  return typeof value === 'string' && (LAB_PRIORITIES as readonly string[]).includes(value);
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
    throw new HospitalLabServiceError(`Invalid date: ${date}`, 400);
  }
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

/** Strips characters that would break PostgREST's `or(...)` filter grammar. */
function mapLabOrder(row: LabOrderRow): HmsLabOrderWithItems {
  const { items, patient, doctor, ...header } = row;
  return {
    ...header,
    items: [...(items || [])].sort((a, b) => a.line_no - b.line_no),
    patient_name: patient?.full_name ?? null,
    doctor_name: doctor?.user?.name ?? null,
  };
}

function optionalText(value: unknown, field: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') {
    throw new HospitalLabServiceError(`${field} must be a string`, 400);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function buildTestPayload(body: Record<string, unknown>, partial: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {};

  for (const field of TEST_WRITABLE_FIELDS as readonly TestWritableField[]) {
    if (!(field in body)) continue;
    const value = body[field];

    if (field === 'price') {
      const price = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(price) || price < 0) {
        throw new HospitalLabServiceError('price must be a number of 0 or more', 400);
      }
      payload.price = price;
    } else if (field === 'turnaround_hours') {
      const hours = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(hours) || hours <= 0) {
        throw new HospitalLabServiceError('turnaround_hours must be greater than 0', 400);
      }
      payload.turnaround_hours = Math.trunc(hours);
    } else if (field === 'is_active') {
      payload.is_active = value === true || value === 'true';
    } else if (field === 'name') {
      const name = optionalText(value, 'name');
      if (!name) throw new HospitalLabServiceError('name is required', 400);
      payload.name = name;
    } else {
      payload[field] = optionalText(value, field);
    }
  }

  if (!partial && !payload.name) {
    throw new HospitalLabServiceError('name is required', 400);
  }

  return payload;
}

export class HospitalLabService {
  // -------------------------------------------------------------------------
  // Catalog
  // -------------------------------------------------------------------------

  /**
   * Paginated test catalog. Ordered by name, backed by the unique index on
   * (organization_id, name).
   */
  static async listTests(
    filters: LabTestListFilters,
    organizationId: string | null
  ): Promise<HmsPaginatedResult<HmsLabTest>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);

    let query = supabase
      .from('hms_lab_tests')
      .select('*', { count: 'exact' })
      .order('name', { ascending: true })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (filters.category) query = query.eq('category', filters.category);
    if (filters.isActive !== undefined) query = query.eq('is_active', filters.isActive);

    if (filters.search) {
      const term = sanitizeSearchTerm(filters.search);
      if (term) {
        query = query.or(`name.ilike.%${term}%,code.ilike.%${term}%,category.ilike.%${term}%`);
      }
    }

    const { data, error, count } = await query;
    if (error) {
      throw new HospitalLabServiceError(`Failed to list lab tests: ${error.message}`, 500);
    }

    const total = count || 0;
    return {
      data: (data as unknown as HmsLabTest[]) || [],
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  static async createTest(
    body: Record<string, unknown>,
    organizationId: string
  ): Promise<HmsLabTest> {
    const payload = buildTestPayload(body, false);

    const { data, error } = await supabase
      .from('hms_lab_tests')
      .insert({
        ...payload,
        organization_id: organizationId,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      // UNIQUE (organization_id, name) and the partial unique index on code.
      if (error.code === '23505') {
        throw new HospitalLabServiceError(
          'A lab test with this name or code already exists',
          409
        );
      }
      throw new HospitalLabServiceError(`Failed to create lab test: ${error.message}`, 500);
    }

    return data as HmsLabTest;
  }

  static async updateTest(
    id: string,
    body: Record<string, unknown>,
    organizationId: string | null
  ): Promise<HmsLabTest | null> {
    const payload = buildTestPayload(body, true);
    if (Object.keys(payload).length === 0) {
      throw new HospitalLabServiceError('No updatable fields were supplied', 400);
    }

    let query = supabase
      .from('hms_lab_tests')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select().maybeSingle();
    if (error) {
      if (error.code === '23505') {
        throw new HospitalLabServiceError(
          'A lab test with this name or code already exists',
          409
        );
      }
      throw new HospitalLabServiceError(`Failed to update lab test: ${error.message}`, 500);
    }
    if (!data) return null;

    return data as HmsLabTest;
  }

  /** Soft delete: catalog rows stay so historical orders keep their reference. */
  static async deactivateTest(
    id: string,
    organizationId: string | null
  ): Promise<HmsLabTest | null> {
    let query = supabase
      .from('hms_lab_tests')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', id);

    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select().maybeSingle();
    if (error) {
      throw new HospitalLabServiceError(`Failed to deactivate lab test: ${error.message}`, 500);
    }
    if (!data) return null;

    return data as HmsLabTest;
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  /**
   * `LAB` + YYYYMMDD + a 4-digit per-day sequence, unique per organization.
   *
   * Derived from today's row count. Concurrent writers can compute the same
   * number, so the caller does NOT pre-check with a SELECT (which races): it
   * leans on UNIQUE (organization_id, order_no) and retries on Postgres error
   * 23505. `attempt` nudges the sequence forward so a retry does not recompute
   * the number that just collided.
   */
  private static async nextOrderNo(organizationId: string, attempt: number): Promise<string> {
    const today = todayIso();

    const { count, error } = await supabase
      .from('hms_lab_orders')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', `${today}T00:00:00.000Z`)
      .lt('created_at', `${addDays(today, 1)}T00:00:00.000Z`);

    if (error) {
      throw new HospitalLabServiceError(
        `Failed to generate lab order number: ${error.message}`,
        500
      );
    }

    const sequence = (count || 0) + 1 + attempt;
    return `LAB${today.replace(/-/g, '')}${String(sequence).padStart(4, '0')}`;
  }

  /**
   * Paginated order list with items and names in the same round trip.
   * Ordered on (organization_id, ordered_at DESC) -- idx_hms_lab_orders_org_ordered.
   */
  static async listOrders(
    filters: LabOrderListFilters,
    organizationId: string | null
  ): Promise<HmsPaginatedResult<HmsLabOrderWithItems>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);

    let query = supabase
      .from('hms_lab_orders')
      .select(LAB_ORDER_SELECT, { count: 'exact' })
      .order('ordered_at', { ascending: false })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (filters.patientId) query = query.eq('patient_id', filters.patientId);
    if (filters.doctorId) query = query.eq('doctor_id', filters.doctorId);
    if (filters.status) query = query.eq('status', filters.status);
    if (filters.priority) query = query.eq('priority', filters.priority);
    if (filters.from) query = query.gte('ordered_at', filters.from);
    if (filters.to) query = query.lte('ordered_at', filters.to);

    const { data, error, count } = await query;
    if (error) {
      throw new HospitalLabServiceError(`Failed to list lab orders: ${error.message}`, 500);
    }

    const rows = (data as unknown as LabOrderRow[]) || [];
    const total = count || 0;

    return {
      data: rows.map(mapLabOrder),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * The pending lab worklist: status IN ('ordered', 'sample_collected',
   * 'in_progress'), served by the partial index idx_hms_lab_orders_pending
   * (organization_id, status, ordered_at).
   *
   * PostgREST cannot ORDER BY a CASE expression, and `priority` is plain text
   * that sorts alphabetically. Sorting it descending in the database already
   * puts 'routine' last and keeps pagination deterministic; the returned page is
   * then re-ranked stat > urgent > routine in memory.
   */
  static async getWorklist(
    filters: LabOrderListFilters,
    organizationId: string | null
  ): Promise<HmsPaginatedResult<HmsLabOrderWithItems>> {
    const { page, limit, from, to } = resolvePagination(filters.page, filters.limit);

    let query = supabase
      .from('hms_lab_orders')
      .select(LAB_ORDER_SELECT, { count: 'exact' })
      .in('status', WORKLIST_STATUSES as readonly string[])
      .order('priority', { ascending: false })
      .order('ordered_at', { ascending: true })
      .range(from, to);

    if (organizationId) query = query.eq('organization_id', organizationId);
    if (filters.patientId) query = query.eq('patient_id', filters.patientId);
    if (filters.doctorId) query = query.eq('doctor_id', filters.doctorId);
    if (filters.priority) query = query.eq('priority', filters.priority);
    if (filters.status) query = query.eq('status', filters.status);

    const { data, error, count } = await query;
    if (error) {
      throw new HospitalLabServiceError(`Failed to load lab worklist: ${error.message}`, 500);
    }

    const rows = (data as unknown as LabOrderRow[]) || [];
    const total = count || 0;

    const ordered = rows.map(mapLabOrder).sort((a, b) => {
      const rankA = PRIORITY_RANK[a.priority] ?? 99;
      const rankB = PRIORITY_RANK[b.priority] ?? 99;
      if (rankA !== rankB) return rankA - rankB;
      return String(a.ordered_at).localeCompare(String(b.ordered_at));
    });

    return {
      data: ordered,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** One order with its tests, patient name and doctor name. */
  static async getOrderById(
    id: string,
    organizationId: string | null
  ): Promise<HmsLabOrderWithItems | null> {
    let query = supabase.from('hms_lab_orders').select(LAB_ORDER_SELECT).eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new HospitalLabServiceError(`Failed to load lab order: ${error.message}`, 500);
    }
    if (!data) return null;

    return mapLabOrder(data as unknown as LabOrderRow);
  }

  /**
   * Resolves the ordered tests against the catalog in ONE batched read and
   * snapshots the price. The snapshot is deliberate: an order's total must not
   * move when the catalog price changes later, so nothing re-reads it.
   */
  private static async prepareOrderItems(
    items: LabOrderItemInput[],
    organizationId: string
  ): Promise<PreparedLabItem[]> {
    const testIds = Array.from(
      new Set(
        items
          .map((item) => item.lab_test_id)
          .filter((value): value is string => typeof value === 'string' && value.trim() !== '')
      )
    );

    const catalog = new Map<
      string,
      { id: string; name: string; price: number; reference_range: string | null; unit: string | null }
    >();

    if (testIds.length > 0) {
      // One `.in()` read for every referenced test -- never one query per item.
      const { data, error } = await supabase
        .from('hms_lab_tests')
        .select('id, name, price, reference_range, unit')
        .eq('organization_id', organizationId)
        .in('id', testIds);

      if (error) {
        throw new HospitalLabServiceError(`Failed to load lab tests: ${error.message}`, 500);
      }

      for (const row of (data as unknown as {
        id: string;
        name: string;
        price: number;
        reference_range: string | null;
        unit: string | null;
      }[]) || []) {
        catalog.set(row.id, row);
      }

      const missing = testIds.filter((testId) => !catalog.has(testId));
      if (missing.length > 0) {
        throw new HospitalLabServiceError(
          `Unknown lab test(s) for this organization: ${missing.join(', ')}`,
          400
        );
      }
    }

    return items.map((item, index) => {
      const testId =
        typeof item.lab_test_id === 'string' && item.lab_test_id.trim() !== ''
          ? item.lab_test_id.trim()
          : null;
      const catalogTest = testId ? catalog.get(testId) : undefined;

      const testName =
        (typeof item.test_name === 'string' ? item.test_name.trim() : '') ||
        catalogTest?.name ||
        '';

      if (!testName) {
        throw new HospitalLabServiceError(
          `Item ${index + 1}: test_name is required when lab_test_id is not supplied`,
          400
        );
      }

      // Catalog price wins when the test is a catalog test; an ad-hoc line may
      // carry its own price.
      const rawPrice = catalogTest ? catalogTest.price : item.price;
      const price = Number(rawPrice);

      return {
        lab_test_id: testId,
        test_name: testName,
        price: Number.isFinite(price) && price >= 0 ? price : 0,
        reference_range: catalogTest?.reference_range ?? null,
        result_unit: catalogTest?.unit ?? null,
      };
    });
  }

  /** Insert the header, then every ordered test in ONE batched insert. */
  static async createOrder(
    input: CreateLabOrderInput,
    organizationId: string,
    userId: string
  ): Promise<HmsLabOrderWithItems | null> {
    const patientId = typeof input.patient_id === 'string' ? input.patient_id.trim() : '';
    if (!patientId) {
      throw new HospitalLabServiceError('patient_id is required', 400);
    }
    if (!Array.isArray(input.items) || input.items.length === 0) {
      throw new HospitalLabServiceError('A lab order must have at least one test', 400);
    }
    if (input.priority !== undefined && !isLabPriority(input.priority)) {
      throw new HospitalLabServiceError(
        `priority must be one of: ${LAB_PRIORITIES.join(', ')}`,
        400
      );
    }

    // Prices are resolved before the header exists, so a bad payload never
    // creates a header that has to be compensated away.
    const prepared = await this.prepareOrderItems(input.items, organizationId);
    const totalAmount = prepared.reduce((sum, item) => sum + item.price, 0);

    let header: HmsLabOrder | null = null;

    for (let attempt = 0; attempt < NUMBER_ATTEMPTS; attempt += 1) {
      const orderNo = await this.nextOrderNo(organizationId, attempt);

      const { data, error } = await supabase
        .from('hms_lab_orders')
        .insert({
          organization_id: organizationId,
          order_no: orderNo,
          patient_id: patientId,
          doctor_id: input.doctor_id ?? null,
          appointment_id: input.appointment_id ?? null,
          prescription_id: input.prescription_id ?? null,
          status: 'ordered',
          priority: input.priority || 'routine',
          ordered_at: input.ordered_at || new Date().toISOString(),
          total_amount: totalAmount,
          notes: input.notes ?? null,
          created_by: userId,
          updated_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (!error && data) {
        header = data as HmsLabOrder;
        break;
      }

      // 23505 = unique violation on (organization_id, order_no): another writer
      // took that number. Recompute and retry rather than pre-check.
      if (error && error.code === '23505' && attempt < NUMBER_ATTEMPTS - 1) continue;

      throw new HospitalLabServiceError(
        `Failed to create lab order: ${error?.message || 'unknown error'}`,
        500
      );
    }

    if (!header) {
      throw new HospitalLabServiceError(
        'Failed to create lab order: could not allocate an order number',
        409
      );
    }

    const created = header;
    const itemRows = prepared.map((item, index) => ({
      organization_id: organizationId,
      lab_order_id: created.id,
      lab_test_id: item.lab_test_id,
      line_no: index + 1,
      test_name: item.test_name,
      price: item.price,
      reference_range: item.reference_range,
      result_unit: item.result_unit,
      status: 'ordered',
      updated_at: new Date().toISOString(),
    }));

    const { error: itemsError } = await supabase.from('hms_lab_order_items').insert(itemRows);

    if (itemsError) {
      // No transactions in the Supabase JS client, so compensate: delete the
      // header just created rather than leave an order with no tests.
      await supabase
        .from('hms_lab_orders')
        .delete()
        .eq('id', created.id)
        .eq('organization_id', organizationId);
      throw new HospitalLabServiceError(
        `Failed to create lab order items: ${itemsError.message}`,
        500
      );
    }

    return this.getOrderById(created.id, organizationId);
  }

  /**
   * Advance an order's status, stamping sample_collected_at / completed_at as
   * the order moves through the lab.
   */
  static async updateOrderStatus(
    id: string,
    status: HmsLabOrderStatus,
    organizationId: string | null
  ): Promise<HmsLabOrder | null> {
    let currentQuery = supabase
      .from('hms_lab_orders')
      .select('id, status, sample_collected_at, completed_at')
      .eq('id', id);

    if (organizationId) currentQuery = currentQuery.eq('organization_id', organizationId);

    const { data: current, error: currentError } = await currentQuery.maybeSingle();
    if (currentError) {
      throw new HospitalLabServiceError(`Failed to load lab order: ${currentError.message}`, 500);
    }
    if (!current) return null;

    const existing = current as Pick<
      HmsLabOrder,
      'id' | 'status' | 'sample_collected_at' | 'completed_at'
    >;
    const now = new Date().toISOString();
    const patch: Record<string, unknown> = { status, updated_at: now };

    if (status === 'sample_collected' || status === 'in_progress' || status === 'completed') {
      // Work cannot start before the sample was taken, so backfill the stamp.
      patch.sample_collected_at = existing.sample_collected_at || now;
    }
    if (status === 'completed') {
      patch.completed_at = existing.completed_at || now;
    } else if (status === 'ordered' || status === 'sample_collected' || status === 'in_progress') {
      // Reopened: it is no longer finished.
      patch.completed_at = null;
    }

    let query = supabase.from('hms_lab_orders').update(patch).eq('id', id);
    if (organizationId) query = query.eq('organization_id', organizationId);

    const { data, error } = await query.select().maybeSingle();
    if (error) {
      throw new HospitalLabServiceError(
        `Failed to update lab order status: ${error.message}`,
        500
      );
    }
    if (!data) return null;

    return data as HmsLabOrder;
  }

  /**
   * Record the result for one ordered test and close the parent order when it
   * was the last open line.
   */
  static async recordItemResult(
    itemId: string,
    input: LabResultInput,
    organizationId: string | null,
    userId: string
  ): Promise<LabResultOutcome | null> {
    let itemQuery = supabase
      .from('hms_lab_order_items')
      .select('id, lab_order_id, organization_id')
      .eq('id', itemId);

    if (organizationId) itemQuery = itemQuery.eq('organization_id', organizationId);

    const { data: existing, error: existingError } = await itemQuery.maybeSingle();
    if (existingError) {
      throw new HospitalLabServiceError(
        `Failed to load lab order item: ${existingError.message}`,
        500
      );
    }
    if (!existing) return null;

    const target = existing as { id: string; lab_order_id: string; organization_id: string };
    const now = new Date().toISOString();

    const patch: Record<string, unknown> = {
      status: 'completed',
      resulted_at: now,
      resulted_by: userId,
      updated_at: now,
    };
    if (input.result_value !== undefined) patch.result_value = input.result_value;
    if (input.result_unit !== undefined) patch.result_unit = input.result_unit;
    if (input.reference_range !== undefined) patch.reference_range = input.reference_range;
    if (input.is_abnormal !== undefined) patch.is_abnormal = input.is_abnormal;
    if (input.result_notes !== undefined) patch.result_notes = input.result_notes;

    const { data: updated, error: updateError } = await supabase
      .from('hms_lab_order_items')
      .update(patch)
      .eq('id', itemId)
      .eq('organization_id', target.organization_id)
      .select()
      .maybeSingle();

    if (updateError) {
      throw new HospitalLabServiceError(
        `Failed to save lab result: ${updateError.message}`,
        500
      );
    }
    if (!updated) return null;

    // ONE aggregate query decides whether the order is finished -- never a loop
    // over the order's items.
    const { count, error: openError } = await supabase
      .from('hms_lab_order_items')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', target.organization_id)
      .eq('lab_order_id', target.lab_order_id)
      .not('status', 'in', OPEN_ITEM_STATUSES);

    if (openError) {
      throw new HospitalLabServiceError(
        `Failed to check lab order completion: ${openError.message}`,
        500
      );
    }

    let orderCompleted = false;
    if ((count || 0) === 0) {
      const { error: completeError } = await supabase
        .from('hms_lab_orders')
        .update({ status: 'completed', completed_at: now, updated_at: now })
        .eq('id', target.lab_order_id)
        .eq('organization_id', target.organization_id)
        .neq('status', 'completed');

      if (completeError) {
        throw new HospitalLabServiceError(
          `Failed to complete lab order: ${completeError.message}`,
          500
        );
      }
      orderCompleted = true;
    }

    return { item: updated as HmsLabOrderItem, order_completed: orderCompleted };
  }
}
