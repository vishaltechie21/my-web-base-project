/**
 * Accounts <-> Hospital Management (HMS) Integration Service.
 *
 * Bridges HMS billing/pharmacy/doctor tables (migrations 097 & 098) into the
 * single double-entry Accounts core (migrations 095 & 099) following Indian
 * healthcare GST & TDS rules:
 *   - Core OPD/IPD/Lab care: GST-exempt (Notif. 12/2017-CT Rate Sl. No. 74)
 *   - Non-ICU room rent > Rs 5,000/day: 5% GST (no ITC) on full room charge
 *   - OPD / walk-in retail pharmacy: taxable supply of goods (GST slab)
 *   - TPA/Insurance settlement: Bank + TDS Receivable + Disallowance write-off
 *   - Visiting doctors: TDS Sec 194J @ 10% (threshold Rs 50,000/FY per Budget 2025)
 */

import { supabase } from '../config/database.js';
import {
  AccountsService,
  AccountsServiceError,
  type AccountsScope,
} from './accountsService.js';
import type { AccVoucherLineInput } from '../types/accounts.js';

function round2(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function getLedgerMapByCode(scope: AccountsScope, codes: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('acc_ledgers')
    .select('id, code')
    .eq('organization_id', scope.organizationId)
    .in('code', codes);
  if (error) throw new AccountsServiceError(error.message, 500);
  const map = new Map<string, string>();
  for (const row of (data ?? []) as Array<{ id: string; code: string | null }>) {
    if (row.code) map.set(row.code, row.id);
  }
  return map;
}

function requireLedger(map: Map<string, string>, code: string): string {
  const id = map.get(code);
  if (!id) {
    throw new AccountsServiceError(
      `Missing required ledger "${code}". Click "Setup Default CoA" on Accounts Dashboard first.`,
      422
    );
  }
  return id;
}

export class AccountsHospitalService {
  // -------------------------------------------------------------------------
  // 1. Daily HMS Revenue Sync (Invoices -> Sales Invoice Voucher)
  // -------------------------------------------------------------------------
  static async listInvoices(scope: AccountsScope, query: { from?: unknown; to?: unknown }) {
    let q = supabase
      .from('hms_invoices')
      .select(
        `id, invoice_no, invoice_date, encounter_type, subtotal, discount_amount, tax_amount,
         grand_total, amount_paid, amount_due, payment_status, cancelled_at,
         patient:hms_patients(id, full_name, uhid),
         doctor:hms_doctors(id, user:users!hms_doctors_user_id_fkey(name)),
         items:hms_invoice_items(item_type, description, quantity, unit_price, discount_amount, gst_rate, tax_amount, line_total)`
      )
      .eq('organization_id', scope.organizationId)
      .is('cancelled_at', null)
      .order('invoice_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(150);

    if (typeof query.from === 'string' && query.from.trim()) q = q.gte('invoice_date', query.from.trim());
    if (typeof query.to === 'string' && query.to.trim()) q = q.lte('invoice_date', query.to.trim());

    const [invRes, postedRes] = await Promise.all([
      q,
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_id, voucher_date, total_amount')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hospital')
        .eq('source_entity_type', 'hms_invoice')
        .eq('is_cancelled', false),
    ]);

    if (invRes.error) throw new AccountsServiceError(invRes.error.message, 500);
    if (postedRes.error) throw new AccountsServiceError(postedRes.error.message, 500);

    const postedMap = new Map<string, { id: string; voucher_no: string }>();
    for (const v of (postedRes.data ?? []) as Array<{ id: string; voucher_no: string; source_entity_id: string | null }>) {
      if (v.source_entity_id) postedMap.set(v.source_entity_id, { id: v.id, voucher_no: v.voucher_no });
    }

    return ((invRes.data ?? []) as Array<Record<string, unknown>>).map((inv) => {
      const items = (inv.items as Array<Record<string, unknown>> | null) ?? [];
      let exemptAmount = 0;
      let taxableAmount = 0;
      for (const item of items) {
        const tax = round2(item.tax_amount);
        const taxableBase = round2(round2(item.line_total) - tax);
        if (tax > 0 || round2(item.gst_rate) > 0) taxableAmount = round2(taxableAmount + taxableBase);
        else exemptAmount = round2(exemptAmount + taxableBase);
      }
      const patient = inv.patient as { full_name?: string; uhid?: string } | null;
      const doctor = inv.doctor as { user?: { name?: string } | null } | null;
      return {
        id: String(inv.id),
        invoice_no: String(inv.invoice_no),
        invoice_date: String(inv.invoice_date),
        encounter_type: String(inv.encounter_type),
        grand_total: round2(inv.grand_total),
        tax_amount: round2(inv.tax_amount),
        amount_paid: round2(inv.amount_paid),
        amount_due: round2(inv.amount_due),
        payment_status: String(inv.payment_status),
        exempt_amount: exemptAmount,
        taxable_amount: taxableAmount,
        patient_name: patient?.full_name ?? null,
        patient_uhid: patient?.uhid ?? null,
        doctor_name: doctor?.user?.name ?? null,
        posted_voucher: postedMap.get(String(inv.id)) ?? null,
      };
    });
  }

  static async postInvoice(
    scope: AccountsScope,
    invoiceId: string,
    options: { is_tpa?: boolean } = {}
  ) {
    const { data: inv, error } = await supabase
      .from('hms_invoices')
      .select(
        '*, patient:hms_patients(full_name, uhid), items:hms_invoice_items(*)'
      )
      .eq('organization_id', scope.organizationId)
      .eq('id', invoiceId)
      .maybeSingle();

    if (error) throw new AccountsServiceError(error.message, 500);
    if (!inv) throw new AccountsServiceError('Hospital invoice not found', 404);
    if (inv.cancelled_at) throw new AccountsServiceError('Cannot post a cancelled invoice', 400);

    const grandTotal = round2(inv.grand_total);
    if (grandTotal <= 0) throw new AccountsServiceError('Invoice total must be greater than zero', 400);

    const ledgerMap = await getLedgerMapByCode(scope, [
      'AST-AR-01',
      'AST-TPA-01',
      'INC-HMS-OPD',
      'INC-HMS-IPD',
      'INC-HMS-ROOM5',
      'INC-HMS-LAB',
      'INC-HMS-PHARM',
      'LIA-GST-CGST',
      'LIA-GST-SGST',
    ]);

    const debitLedgerCode = options.is_tpa ? 'AST-TPA-01' : 'AST-AR-01';
    const debitLedgerId = requireLedger(ledgerMap, debitLedgerCode);

    const buckets = new Map<string, number>();
    const addBucket = (code: string, amt: number) => {
      const val = round2(amt);
      if (val <= 0) return;
      buckets.set(code, round2((buckets.get(code) ?? 0) + val));
    };

    const items = (inv.items as Array<Record<string, unknown>> | null) ?? [];
    let totalTax = 0;
    for (const item of items) {
      const lineTotal = round2(item.line_total);
      const tax = round2(item.tax_amount);
      const base = Math.max(0, round2(lineTotal - tax));
      const itemType = String(item.item_type || 'service');
      const unitPrice = round2(item.unit_price);
      totalTax = round2(totalTax + tax);

      if (itemType === 'lab_test') addBucket('INC-HMS-LAB', base);
      else if (itemType === 'medicine') addBucket('INC-HMS-PHARM', base);
      else if (itemType === 'room' && (unitPrice > 5000 || tax > 0)) addBucket('INC-HMS-ROOM5', base);
      else if (inv.encounter_type === 'ipd') addBucket('INC-HMS-IPD', base);
      else addBucket('INC-HMS-OPD', base);
    }

    const cgst = round2(totalTax / 2);
    const sgst = round2(totalTax - cgst);
    addBucket('LIA-GST-CGST', cgst);
    addBucket('LIA-GST-SGST', sgst);

    const crSum = Array.from(buckets.values()).reduce((s, v) => round2(s + v), 0);
    const roundingDelta = round2(grandTotal - crSum);
    if (roundingDelta > 0) {
      const fallback = inv.encounter_type === 'ipd' ? 'INC-HMS-IPD' : 'INC-HMS-OPD';
      addBucket(fallback, roundingDelta);
    }

    const lines: AccVoucherLineInput[] = [
      {
        ledger_id: debitLedgerId,
        dr_cr: 'DR',
        amount: grandTotal,
        line_narration: `${options.is_tpa ? 'TPA claim' : 'Patient bill'} ${inv.invoice_no}`,
      },
    ];

    for (const [code, amount] of buckets.entries()) {
      lines.push({
        ledger_id: requireLedger(ledgerMap, code),
        dr_cr: 'CR',
        amount,
        line_narration: `${inv.invoice_no} (${code})`,
      });
    }

    // Exact balance safeguard if invoice-level discount reduced grandTotal below item sum
    const totalCr = lines.filter((l) => l.dr_cr === 'CR').reduce((s, l) => round2(s + l.amount), 0);
    const finalDr = round2(grandTotal);
    if (totalCr !== finalDr && totalCr > 0) {
      const lastCr = [...lines].reverse().find((l) => l.dr_cr === 'CR');
      if (lastCr) {
        const adjusted = round2(lastCr.amount + (finalDr - totalCr));
        if (adjusted > 0) lastCr.amount = adjusted;
      }
    }

    const patient = inv.patient as { full_name?: string; uhid?: string } | null;
    return AccountsService.postVoucher(scope, {
      voucher_type: 'sales_invoice',
      voucher_date: String(inv.invoice_date),
      party_ledger_id: debitLedgerId,
      reference_no: String(inv.invoice_no),
      narration: `HMS ${String(inv.encounter_type).toUpperCase()} bill — ${patient?.full_name || 'Patient'} (${patient?.uhid || ''})`,
      source_module: 'hospital',
      source_entity_type: 'hms_invoice',
      source_entity_id: invoiceId,
      lines,
    });
  }

  // -------------------------------------------------------------------------
  // 2. Shift Cash & Counter Close (hms_payments -> Contra Bank Deposit)
  // -------------------------------------------------------------------------
  static async getCashCounterSummary(scope: AccountsScope, date?: string) {
    const targetDate = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
    const dayStart = `${targetDate}T00:00:00.000Z`;
    const dayEnd = `${targetDate}T23:59:59.999Z`;

    const [payRes, contraRes] = await Promise.all([
      supabase
        .from('hms_payments')
        .select('id, receipt_no, amount, payment_method, is_refund, paid_at')
        .eq('organization_id', scope.organizationId)
        .gte('paid_at', dayStart)
        .lte('paid_at', dayEnd)
        .order('paid_at', { ascending: false }),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, total_amount, reference_no, voucher_date')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hospital')
        .eq('source_entity_type', 'cash_counter_deposit')
        .eq('voucher_date', targetDate)
        .eq('is_cancelled', false),
    ]);

    if (payRes.error) throw new AccountsServiceError(payRes.error.message, 500);

    const byMethod = new Map<string, { collected: number; refunded: number; count: number }>();
    let netTotal = 0;
    let cashNet = 0;

    for (const p of (payRes.data ?? []) as Array<{ amount: number | string; payment_method: string; is_refund: boolean }>) {
      const m = String(p.payment_method || 'other');
      const amt = round2(p.amount);
      const entry = byMethod.get(m) ?? { collected: 0, refunded: 0, count: 0 };
      entry.count += 1;
      if (p.is_refund) {
        entry.refunded = round2(entry.refunded + amt);
        netTotal = round2(netTotal - amt);
        if (m === 'cash') cashNet = round2(cashNet - amt);
      } else {
        entry.collected = round2(entry.collected + amt);
        netTotal = round2(netTotal + amt);
        if (m === 'cash') cashNet = round2(cashNet + amt);
      }
      byMethod.set(m, entry);
    }

    return {
      date: targetDate,
      net_total: netTotal,
      cash_net: cashNet,
      receipt_count: (payRes.data ?? []).length,
      by_method: Array.from(byMethod.entries()).map(([method, stats]) => ({
        payment_method: method,
        ...stats,
        net: round2(stats.collected - stats.refunded),
      })),
      deposits: contraRes.data ?? [],
    };
  }

  static async postCashDeposit(
    scope: AccountsScope,
    input: { date: string; bank_ledger_id: string; amount: number; reference_no?: string; notes?: string }
  ) {
    const amount = round2(input.amount);
    if (!input.bank_ledger_id || amount <= 0) {
      throw new AccountsServiceError('Bank ledger and positive amount are required', 400);
    }
    const ledgerMap = await getLedgerMapByCode(scope, ['AST-CASH-01']);
    const cashLedgerId = requireLedger(ledgerMap, 'AST-CASH-01');

    return AccountsService.postVoucher(scope, {
      voucher_type: 'contra',
      voucher_date: input.date || new Date().toISOString().slice(0, 10),
      reference_no: input.reference_no?.trim() || null,
      narration: input.notes?.trim() || `Hospital cash counter deposit (${input.date})`,
      source_module: 'hospital',
      source_entity_type: 'cash_counter_deposit',
      lines: [
        { ledger_id: input.bank_ledger_id, dr_cr: 'DR', amount, line_narration: 'Cash banked' },
        { ledger_id: cashLedgerId, dr_cr: 'CR', amount, line_narration: 'Counter cash cleared' },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // 3. TPA & Insurance Claims Settlement (TDS Receivable + Disallowance)
  // -------------------------------------------------------------------------
  static async listTpaClaims(scope: AccountsScope) {
    const [invRes, settledRes] = await Promise.all([
      supabase
        .from('hms_invoices')
        .select('id, invoice_no, invoice_date, grand_total, amount_paid, amount_due, payment_status, patient:hms_patients(full_name, uhid, insurance_provider, insurance_policy_number)')
        .eq('organization_id', scope.organizationId)
        .is('cancelled_at', null)
        .order('invoice_date', { ascending: false })
        .limit(150),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_id, total_amount')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hospital')
        .eq('source_entity_type', 'tpa_settlement')
        .eq('is_cancelled', false),
    ]);

    if (invRes.error) throw new AccountsServiceError(invRes.error.message, 500);

    const settledMap = new Map<string, { id: string; voucher_no: string; total_amount: number }>();
    for (const v of (settledRes.data ?? []) as Array<{ id: string; voucher_no: string; source_entity_id: string | null; total_amount: number | string }>) {
      if (v.source_entity_id) {
        settledMap.set(v.source_entity_id, {
          id: v.id,
          voucher_no: v.voucher_no,
          total_amount: round2(v.total_amount),
        });
      }
    }

    return ((invRes.data ?? []) as Array<Record<string, unknown>>)
      .filter((inv) => {
        const p = inv.patient as { insurance_provider?: string | null } | null;
        return Boolean(p?.insurance_provider) || round2(inv.amount_due) > 0;
      })
      .map((inv) => {
        const p = inv.patient as {
          full_name?: string;
          uhid?: string;
          insurance_provider?: string | null;
          insurance_policy_number?: string | null;
        } | null;
        return {
          id: String(inv.id),
          invoice_no: String(inv.invoice_no),
          invoice_date: String(inv.invoice_date),
          patient_name: p?.full_name ?? null,
          patient_uhid: p?.uhid ?? null,
          insurance_provider: p?.insurance_provider ?? null,
          insurance_policy_number: p?.insurance_policy_number ?? null,
          grand_total: round2(inv.grand_total),
          amount_due: round2(inv.amount_due),
          payment_status: String(inv.payment_status),
          settled_voucher: settledMap.get(String(inv.id)) ?? null,
        };
      });
  }

  static async settleTpaClaim(
    scope: AccountsScope,
    invoiceId: string,
    input: {
      bank_ledger_id: string;
      received_amount: number;
      tds_amount?: number;
      disallowance_amount?: number;
      settlement_date?: string;
      reference_no?: string;
    }
  ) {
    const received = round2(input.received_amount);
    const tds = round2(input.tds_amount);
    const disallowance = round2(input.disallowance_amount);
    const grossClaim = round2(received + tds + disallowance);

    if (!input.bank_ledger_id || grossClaim <= 0) {
      throw new AccountsServiceError('Bank ledger and positive settlement breakdown are required', 400);
    }

    const ledgerMap = await getLedgerMapByCode(scope, [
      'AST-TPA-01',
      'AST-TDS-TPA',
      'EXP-TPA-WO',
    ]);

    const tpaLedgerId = requireLedger(ledgerMap, 'AST-TPA-01');
    const lines: AccVoucherLineInput[] = [];
    if (received > 0) {
      lines.push({ ledger_id: input.bank_ledger_id, dr_cr: 'DR', amount: received, line_narration: 'Net TPA bank credit' });
    }
    if (tds > 0) {
      lines.push({ ledger_id: requireLedger(ledgerMap, 'AST-TDS-TPA'), dr_cr: 'DR', amount: tds, line_narration: 'TDS deducted by insurer/TPA' });
    }
    if (disallowance > 0) {
      lines.push({ ledger_id: requireLedger(ledgerMap, 'EXP-TPA-WO'), dr_cr: 'DR', amount: disallowance, line_narration: 'TPA claim disallowance / write-off' });
    }
    lines.push({ ledger_id: tpaLedgerId, dr_cr: 'CR', amount: grossClaim, line_narration: 'TPA claim settled' });

    return AccountsService.postVoucher(scope, {
      voucher_type: 'receipt',
      voucher_date: input.settlement_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: tpaLedgerId,
      reference_no: input.reference_no?.trim() || null,
      narration: `TPA settlement (Bank ₹${received}, TDS ₹${tds}, Disallowance ₹${disallowance})`,
      source_module: 'hospital',
      source_entity_type: 'tpa_settlement',
      source_entity_id: invoiceId,
      lines,
    });
  }

  // -------------------------------------------------------------------------
  // 4. Consultant / Visiting Doctor Payouts (TDS Sec 194J @ 10%)
  // -------------------------------------------------------------------------
  static async listDoctorPayouts(scope: AccountsScope) {
    const [docsRes, invRes, payoutsRes] = await Promise.all([
      supabase
        .from('hms_doctors')
        .select('id, specialization, consultation_fee, user:users!hms_doctors_user_id_fkey(name, email), department:hms_departments(name)')
        .eq('organization_id', scope.organizationId)
        .eq('is_active', true),
      supabase
        .from('hms_invoices')
        .select('doctor_id, grand_total')
        .eq('organization_id', scope.organizationId)
        .is('cancelled_at', null)
        .not('doctor_id', 'is', null),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, total_amount, voucher_date, source_entity_id, metadata')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hospital')
        .eq('source_entity_type', 'doctor_payout')
        .eq('is_cancelled', false),
    ]);

    if (docsRes.error) throw new AccountsServiceError(docsRes.error.message, 500);

    const billedByDoc = new Map<string, number>();
    for (const inv of (invRes.data ?? []) as Array<{ doctor_id: string | null; grand_total: number | string }>) {
      if (!inv.doctor_id) continue;
      billedByDoc.set(inv.doctor_id, round2((billedByDoc.get(inv.doctor_id) ?? 0) + round2(inv.grand_total)));
    }

    const paidByDoc = new Map<string, { total: number; count: number }>();
    for (const v of (payoutsRes.data ?? []) as Array<{ total_amount: number | string; metadata?: Record<string, unknown> | null }>) {
      const docId = typeof v.metadata?.doctor_id === 'string' ? v.metadata.doctor_id : null;
      if (!docId) continue;
      const e = paidByDoc.get(docId) ?? { total: 0, count: 0 };
      e.total = round2(e.total + round2(v.total_amount));
      e.count += 1;
      paidByDoc.set(docId, e);
    }

    return ((docsRes.data ?? []) as Array<Record<string, unknown>>).map((doc) => {
      const user = doc.user as { name?: string; email?: string } | null;
      const dept = doc.department as { name?: string } | null;
      const paid = paidByDoc.get(String(doc.id)) ?? { total: 0, count: 0 };
      return {
        id: String(doc.id),
        doctor_name: user?.name || 'Doctor',
        email: user?.email || null,
        department_name: dept?.name || null,
        specialization: doc.specialization ? String(doc.specialization) : null,
        consultation_fee: round2(doc.consultation_fee),
        total_billed: billedByDoc.get(String(doc.id)) ?? 0,
        total_paid_gross: paid.total,
        payout_count: paid.count,
        tds_threshold_exceeded: paid.total >= 50000,
      };
    });
  }

  static async payDoctorFee(
    scope: AccountsScope,
    doctorId: string,
    input: {
      bank_ledger_id: string;
      gross_fee: number;
      apply_tds_194j?: boolean;
      tds_rate?: number;
      payment_date?: string;
      reference_no?: string;
    }
  ) {
    const gross = round2(input.gross_fee);
    if (!input.bank_ledger_id || gross <= 0) {
      throw new AccountsServiceError('Bank ledger and positive gross fee are required', 400);
    }

    const { data: doc, error } = await supabase
      .from('hms_doctors')
      .select('id, user:users!hms_doctors_user_id_fkey(name)')
      .eq('organization_id', scope.organizationId)
      .eq('id', doctorId)
      .maybeSingle();

    if (error) throw new AccountsServiceError(error.message, 500);
    if (!doc) throw new AccountsServiceError('Doctor not found', 404);

    const rate = input.apply_tds_194j === false ? 0 : round2(input.tds_rate ?? 10);
    const tds = round2((gross * rate) / 100);
    const netPaid = round2(gross - tds);

    const ledgerMap = await getLedgerMapByCode(scope, ['EXP-DOC-FEE', 'LIA-TDS-194J']);
    const expLedgerId = requireLedger(ledgerMap, 'EXP-DOC-FEE');
    const lines: AccVoucherLineInput[] = [
      { ledger_id: expLedgerId, dr_cr: 'DR', amount: gross, line_narration: 'Consultant doctor professional fee' },
      { ledger_id: input.bank_ledger_id, dr_cr: 'CR', amount: netPaid, line_narration: 'Net payout to doctor' },
    ];
    if (tds > 0) {
      lines.push({
        ledger_id: requireLedger(ledgerMap, 'LIA-TDS-194J'),
        dr_cr: 'CR',
        amount: tds,
        line_narration: `TDS u/s 194J @ ${rate}%`,
      });
    }

    const docName = (doc as { user?: { name?: string } | null }).user?.name || 'Doctor';
    return AccountsService.postVoucher(scope, {
      voucher_type: 'payment',
      voucher_date: input.payment_date || new Date().toISOString().slice(0, 10),
      reference_no: input.reference_no?.trim() || null,
      narration: `Visiting doctor fee payout — ${docName} (Gross ₹${gross}, TDS 194J ₹${tds})`,
      source_module: 'hospital',
      source_entity_type: 'doctor_payout',
      metadata: { doctor_id: doctorId, gross_fee: gross, tds_rate: rate, tds_amount: tds },
      lines,
    });
  }

  // -------------------------------------------------------------------------
  // 5. Pharmacy Purchase Bills & Expiry Write-offs
  // -------------------------------------------------------------------------
  static async listPharmacyMovements(scope: AccountsScope) {
    const [movRes, postedRes] = await Promise.all([
      supabase
        .from('hms_stock_movements')
        .select('id, movement_type, quantity, unit_price, notes, created_at, item:hms_inventory_items(name, sku), batch:hms_inventory_batches(batch_number, supplier)')
        .eq('organization_id', scope.organizationId)
        .in('movement_type', ['purchase', 'expiry_writeoff'])
        .order('created_at', { ascending: false })
        .limit(150),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_id')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'hospital')
        .eq('source_entity_type', 'pharmacy_movement')
        .eq('is_cancelled', false),
    ]);

    if (movRes.error) throw new AccountsServiceError(movRes.error.message, 500);

    const postedMap = new Map<string, { id: string; voucher_no: string }>();
    for (const v of (postedRes.data ?? []) as Array<{ id: string; voucher_no: string; source_entity_id: string | null }>) {
      if (v.source_entity_id) postedMap.set(v.source_entity_id, { id: v.id, voucher_no: v.voucher_no });
    }

    return ((movRes.data ?? []) as Array<Record<string, unknown>>).map((m) => {
      const item = m.item as { name?: string; sku?: string } | null;
      const batch = m.batch as { batch_number?: string; supplier?: string } | null;
      const qty = Math.abs(round2(m.quantity));
      const unitPrice = round2(m.unit_price);
      return {
        id: String(m.id),
        movement_type: String(m.movement_type),
        quantity: qty,
        unit_price: unitPrice,
        total_value: round2(qty * unitPrice),
        item_name: item?.name || 'Item',
        batch_number: batch?.batch_number || null,
        supplier: batch?.supplier || null,
        notes: m.notes ? String(m.notes) : null,
        created_at: String(m.created_at),
        posted_voucher: postedMap.get(String(m.id)) ?? null,
      };
    });
  }

  static async postPharmacyMovement(scope: AccountsScope, movementId: string) {
    const { data: m, error } = await supabase
      .from('hms_stock_movements')
      .select('id, movement_type, quantity, unit_price, notes, created_at, item:hms_inventory_items(name), batch:hms_inventory_batches(batch_number, supplier)')
      .eq('organization_id', scope.organizationId)
      .eq('id', movementId)
      .maybeSingle();

    if (error) throw new AccountsServiceError(error.message, 500);
    if (!m) throw new AccountsServiceError('Stock movement not found', 404);

    const total = round2(Math.abs(round2(m.quantity)) * round2(m.unit_price));
    if (total <= 0) throw new AccountsServiceError('Movement value must be greater than zero', 400);

    const ledgerMap = await getLedgerMapByCode(scope, ['AST-INV-PHARM', 'LIA-AP-01', 'EXP-PHARM-WO']);
    const invLedgerId = requireLedger(ledgerMap, 'AST-INV-PHARM');
    const itemName = (m.item as { name?: string } | null)?.name || 'Pharmacy item';
    const batch = m.batch as { batch_number?: string; supplier?: string } | null;

    if (m.movement_type === 'purchase') {
      const apId = requireLedger(ledgerMap, 'LIA-AP-01');
      return AccountsService.postVoucher(scope, {
        voucher_type: 'purchase_invoice',
        voucher_date: String(m.created_at).slice(0, 10),
        party_ledger_id: apId,
        reference_no: batch?.batch_number || null,
        narration: `Pharmacy purchase: ${itemName}${batch?.supplier ? ` (${batch.supplier})` : ''}`,
        source_module: 'hospital',
        source_entity_type: 'pharmacy_movement',
        source_entity_id: movementId,
        lines: [
          { ledger_id: invLedgerId, dr_cr: 'DR', amount: total, line_narration: itemName },
          { ledger_id: apId, dr_cr: 'CR', amount: total, line_narration: batch?.supplier || 'Supplier payable' },
        ],
      });
    }

    if (m.movement_type === 'expiry_writeoff') {
      const expId = requireLedger(ledgerMap, 'EXP-PHARM-WO');
      return AccountsService.postVoucher(scope, {
        voucher_type: 'journal',
        voucher_date: String(m.created_at).slice(0, 10),
        reference_no: batch?.batch_number || null,
        narration: `Pharmacy expiry write-off: ${itemName}`,
        source_module: 'hospital',
        source_entity_type: 'pharmacy_movement',
        source_entity_id: movementId,
        lines: [
          { ledger_id: expId, dr_cr: 'DR', amount: total, line_narration: 'Expired stock loss' },
          { ledger_id: invLedgerId, dr_cr: 'CR', amount: total, line_narration: 'Inventory written off' },
        ],
      });
    }

    throw new AccountsServiceError(`Unsupported movement type for posting: ${m.movement_type}`, 400);
  }
}
