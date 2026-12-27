/**
 * Hospital Management (HMS) -- pharmacy counter, suppliers, purchases and reports.
 *
 * Everything that moves stock and money together is one database function from
 * migration 103, so it is saved whole or not at all, in one round trip. This
 * file checks who is asking, calls it, and puts refusals into plain words.
 */

import { supabase } from '../config/database.js';
import { paginate, resolvePage } from '../utils/serviceHelpers.js';
import type { HmsInvoiceWithItems, HmsPaginatedResult } from '../types/hospital.js';
import { HospitalBillingService } from './hospitalBillingService.js';
import {
  HospitalPharmacyService,
  PharmacyServiceError,
  counterMissingError,
  isCounterMissing,
  requireOrganizationId,
  type HospitalScope,
} from './hospitalPharmacyService.js';

type Json = Record<string, unknown>;

const SUPPLIER_TEXT = ['phone', 'gstin', 'drug_license_no', 'address'] as const;
const SUPPLIER_PAYMENT_METHODS = ['cash', 'card', 'upi', 'netbanking', 'cheque', 'other'];
const MAX_REPORT_DAYS = 400;

interface DatabaseError {
  code?: string;
  message: string;
}

function toServiceError(error: DatabaseError): unknown {
  // Raised by our own functions, worded for the person at the counter.
  if (error.code === 'P0001') return new PharmacyServiceError(error.message, 409);
  if (isCounterMissing(error)) return counterMissingError();
  if (error.code === '22P02' || error.code === '23514') {
    return new PharmacyServiceError('One of the values is not valid', 400);
  }
  return error;
}

async function callFunction<T>(name: string, args: Json): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    const { data, error } = await supabase.rpc(name, args);
    if (!error) return data as T;
    // An invoice made elsewhere at the same moment took the number. Nothing was
    // saved, so ask again.
    if (error.code === '23505' && attempt < 2) continue;
    throw toServiceError(error);
  }
}

function text(value: unknown, limit = 300): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
}

function reportRange(from: unknown, to: unknown): { p_from: string; p_to: string } {
  const isDay = (value: unknown): value is string =>
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
  if (!isDay(from) || !isDay(to) || from > to) {
    throw new PharmacyServiceError('Choose a from date and a to date', 400);
  }
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > MAX_REPORT_DAYS) {
    throw new PharmacyServiceError('Choose a period of 13 months or less', 400);
  }
  return { p_from: from, p_to: to };
}

export class HospitalCounterService {
  /** Every active medicine with its batches: what the counter searches and scans. */
  static async catalog(scope: HospitalScope): Promise<unknown[]> {
    return callFunction('fn_hms_counter_catalog', { p_org: requireOrganizationId(scope) });
  }

  // -------------------------------------------------------------------------
  // Counter bills
  // -------------------------------------------------------------------------

  static async sell(scope: HospitalScope, input: Json): Promise<HmsInvoiceWithItems> {
    const organizationId = requireOrganizationId(scope);
    const invoiceId = await callFunction<string>('fn_hms_counter_sale', {
      p_org: organizationId,
      p_actor: scope.actorId,
      p: input,
    });
    const invoice = await HospitalBillingService.getInvoiceById(scope, invoiceId);
    if (invoice.prescription_id) {
      await HospitalCounterService.updatePrescription(organizationId, invoice.prescription_id);
    }
    return invoice;
  }

  /** The bill is already saved by now, so a failure here must not look like a failed bill. */
  private static async updatePrescription(organizationId: string, prescriptionId: string, reopen = false) {
    try {
      await HospitalPharmacyService.refreshPrescriptionProgress(organizationId, prescriptionId, reopen);
    } catch (error) {
      console.error('[HospitalCounterService] prescription progress not updated', { prescriptionId, error });
    }
  }

  static async listSales(scope: HospitalScope, query: Json) {
    return HospitalBillingService.listInvoices(scope, { ...query, encounterType: 'pharmacy' });
  }

