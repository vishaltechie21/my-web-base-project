/**
 * Hospital Management (HMS) -- laboratory: test catalogue, orders, results and
 * approved reports.
 *
 * The bill of an order is made and cancelled by HospitalBillingService. The
 * rules for packages, ranges and flags are in hospitalLabResults.ts.
 *
 * There are no transactions here, so writes are ordered to fail safely: an
 * order that cannot be billed is taken back out, and a report is what its
 * approved version says, never the rows that can still be edited.
 *
 * Every query is limited to the caller's organization. A scope without one is
 * an `administrator` who did not name an organization, and may only read.
 */

import { supabase } from '../config/database.js';
import type {
  HmsLabBill,
  HmsLabCriticalLog,
  HmsLabCriticalMethod,
  HmsLabHistoryAction,
  HmsLabHistoryChange,
  HmsLabOrder,
  HmsLabOrderItem,
  HmsLabOrderWithItems,
  HmsLabParameter,
  HmsLabReportVersion,
  HmsLabResultHistoryEntry,
  HmsLabSignatory,
  HmsLabTest,
  HmsLabWorklistSummary,
  HmsPaginatedResult,
} from '../types/hospital.js';
import { toServiceError, type DatabaseError } from '../utils/databaseErrors.js';
import { paginate, resolvePage, sanitizeSearch, ServiceError } from '../utils/serviceHelpers.js';
import { HospitalBillingService } from './hospitalBillingService.js';
import {
  ageLabel,
  ageOn,
  fieldsFor,
  orderLines,
  readParameters,
  readResults,
  type OrderableTest,
  type PatientFacts,
} from './hospitalLabResults.js';
import { requireOrganizationId, type HospitalScope } from './hospitalPharmacyService.js';

type Json = Record<string, unknown>;

/** Where the lab's columns and functions come from. */
export const LAB_MIGRATION = 'migrations_old/104_hospital_lab_reports.sql';
export const LAB_UPDATE_MIGRATION = 'migrations_old/105_vishray_lab_simple_updates.sql';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The catalogue is loaded whole by the screens that search it. */
const MAX_TESTS = 1000;
/** Attempts at a free order number before giving up. */
const NUMBER_ATTEMPTS = 3;
const CRITICAL_METHODS: readonly HmsLabCriticalMethod[] = ['phone', 'in_person', 'whatsapp', 'sms', 'other'];
const ORDERABLE_SELECT = 'id, name, price, is_active, needs_review, package_test_ids, sample_type, method';
/** Every open order fits on the worklist, up to this many. */
const MAX_WORKLIST = 200;
const MAX_SIGNATURE = 200_000;

/** Matches idx_hms_lab_orders_pending. */
const OPEN_STATUSES = ['ordered', 'sample_collected', 'in_progress'];
const STATUSES = [...OPEN_STATUSES, 'completed', 'cancelled'];
const PRIORITIES = ['stat', 'urgent', 'routine'];

/** Everything but `parameters`, which only one test at a time needs. */
const TEST_LIST_SELECT =
  'id, organization_id, name, code, category, sample_type, method, description, price, turnaround_hours, package_test_ids, needs_review, is_active, created_at, updated_at';

/** The foreign keys are named because these tables are linked more than once. */
const ORDER_LINKS = `
  *,
  doctor:hms_doctors!hms_lab_orders_doctor_id_fkey(id, user:users!hms_doctors_user_id_fkey(id, name)),
  bills:hms_invoices!hms_invoices_lab_order_id_fkey(id, invoice_no, grand_total, amount_paid, amount_due, payment_status, cancelled_at)
`;
const PATIENT_FIELDS = 'id, full_name, uhid, mobile, gender, date_of_birth, age_years';

/** One query for a page of orders: names, tests and what is still to pay. */
const ORDER_LIST_SELECT = `
  ${ORDER_LINKS},
  patient:hms_patients!hms_lab_orders_patient_id_fkey(${PATIENT_FIELDS}),
  items:hms_lab_order_items(id, line_no, test_name, package_name, status, is_abnormal)
`;
const ORDER_DETAIL_SELECT = `
  ${ORDER_LINKS},
  patient:hms_patients!hms_lab_orders_patient_id_fkey(${PATIENT_FIELDS}),
  items:hms_lab_order_items(*, test:hms_lab_tests!hms_lab_order_items_lab_test_id_fkey(parameters, description)),
  versions:hms_lab_report_versions(
    version_no, items, reason, approver_name, approver_qualification, approver_registration_no, approved_at,
    signatory:hms_lab_signatories(signature)
  )
`;

type ItemRow = HmsLabOrderItem & { test?: { parameters: HmsLabParameter[]; description: string | null } | null };
type VersionRow = HmsLabReportVersion & { signatory?: { signature: string | null } | null };

interface OrderRow extends HmsLabOrder {
  patient?: (PatientFacts & { full_name: string | null; uhid: string | null; mobile: string | null }) | null;
  doctor?: { user?: { name: string | null } | null } | null;
  bills?: Array<HmsLabBill & { cancelled_at: string | null }> | null;
  items?: ItemRow[] | null;
  versions?: VersionRow[] | null;
}

/** Records a new order may point at. Each must belong to the same hospital. */
const LINKS = [
  ['patient_id', 'hms_patients', 'Patient'],
  ['doctor_id', 'hms_doctors', 'Doctor'],
  ['appointment_id', 'hms_appointments', 'Appointment'],
  ['prescription_id', 'hms_prescriptions', 'Prescription'],
] as const;

const LOCKED = 'This report is approved and locked. The pathologist can reopen it to change a result.';

const refuse = (message: string, status = 400): never => {
  throw new ServiceError(message, status);
};
const explain = (error: DatabaseError) => toServiceError(error, LAB_MIGRATION);

function text(value: unknown, limit = 300): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
}

function idsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.map(String);
  if (!ids.every((id) => UUID.test(id))) refuse('One of the tests was not found');
  return ids;
}

