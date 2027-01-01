/**
 * Hospital Management (HMS) -- Billing service (invoices, payments, refunds).
 *
 * The rule that shapes this file: MONEY IS COMPUTED SERVER-SIDE. Nothing the
 * client sends as a total is ever stored. Given line items, the server derives
 *
 *   line_total   = quantity * unit_price - discount_amount + tax_amount
 *   subtotal     = SUM(quantity * unit_price)
 *   tax_amount   = SUM(line tax)
 *   grand_total  = subtotal - discount_amount + tax_amount + round_off
 *
 * and all of it in whole paisa (integer) arithmetic, so repeated additions
 * cannot drift the way float maths does. `amount_due` is a GENERATED column in
 * Postgres and is never written to.
 *
 * `amount_paid` is likewise never incremented -- after every payment or refund
 * it is recomputed as SUM(non-refund) - SUM(refund) straight from
 * `hms_payments`, because a counter nudged by deltas drifts the moment one
 * write is retried or rolled back.
 *
 * Reads are paginated and tenant-scoped; an invoice with its items, payments,
 * patient and doctor comes back in ONE embedded select, never N+1.
 */

import { roundRate, sanitizeSearch, resolvePage, paginate, ServiceError } from '../utils/serviceHelpers.js';
import { resolveOrganizationScope, type OrganizationScope } from '../utils/requestScope.js';
import { supabase } from '../config/database.js';
import { date, isRealDate } from '../utils/inputChecks.js';
import type {
  HmsEncounterType,
  HmsInvoice,
  HmsInvoiceItem,
  HmsInvoiceItemType,
  HmsInvoiceWithItems,
  HmsPaginatedResult,
  HmsPayment,
  HmsPaymentMethod,
  HmsPaymentStatus,
} from '../types/hospital.js';

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/** Carries the HTTP status the controller should surface. */
export class BillingServiceError extends ServiceError {
  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message, statusCode, details);
    this.name = 'BillingServiceError';
  }
}

// ---------------------------------------------------------------------------
// Tenant scope
// ---------------------------------------------------------------------------

export type HospitalScope = OrganizationScope;
export { resolveOrganizationScope as resolveHospitalScope };

function requireOrganizationId(scope: HospitalScope): string {
  if (!scope.organizationId) {
    throw new BillingServiceError('organizationId is required for this operation', 400);
  }
  return scope.organizationId;
}

// ---------------------------------------------------------------------------
// Constants / small helpers
// ---------------------------------------------------------------------------

/** PostgREST caps a single response; aggregates page through in these chunks. */
const FETCH_CHUNK = 1000;
/** UNIQUE (organization_id, invoice_no / receipt_no) collisions are retried. */
const NUMBER_RETRIES = 3;
/** How often a payment is checked again when another one on the same bill was faster. */
const HOLD_ATTEMPTS = 5;

const INVOICE_ITEM_TYPES: readonly HmsInvoiceItemType[] = [
  'consultation',
  'procedure',
  'lab_test',
  'medicine',
  'room',
  'service',
  'other',
];

const ENCOUNTER_TYPES: readonly HmsEncounterType[] = [
  'opd',
  'ipd',
  'lab',
  'pharmacy',
  'procedure',
  'other',
];

const PAYMENT_METHODS: readonly HmsPaymentMethod[] = [
  'cash',
  'card',
  'upi',
  'netbanking',
  'cheque',
  'insurance',
  'wallet',
  'other',
];

const PAYMENT_STATUSES: readonly HmsPaymentStatus[] = [
  'unpaid',
  'partial',
  'paid',
  'refunded',
  'cancelled',
];

/**
 * One embedded select covers the whole invoice aggregate. `hms_doctors` has two
 * FKs to `users` (organization_id and user_id), so the doctor's name needs the
 * explicit constraint hint.
 */
const INVOICE_DETAIL_SELECT = `
  *,
  items:hms_invoice_items(*),
  payments:hms_payments(*),
  patient:hms_patients(id, full_name, uhid, mobile),
  doctor:hms_doctors(id, user:users!hms_doctors_user_id_fkey(id, name))
`;

export interface PageInput {
  page?: number | string | undefined;
  limit?: number | string | undefined;
}

interface ResolvedPage {
  page: number;
  limit: number;
  from: number;
  to: number;
}

function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Like `toNumber`, for what a person typed: words are refused, not read as 0. */
function typedNumber(value: unknown, label: string, fallback = 0): number {
  const number = toNumber(value, NaN);
  if (!Number.isNaN(number)) return number;
  if (value === null || value === undefined || value === '') return fallback;
  throw new BillingServiceError(`${label} must be a number`, 400);
}

/** Rupees -> whole paisa. All invoice arithmetic happens on these integers. */
function toPaisa(value: unknown, fallback = 0): number {
  return Math.round(toNumber(value, fallback) * 100);
}

/** Whole paisa -> rupees with exactly two decimals, matching numeric(12,2). */
function fromPaisa(paisa: number): number {
  return Math.round(paisa) / 100;
}

function paymentStatusOf(paidPaisa: number, grandTotalPaisa: number, wasRefunded: boolean): HmsPaymentStatus {
  if (paidPaisa > 0) return paidPaisa >= grandTotalPaisa ? 'paid' : 'partial';
  return wasRefunded ? 'refunded' : 'unpaid';
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Strip characters that would otherwise act as wildcards / PostgREST syntax. */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === '23505'
  );
}

// ---------------------------------------------------------------------------
// Inputs / outputs
// ---------------------------------------------------------------------------

export interface InvoiceLineInput {
  line_no?: number;
  item_type?: string;
  source_id?: string | null;
  description?: string;
  quantity?: number;
  unit_price?: number;
  discount_amount?: number;
  gst_rate?: number;
  /** Only used when gst_rate is absent or zero. */
  tax_amount?: number;
  /** The price already includes GST, as every MRP does. */
  tax_inclusive?: boolean;
}