  /** Counter staff may open pharmacy bills only, not the hospital's others. */
  static async getSale(scope: HospitalScope, invoiceId: string): Promise<HmsInvoiceWithItems> {
    const invoice = await HospitalBillingService.getInvoiceById(scope, invoiceId);
    if (invoice.encounter_type !== 'pharmacy') throw new PharmacyServiceError('Bill not found', 404);
    return invoice;
  }

  static async voidSale(scope: HospitalScope, invoiceId: string, reason: unknown): Promise<HmsInvoiceWithItems> {
    const why = text(reason);
    if (!why) throw new PharmacyServiceError('Write why the bill is being cancelled', 400);
    const organizationId = requireOrganizationId(scope);
    await callFunction('fn_hms_void_sale', {
      p_org: organizationId,
      p_actor: scope.actorId,
      p_invoice: invoiceId,
      p_reason: why,
    });
    const invoice = await HospitalBillingService.getInvoiceById(scope, invoiceId);
    if (invoice.prescription_id) {
      await HospitalCounterService.updatePrescription(organizationId, invoice.prescription_id, true);
    }
    return invoice;
  }

  // -------------------------------------------------------------------------
  // Suppliers
  // -------------------------------------------------------------------------

  static async listSuppliers(scope: HospitalScope): Promise<unknown[]> {
    return callFunction('fn_hms_suppliers', { p_org: requireOrganizationId(scope) });
  }

  static async saveSupplier(scope: HospitalScope, input: Json, supplierId?: string): Promise<unknown> {
    const organizationId = requireOrganizationId(scope);
    const name = text(input['name'], 160);
    if (!name) throw new PharmacyServiceError('Enter the supplier name', 400);
    const creditDays = Number(input['credit_days'] ?? 0);
    const openingBalance = Number(input['opening_balance'] ?? 0);
    if (!Number.isInteger(creditDays) || creditDays < 0 || !Number.isFinite(openingBalance)) {
      throw new PharmacyServiceError('Credit days and opening balance must be numbers', 400);
    }

    const row = {
      name,
      ...Object.fromEntries(SUPPLIER_TEXT.map((key) => [key, text(input[key])])),
      credit_days: creditDays,
      opening_balance: openingBalance,
      is_active: input['is_active'] !== false,
      updated_at: new Date().toISOString(),
    };
    const table = supabase.from('hms_suppliers');
    const { data, error } = await (supplierId
      ? table.update(row).eq('id', supplierId).eq('organization_id', organizationId)
      : table.insert({ ...row, organization_id: organizationId })
    )
      .select('*')
      .maybeSingle();

    if (error?.code === '23505') throw new PharmacyServiceError(`${name} is already a supplier`, 409);
    if (error) throw toServiceError(error);
    if (!data) throw new PharmacyServiceError('Supplier not found', 404);
    return data;
  }

  /** The bills, returns and payments behind one supplier's balance, newest first. */
  static async supplierLedger(scope: HospitalScope, supplierId: string) {
    const organizationId = requireOrganizationId(scope);
    const own = (table: string, columns: string) =>
      supabase
        .from(table)
        .select(columns)
        .eq('organization_id', organizationId)
        .eq('supplier_id', supplierId)
        .order('created_at', { ascending: false })
        .limit(500);
    const [bills, payments] = await Promise.all([
      own('hms_purchases', 'id, kind, purchase_no, bill_no, bill_date, grand_total, created_at'),
      own('hms_supplier_payments', 'id, amount, payment_method, reference_no, paid_on, notes, created_at'),
    ]);
    const error = bills.error ?? payments.error;
    if (error) throw toServiceError(error);
    return { bills: bills.data, payments: payments.data };
  }