/** Names, the open bill and the patient's age, on the order itself. */
function toOrder(row: OrderRow): HmsLabOrderWithItems {
  const { patient, doctor, bills, items, versions, ...order } = row;
  const bill = bills?.find((entry) => !entry.cancelled_at);
  return {
    ...order,
    patient_name: patient?.full_name ?? null,
    patient_uhid: patient?.uhid ?? null,
    patient_mobile: patient?.mobile ?? null,
    patient_gender: (patient?.gender as HmsLabOrderWithItems['patient_gender']) ?? null,
    patient_age: patient ? ageLabel(ageOn(patient, sampleTime(order))) : null,
    doctor_name: doctor?.user?.name ?? null,
    bill: bill ?? null,
    items: [...(items ?? [])].sort((a, b) => a.line_no - b.line_no).map(({ test: _test, ...item }) => item),
    ...(versions && {
      versions: [...versions]
        .sort((a, b) => b.version_no - a.version_no)
        .map(({ signatory, ...version }) => ({ ...version, signature: signatory?.signature ?? null })),
    }),
  };
}

const isOpen = (order: Pick<HmsLabOrder, 'status'>) => OPEN_STATUSES.includes(order.status);

/** Today in India, where every hospital using this is. */
const todayInIndia = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** Ranges go by the patient's age when the sample was taken. */
function sampleTime(order: Pick<HmsLabOrder, 'sample_collected_at' | 'ordered_at'>): Date {
  return new Date(order.sample_collected_at ?? order.ordered_at);
}

// ---------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------

const TEST_TEXT = { code: 30, category: 80, sample_type: 80, method: 120, description: 500 } as const;

/** Checks what the test form sent. Only the fields it sent are written. */
function readTest(input: Json, isNew: boolean): Json {
  const row: Json = {};
  if (isNew || 'name' in input) {
    row['name'] = text(input['name'], 160) ?? refuse('Enter the name of the test');
  }
  for (const [key, limit] of Object.entries(TEST_TEXT)) {
    if (key in input) row[key] = text(input[key], limit);
  }
  if ('price' in input) {
    const price = Number(input['price']);
    if (!Number.isFinite(price) || price < 0) refuse('The price must be 0 or more');
    row['price'] = Math.round(price * 100) / 100;
  }
  if ('turnaround_hours' in input) {
    const hours = Math.trunc(Number(input['turnaround_hours']));
    if (!(hours > 0)) refuse('Turnaround hours must be more than 0');
    row['turnaround_hours'] = hours;
  }
  if ('is_active' in input) row['is_active'] = input['is_active'] === true;
  if ('needs_review' in input) row['needs_review'] = input['needs_review'] === true;
  if (isNew || 'parameters' in input || 'package_test_ids' in input) {
    const members = [...new Set(idsOf(input['package_test_ids']))];
    row['package_test_ids'] = members;
    row['parameters'] = members.length > 0 ? [] : readParameters(input['parameters']);
    if (members.length === 0 && (row['parameters'] as unknown[]).length === 0) {
      refuse('Add at least one value this test reports, or the tests of the package');
    }
  }
  return row;
}

function testWriteError(error: DatabaseError): unknown {
  return error.code === '23505' ? new ServiceError('A lab test with this name or code already exists', 409) : explain(error);
}

export class HospitalLabService {
  static async listTests(scope: HospitalScope, query: Json): Promise<HmsPaginatedResult<HmsLabTest>> {
    const page = resolvePage({ page: query['page'], limit: query['limit'] }, MAX_TESTS);
    let request = supabase
      .from('hms_lab_tests')
      .select(TEST_LIST_SELECT, { count: 'exact' })
      .order('name', { ascending: true })
      .range(page.from, page.to);
    if (scope.organizationId) request = request.eq('organization_id', scope.organizationId);
    const { data, error, count } = await request;
    if (error) throw explain(error);
    return paginate((data ?? []) as unknown as HmsLabTest[], count ?? 0, page);
  }

  static async getTest(scope: HospitalScope, id: string): Promise<HmsLabTest> {
    const { data, error } = await supabase
      .from('hms_lab_tests')
      .select(`${TEST_LIST_SELECT}, parameters`)
      .eq('id', id)
      .eq('organization_id', requireOrganizationId(scope))
      .maybeSingle();
    if (error) throw explain(error);
    return (data as unknown as HmsLabTest) ?? refuse('Lab test not found', 404);
  }

  /** `mayReview`: only someone who approves reports may mark ranges as checked. */
  static async saveTest(scope: HospitalScope, input: Json, mayReview: boolean, id?: string): Promise<HmsLabTest> {
    const organizationId = requireOrganizationId(scope);
    const row = readTest(input, !id);
    if (!mayReview) delete row['needs_review'];

    const members = row['package_test_ids'] as string[] | undefined;
    if (members?.length) {
      const { data, error } = await supabase
        .from('hms_lab_tests')
        .select('id, package_test_ids')
        .eq('organization_id', organizationId)
        .in('id', members);
      if (error) throw explain(error);
      const usable = (data ?? []).filter((test) => test.id !== id && test.package_test_ids.length === 0);
      if (usable.length !== members.length) refuse('A package can only hold single tests from your list');
    }

    const table = supabase.from('hms_lab_tests');
    const { data, error } = await (id
      ? table.update(row).eq('id', id).eq('organization_id', organizationId)
      : table.insert({ ...row, organization_id: organizationId })
    )
      .select('*')
      .maybeSingle();
    if (error) throw testWriteError(error);
    return (data as HmsLabTest) ?? refuse('Lab test not found', 404);
  }