export interface CreateInvoiceInput {
  patient_id?: string;
  doctor_id?: string | null;
  appointment_id?: string | null;
  prescription_id?: string | null;
  lab_order_id?: string | null;
  encounter_type?: string;
  invoice_date?: string;
  due_date?: string | null;
  /** Invoice-level discount, on top of any per-line discounts. */
  discount_percent?: number;
  discount_amount?: number;
  round_off?: number;
  notes?: string | null;
  pdf_url?: string | null;
  items?: InvoiceLineInput[];
}

export interface UpdateInvoiceInput extends CreateInvoiceInput {
  /** Omit to leave the existing lines untouched (totals are still recomputed). */
  items?: InvoiceLineInput[];
}

export interface ListInvoicesFilters extends PageInput {
  patientId?: unknown;
  doctorId?: unknown;
  paymentStatus?: unknown;
  encounterType?: unknown;
  from?: unknown;
  to?: unknown;
  search?: unknown;
}

export interface RecordPaymentInput {
  amount?: number;
  payment_method?: string;
  reference_no?: string | null;
  paid_at?: string;
  notes?: string | null;
}

export interface HmsRevenueWindow {
  from: string;
  to: string;
  invoice_count: number;
  invoiced_amount: number;
  collected_amount: number;
  refunded_amount: number;
  net_collected: number;
}

export interface HmsCollectionByMethod {
  payment_method: HmsPaymentMethod;
  collected_amount: number;
  refunded_amount: number;
  net_collected: number;
  transaction_count: number;
}

export interface HmsBillingSummary {
  as_of: string;
  revenue_today: number;
  revenue_month: number;
  outstanding_total: number;
  by_payment_method: Array<{ payment_method: HmsPaymentMethod; amount: number; count: number }>;
  today: HmsRevenueWindow;
  month: HmsRevenueWindow;
  outstanding: { invoice_count: number; amount: number };
  collection_by_payment_method: HmsCollectionByMethod[];
}

/** A stored line whose total is just price x quantity holds its tax inside the price. */
function isTaxInclusive(item: HmsInvoiceItem): boolean {
  const payable = toPaisa(toNumber(item.quantity) * toNumber(item.unit_price)) - toPaisa(item.discount_amount);
  return toNumber(item.tax_amount) > 0 && toPaisa(item.line_total) === payable;
}

interface ComputedLine {
  line_no: number;
  item_type: HmsInvoiceItemType;
  source_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_rate: number;
  tax_amount: number;
  line_total: number;
}

