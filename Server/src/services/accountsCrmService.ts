/**
 * Accounts <-> CRM (Real Estate) Integration Service.
 *
 * Implements Indian Real Estate accounting, GST, TDS & RERA rules:
 *   - GST: 1% Affordable, 5% Standard Residential (no ITC), 12% Commercial, 0% Post-OC
 *   - RERA Sec 4(2)(l)(D): 70% customer collection -> RERA Escrow Bank / 30% Free Ops Bank
 *   - TDS Sec 194-IA: 1% buyer deduction when property consideration exceeds Rs 50 Lakh
 *   - TDS Sec 194H: 2% on brokerage/channel partner commissions (threshold Rs 20,000/FY per Budget 2025)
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

export class AccountsCrmService {
  static async listProjects(scope: AccountsScope) {
    const { data, error } = await supabase
      .from('projects')
      .select('id, name, address, number_of_plots')
      .eq('organization_id', scope.organizationId)
      .order('name', { ascending: true });
    if (error) throw new AccountsServiceError(error.message, 500);
    return data ?? [];
  }

  static async listQuotations(scope: AccountsScope) {
    const [qRes, postedRes] = await Promise.all([
      supabase
        .from('quotations')
        .select(
          `id, quotation_number, quotation_date, expiry_date, total_amount, notes, lead_id, project_id,
           project:projects!inner(id, name, organization_id),
           lead:leads(id, full_name, first_name, last_name, phone, email)`
        )
        .eq('project.organization_id', scope.organizationId)
        .order('quotation_date', { ascending: false })
        .limit(150),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_id, total_amount')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'crm')
        .eq('source_entity_type', 'crm_demand')
        .eq('is_cancelled', false),
    ]);

    if (qRes.error) throw new AccountsServiceError(qRes.error.message, 500);

    const postedMap = new Map<string, { id: string; voucher_no: string }>();
    for (const v of (postedRes.data ?? []) as Array<{ id: string; voucher_no: string; source_entity_id: string | null }>) {
      if (v.source_entity_id) postedMap.set(v.source_entity_id, { id: v.id, voucher_no: v.voucher_no });
    }

    return ((qRes.data ?? []) as Array<Record<string, unknown>>).map((q) => {
      const lead = q.lead as { full_name?: string; first_name?: string; last_name?: string; phone?: string } | null;
      const project = q.project as { name?: string } | null;
      const leadName =
        lead?.full_name || [lead?.first_name, lead?.last_name].filter(Boolean).join(' ') || 'Customer';
      const total = round2(q.total_amount);
      return {
        id: String(q.id),
        quotation_number: q.quotation_number ? String(q.quotation_number) : String(q.id).slice(0, 8),
        quotation_date: String(q.quotation_date),
        total_amount: total,
        project_id: String(q.project_id),
        project_name: project?.name ?? 'Project',
        lead_id: String(q.lead_id),
        customer_name: leadName,
        customer_phone: lead?.phone ?? null,
        tds_194ia_applicable: total >= 5000000,
        posted_demand: postedMap.get(String(q.id)) ?? null,
      };
    });
  }

  static async postDemandNote(
    scope: AccountsScope,
    input: {
      quotation_id?: string | null;
      customer_name: string;
      project_name?: string;
      base_amount: number;
      gst_rate: number;
      demand_date?: string;
      reference_no?: string;
      narration?: string;
    }
  ) {
    const base = round2(input.base_amount);
    const gstRate = round2(input.gst_rate);
    if (base <= 0) throw new AccountsServiceError('Demand base amount must be positive', 400);
    if (![0, 1, 5, 12, 18].includes(gstRate)) {
      throw new AccountsServiceError('Allowed real estate GST rates: 0, 1, 5, 12, or 18%', 400);
    }

    const gstTotal = round2((base * gstRate) / 100);
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal - cgst);
    const grandTotal = round2(base + gstTotal);

    const ledgerMap = await getLedgerMapByCode(scope, [
      'AST-AR-01',
      'INC-CRM-REV',
      'LIA-GST-CGST',
      'LIA-GST-SGST',
    ]);

    const arId = requireLedger(ledgerMap, 'AST-AR-01');
    const lines: AccVoucherLineInput[] = [
      { ledger_id: arId, dr_cr: 'DR', amount: grandTotal, line_narration: `Demand note — ${input.customer_name}` },
      { ledger_id: requireLedger(ledgerMap, 'INC-CRM-REV'), dr_cr: 'CR', amount: base, line_narration: input.project_name || 'Real estate milestone' },
    ];
    if (cgst > 0) lines.push({ ledger_id: requireLedger(ledgerMap, 'LIA-GST-CGST'), dr_cr: 'CR', amount: cgst, line_narration: `CGST @ ${gstRate / 2}%` });
    if (sgst > 0) lines.push({ ledger_id: requireLedger(ledgerMap, 'LIA-GST-SGST'), dr_cr: 'CR', amount: sgst, line_narration: `SGST @ ${gstRate / 2}%` });

    return AccountsService.postVoucher(scope, {
      voucher_type: 'sales_invoice',
      voucher_date: input.demand_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: arId,
      reference_no: input.reference_no?.trim() || null,
      narration: input.narration?.trim() || `CRM Milestone Demand (${gstRate}% GST) — ${input.customer_name}`,
      source_module: 'crm',
      source_entity_type: input.quotation_id ? 'crm_demand' : 'crm_manual_demand',
      source_entity_id: input.quotation_id || null,
      metadata: { customer_name: input.customer_name, project_name: input.project_name || null, base_amount: base, gst_rate: gstRate },
      lines,
    });
  }

  static async postReraReceipt(
    scope: AccountsScope,
    input: {
      customer_name: string;
      gross_amount: number;
      is_advance?: boolean;
      apply_tds_194ia?: boolean;
      receipt_date?: string;
      reference_no?: string;
    }
  ) {
    const gross = round2(input.gross_amount);
    if (gross <= 0) throw new AccountsServiceError('Receipt amount must be positive', 400);

    const tds194ia = input.apply_tds_194ia ? round2(gross * 0.01) : 0;
    const netBank = round2(gross - tds194ia);
    const rera70 = round2(netBank * 0.7);
    const ops30 = round2(netBank - rera70);

    const ledgerMap = await getLedgerMapByCode(scope, [
      'AST-RERA-70',
      'AST-BANK-30',
      'AST-TDS-194IA',
      'AST-AR-01',
      'LIA-CRM-ADV',
    ]);

    const creditCode = input.is_advance ? 'LIA-CRM-ADV' : 'AST-AR-01';
    const creditLedgerId = requireLedger(ledgerMap, creditCode);

    const lines: AccVoucherLineInput[] = [
      { ledger_id: requireLedger(ledgerMap, 'AST-RERA-70'), dr_cr: 'DR', amount: rera70, line_narration: '70% RERA Escrow deposit' },
      { ledger_id: requireLedger(ledgerMap, 'AST-BANK-30'), dr_cr: 'DR', amount: ops30, line_narration: '30% Free Operations deposit' },
    ];
    if (tds194ia > 0) {
      lines.push({ ledger_id: requireLedger(ledgerMap, 'AST-TDS-194IA'), dr_cr: 'DR', amount: tds194ia, line_narration: '1% Buyer TDS u/s 194-IA (Form 26QB)' });
    }
    lines.push({
      ledger_id: creditLedgerId,
      dr_cr: 'CR',
      amount: gross,
      line_narration: input.is_advance ? `Booking advance — ${input.customer_name}` : `Customer receipt — ${input.customer_name}`,
    });

    return AccountsService.postVoucher(scope, {
      voucher_type: 'receipt',
      voucher_date: input.receipt_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: creditLedgerId,
      reference_no: input.reference_no?.trim() || null,
      narration: `RERA 70/30 Receipt — ${input.customer_name} (Escrow ₹${rera70}, Ops ₹${ops30}, TDS 194-IA ₹${tds194ia})`,
      source_module: 'crm',
      source_entity_type: 'crm_rera_receipt',
      metadata: { customer_name: input.customer_name, rera_70: rera70, ops_30: ops30, tds_194ia: tds194ia, is_advance: Boolean(input.is_advance) },
      lines,
    });
  }

  static async getReraEscrowSummary(scope: AccountsScope) {
    const codes = ['AST-RERA-70', 'AST-BANK-30', 'AST-TDS-194IA', 'LIA-CRM-ADV', 'INC-CRM-REV', 'LIA-TDS-194H'];
    const [ledgersRes, receiptsRes] = await Promise.all([
      supabase
        .from('acc_ledgers')
        .select('code, name, current_balance, current_balance_type')
        .eq('organization_id', scope.organizationId)
        .in('code', codes),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, voucher_date, total_amount, reference_no, narration, metadata')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'crm')
        .eq('source_entity_type', 'crm_rera_receipt')
        .eq('is_cancelled', false)
        .order('voucher_date', { ascending: false })
        .limit(50),
    ]);

    if (ledgersRes.error) throw new AccountsServiceError(ledgersRes.error.message, 500);

    const balances: Record<string, { name: string; balance: number; type: string }> = {};
    for (const r of (ledgersRes.data ?? []) as Array<{ code: string; name: string; current_balance: number | string; current_balance_type: string }>) {
      balances[r.code] = {
        name: r.name,
        balance: round2(r.current_balance),
        type: r.current_balance_type,
      };
    }

    return {
      balances,
      recent_receipts: receiptsRes.data ?? [],
    };
  }

  static async postBrokerage(
    scope: AccountsScope,
    input: {
      partner_name: string;
      base_amount: number;
      gst_rate?: number;
      apply_tds_194h?: boolean;
      bill_date?: string;
      reference_no?: string;
    }
  ) {
    const base = round2(input.base_amount);
    if (!input.partner_name?.trim() || base <= 0) {
      throw new AccountsServiceError('Channel partner name and positive brokerage amount are required', 400);
    }

    const gstRate = round2(input.gst_rate ?? 18);
    const gstTotal = round2((base * gstRate) / 100);
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal - cgst);
    const tds194h = input.apply_tds_194h === false ? 0 : round2(base * 0.02); // Budget 2025: 2% u/s 194H
    const netPayable = round2(base + gstTotal - tds194h);

    const ledgerMap = await getLedgerMapByCode(scope, [
      'EXP-CRM-BRK',
      'AST-GST-CGST',
      'AST-GST-SGST',
      'LIA-AP-01',
      'LIA-TDS-194H',
    ]);

    const apId = requireLedger(ledgerMap, 'LIA-AP-01');
    const lines: AccVoucherLineInput[] = [
      { ledger_id: requireLedger(ledgerMap, 'EXP-CRM-BRK'), dr_cr: 'DR', amount: base, line_narration: `Brokerage — ${input.partner_name}` },
    ];
    if (cgst > 0) lines.push({ ledger_id: requireLedger(ledgerMap, 'AST-GST-CGST'), dr_cr: 'DR', amount: cgst, line_narration: `Input CGST @ ${gstRate / 2}%` });
    if (sgst > 0) lines.push({ ledger_id: requireLedger(ledgerMap, 'AST-GST-SGST'), dr_cr: 'DR', amount: sgst, line_narration: `Input SGST @ ${gstRate / 2}%` });
    lines.push({ ledger_id: apId, dr_cr: 'CR', amount: netPayable, line_narration: `Payable to ${input.partner_name}` });
    if (tds194h > 0) {
      lines.push({ ledger_id: requireLedger(ledgerMap, 'LIA-TDS-194H'), dr_cr: 'CR', amount: tds194h, line_narration: 'TDS u/s 194H @ 2%' });
    }

    return AccountsService.postVoucher(scope, {
      voucher_type: 'purchase_invoice',
      voucher_date: input.bill_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: apId,
      reference_no: input.reference_no?.trim() || null,
      narration: `Brokerage bill — ${input.partner_name} (Base ₹${base}, GST ₹${gstTotal}, TDS 194H ₹${tds194h})`,
      source_module: 'crm',
      source_entity_type: 'crm_brokerage',
      metadata: { partner_name: input.partner_name, base_amount: base, gst_rate: gstRate, tds_194h: tds194h },
      lines,
    });
  }

  static async listCrmVouchersByType(scope: AccountsScope, entityType: string) {
    const { data, error } = await supabase
      .from('acc_vouchers')
      .select('id, voucher_no, voucher_date, total_amount, reference_no, narration, status, metadata')
      .eq('organization_id', scope.organizationId)
      .eq('source_module', 'crm')
      .eq('source_entity_type', entityType)
      .eq('is_cancelled', false)
      .order('voucher_date', { ascending: false })
      .limit(100);
    if (error) throw new AccountsServiceError(error.message, 500);
    return data ?? [];
  }

  static async listCancellations(scope: AccountsScope) {
    const [reqRes, postedRes] = await Promise.all([
      supabase
        .from('unit_release_requests')
        .select('id, status, reason, requested_at, decided_at, lead:leads!unit_release_requests_lead_id_fkey(full_name, first_name, last_name, phone)')
        .eq('organization_id', scope.organizationId)
        .order('requested_at', { ascending: false })
        .limit(100),
      supabase
        .from('acc_vouchers')
        .select('id, voucher_no, source_entity_id, total_amount')
        .eq('organization_id', scope.organizationId)
        .eq('source_module', 'crm')
        .eq('source_entity_type', 'crm_cancellation')
        .eq('is_cancelled', false),
    ]);

    if (reqRes.error) throw new AccountsServiceError(reqRes.error.message, 500);

    const postedMap = new Map<string, { id: string; voucher_no: string }>();
    for (const v of (postedRes.data ?? []) as Array<{ id: string; voucher_no: string; source_entity_id: string | null }>) {
      if (v.source_entity_id) postedMap.set(v.source_entity_id, { id: v.id, voucher_no: v.voucher_no });
    }

    return ((reqRes.data ?? []) as Array<Record<string, unknown>>).map((r) => {
      const lead = r.lead as { full_name?: string; first_name?: string; last_name?: string; phone?: string } | null;
      return {
        id: String(r.id),
        status: String(r.status),
        reason: String(r.reason),
        requested_at: String(r.requested_at),
        customer_name:
          lead?.full_name || [lead?.first_name, lead?.last_name].filter(Boolean).join(' ') || 'Customer',
        customer_phone: lead?.phone ?? null,
        refund_voucher: postedMap.get(String(r.id)) ?? null,
      };
    });
  }

  static async postCancellationRefund(
    scope: AccountsScope,
    requestId: string,
    input: {
      bank_ledger_id: string;
      advance_amount: number;
      forfeiture_amount?: number;
      refund_date?: string;
      reference_no?: string;
    }
  ) {
    const advance = round2(input.advance_amount);
    const forfeiture = round2(input.forfeiture_amount);
    const refund = round2(advance - forfeiture);
    if (!input.bank_ledger_id || advance <= 0 || refund < 0) {
      throw new AccountsServiceError('Valid bank ledger, advance amount, and forfeiture <= advance required', 400);
    }

    const ledgerMap = await getLedgerMapByCode(scope, ['LIA-CRM-ADV', 'INC-CRM-FORF']);
    const advId = requireLedger(ledgerMap, 'LIA-CRM-ADV');
    const lines: AccVoucherLineInput[] = [
      { ledger_id: advId, dr_cr: 'DR', amount: advance, line_narration: 'Customer advance reversed on cancellation' },
    ];
    if (forfeiture > 0) {
      lines.push({ ledger_id: requireLedger(ledgerMap, 'INC-CRM-FORF'), dr_cr: 'CR', amount: forfeiture, line_narration: 'Cancellation forfeiture income' });
    }
    if (refund > 0) {
      lines.push({ ledger_id: input.bank_ledger_id, dr_cr: 'CR', amount: refund, line_narration: 'Customer refund payout' });
    }

    return AccountsService.postVoucher(scope, {
      voucher_type: 'payment',
      voucher_date: input.refund_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: advId,
      reference_no: input.reference_no?.trim() || null,
      narration: `Unit cancellation refund (Advance ₹${advance}, Forfeited ₹${forfeiture}, Refund ₹${refund})`,
      source_module: 'crm',
      source_entity_type: 'crm_cancellation',
      source_entity_id: requestId,
      lines,
    });
  }

  static async postMarketingSpend(
    scope: AccountsScope,
    input: {
      channel: string;
      project_name?: string;
      base_amount: number;
      gst_rate?: number;
      spend_date?: string;
      reference_no?: string;
    }
  ) {
    const base = round2(input.base_amount);
    if (!input.channel?.trim() || base <= 0) {
      throw new AccountsServiceError('Ad channel and positive spend amount are required', 400);
    }
    const gstRate = round2(input.gst_rate ?? 18);
    const gstTotal = round2((base * gstRate) / 100);
    const cgst = round2(gstTotal / 2);
    const sgst = round2(gstTotal - cgst);
    const total = round2(base + gstTotal);

    const ledgerMap = await getLedgerMapByCode(scope, [
      'EXP-CRM-ADS',
      'AST-GST-CGST',
      'AST-GST-SGST',
      'LIA-AP-01',
    ]);
    const apId = requireLedger(ledgerMap, 'LIA-AP-01');
    const lines: AccVoucherLineInput[] = [
      { ledger_id: requireLedger(ledgerMap, 'EXP-CRM-ADS'), dr_cr: 'DR', amount: base, line_narration: `${input.channel} ads${input.project_name ? ` (${input.project_name})` : ''}` },
    ];
    if (cgst > 0) lines.push({ ledger_id: requireLedger(ledgerMap, 'AST-GST-CGST'), dr_cr: 'DR', amount: cgst, line_narration: `Input CGST @ ${gstRate / 2}%` });
    if (sgst > 0) lines.push({ ledger_id: requireLedger(ledgerMap, 'AST-GST-SGST'), dr_cr: 'DR', amount: sgst, line_narration: `Input SGST @ ${gstRate / 2}%` });
    lines.push({ ledger_id: apId, dr_cr: 'CR', amount: total, line_narration: `Vendor payable — ${input.channel}` });

    return AccountsService.postVoucher(scope, {
      voucher_type: 'purchase_invoice',
      voucher_date: input.spend_date || new Date().toISOString().slice(0, 10),
      party_ledger_id: apId,
      reference_no: input.reference_no?.trim() || null,
      narration: `Marketing spend: ${input.channel}${input.project_name ? ` — ${input.project_name}` : ''}`,
      source_module: 'crm',
      source_entity_type: 'crm_marketing_spend',
      metadata: { channel: input.channel, project_name: input.project_name || null, base_amount: base, gst_rate: gstRate },
      lines,
    });
  }
}