  /**
   * Copies tests from the ready list. Each waits for its ranges to be checked.
   * Names already in the catalogue are left alone.
   */
  static async addReadyTests(scope: HospitalScope, input: unknown): Promise<{ added: number }> {
    const organizationId = requireOrganizationId(scope);
    if (!Array.isArray(input) || input.length === 0 || input.length > 300) refuse('Choose the tests to add');

    const { data, error } = await supabase
      .from('hms_lab_tests')
      .select('id, name, code')
      .eq('organization_id', organizationId);
    if (error) throw explain(error);
    const idByName = new Map((data ?? []).map((test) => [test.name.toLowerCase(), test.id as string]));
    const codes = new Set((data ?? []).map((test) => test.code));

    const fresh = (input as Json[]).filter((test) => !idByName.has(String(test['name']).trim().toLowerCase()));
    const insert = async (rows: Json[]) => {
      if (rows.length === 0) return;
      const saved = await supabase
        .from('hms_lab_tests')
        .insert(
          rows.map((test) => {
            const row = readTest(test, true);
            if (codes.has(row['code'] as string)) row['code'] = null;
            return { ...row, needs_review: true, organization_id: organizationId };
          })
        )
        .select('id, name');
      if (saved.error) throw testWriteError(saved.error);
      for (const test of saved.data ?? []) idByName.set(test.name.toLowerCase(), test.id);
    };

    await insert(fresh.filter((test) => !Array.isArray(test['tests'])));
    // Packages name their tests, which exist by now.
    await insert(
      fresh
        .filter((test) => Array.isArray(test['tests']))
        .map((test) => ({
          ...test,
          package_test_ids: (test['tests'] as string[]).flatMap((name) => idByName.get(name.toLowerCase()) ?? []),
        }))
    );
    return { added: fresh.length };
  }

  // -------------------------------------------------------------------------
  // Orders
  // -------------------------------------------------------------------------

  static async listOrders(scope: HospitalScope, query: Json): Promise<HmsPaginatedResult<HmsLabOrderWithItems>> {
    const page = resolvePage({ page: query['page'], limit: query['limit'] });
    const search = sanitizeSearch(query['search']);
    // An order number is searched on the order, anything else on the patient.
    const byPatient = search !== null && !/^lab\d*$/i.test(search);

    let request = supabase
      .from('hms_lab_orders')
      .select(byPatient ? ORDER_LIST_SELECT.replace('_patient_id_fkey(', '_patient_id_fkey!inner(') : ORDER_LIST_SELECT, {
        count: 'exact',
      })
      .order('ordered_at', { ascending: false })
      .range(page.from, page.to);

    if (scope.organizationId) request = request.eq('organization_id', scope.organizationId);
    if (search && byPatient) {
      request = request.or(`full_name.ilike.%${search}%,uhid.ilike.%${search}%,mobile.ilike.%${search}%`, {
        referencedTable: 'patient',
      });
    } else if (search) {
      request = request.ilike('order_no', `%${search}%`);
    }
    const patientId = text(query['patientId']);
    if (patientId) request = request.eq('patient_id', patientId);
    const status = text(query['status']);
    if (status === 'ready') request = request.eq('status', 'in_progress').not('results_ready_at', 'is', null);
    else if (status && STATUSES.includes(status)) request = request.eq('status', status);
    const priority = text(query['priority']);
    if (priority && PRIORITIES.includes(priority)) request = request.eq('priority', priority);
    const from = text(query['from']);
    if (from) request = request.gte('ordered_at', `${from}T00:00:00+05:30`);
    const to = text(query['to']);
    if (to) request = request.lte('ordered_at', `${to}T23:59:59.999+05:30`);

    const { data, error, count } = await request;
    if (error) throw explain(error);
    return paginate(((data ?? []) as unknown as OrderRow[]).map(toOrder), count ?? 0, page);
  }

  /** Every open order, most urgent first. */
  static async worklist(scope: HospitalScope): Promise<HmsLabOrderWithItems[]> {
    let request = supabase
      .from('hms_lab_orders')
      .select(ORDER_LIST_SELECT)
      .in('status', OPEN_STATUSES)
      .order('ordered_at', { ascending: true })
      .limit(MAX_WORKLIST);
    if (scope.organizationId) request = request.eq('organization_id', scope.organizationId);
    const { data, error } = await request;
    if (error) throw explain(error);
    // `priority` is a word, so the database cannot put it in order of urgency.
    return ((data ?? []) as unknown as OrderRow[])
      .map(toOrder)
      .sort((a, b) => PRIORITIES.indexOf(a.priority) - PRIORITIES.indexOf(b.priority));
  }

  private static async loadOrder(organizationId: string, id: string): Promise<OrderRow> {
    if (!UUID.test(id)) refuse('Lab order not found', 404);
    const { data, error } = await supabase
      .from('hms_lab_orders')
      .select(ORDER_DETAIL_SELECT)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (error) throw explain(error);
    return (data as unknown as OrderRow) ?? refuse('Lab order not found', 404);
  }

  private static fieldsOf(order: OrderRow, item: ItemRow) {
    const parameters = item.test?.parameters ?? [];
    return fieldsFor(
      parameters.length > 0 ? parameters : [{ id: item.id, name: item.test_name, type: 'text', ranges: [] }],
      item.results,
      order.patient ?? {},
      sampleTime(order)
    );
  }