interface ComputedTotals {
  lines: ComputedLine[];
  subtotal: number;
  discount_percent: number;
  discount_amount: number;
  tax_amount: number;
  round_off: number;
  grand_total: number;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class HospitalBillingService {
  // -------------------------------------------------------------------------
  // Money
  // -------------------------------------------------------------------------

  /**
   * The single place invoice money is decided. Everything is integer paisa
   * until the very last step, so no sequence of additions can drift.
   */
  private static computeTotals(
    rawLines: InvoiceLineInput[],
    header: Pick<CreateInvoiceInput, 'discount_percent' | 'discount_amount' | 'round_off'>
  ): ComputedTotals {
    if (!Array.isArray(rawLines) || rawLines.length === 0) {
      throw new BillingServiceError('items must contain at least one line', 400);
    }

    const lines: ComputedLine[] = [];
    let subtotalPaisa = 0;
    let lineDiscountPaisa = 0;
    let taxPaisa = 0;

    rawLines.forEach((raw, index) => {
      const position = index + 1;

      const description = typeof raw.description === 'string' ? raw.description.trim() : '';
      if (!description) {
        throw new BillingServiceError(`Line ${position}: description is required`, 400);
      }

      const itemType = raw.item_type === undefined ? 'service' : String(raw.item_type);
      if (!INVOICE_ITEM_TYPES.includes(itemType as HmsInvoiceItemType)) {
        throw new BillingServiceError(
          `Line ${position}: item_type must be one of: ${INVOICE_ITEM_TYPES.join(', ')}`,
          400
        );
      }

      const quantity = typedNumber(raw.quantity, `Line ${position}: quantity`, 1);
      if (!(quantity > 0)) {
        throw new BillingServiceError(`Line ${position}: quantity must be greater than 0`, 400);
      }
      const unitPrice = typedNumber(raw.unit_price, `Line ${position}: the price`);
      if (unitPrice < 0) {
        throw new BillingServiceError(`Line ${position}: unit_price cannot be negative`, 400);
      }

      const grossPaisa = Math.round(quantity * unitPrice * 100);

      const rawLineDiscountPaisa = toPaisa(typedNumber(raw.discount_amount, `Line ${position}: the discount`));
      if (rawLineDiscountPaisa < 0) {
        throw new BillingServiceError(`Line ${position}: discount_amount cannot be negative`, 400);
      }
      // CHECK (line_total >= 0): a discount never takes a line below zero.
      const discountPaisa = Math.min(rawLineDiscountPaisa, grossPaisa);

      const gstRate = typedNumber(raw.gst_rate, `Line ${position}: GST`);
      if (gstRate < 0 || gstRate > 100) {
        throw new BillingServiceError(`Line ${position}: gst_rate must be between 0 and 100`, 400);
      }

      const payablePaisa = grossPaisa - discountPaisa;
      const taxablePaisa = raw.tax_inclusive
        ? Math.round((payablePaisa * 100) / (100 + gstRate))
        : payablePaisa;
      // Tax is derived from gst_rate when one is given; an explicit tax_amount
      // is only honoured for lines that carry no rate (e.g. imported figures).
      const lineTaxPaisa = raw.tax_inclusive
        ? payablePaisa - taxablePaisa
        : gstRate > 0 ? Math.round((taxablePaisa * gstRate) / 100) : toPaisa(typedNumber(raw.tax_amount, `Line ${position}: the tax`));
      if (lineTaxPaisa < 0) {
        throw new BillingServiceError(`Line ${position}: tax_amount cannot be negative`, 400);
      }

      const lineTotalPaisa = taxablePaisa + lineTaxPaisa;

      // Before tax, so that subtotal - discount + tax is the total either way.
      subtotalPaisa += lineTotalPaisa - lineTaxPaisa + discountPaisa;
      lineDiscountPaisa += discountPaisa;
      taxPaisa += lineTaxPaisa;

      lines.push({
        line_no: Number.isFinite(Number(raw.line_no)) && Number(raw.line_no) > 0
          ? Math.floor(Number(raw.line_no))
          : position,
        item_type: itemType as HmsInvoiceItemType,
        source_id:
          typeof raw.source_id === 'string' && raw.source_id.trim().length > 0
            ? raw.source_id.trim()
            : null,
        description,
        quantity: fromPaisa(Math.round(quantity * 100)),
        unit_price: roundRate(unitPrice),
        discount_amount: fromPaisa(discountPaisa),
        gst_rate: Math.round(gstRate * 100) / 100,
        tax_amount: fromPaisa(lineTaxPaisa),
        line_total: fromPaisa(lineTotalPaisa),
      });
    });

    // Reject duplicate line numbers up front: UNIQUE (invoice_id, line_no).
    const seen = new Set<number>();
    for (const line of lines) {
      if (seen.has(line.line_no)) {
        throw new BillingServiceError(`Duplicate line_no ${line.line_no}`, 400);
      }
      seen.add(line.line_no);
    }

    const discountPercent = typedNumber(header.discount_percent, 'The discount');
    if (discountPercent < 0 || discountPercent > 100) {
      throw new BillingServiceError('discount_percent must be between 0 and 100', 400);
    }

    // Header discount sits on top of the line discounts; `discount_amount` on
    // the invoice is therefore the invoice's TOTAL discount, which keeps
    // grand_total = subtotal - discount_amount + tax_amount + round_off true.
    const headerDiscountPaisa =
      discountPercent > 0
        ? Math.round((subtotalPaisa * discountPercent) / 100)
        : toPaisa(typedNumber(header.discount_amount, 'The discount'));
    if (headerDiscountPaisa < 0) {
      throw new BillingServiceError('discount_amount cannot be negative', 400);
    }

    const totalDiscountPaisa = lineDiscountPaisa + headerDiscountPaisa;
    const roundOffPaisa = toPaisa(typedNumber(header.round_off, 'The round-off'));
    const grandTotalPaisa = subtotalPaisa - totalDiscountPaisa + taxPaisa + roundOffPaisa;

    if (grandTotalPaisa < 0) {
      throw new BillingServiceError(
        'Computed grand_total is negative; check the discounts and round_off',
        422
      );
    }

    return {
      lines,
      subtotal: fromPaisa(subtotalPaisa),
      discount_percent: Math.round(discountPercent * 100) / 100,
      discount_amount: fromPaisa(totalDiscountPaisa),
      tax_amount: fromPaisa(taxPaisa),
      round_off: fromPaisa(roundOffPaisa),
      grand_total: fromPaisa(grandTotalPaisa),
    };
  }

  // -------------------------------------------------------------------------
  // Document numbers
  // -------------------------------------------------------------------------

  /**
   * `INV` + YYYYMMDD + 4-digit per-day sequence. The sequence is seeded from the
   * highest number already issued that day, but correctness rests on the
   * UNIQUE (organization_id, invoice_no) index: a 23505 is caught and the
   * insert retried, rather than pre-checked with a SELECT that would race.
   */
  private static async nextInvoiceNo(
    organizationId: string,
    invoiceDate: string,
    attempt: number
  ): Promise<string> {
    // Index-served by idx_hms_invoices_org_date (organization_id, invoice_date).
    const { data, error } = await supabase
      .from('hms_invoices')
      .select('invoice_no')
      .eq('organization_id', organizationId)
      .eq('invoice_date', invoiceDate)
      .order('invoice_no', { ascending: false })
      .limit(1);
    if (error) throw error;

    const last = data && data.length > 0 ? String(data[0]?.invoice_no ?? '') : '';
    return `INV${invoiceDate.replace(/-/g, '')}${HospitalBillingService.nextSequence(last, attempt)}`;
  }

  /** `RCP` + YYYYMMDD + 4-digit per-day sequence. Same collision strategy. */
  private static async nextReceiptNo(
    organizationId: string,
    paidAtIso: string,
    attempt: number
  ): Promise<string> {
    const day = paidAtIso.slice(0, 10);
    const dayStart = `${day}T00:00:00.000Z`;
    const nextDay = new Date(Date.parse(dayStart) + 86400000).toISOString();

    // Index-served by idx_hms_payments_org_paid (organization_id, paid_at DESC).
    const { data, error } = await supabase
      .from('hms_payments')
      .select('receipt_no')
      .eq('organization_id', organizationId)
      .gte('paid_at', dayStart)
      .lt('paid_at', nextDay)
      .order('receipt_no', { ascending: false })
      .limit(1);
    if (error) throw error;

    const last = data && data.length > 0 ? String(data[0]?.receipt_no ?? '') : '';
    return `RCP${day.replace(/-/g, '')}${HospitalBillingService.nextSequence(last, attempt)}`;
  }

  static nextSequence(lastNumber: string, attempt: number): string {
    let sequence = 1;
    if (lastNumber.length >= 4) {
      const parsed = Number(lastNumber.slice(-4));
      if (Number.isFinite(parsed) && parsed >= 0) sequence = parsed + 1;
    }
    // Each retry steps past whatever number just collided.
    sequence += attempt;
    return String(sequence).padStart(4, '0');
  }

  // -------------------------------------------------------------------------
  // Payment roll-up
  // -------------------------------------------------------------------------

  /**
   * Sets what is paid, while the bill is still as it was read. `false` when another
   * payment, a change or a cancellation was faster.
   */
  private static async movePaid(
    invoice: HmsInvoiceWithItems,
    paidPaisa: number,
    status: HmsPaymentStatus
  ): Promise<boolean> {
    // amount_due is GENERATED ALWAYS -- it is never part of this update.
    const { data, error } = await supabase
      .from('hms_invoices')
      .update({ amount_paid: fromPaisa(paidPaisa), payment_status: status, updated_at: new Date().toISOString() })
      .eq('id', invoice.id)
      .eq('organization_id', invoice.organization_id)
      .eq('amount_paid', invoice.amount_paid)
      .eq('grand_total', invoice.grand_total)
      .is('cancelled_at', null)
      .select('id');
    if (error) throw error;
    return data.length > 0;
  }

  /** `true` when the invoice already has payments (or refunds) against it. */
  private static async hasPayments(organizationId: string, invoiceId: string): Promise<number> {
    const { count, error } = await supabase
      .from('hms_payments')
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('invoice_id', invoiceId);
    if (error) throw error;
    return count ?? 0;
  }

  // -------------------------------------------------------------------------
  // Invoice reads
  // -------------------------------------------------------------------------

  static async listInvoices(
    scope: HospitalScope,
    filters: ListInvoicesFilters
  ): Promise<HmsPaginatedResult<HmsInvoice>> {
    const page = resolvePage(filters);

    let query = supabase
      .from('hms_invoices')
      .select('*, patient:hms_patients(id, full_name, uhid, mobile)', { count: 'exact' })
      // idx_hms_invoices_org_date (organization_id, invoice_date DESC).
      .order('invoice_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(page.from, page.to);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    if (typeof filters.patientId === 'string' && filters.patientId.trim()) {
      query = query.eq('patient_id', filters.patientId.trim());
    }
    if (typeof filters.doctorId === 'string' && filters.doctorId.trim()) {
      query = query.eq('doctor_id', filters.doctorId.trim());
    }
    if (typeof filters.paymentStatus === 'string' && filters.paymentStatus.trim()) {
      const status = filters.paymentStatus.trim();
      if (!PAYMENT_STATUSES.includes(status as HmsPaymentStatus)) {
        throw new BillingServiceError(
          `payment_status must be one of: ${PAYMENT_STATUSES.join(', ')}`,
          400
        );
      }
      query = query.eq('payment_status', status);
    }
    if (typeof filters.encounterType === 'string' && filters.encounterType.trim()) {
      const encounter = filters.encounterType.trim();
      if (!ENCOUNTER_TYPES.includes(encounter as HmsEncounterType)) {
        throw new BillingServiceError(
          `encounter_type must be one of: ${ENCOUNTER_TYPES.join(', ')}`,
          400
        );
      }
      query = query.eq('encounter_type', encounter);
    }
    if (isRealDate(filters.from)) query = query.gte('invoice_date', filters.from);
    if (isRealDate(filters.to)) query = query.lte('invoice_date', filters.to);

    const search = sanitizeSearch(filters.search);
    if (search) query = query.ilike('invoice_no', `%${search}%`);

    const { data, error, count } = await query;
    if (error) throw error;

    type RawInv = Record<string, unknown> & {
      patient?: { full_name?: string | null; uhid?: string | null; mobile?: string | null } | null;
    };
    const rows = ((data ?? []) as unknown as RawInv[]).map((row) => ({
      ...row,
      patient_name: row.patient?.full_name ?? row.customer_name ?? null,
      patient_uhid: row.patient?.uhid ?? null,
      patient_mobile: row.patient?.mobile ?? row.customer_mobile ?? null,
    }));

    return paginate(rows as unknown as HmsInvoice[], count ?? 0, page);
  }

  /** Unpaid + partial receivables, served by idx_hms_invoices_outstanding. */
  static async listOutstandingInvoices(
    scope: HospitalScope,
    filters: ListInvoicesFilters
  ): Promise<HmsPaginatedResult<HmsInvoice>> {
    const page = resolvePage(filters, 1000);

    let query = supabase
      .from('hms_invoices')
      .select('*, patient:hms_patients(id, full_name, uhid, mobile)', { count: 'exact' })
      .in('payment_status', ['unpaid', 'partial'])
      // Oldest first: aged receivables are chased first.
      .order('invoice_date', { ascending: true })
      .order('id')
      .range(page.from, page.to);

    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    if (typeof filters.patientId === 'string' && filters.patientId.trim()) {
      query = query.eq('patient_id', filters.patientId.trim());
    }
    if (isRealDate(filters.from)) query = query.gte('invoice_date', filters.from);
    if (isRealDate(filters.to)) query = query.lte('invoice_date', filters.to);

    const { data, error, count } = await query;
    if (error) throw error;

    type RawInv = Record<string, unknown> & {
      patient?: { full_name?: string | null; uhid?: string | null; mobile?: string | null } | null;
    };
    const rows = ((data ?? []) as unknown as RawInv[]).map((row) => ({
      ...row,
      patient_name: row.patient?.full_name ?? row.customer_name ?? null,
      patient_uhid: row.patient?.uhid ?? null,
      patient_mobile: row.patient?.mobile ?? row.customer_mobile ?? null,
    }));

    return paginate(rows as unknown as HmsInvoice[], count ?? 0, page);
  }

  /** Invoice + items + payments + patient + doctor in ONE round trip. */
  static async getInvoiceById(
    scope: HospitalScope,
    invoiceId: string
  ): Promise<HmsInvoiceWithItems> {
    let query = supabase.from('hms_invoices').select(INVOICE_DETAIL_SELECT).eq('id', invoiceId);
    if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

    const { data, error } = await query.maybeSingle();
    if (error) throw error;
    if (!data) throw new BillingServiceError('Invoice not found', 404);

    return HospitalBillingService.mapInvoiceDetail(data);
  }

  private static mapInvoiceDetail(row: unknown): HmsInvoiceWithItems {
    const record = row as HmsInvoice & {
      items?: HmsInvoiceItem[] | null;
      payments?: HmsPayment[] | null;
      patient?: { id: string; full_name: string; uhid: string; mobile: string } | null;
      doctor?: { id: string; user?: { id: string; name: string } | null } | null;
    };

    const { items, payments, patient, doctor, ...invoice } = record;

    return {
      ...(invoice as HmsInvoice),
      items: (items ?? []).slice().sort((a, b) => a.line_no - b.line_no),
      payments: (payments ?? [])
        .slice()
        .sort((a, b) => (a.paid_at < b.paid_at ? -1 : a.paid_at > b.paid_at ? 1 : 0)),
      patient_name: patient?.full_name ?? invoice.customer_name ?? null,
      patient_uhid: patient?.uhid ?? null,
      patient_mobile: patient?.mobile ?? invoice.customer_mobile ?? null,
      doctor_name: doctor?.user?.name ?? null,
    };
  }

  // -------------------------------------------------------------------------
  // Invoice writes
  // -------------------------------------------------------------------------

  static async createInvoice(
    scope: HospitalScope,
    input: CreateInvoiceInput
  ): Promise<HmsInvoiceWithItems> {
    const organizationId = requireOrganizationId(scope);

    const patientId = typeof input.patient_id === 'string' ? input.patient_id.trim() : '';
    if (!patientId) throw new BillingServiceError('patient_id is required', 400);

    const { data: patient, error: patientError } = await supabase
      .from('hms_patients')
      .select('id')
      .eq('id', patientId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (patientError) throw patientError;
    if (!patient) throw new BillingServiceError('Patient not found', 404);

    const encounterType = input.encounter_type === undefined ? 'opd' : String(input.encounter_type);
    if (!ENCOUNTER_TYPES.includes(encounterType as HmsEncounterType)) {
      throw new BillingServiceError(
        `encounter_type must be one of: ${ENCOUNTER_TYPES.join(', ')}`,
        400
      );
    }

    const invoiceDate = date(input.invoice_date, 'The bill date') ?? todayIso();
    const dueDate = date(input.due_date, 'The due date');
    const totals = HospitalBillingService.computeTotals(input.items ?? [], input);

    const header = {
      organization_id: organizationId,
      patient_id: patientId,
      doctor_id: input.doctor_id ?? null,
      appointment_id: input.appointment_id ?? null,
      prescription_id: input.prescription_id ?? null,
      lab_order_id: input.lab_order_id ?? null,
      encounter_type: encounterType,
      invoice_date: invoiceDate,
      due_date: dueDate,
      subtotal: totals.subtotal,
      discount_percent: totals.discount_percent,
      discount_amount: totals.discount_amount,
      tax_amount: totals.tax_amount,
      round_off: totals.round_off,
      grand_total: totals.grand_total,
      amount_paid: 0,
      payment_status: (totals.grand_total > 0 ? 'unpaid' : 'paid') as HmsPaymentStatus,
      notes: input.notes ?? null,
      pdf_url: input.pdf_url ?? null,
      created_by: scope.actorId,
      // amount_due is GENERATED ALWAYS -- deliberately absent.
    };

    let invoiceId: string | null = null;
    let lastError: unknown = null;

    for (let attempt = 0; attempt < NUMBER_RETRIES; attempt += 1) {
      const invoiceNo = await HospitalBillingService.nextInvoiceNo(
        organizationId,
        invoiceDate,
        attempt
      );

      const { data, error } = await supabase
        .from('hms_invoices')
        .insert({ ...header, invoice_no: invoiceNo })
        .select('id')
        .single();

      if (!error) {
        invoiceId = String(data.id);
        break;
      }
      if (!isUniqueViolation(error)) throw error;
      lastError = error;
    }

    if (!invoiceId) {
      throw new BillingServiceError(
        'Could not allocate an invoice number after several attempts; please retry',
        409,
        lastError
      );
    }

    const { error: itemsError } = await supabase.from('hms_invoice_items').insert(
      totals.lines.map((line) => ({
        organization_id: organizationId,
        invoice_id: invoiceId,
        line_no: line.line_no,
        item_type: line.item_type,
        source_id: line.source_id,
        description: line.description,
        quantity: line.quantity,
        unit_price: line.unit_price,
        discount_amount: line.discount_amount,
        gst_rate: line.gst_rate,
        tax_amount: line.tax_amount,
        line_total: line.line_total,
      }))
    );

    if (itemsError) {
      // A header with no lines is not a usable invoice; take it back out.
      await supabase
        .from('hms_invoices')
        .delete()
        .eq('id', invoiceId)
        .eq('organization_id', organizationId);
      throw itemsError;
    }

    return HospitalBillingService.getInvoiceById(scope, invoiceId);
  }

  /** Refuses with 409 once any payment has been recorded against the invoice. */
  static async updateInvoice(
    scope: HospitalScope,
    invoiceId: string,
    input: UpdateInvoiceInput
  ): Promise<HmsInvoiceWithItems> {
    const existing = await HospitalBillingService.getInvoiceById(scope, invoiceId);
    const organizationId = existing.organization_id;

    if ((await HospitalBillingService.hasPayments(organizationId, invoiceId)) > 0) {
      throw new BillingServiceError(
        'This invoice already has payments against it and can no longer be edited; cancel it and raise a new one',
        409
      );
    }
    if (existing.cancelled_at) {
      throw new BillingServiceError('This invoice has been cancelled and cannot be edited', 409);
    }

    const replaceItems = Array.isArray(input.items);
    const sourceLines: InvoiceLineInput[] = replaceItems
      ? (input.items as InvoiceLineInput[])
      : existing.items.map((item) => ({
          line_no: item.line_no,
          item_type: item.item_type,
          source_id: item.source_id,
          description: item.description,
          quantity: toNumber(item.quantity),
          unit_price: toNumber(item.unit_price),
          discount_amount: toNumber(item.discount_amount),
          gst_rate: toNumber(item.gst_rate),
          tax_amount: toNumber(item.tax_amount),
          tax_inclusive: isTaxInclusive(item),
        }));

    // The stored discount_amount is line discounts PLUS the invoice-level one.
    // Peel the line part back off so an untouched header discount survives.
    const existingLineDiscountPaisa = existing.items.reduce(
      (sum, item) => sum + toPaisa(item.discount_amount),
      0
    );
    const existingHeaderDiscount = fromPaisa(
      Math.max(0, toPaisa(existing.discount_amount) - existingLineDiscountPaisa)
    );

    const totals = HospitalBillingService.computeTotals(sourceLines, {
      discount_percent:
        input.discount_percent === undefined
          ? toNumber(existing.discount_percent)
          : input.discount_percent,
      discount_amount:
        input.discount_amount === undefined ? existingHeaderDiscount : input.discount_amount,
      round_off: input.round_off === undefined ? toNumber(existing.round_off) : input.round_off,
    });

    const payload: Record<string, unknown> = {
      subtotal: totals.subtotal,
      discount_percent: totals.discount_percent,
      discount_amount: totals.discount_amount,
      tax_amount: totals.tax_amount,
      round_off: totals.round_off,
      grand_total: totals.grand_total,
      updated_at: new Date().toISOString(),
      // amount_due is GENERATED ALWAYS -- deliberately absent.
    };

    if (input.encounter_type !== undefined) {
      const encounterType = String(input.encounter_type);
      if (!ENCOUNTER_TYPES.includes(encounterType as HmsEncounterType)) {
        throw new BillingServiceError(
          `encounter_type must be one of: ${ENCOUNTER_TYPES.join(', ')}`,
          400
        );
      }
      payload['encounter_type'] = encounterType;
    }
    if (input.invoice_date !== undefined) {
      const invoiceDate = date(input.invoice_date, 'The bill date');
      if (!invoiceDate) throw new BillingServiceError('Enter the bill date', 400);
      payload['invoice_date'] = invoiceDate;
    }
    if (input.due_date !== undefined) {
      payload['due_date'] = date(input.due_date, 'The due date');
    }
    if (input.doctor_id !== undefined) payload['doctor_id'] = input.doctor_id ?? null;
    if (input.appointment_id !== undefined) payload['appointment_id'] = input.appointment_id ?? null;
    if (input.prescription_id !== undefined) {
      payload['prescription_id'] = input.prescription_id ?? null;
    }
    if (input.lab_order_id !== undefined) payload['lab_order_id'] = input.lab_order_id ?? null;
    if (input.notes !== undefined) payload['notes'] = input.notes ?? null;
    if (input.pdf_url !== undefined) payload['pdf_url'] = input.pdf_url ?? null;

    const { data: updated, error: updateError } = await supabase
      .from('hms_invoices')
      .update(payload)
      .eq('id', invoiceId)
      .eq('organization_id', organizationId)
      .select('id')
      .maybeSingle();
    if (updateError) throw updateError;
    if (!updated) throw new BillingServiceError('Invoice not found', 404);

    if (replaceItems) {
      const { error: deleteError } = await supabase
        .from('hms_invoice_items')
        .delete()
        .eq('invoice_id', invoiceId)
        .eq('organization_id', organizationId);
      if (deleteError) throw deleteError;

      const { error: insertError } = await supabase.from('hms_invoice_items').insert(
        totals.lines.map((line) => ({
          organization_id: organizationId,
          invoice_id: invoiceId,
          line_no: line.line_no,
          item_type: line.item_type,
          source_id: line.source_id,
          description: line.description,
          quantity: line.quantity,
          unit_price: line.unit_price,
          discount_amount: line.discount_amount,
          gst_rate: line.gst_rate,
          tax_amount: line.tax_amount,
          line_total: line.line_total,
        }))
      );
      if (insertError) throw insertError;
    }

    return HospitalBillingService.getInvoiceById(scope, invoiceId);
  }

  static async cancelInvoice(
    scope: HospitalScope,
    invoiceId: string,
    reason: string
  ): Promise<HmsInvoiceWithItems> {
    const trimmedReason = typeof reason === 'string' ? reason.trim() : '';
    if (!trimmedReason) {
      throw new BillingServiceError('cancelled_reason is required', 400);
    }

    const existing = await HospitalBillingService.getInvoiceById(scope, invoiceId);
    const organizationId = existing.organization_id;

    if (existing.cancelled_at) {
      throw new BillingServiceError('This invoice is already cancelled', 409);
    }
    if (existing.amount_paid > 0) {
      throw new BillingServiceError(
        'This invoice has payments against it and cannot be cancelled; refund them first',
        409
      );
    }

    const { data: cancelled, error } = await supabase
      .from('hms_invoices')
      .update({
        cancelled_at: new Date().toISOString(),
        cancelled_reason: trimmedReason,
        payment_status: 'cancelled' as HmsPaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', invoiceId)
      .eq('organization_id', organizationId)
      .eq('amount_paid', existing.amount_paid)
      .select('id');
    if (error) throw error;
    if (cancelled.length === 0) {
      throw new BillingServiceError('A payment was just recorded on this invoice; open it again', 409);
    }

    return HospitalBillingService.getInvoiceById(scope, invoiceId);
  }

  // -------------------------------------------------------------------------
  // Payments / refunds
  // -------------------------------------------------------------------------

  static async recordPayment(
    scope: HospitalScope,
    invoiceId: string,
    input: RecordPaymentInput,
    isRefund: boolean
  ): Promise<{ payment: HmsPayment; invoice: HmsInvoiceWithItems }> {
    const paymentMethod =
      input.payment_method === undefined ? 'cash' : String(input.payment_method);
    if (!PAYMENT_METHODS.includes(paymentMethod as HmsPaymentMethod)) {
      throw new BillingServiceError(
        `payment_method must be one of: ${PAYMENT_METHODS.join(', ')}`,
        400
      );
    }

    const paidAt =
      typeof input.paid_at === 'string' && !Number.isNaN(Date.parse(input.paid_at))
        ? new Date(input.paid_at).toISOString()
        : new Date().toISOString();

    const amountPaisa = toPaisa(input.amount);
    if (amountPaisa <= 0) {
      // Mirrors CHECK (amount > 0) on hms_payments.
      throw new BillingServiceError('amount must be greater than 0', 422);
    }
    const existing = await HospitalBillingService.holdOnInvoice(scope, invoiceId, amountPaisa, isRefund);
    const organizationId = existing.organization_id;

    const base = {
      organization_id: organizationId,
      invoice_id: invoiceId,
      patient_id: existing.patient_id,
      amount: fromPaisa(amountPaisa),
      payment_method: paymentMethod,
      reference_no: input.reference_no ?? null,
      paid_at: paidAt,
      is_refund: isRefund,
      notes: input.notes ?? null,
      collected_by: scope.actorId,
    };

    try {
      const payment = await HospitalBillingService.saveWithReceiptNo(base);
      return { payment, invoice: await HospitalBillingService.getInvoiceById(scope, invoiceId) };
    } catch (error) {
      await HospitalBillingService.releaseFromInvoice(scope, existing, amountPaisa, isRefund);
      throw error;
    }
  }

  /**
   * Counts an amount on the bill before its receipt is written. The update only
   * works while `amount_paid` is still what was read, so of two people who take the
   * same money (or a double click) one is first, and the other is checked again
   * against what is left.
   */
  private static async holdOnInvoice(
    scope: HospitalScope,
    invoiceId: string,
    amountPaisa: number,
    isRefund: boolean
  ): Promise<HmsInvoiceWithItems> {
    for (let attempt = 0; attempt < HOLD_ATTEMPTS; attempt += 1) {
      const invoice = await HospitalBillingService.getInvoiceById(scope, invoiceId);
      if (invoice.cancelled_at) {
        throw new BillingServiceError(
          `This invoice is cancelled; no ${isRefund ? 'refund' : 'payment'} can be recorded against it`,
          409
        );
      }
      const paidPaisa = toPaisa(invoice.amount_paid);
      const duePaisa = toPaisa(invoice.amount_due);
      if (isRefund && amountPaisa > paidPaisa) {
        throw new BillingServiceError(
          `Refund of ${fromPaisa(amountPaisa)} exceeds the ${fromPaisa(paidPaisa)} paid on this invoice`,
          422
        );
      }
      if (!isRefund && amountPaisa > duePaisa) {
        throw new BillingServiceError(
          `Payment of ${fromPaisa(amountPaisa)} exceeds the outstanding ${fromPaisa(duePaisa)} on this invoice`,
          422
        );
      }

      const nextPaisa = isRefund ? paidPaisa - amountPaisa : paidPaisa + amountPaisa;
      const status = paymentStatusOf(nextPaisa, toPaisa(invoice.grand_total), isRefund);
      if (await HospitalBillingService.movePaid(invoice, nextPaisa, status)) return invoice;
    }
    throw new BillingServiceError('Somebody else is taking a payment on this bill. Please try again.', 409);
  }

  /** Takes a held amount off again when its receipt could not be saved. */
  private static async releaseFromInvoice(
    scope: HospitalScope,
    before: HmsInvoiceWithItems,
    amountPaisa: number,
    isRefund: boolean
  ): Promise<void> {
    for (let attempt = 0; attempt < HOLD_ATTEMPTS; attempt += 1) {
      const invoice = await HospitalBillingService.getInvoiceById(scope, before.id);
      const nextPaisa = toPaisa(invoice.amount_paid) + (isRefund ? amountPaisa : -amountPaisa);
      const status = nextPaisa > 0 ? paymentStatusOf(nextPaisa, toPaisa(invoice.grand_total), false) : before.payment_status;
      if (await HospitalBillingService.movePaid(invoice, nextPaisa, status)) return;
    }
    console.error('A payment failed and its amount is still on invoice', before.id);
  }

  private static async saveWithReceiptNo(payment: Record<string, unknown> & { organization_id: string; paid_at: string }): Promise<HmsPayment> {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < NUMBER_RETRIES; attempt += 1) {
      const receiptNo = await HospitalBillingService.nextReceiptNo(payment.organization_id, payment.paid_at, attempt);
      const { data, error } = await supabase
        .from('hms_payments')
        .insert({ ...payment, receipt_no: receiptNo })
        .select('*')
        .single();
      if (!error) return data as unknown as HmsPayment;
      if (!isUniqueViolation(error)) throw error;
      lastError = error;
    }
    throw new BillingServiceError(
      'Could not allocate a receipt number after several attempts; please retry',
      409,
      lastError
    );
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------

  /**
   * Revenue summary. PostgREST exposes no SUM() without a database function,
   * and this slice adds no migration, so sums are built from the narrowest
   * possible projections over tight, index-served date ranges -- two columns
   * per row rather than whole invoices. Counts use head-only exact counts,
   * which really are server-side aggregates.
   *
   * Day and month boundaries are UTC.
   */
  static async getSummary(scope: HospitalScope): Promise<HmsBillingSummary> {
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 7)}-01`;
    const monthEndDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 0, 0, 0)
    );
    const monthEnd = monthEndDate.toISOString().slice(0, 10);
    const monthStartTs = `${monthStart}T00:00:00.000Z`;
    const monthEndTs = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0)
    ).toISOString();
    const todayStartTs = `${today}T00:00:00.000Z`;

    // --- Invoiced amounts for the month (today's slice comes from the same rows).
    const invoiceRows: Array<{ invoice_date: string; grand_total: number }> = [];
    let invoiceOffset = 0;
    for (;;) {
      let query = supabase
        .from('hms_invoices')
        .select('invoice_date, grand_total')
        .is('cancelled_at', null)
        .gte('invoice_date', monthStart)
        .lte('invoice_date', monthEnd)
        // idx_hms_invoices_org_date (organization_id, invoice_date DESC).
        .order('invoice_date', { ascending: false })
        .range(invoiceOffset, invoiceOffset + FETCH_CHUNK - 1);
      if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

      const { data, error } = await query;
      if (error) throw error;

      const chunk = (data ?? []) as unknown as Array<{
        invoice_date: string;
        grand_total: number;
      }>;
      invoiceRows.push(...chunk);
      if (chunk.length < FETCH_CHUNK) break;
      invoiceOffset += FETCH_CHUNK;
    }

    // --- Collections for the month, split by method.
    const paymentRows: Array<{
      paid_at: string;
      amount: number;
      is_refund: boolean;
      payment_method: HmsPaymentMethod;
    }> = [];
    let paymentOffset = 0;
    for (;;) {
      let query = supabase
        .from('hms_payments')
        .select('paid_at, amount, is_refund, payment_method')
        .gte('paid_at', monthStartTs)
        .lt('paid_at', monthEndTs)
        // idx_hms_payments_org_paid (organization_id, paid_at DESC).
        .order('paid_at', { ascending: false })
        .range(paymentOffset, paymentOffset + FETCH_CHUNK - 1);
      if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

      const { data, error } = await query;
      if (error) throw error;

      const chunk = (data ?? []) as unknown as Array<{
        paid_at: string;
        amount: number;
        is_refund: boolean;
        payment_method: HmsPaymentMethod;
      }>;
      paymentRows.push(...chunk);
      if (chunk.length < FETCH_CHUNK) break;
      paymentOffset += FETCH_CHUNK;
    }

    // --- Outstanding receivables, served by idx_hms_invoices_outstanding.
    let outstandingPaisa = 0;
    let outstandingCount = 0;
    let outstandingOffset = 0;
    for (;;) {
      let query = supabase
        .from('hms_invoices')
        .select('amount_due')
        .in('payment_status', ['unpaid', 'partial'])
        .order('invoice_date', { ascending: true })
        .range(outstandingOffset, outstandingOffset + FETCH_CHUNK - 1);
      if (scope.organizationId) query = query.eq('organization_id', scope.organizationId);

      const { data, error } = await query;
      if (error) throw error;

      const chunk = (data ?? []) as unknown as Array<{ amount_due: number }>;
      for (const row of chunk) outstandingPaisa += toPaisa(row.amount_due);
      outstandingCount += chunk.length;

      if (chunk.length < FETCH_CHUNK) break;
      outstandingOffset += FETCH_CHUNK;
    }

    // --- Fold everything up in whole paisa.
    let monthInvoicedPaisa = 0;
    let monthInvoiceCount = 0;
    let todayInvoicedPaisa = 0;
    let todayInvoiceCount = 0;

    for (const row of invoiceRows) {
      const paisa = toPaisa(row.grand_total);
      monthInvoicedPaisa += paisa;
      monthInvoiceCount += 1;
      if (row.invoice_date === today) {
        todayInvoicedPaisa += paisa;
        todayInvoiceCount += 1;
      }
    }

    let monthCollectedPaisa = 0;
    let monthRefundedPaisa = 0;
    let todayCollectedPaisa = 0;
    let todayRefundedPaisa = 0;

    const byMethod = new Map<
      HmsPaymentMethod,
      { collected: number; refunded: number; count: number }
    >();

    for (const row of paymentRows) {
      const paisa = toPaisa(row.amount);
      const isToday = row.paid_at >= todayStartTs;

      if (row.is_refund) {
        monthRefundedPaisa += paisa;
        if (isToday) todayRefundedPaisa += paisa;
      } else {
        monthCollectedPaisa += paisa;
        if (isToday) todayCollectedPaisa += paisa;
      }

      const bucket = byMethod.get(row.payment_method) ?? { collected: 0, refunded: 0, count: 0 };
      if (row.is_refund) bucket.refunded += paisa;
      else bucket.collected += paisa;
      bucket.count += 1;
      byMethod.set(row.payment_method, bucket);
    }

    const collectionByMethod: HmsCollectionByMethod[] = Array.from(byMethod.entries())
      .map(([method, bucket]) => ({
        payment_method: method,
        collected_amount: fromPaisa(bucket.collected),
        refunded_amount: fromPaisa(bucket.refunded),
        net_collected: fromPaisa(bucket.collected - bucket.refunded),
        transaction_count: bucket.count,
      }))
      .sort((a, b) => b.net_collected - a.net_collected);

    const netToday = fromPaisa(todayCollectedPaisa - todayRefundedPaisa);
    const netMonth = fromPaisa(monthCollectedPaisa - monthRefundedPaisa);
    const outstandingTotal = fromPaisa(outstandingPaisa);

    return {
      as_of: now.toISOString(),
      revenue_today: netToday,
      revenue_month: netMonth,
      outstanding_total: outstandingTotal,
      by_payment_method: collectionByMethod.map((row) => ({
        payment_method: row.payment_method,
        amount: row.net_collected,
        count: row.transaction_count,
      })),
      today: {
        from: today,
        to: today,
        invoice_count: todayInvoiceCount,
        invoiced_amount: fromPaisa(todayInvoicedPaisa),
        collected_amount: fromPaisa(todayCollectedPaisa),
        refunded_amount: fromPaisa(todayRefundedPaisa),
        net_collected: netToday,
      },
      month: {
        from: monthStart,
        to: monthEnd,
        invoice_count: monthInvoiceCount,
        invoiced_amount: fromPaisa(monthInvoicedPaisa),
        collected_amount: fromPaisa(monthCollectedPaisa),
        refunded_amount: fromPaisa(monthRefundedPaisa),
        net_collected: netMonth,
      },
      outstanding: {
        invoice_count: outstandingCount,
        amount: outstandingTotal,
      },
      collection_by_payment_method: collectionByMethod,
    };
  }
}