  static async paySupplier(scope: HospitalScope, supplierId: string, input: Json): Promise<unknown> {
    const organizationId = requireOrganizationId(scope);
    const amount = Math.round(Number(input['amount']) * 100) / 100;
    if (!(amount > 0)) throw new PharmacyServiceError('Enter the amount paid', 400);
    const method = String(input['payment_method'] ?? 'cash');
    if (!SUPPLIER_PAYMENT_METHODS.includes(method)) {
      throw new PharmacyServiceError('Choose how it was paid', 400);
    }

    // The foreign key alone would accept another organization's supplier.
    const { data: supplier, error: supplierError } = await supabase
      .from('hms_suppliers')
      .select('id')
      .eq('id', supplierId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    if (supplierError) throw toServiceError(supplierError);
    if (!supplier) throw new PharmacyServiceError('Supplier not found', 404);

    const { data, error } = await supabase
      .from('hms_supplier_payments')
      .insert({
        organization_id: organizationId,
        supplier_id: supplierId,
        amount,
        payment_method: method,
        reference_no: text(input['reference_no'], 80),
        notes: text(input['notes']),
        ...(text(input['paid_on']) && { paid_on: text(input['paid_on']) }),
        created_by: scope.actorId,
      })
      .select('*')
      .single();
    if (error) throw toServiceError(error);
    return data;
  }

  // -------------------------------------------------------------------------
  // Purchase bills and returns
  // -------------------------------------------------------------------------

  static async listPurchases(scope: HospitalScope, query: Json): Promise<HmsPaginatedResult<unknown>> {
    const page = resolvePage({ page: query['page'], limit: query['limit'] });
    let request = supabase
      .from('hms_purchases')
      .select('*, supplier:hms_suppliers(id, name, phone)', { count: 'exact' })
      .eq('organization_id', requireOrganizationId(scope))
      .order('created_at', { ascending: false })
      .range(page.from, page.to);
    if (query['kind'] === 'purchase' || query['kind'] === 'return') request = request.eq('kind', query['kind']);
    const supplierId = text(query['supplier_id']);
    if (supplierId) request = request.eq('supplier_id', supplierId);

    const { data, error, count } = await request;
    if (error) throw toServiceError(error);
    return paginate(data ?? [], count ?? 0, page);
  }

  static async getPurchase(scope: HospitalScope, purchaseId: string): Promise<unknown> {
    const { data, error } = await supabase
      .from('hms_purchases')
      .select(
        `*, supplier:hms_suppliers(id, name, phone, gstin, address),
         items:hms_purchase_items(*, item:hms_inventory_items(name, unit, units_per_strip),
           batch:hms_inventory_batches(id, batch_number, expiry_date, label_no, quantity_on_hand, cost_price))`
      )
      .eq('id', purchaseId)
      .eq('organization_id', requireOrganizationId(scope))
      .maybeSingle();
    if (error) throw toServiceError(error);
    if (!data) throw new PharmacyServiceError('Purchase bill not found', 404);
    return { ...data, items: data.items.sort((a: Json, b: Json) => Number(a['line_no']) - Number(b['line_no'])) };
  }

  static async savePurchase(scope: HospitalScope, input: Json): Promise<unknown> {
    const purchaseId = await callFunction<string>('fn_hms_save_purchase', {
      p_org: requireOrganizationId(scope),
      p_actor: scope.actorId,
      p: input,
    });
    return HospitalCounterService.getPurchase(scope, purchaseId);
  }

  // -------------------------------------------------------------------------
  // Reports
  // -------------------------------------------------------------------------

  static async salesReport(scope: HospitalScope, from: unknown, to: unknown): Promise<unknown> {
    return callFunction('fn_hms_sales_report', {
      p_org: requireOrganizationId(scope),
      ...reportRange(from, to),
    });
  }

  static async drugRegister(scope: HospitalScope, query: Json): Promise<unknown> {
    const schedule = String(query['schedule'] ?? 'H1');
    if (!['H', 'H1', 'X'].includes(schedule)) throw new PharmacyServiceError('Choose the schedule', 400);
    return callFunction('fn_hms_drug_register', {
      p_org: requireOrganizationId(scope),
      ...reportRange(query['from'], query['to']),
      p_schedule: schedule,
    });
  }
}