  /** The patient's last approved result of each test on an order, with no 20-report cap. */
  private static async previousResults(order: OrderRow) {
    const found = new Map<string, NonNullable<HmsLabOrderItem['previous']>>();
    const testIds = (order.items ?? []).flatMap((item) => item.lab_test_id ?? []);
    if (testIds.length === 0) return found;
    // Query order items directly joined to completed orders so older tests on
    // patients with 20+ visits are still found accurately.
    const { data, error } = await supabase
      .from('hms_lab_order_items')
      .select('lab_test_id, results, order:hms_lab_orders!inner(completed_at, ordered_at, status, patient_id, organization_id)')
      .eq('order.organization_id', order.organization_id)
      .eq('order.patient_id', order.patient_id)
      .eq('order.status', 'completed')
      .lt('order.ordered_at', order.ordered_at)
      .in('lab_test_id', testIds)
      .order('ordered_at', { referencedTable: 'order', ascending: false });
    if (error) throw explain(error);
    for (const row of (data ?? []) as unknown as Array<{
      lab_test_id: string | null;
      results: HmsLabOrderItem['results'];
      order: { completed_at: string | null } | Array<{ completed_at: string | null }>;
    }>) {
      if (!row.lab_test_id || found.has(row.lab_test_id)) continue;
      const ord = Array.isArray(row.order) ? row.order[0] : row.order;
      if (!ord?.completed_at) continue;
      found.set(row.lab_test_id, { results: row.results ?? [], reported_at: ord.completed_at });
    }
    return found;
  }

  /** Appends an audit entry to hms_lab_result_history (best effort so legacy DBs stay safe). */
  private static async recordHistory(params: {
    organizationId: string;
    orderId: string;
    itemId?: string | null;
    action: HmsLabHistoryAction;
    reason?: string | null;
    changes?: HmsLabHistoryChange[];
    actorId: string;
  }): Promise<void> {
    try {
      await supabase.from('hms_lab_result_history').insert({
        organization_id: params.organizationId,
        lab_order_id: params.orderId,
        lab_order_item_id: params.itemId ?? null,
        action: params.action,
        reason: params.reason ?? null,
        changes: params.changes ?? [],
        changed_by: params.actorId,
      });
    } catch {
      // History logging is non-blocking; old migration 105 creates the table.
    }
  }

  /** Loads critical-value notification logs and edit history for an order. */
  private static async loadExtras(order: OrderRow): Promise<{
    critical_logs: HmsLabCriticalLog[];
    history: HmsLabResultHistoryEntry[];
  }> {
    const [critRes, histRes] = await Promise.all([
      supabase
        .from('hms_lab_critical_logs')
        .select('*, recorder:users!hms_lab_critical_logs_recorded_by_fkey(name)')
        .eq('organization_id', order.organization_id)
        .eq('lab_order_id', order.id)
        .order('informed_at', { ascending: false }),
      supabase
        .from('hms_lab_result_history')
        .select('*, actor:users!hms_lab_result_history_changed_by_fkey(name)')
        .eq('organization_id', order.organization_id)
        .eq('lab_order_id', order.id)
        .order('changed_at', { ascending: false }),
    ]);

    const critical_logs: HmsLabCriticalLog[] = critRes.error
      ? []
      : ((critRes.data ?? []) as unknown as Array<HmsLabCriticalLog & { recorder?: { name?: string | null } | null }>).map(
          ({ recorder, ...row }) => ({
            ...row,
            recorded_by_name: recorder?.name ?? null,
          })
        );

    const history: HmsLabResultHistoryEntry[] = histRes.error
      ? []
      : ((histRes.data ?? []) as unknown as Array<HmsLabResultHistoryEntry & { actor?: { name?: string | null } | null }>).map(
          ({ actor, ...row }) => ({
            ...row,
            changed_by_name: actor?.name ?? null,
          })
        );

    return { critical_logs, history };
  }

  /**
   * An order as its page needs it. While it is open each test says what to
   * fill in for this patient, and shows the last approved result beside it.
   */
  private static async present(row: OrderRow): Promise<HmsLabOrderWithItems> {
    const order = toOrder(row);
    const extras = await HospitalLabService.loadExtras(row);
    if (!isOpen(row)) return { ...order, ...extras };
    const previous = await HospitalLabService.previousResults(row);
    return {
      ...order,
      ...extras,
      items: order.items.map((item) => {
        const saved = row.items!.find((entry) => entry.id === item.id)!;
        return {
          ...item,
          fields: HospitalLabService.fieldsOf(row, saved),
          lab_note: saved.test?.description ?? null,
          previous: previous.get(item.lab_test_id ?? '') ?? null,
        };
      }),
    };
  }

  /** Simple 4-card summary for the Lab Worklist header (India timezone today). */
  static async getWorklistSummary(scope: HospitalScope): Promise<HmsLabWorklistSummary> {
    const today = todayInIndia();
    const dayStart = `${today}T00:00:00+05:30`;
    const dayEnd = `${today}T23:59:59.999+05:30`;
    const countOnly = { count: 'exact' as const, head: true };

    let todayOrdersQ = supabase
      .from('hms_lab_orders')
      .select('id', countOnly)
      .gte('ordered_at', dayStart)
      .lte('ordered_at', dayEnd);
    let pendingQ = supabase
      .from('hms_lab_orders')
      .select('id', countOnly)
      .in('status', OPEN_STATUSES);
    let unpaidQ = supabase
      .from('hms_invoices')
      .select('id, amount_due')
      .eq('encounter_type', 'lab')
      .is('cancelled_at', null)
      .in('payment_status', ['unpaid', 'partial']);
    let paymentsQ = supabase
      .from('hms_payments')
      .select('amount, is_refund, invoice:hms_invoices!inner(encounter_type, organization_id)')
      .eq('invoice.encounter_type', 'lab')
      .gte('paid_at', dayStart)
      .lte('paid_at', dayEnd);

    if (scope.organizationId) {
      todayOrdersQ = todayOrdersQ.eq('organization_id', scope.organizationId);
      pendingQ = pendingQ.eq('organization_id', scope.organizationId);
      unpaidQ = unpaidQ.eq('organization_id', scope.organizationId);
      paymentsQ = paymentsQ.eq('organization_id', scope.organizationId);
    }

    const [todayOrdersRes, pendingRes, unpaidRes, paymentsRes] = await Promise.all([
      todayOrdersQ,
      pendingQ,
      unpaidQ,
      paymentsQ,
    ]);

    const unpaidRows = (unpaidRes.data ?? []) as Array<{ amount_due: number | string }>;
    const unpaidAmount = unpaidRows.reduce((sum, row) => sum + Number(row.amount_due || 0), 0);
    const paymentRows = (paymentsRes.data ?? []) as unknown as Array<{ amount: number | string; is_refund: boolean }>;
    const todayCollection = paymentRows.reduce(
      (sum, row) => sum + (row.is_refund ? -Number(row.amount || 0) : Number(row.amount || 0)),
      0
    );

    return {
      today_orders: todayOrdersRes.count ?? 0,
      pending_reports: pendingRes.count ?? 0,
      today_collection: Math.round(todayCollection * 100) / 100,
      unpaid_bills_count: unpaidRows.length,
      unpaid_bills_amount: Math.round(unpaidAmount * 100) / 100,
    };
  }

  static async getOrder(scope: HospitalScope, id: string): Promise<HmsLabOrderWithItems> {
    return HospitalLabService.present(await HospitalLabService.loadOrder(requireOrganizationId(scope), id));
  }

  private static async loadTests(organizationId: string, ids: string[]): Promise<OrderableTest[]> {
    if (ids.length === 0) return [];
    const { data, error } = await supabase
      .from('hms_lab_tests')
      .select(ORDERABLE_SELECT)
      .eq('organization_id', organizationId)
      .in('id', ids);
    if (error) throw explain(error);
    return data as OrderableTest[];
  }

  private static async nextOrderNo(organizationId: string, attempt: number): Promise<string> {
    const prefix = `LAB${todayInIndia().replace(/-/g, '')}`;
    const { data, error } = await supabase
      .from('hms_lab_orders')
      .select('order_no')
      .eq('organization_id', organizationId)
      .like('order_no', `${prefix}%`)
      .order('order_no', { ascending: false })
      .limit(1);
    if (error) throw explain(error);
    return prefix + HospitalBillingService.nextSequence(data[0]?.order_no ?? '', attempt);
  }

  /** Saves the order with its tests and its bill, and returns its id. */
  static async placeOrder(scope: HospitalScope, input: Json): Promise<string> {
    const organizationId = requireOrganizationId(scope);
    if (!text(input['patient_id'])) refuse('Choose the patient');
    const testIds = idsOf(input['test_ids']);
    if (testIds.length === 0) refuse('Add at least one test to the order');
    const priority = text(input['priority']) ?? 'routine';
    if (!PRIORITIES.includes(priority)) refuse('Choose how urgent it is');
    const discount = Number(input['discount_percent'] ?? 0);
    if (!(discount >= 0 && discount <= 100)) refuse('Discount must be between 0 and 100%');

    const links = LINKS.map(([key, table, label]) => ({ key, table, label, id: text(input[key]) }));
    const [chosen] = await Promise.all([
      HospitalLabService.loadTests(organizationId, testIds),
      ...links.map(async ({ table, label, id }) => {
        if (!id) return;
        const found = await supabase.from(table).select('id').eq('id', id).eq('organization_id', organizationId).maybeSingle();
        if (found.error) throw explain(found.error);
        if (!found.data) refuse(`${label} not found`, 404);
      }),
    ]);
    const members = await HospitalLabService.loadTests(
      organizationId,
      chosen.flatMap((test) => test.package_test_ids)
    );
    const known = new Map([...chosen, ...members].map((test) => [test.id, test]));
    const lines = orderLines(testIds, known);

    const billed = testIds.map((id) => known.get(id)!);
    const sum = billed.reduce((total, test) => total + Number(test.price), 0);
    // Bills are in whole rupees; what rounding adds or takes is on the bill.
    const beforeRounding = sum - Math.round(sum * discount) / 100;
    const total = Math.round(beforeRounding);

    const header = {
      ...Object.fromEntries(links.map(({ key, id }) => [key, id])),
      organization_id: organizationId,
      priority,
      notes: text(input['notes'], 500),
      total_amount: total,
      created_by: scope.actorId,
      client_ref: text(input['client_ref']),
    };
    const { id: orderId, isNew } = await HospitalLabService.insertOrder(organizationId, header);
    if (!isNew) return orderId;

    try {
      const { error } = await supabase.from('hms_lab_order_items').insert(
        lines.map(({ test, package_name }, index) => ({
          organization_id: organizationId,
          lab_order_id: orderId,
          lab_test_id: test.id,
          line_no: index + 1,
          test_name: test.name,
          price: package_name ? 0 : test.price,
          package_name,
          sample_type: test.sample_type,
          method: test.method,
        }))
      );
      if (error) throw explain(error);
      if (sum > 0) {
        // Lab tests carry no GST.
        await HospitalBillingService.createInvoice(scope, {
          ...Object.fromEntries(links.map(({ key, id }) => [key, id])),
          lab_order_id: orderId,
          encounter_type: 'lab',
          invoice_date: todayInIndia(),
          discount_percent: discount,
          round_off: total - beforeRounding,
          items: billed.map((test) => ({
            item_type: 'lab_test',
            source_id: test.id,
            description: test.name,
            quantity: 1,
            unit_price: Number(test.price),
          })),
        });
      }
    } catch (error) {
      // Never leave an order without its tests or its bill. Its tests go with it.
      await supabase.from('hms_lab_orders').delete().eq('id', orderId).eq('organization_id', organizationId);
      throw error;
    }

    const prescriptionId = text(input['prescription_id']);
    if (prescriptionId) {
      await supabase
        .from('hms_prescriptions')
        .update({ lab_test_ids: [] })
        .eq('id', prescriptionId)
        .eq('organization_id', organizationId);
    }
    return orderId;
  }

  /** A retry of the same order, known by its `client_ref`, gives back the first one. */
  private static async insertOrder(
    organizationId: string,
    header: Json & { client_ref: string | null }
  ): Promise<{ id: string; isNew: boolean }> {
    for (let attempt = 0; ; attempt += 1) {
      const orderNo = await HospitalLabService.nextOrderNo(organizationId, attempt);
      const { data, error } = await supabase
        .from('hms_lab_orders')
        .insert({ ...header, order_no: orderNo })
        .select('id')
        .single();
      if (!error) return { id: data.id, isNew: true };
      if (error.code !== '23505') throw explain(error);

      if (header.client_ref) {
        const first = await supabase
          .from('hms_lab_orders')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('client_ref', header.client_ref)
          .maybeSingle();
        if (first.data) return { id: first.data.id, isNew: false };
      }
      if (attempt + 1 >= NUMBER_ATTEMPTS) refuse('The lab is busy. Please try again.', 409);
    }
  }

  static async createOrder(scope: HospitalScope, input: Json): Promise<HmsLabOrderWithItems> {
    return HospitalLabService.getOrder(scope, await HospitalLabService.placeOrder(scope, input));
  }

  /** Records when the sample was taken: now, or the time given. Also clears a previous rejection. */
  static async collectSample(scope: HospitalScope, id: string, at: unknown): Promise<HmsLabOrderWithItems> {
    const organizationId = requireOrganizationId(scope);
    const time = at ? new Date(String(at)) : new Date();
    if (Number.isNaN(time.getTime())) refuse('Enter a valid date and time');
    if (time.getTime() > Date.now() + 60_000) refuse('The sample time cannot be in the future');

    const sampleFields: Json = {
      sample_collected_at: time.toISOString(),
      sample_status: 'collected',
      sample_rejected_at: null,
      sample_rejected_by: null,
      sample_rejection_reason: null,
    };

    const write = (from: string[], change: Json) =>
      supabase
        .from('hms_lab_orders')
        .update({ ...change, ...sampleFields })
        .eq('id', id)
        .eq('organization_id', organizationId)
        .in('status', from)
        .select('id');
    // A later correction of the time leaves the order where it is.
    let { data, error } = await write(['ordered'], { status: 'sample_collected' });
    if (!error && !data?.length) ({ data, error } = await write(['sample_collected', 'in_progress'], {}));
    if (error) throw toServiceError(error, LAB_UPDATE_MIGRATION);
    if (!data?.length) refuse('The sample time of a finished order cannot be changed', 409);

    await HospitalLabService.recordHistory({
      organizationId,
      orderId: id,
      action: 'sample_collected',
      actorId: scope.actorId,
      changes: [{ test_name: 'Sample', field: 'sample_status', from: null, to: 'collected' }],
    });
    return HospitalLabService.getOrder(scope, id);
  }

  /** Marks the sample as rejected with a required reason (e.g., Hemolyzed, Clotted). */
  static async rejectSample(scope: HospitalScope, id: string, reasonInput: unknown): Promise<HmsLabOrderWithItems> {
    const organizationId = requireOrganizationId(scope);
    const reason = text(reasonInput, 300) ?? refuse('Write why the sample was rejected');
    const existing = await HospitalLabService.loadOrder(organizationId, id);
    if (existing.status === 'cancelled') refuse('This order is cancelled', 409);
    if (existing.status === 'completed') refuse('An approved report cannot have its sample rejected', 409);

    const { error } = await supabase
      .from('hms_lab_orders')
      .update({
        status: 'ordered',
        sample_status: 'rejected',
        sample_rejected_at: new Date().toISOString(),
        sample_rejected_by: scope.actorId,
        sample_rejection_reason: reason,
        results_ready_at: null,
      })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .in('status', OPEN_STATUSES);
    if (error) throw toServiceError(error, LAB_UPDATE_MIGRATION);

    await HospitalLabService.recordHistory({
      organizationId,
      orderId: id,
      action: 'sample_rejected',
      reason,
      actorId: scope.actorId,
      changes: [{ test_name: 'Sample', field: 'sample_status', from: existing.sample_status ?? null, to: 'rejected' }],
    });
    return HospitalLabService.getOrder(scope, id);
  }

  /** Cancels an order and its bill. Money already taken must be refunded first. */
  static async cancelOrder(scope: HospitalScope, id: string, input: unknown): Promise<HmsLabOrderWithItems> {
    const organizationId = requireOrganizationId(scope);
    const reason = text(input) ?? refuse('Write why the order is being cancelled');
    const row = await HospitalLabService.loadOrder(organizationId, id);
    if (row.status === 'cancelled') refuse('This order is already cancelled', 409);
    if (row.report_version > 0) refuse('This order already has an approved report and cannot be cancelled', 409);

    // The bill first: if it cannot be cancelled, the order stays as it is.
    const { bill } = toOrder(row);
    if (bill && Number(bill.amount_paid) > 0) {
      refuse(`Rs ${bill.amount_paid} is already paid on bill ${bill.invoice_no}. Refund it first, then cancel the order.`, 409);
    }
    if (bill) await HospitalBillingService.cancelInvoice(scope, bill.id, `Lab order cancelled: ${reason}`);

    const { error } = await supabase
      .from('hms_lab_orders')
      .update({ status: 'cancelled', cancelled_reason: reason })
      .eq('id', id)
      .eq('organization_id', organizationId);
    if (error) throw explain(error);
    await HospitalLabService.recordHistory({
      organizationId,
      orderId: id,
      action: 'cancelled',
      reason,
      actorId: scope.actorId,
    });
    return HospitalLabService.getOrder(scope, id);
  }

  // -------------------------------------------------------------------------
  // Results, approval and revised reports
  // -------------------------------------------------------------------------

  /**
   * `input` = [{ id, values: { [field id]: value }, notes }]. Only the tests
   * sent are written, so two people can fill different tests of one order.
   */
  static async saveResults(
    scope: HospitalScope,
    id: string,
    input: unknown,
    reasonInput?: unknown
  ): Promise<HmsLabOrderWithItems> {
    if (!Array.isArray(input) || input.length === 0) refuse('Enter a result first');
    const organizationId = requireOrganizationId(scope);
    const order = await HospitalLabService.loadOrder(organizationId, id);
    if (order.status === 'cancelled') refuse('This order is cancelled', 409);
    if (order.status === 'completed') refuse(LOCKED, 409);
    if (order.sample_status === 'rejected') {
      refuse('This sample was rejected. Collect a fresh sample before entering results.', 409);
    }

    const changeReason = text(reasonInput, 300);
    const diffs: HmsLabHistoryChange[] = [];
    const now = new Date().toISOString();
    const rows = (input as Json[]).map((entry) => {
      const item = order.items?.find((row) => row.id === entry['id']) ?? refuse('One of the tests is not on this order');
      const notes = text(entry['notes'], 1000);
      const { results, is_abnormal, is_complete } = readResults(
        HospitalLabService.fieldsOf(order, item),
        (entry['values'] ?? {}) as Json,
        notes ?? ''
      );

      const oldById = new Map((item.results ?? []).map((r) => [r.id, r.value]));
      for (const next of results) {
        const prev = oldById.get(next.id) ?? null;
        if (prev !== next.value) {
          diffs.push({ test_name: item.test_name, field: next.name, from: prev, to: next.value });
        }
      }

      return {
        // The first five never change; one write for all tests needs them.
        id: item.id,
        organization_id: organizationId,
        lab_order_id: id,
        line_no: item.line_no,
        test_name: item.test_name,
        results,
        result_notes: notes,
        is_abnormal,
        status: is_complete ? 'completed' : 'in_progress',
        resulted_at: now,
        resulted_by: scope.actorId,
      };
    });
    const saved = await supabase.from('hms_lab_order_items').upsert(rows, { onConflict: 'id' });
    if (saved.error) throw explain(saved.error);

    // Read again: someone else may have filled another test meanwhile.
    const latest = await HospitalLabService.loadOrder(organizationId, id);
    const isReady = (latest.items ?? []).every((item) => item.status === 'completed');
    const change: Json = {
      status: 'in_progress' as const,
      sample_collected_at: latest.sample_collected_at ?? now,
      sample_status: latest.sample_status === 'pending' || !latest.sample_status ? 'collected' : latest.sample_status,
      results_ready_at: isReady ? (latest.results_ready_at ?? now) : null,
    };
    const { data, error } = await supabase
      .from('hms_lab_orders')
      .update(change)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .in('status', OPEN_STATUSES)
      .select('id');
    if (error) throw explain(error);
    if (!data?.length) refuse(LOCKED, 409);

    if (diffs.length > 0 || changeReason) {
      await HospitalLabService.recordHistory({
        organizationId,
        orderId: id,
        action: 'results_saved',
        reason: changeReason,
        changes: diffs,
        actorId: scope.actorId,
      });
    }
    return HospitalLabService.present({ ...latest, ...change } as OrderRow);
  }

  /** Records who was informed about a critical (LL/HH) value, how, and when. */
  static async addCriticalLog(scope: HospitalScope, id: string, input: Json): Promise<HmsLabOrderWithItems> {
    const organizationId = requireOrganizationId(scope);
    const order = await HospitalLabService.loadOrder(organizationId, id);
    if (order.status === 'cancelled') refuse('This order is cancelled', 409);

    const parameterName = text(input['parameter_name'], 160) ?? refuse('Choose the critical value');
    const value = text(input['value'], 120) ?? refuse('Enter the value');
    const flag = input['flag'] === 'LL' || input['flag'] === 'HH' ? input['flag'] : refuse('Flag must be LL or HH');
    const informedTo = text(input['informed_to'], 160) ?? refuse('Enter who was informed');
    const methodRaw = text(input['method'], 30) ?? 'phone';
    if (!CRITICAL_METHODS.includes(methodRaw as HmsLabCriticalMethod)) refuse('Choose a valid notification method');
    const informedAt = input['informed_at'] ? new Date(String(input['informed_at'])) : new Date();
    if (Number.isNaN(informedAt.getTime())) refuse('Enter a valid date and time');

    const { error } = await supabase.from('hms_lab_critical_logs').insert({
      organization_id: organizationId,
      lab_order_id: id,
      lab_order_item_id: text(input['lab_order_item_id']),
      parameter_name: parameterName,
      value,
      flag,
      informed_to: informedTo,
      method: methodRaw,
      informed_at: informedAt.toISOString(),
      notes: text(input['notes'], 500),
      recorded_by: scope.actorId,
    });
    if (error) throw toServiceError(error, LAB_UPDATE_MIGRATION);
    return HospitalLabService.getOrder(scope, id);
  }

  /** Locks the report and keeps a copy of exactly what was approved. */
  static async approve(scope: HospitalScope, id: string): Promise<HmsLabOrderWithItems> {
    const organizationId = requireOrganizationId(scope);
    const [order, signatory] = await Promise.all([
      HospitalLabService.loadOrder(organizationId, id),
      HospitalLabService.savedSignatory(scope),
    ]);
    if (order.status === 'cancelled') refuse('This order is cancelled', 409);
    if (order.status === 'completed') refuse('This report is already approved', 409);
    if (order.sample_status === 'rejected') {
      refuse('This sample was rejected. Collect a fresh sample and enter results before approving.', 409);
    }
    const items = toOrder(order).items;
    const missing = items.filter((item) => item.status !== 'completed').map((item) => item.test_name);
    if (missing.length > 0) refuse(`Results are still missing for: ${missing.join(', ')}`, 409);
    if (!signatory) return refuse('Add your name, qualification and registration number before approving', 409);

    const version = order.report_version + 1;
    const now = new Date().toISOString();
    const kept = await supabase
      .from('hms_lab_report_versions')
      .insert({
        organization_id: organizationId,
        lab_order_id: id,
        version_no: version,
        items: items.map(({ id: itemId, test_name, package_name, sample_type, method, results, result_notes }) => ({
          id: itemId,
          test_name,
          package_name,
          sample_type,
          method,
          results,
          result_notes,
        })),
        reason: order.revision_reason,
        approved_by: scope.actorId,
        approver_name: signatory.name,
        approver_qualification: signatory.qualification,
        approver_registration_no: signatory.registration_no,
        approved_at: now,
      })
      .select('id')
      .single();
    // Each version is saved once, so the second of two clicks stops here.
    if (kept.error?.code === '23505') refuse('This report is already approved', 409);
    if (kept.error) throw explain(kept.error);

    const { data, error } = await supabase
      .from('hms_lab_orders')
      .update({ status: 'completed', completed_at: now, report_version: version, revision_reason: null })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .in('status', OPEN_STATUSES)
      .select('id');
    if (error || !data?.length) {
      await supabase.from('hms_lab_report_versions').delete().eq('id', kept.data!.id);
      if (error) throw explain(error);
      refuse('This order was changed by someone else. Open it again.', 409);
    }
    await HospitalLabService.recordHistory({
      organizationId,
      orderId: id,
      action: 'approved',
      reason: order.revision_reason,
      actorId: scope.actorId,
      changes: [{ test_name: 'Report', field: 'version', from: String(order.report_version), to: String(version) }],
    });
    return HospitalLabService.getOrder(scope, id);
  }

  /** Unlocks an approved report. The approved version is kept, and the next one says why it changed. */
  static async reopen(scope: HospitalScope, id: string, reason: unknown): Promise<HmsLabOrderWithItems> {
    const cleanReason = text(reason) ?? refuse('Write why the report is being changed');
    const organizationId = requireOrganizationId(scope);
    const { data, error } = await supabase
      .from('hms_lab_orders')
      .update({
        status: 'in_progress',
        completed_at: null,
        revision_reason: cleanReason,
      })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .eq('status', 'completed')
      .select('id');
    if (error) throw explain(error);
    if (!data?.length) refuse('Only an approved report can be reopened', 409);
    await HospitalLabService.recordHistory({
      organizationId,
      orderId: id,
      action: 'reopened',
      reason: cleanReason,
      actorId: scope.actorId,
    });
    return HospitalLabService.getOrder(scope, id);
  }

  private static async savedSignatory(scope: HospitalScope): Promise<HmsLabSignatory | null> {
    const { data, error } = await supabase
      .from('hms_lab_signatories')
      .select('name, qualification, registration_no, signature')
      .eq('user_id', scope.actorId)
      .maybeSingle();
    if (error) throw explain(error);
    return data;
  }

  /** Whoever is signed in, as printed on the reports they approve. `saved` is null until they fill it in. */
  static async getSignatory(scope: HospitalScope): Promise<{ saved: HmsLabSignatory | null; suggested: HmsLabSignatory }> {
    const [saved, user, doctor] = await Promise.all([
      HospitalLabService.savedSignatory(scope),
      supabase.from('users').select('name').eq('id', scope.actorId).maybeSingle(),
      supabase.from('hms_doctors').select('registration_no, qualifications').eq('user_id', scope.actorId).maybeSingle(),
    ]);
    const degrees = (doctor.data?.qualifications ?? []) as Array<{ degree?: string }>;
    return {
      saved,
      suggested: {
        name: user.data?.name ?? '',
        qualification: degrees.flatMap((entry) => entry.degree ?? []).join(', '),
        registration_no: doctor.data?.registration_no ?? '',
        signature: null,
      },
    };
  }

  static async saveSignatory(scope: HospitalScope, input: Json): Promise<HmsLabSignatory> {
    const signature = input['signature'] ? String(input['signature']) : null;
    if (signature && (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(signature) || signature.length > MAX_SIGNATURE)) {
      refuse('The signature picture is too big or not a picture');
    }
    const row = {
      name: text(input['name'], 120) ?? refuse('Enter your name'),
      qualification: text(input['qualification'], 160) ?? refuse('Enter your qualification, e.g. MD Pathology'),
      registration_no: text(input['registration_no'], 60) ?? refuse('Enter your medical council registration number'),
      signature,
    };
    const { error } = await supabase.from('hms_lab_signatories').upsert({
      ...row,
      user_id: scope.actorId,
      organization_id: requireOrganizationId(scope),
      updated_at: new Date().toISOString(),
    });
    if (error) throw explain(error);
    return row;
  }

  /**
   * What the QR code on a report shows to anyone who scans it: that the report
   * is real and which version is the latest. Never a result or a full name.
   */
  static async publicReport(token: string) {
    if (!UUID.test(token)) refuse('Report not found', 404);
    const { data, error } = await supabase
      .from('hms_lab_orders')
      .select(
        `order_no, status, report_version,
         patient:hms_patients!hms_lab_orders_patient_id_fkey(full_name),
         organization:users!hms_lab_orders_organization_id_fkey(name),
         versions:hms_lab_report_versions(version_no, approved_at, approver_name, approver_qualification)`
      )
      .eq('report_token', token)
      .maybeSingle();
    if (error) throw explain(error);
    const row = data as unknown as {
      order_no: string;
      status: string;
      report_version: number;
      patient: { full_name: string } | null;
      organization: { name: string | null } | null;
      versions: Array<Pick<HmsLabReportVersion, 'version_no' | 'approved_at' | 'approver_name' | 'approver_qualification'>>;
    } | null;
    const latest = row?.versions.find((version) => version.version_no === row.report_version);
    if (!row || !latest) return refuse('Report not found', 404);
    return {
      hospital: row.organization?.name ?? '',
      report_no: row.order_no,
      patient: (row.patient?.full_name ?? '').replace(/(\S)\S*/g, '$1***'),
      /** Reopened by the pathologist; a revised report will follow. */
      is_being_revised: row.status !== 'completed',
      version_no: latest.version_no,
      approved_at: latest.approved_at,
      approver_name: latest.approver_name,
      approver_qualification: latest.approver_qualification,
    };
  }
}
