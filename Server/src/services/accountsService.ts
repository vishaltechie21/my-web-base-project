/**
 * Unified Accounts & Ledger Service.
 *
 * All posting, balancing, numbering, period-lock checks, ledger balance updates,
 * and MCA Rule 3(1) audit snapshots execute atomically inside PostgreSQL RPCs
 * defined in migrations_old/099_accounts_cross_module_links.sql.
 */

import { round2, sanitizeSearch, resolvePage, paginate, ServiceError } from '../utils/serviceHelpers.js';
import { supabase } from '../config/database.js';
import type {
  AccBalanceType,
  AccBillAllocationInput,
  AccCostCenter,
  AccCostCenterType,
  AccDashboardSummary,
  AccIntegrationEvent,
  AccIntegrationEventStatus,
  AccLedger,
  AccLedgerCategory,
  AccLedgerType,
  AccPaginatedResult,
  AccSourceModule,
  AccTrialBalanceRow,
  AccVoucher,
  AccVoucherLineInput,
  AccVoucherStatus,
  AccVoucherType,
} from '../types/accounts.js';

export class AccountsServiceError extends ServiceError {
  constructor(message: string, statusCode = 400, details?: unknown) {
    super(message, statusCode, details);
    this.name = 'AccountsServiceError';
  }
}

export interface AccountsScope {
  organizationId: string;
  actorId: string;
}

export function resolveAccountsScope(
  userRole: string | undefined,
  userId: string,
  userOrganizationId: string | undefined,
  requestedOrganizationId?: unknown
): AccountsScope {
  if (userRole === 'administrator') {
    const requested =
      typeof requestedOrganizationId === 'string' && requestedOrganizationId.trim().length > 0
        ? requestedOrganizationId.trim()
        : null;
    if (!requested && !userOrganizationId) {
      return { organizationId: userId, actorId: userId };
    }
    return { organizationId: requested || userOrganizationId || userId, actorId: userId };
  }
  return { organizationId: userOrganizationId || userId, actorId: userId };
}


function currentIndianFY(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  if (month >= 4) return `${year}-${String(year + 1).slice(-2)}`;
  return `${year - 1}-${String(year).slice(-2)}`;
}

function mapPgError(error: { code?: string; message?: string }, fallback: string): AccountsServiceError {
  if (error.code === '23505') {
    return new AccountsServiceError(error.message || 'Duplicate record already exists', 409);
  }
  if (error.code === '22023' || error.code === '23503') {
    return new AccountsServiceError(error.message || 'Invalid input or reference', 400);
  }
  if (error.code === '42501') {
    return new AccountsServiceError(error.message || 'Accounting period is locked', 423);
  }
  if (error.code === 'P0002') {
    return new AccountsServiceError(error.message || 'Record not found', 404);
  }
  return new AccountsServiceError(error.message || fallback, 500);
}

interface SeedLedgerDef {
  name: string;
  code: string;
  category: AccLedgerCategory;
  type: AccLedgerType;
  opening_balance_type: AccBalanceType;
  module_tag?: string;
}

/** Standard Indian Chart of Accounts covering CRM (Real Estate), HRMS (Payroll) & Hospital (HMS). */
const DEFAULT_INDIAN_COA: SeedLedgerDef[] = [
  // Assets
  { name: 'Petty Cash', code: 'AST-CASH-01', category: 'asset', type: 'cash', opening_balance_type: 'DR' },
  { name: 'Main Operating Bank A/c', code: 'AST-BANK-01', category: 'asset', type: 'bank', opening_balance_type: 'DR' },
  { name: 'RERA Escrow Bank A/c (70%)', code: 'AST-RERA-70', category: 'asset', type: 'bank', opening_balance_type: 'DR', module_tag: 'crm' },
  { name: 'Free Operations Bank A/c (30%)', code: 'AST-BANK-30', category: 'asset', type: 'bank', opening_balance_type: 'DR', module_tag: 'crm' },
  { name: 'Sundry Debtors (Trade Receivables)', code: 'AST-AR-01', category: 'asset', type: 'customer', opening_balance_type: 'DR' },
  { name: 'TPA / Insurance Receivables', code: 'AST-TPA-01', category: 'asset', type: 'customer', opening_balance_type: 'DR', module_tag: 'hospital' },
  { name: 'Loans & Advances to Employees', code: 'AST-EMP-ADV', category: 'asset', type: 'general', opening_balance_type: 'DR', module_tag: 'hrms' },
  { name: 'TDS Receivable - Sec 194-IA (Buyer)', code: 'AST-TDS-194IA', category: 'asset', type: 'tax', opening_balance_type: 'DR', module_tag: 'crm' },
  { name: 'TDS Receivable - TPA / Insurance', code: 'AST-TDS-TPA', category: 'asset', type: 'tax', opening_balance_type: 'DR', module_tag: 'hospital' },
  { name: 'Input CGST', code: 'AST-GST-CGST', category: 'asset', type: 'tax', opening_balance_type: 'DR' },
  { name: 'Input SGST', code: 'AST-GST-SGST', category: 'asset', type: 'tax', opening_balance_type: 'DR' },
  { name: 'Input IGST', code: 'AST-GST-IGST', category: 'asset', type: 'tax', opening_balance_type: 'DR' },
  { name: 'Pharmacy Inventory', code: 'AST-INV-PHARM', category: 'asset', type: 'general', opening_balance_type: 'DR', module_tag: 'hospital' },

  // Liabilities
  { name: 'Sundry Creditors (Trade Payables)', code: 'LIA-AP-01', category: 'liability', type: 'vendor', opening_balance_type: 'CR' },
  { name: 'Customer Booking Advances (CRM)', code: 'LIA-CRM-ADV', category: 'liability', type: 'customer', opening_balance_type: 'CR', module_tag: 'crm' },
  { name: 'Patient Advance Deposits (HMS)', code: 'LIA-HMS-ADV', category: 'liability', type: 'customer', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'Salaries Payable (Net)', code: 'LIA-SAL-PAY', category: 'liability', type: 'general', opening_balance_type: 'CR', module_tag: 'hrms' },
  { name: 'Full & Final Settlement Payable', code: 'LIA-FNF-PAY', category: 'liability', type: 'general', opening_balance_type: 'CR', module_tag: 'hrms' },
  { name: 'PF Payable (Emp + Employer)', code: 'LIA-PF-PAY', category: 'liability', type: 'tax', opening_balance_type: 'CR', module_tag: 'hrms' },
  { name: 'ESI Payable (Emp + Employer)', code: 'LIA-ESI-PAY', category: 'liability', type: 'tax', opening_balance_type: 'CR', module_tag: 'hrms' },
  { name: 'Professional Tax (PT) Payable', code: 'LIA-PT-PAY', category: 'liability', type: 'tax', opening_balance_type: 'CR', module_tag: 'hrms' },
  { name: 'TDS Payable - Sec 192 (Salary)', code: 'LIA-TDS-192', category: 'liability', type: 'tax', opening_balance_type: 'CR', module_tag: 'hrms' },
  { name: 'TDS Payable - Sec 194H (Brokerage)', code: 'LIA-TDS-194H', category: 'liability', type: 'tax', opening_balance_type: 'CR', module_tag: 'crm' },
  { name: 'TDS Payable - Sec 194J (Doctor Fees)', code: 'LIA-TDS-194J', category: 'liability', type: 'tax', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'Consultant Doctor Fees Payable', code: 'LIA-DOC-PAY', category: 'liability', type: 'vendor', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'Output CGST', code: 'LIA-GST-CGST', category: 'liability', type: 'tax', opening_balance_type: 'CR' },
  { name: 'Output SGST', code: 'LIA-GST-SGST', category: 'liability', type: 'tax', opening_balance_type: 'CR' },
  { name: 'Output IGST', code: 'LIA-GST-IGST', category: 'liability', type: 'tax', opening_balance_type: 'CR' },

  // Equity
  { name: 'Share Capital / Owner Equity', code: 'EQ-CAP-01', category: 'equity', type: 'general', opening_balance_type: 'CR' },
  { name: 'Retained Earnings', code: 'EQ-RET-01', category: 'equity', type: 'general', opening_balance_type: 'CR' },

  // Income
  { name: 'Real Estate Contract Revenue', code: 'INC-CRM-REV', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'crm' },
  { name: 'Booking Forfeiture Income', code: 'INC-CRM-FORF', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'crm' },
  { name: 'OPD Healthcare Revenue (Exempt)', code: 'INC-HMS-OPD', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'IPD Healthcare Revenue (Exempt)', code: 'INC-HMS-IPD', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'Hospital Room Rent > Rs 5000 (5% GST)', code: 'INC-HMS-ROOM5', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'Lab & Diagnostics Revenue (Exempt)', code: 'INC-HMS-LAB', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'hospital' },
  { name: 'OPD Retail Pharmacy Sales (Taxable)', code: 'INC-HMS-PHARM', category: 'income', type: 'general', opening_balance_type: 'CR', module_tag: 'hospital' },

  // Expenses
  { name: 'Salaries & Wages Expense', code: 'EXP-SAL-01', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hrms' },
  { name: 'Employer PF & ESI Contribution', code: 'EXP-STAT-01', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hrms' },
  { name: 'Leave Encashment & Gratuity Expense', code: 'EXP-FNF-01', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hrms' },
  { name: 'Staff Reimbursements & Conveyance', code: 'EXP-REIMB-01', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hrms' },
  { name: 'Visiting Doctor Professional Fees', code: 'EXP-DOC-FEE', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hospital' },
  { name: 'TPA Claims Disallowance / Write-off', code: 'EXP-TPA-WO', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hospital' },
  { name: 'Pharmacy Expiry Write-off', code: 'EXP-PHARM-WO', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'hospital' },
  { name: 'Channel Partner Brokerage Expense', code: 'EXP-CRM-BRK', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'crm' },
  { name: 'Marketing & Ad Spend (Digital/Portals)', code: 'EXP-CRM-ADS', category: 'expense', type: 'general', opening_balance_type: 'DR', module_tag: 'crm' },
  { name: 'Office Rent & Utilities', code: 'EXP-RENT-01', category: 'expense', type: 'general', opening_balance_type: 'DR' },
];

export class AccountsService {
  // -------------------------------------------------------------------------
  // Seed Default Indian Multi-Module Chart of Accounts (idempotent)
  // -------------------------------------------------------------------------
  static async seedDefaultChartOfAccounts(scope: AccountsScope): Promise<{ inserted: number; total: number }> {
    const rows = DEFAULT_INDIAN_COA.map((item) => ({
      organization_id: scope.organizationId,
      name: item.name,
      code: item.code,
      category: item.category,
      type: item.type,
      opening_balance: 0,
      opening_balance_type: item.opening_balance_type,
      current_balance: 0,
      current_balance_type: item.opening_balance_type,
      metadata: item.module_tag ? { module_tag: item.module_tag, seeded: true } : { seeded: true },
    }));

    const { data, error } = await supabase
      .from('acc_ledgers')
      .upsert(rows, { onConflict: 'organization_id,name', ignoreDuplicates: true })
      .select('id');

    if (error) throw mapPgError(error, 'Failed to seed Chart of Accounts');
    return { inserted: data?.length ?? 0, total: DEFAULT_INDIAN_COA.length };
  }

  // -------------------------------------------------------------------------
  // Ledgers
  // -------------------------------------------------------------------------
  static async listLedgers(
    scope: AccountsScope,
    query: { page?: unknown; limit?: unknown; search?: unknown; category?: unknown; type?: unknown; is_active?: unknown }
  ): Promise<AccPaginatedResult<AccLedger>> {
    const p = resolvePage(query);
    let q = supabase
      .from('acc_ledgers')
      .select('*', { count: 'exact' })
      .eq('organization_id', scope.organizationId);

    if (typeof query.category === 'string' && query.category.trim()) {
      q = q.eq('category', query.category.trim());
    }
    if (typeof query.type === 'string' && query.type.trim()) {
      q = q.eq('type', query.type.trim());
    }
    if (query.is_active === 'true' || query.is_active === true) q = q.eq('is_active', true);
    if (query.is_active === 'false' || query.is_active === false) q = q.eq('is_active', false);

    const search = sanitizeSearch(query.search);
    if (search) q = q.or(`name.ilike.%${search}%,code.ilike.%${search}%`);

    const { data, count, error } = await q
      .order('category', { ascending: true })
      .order('name', { ascending: true })
      .range(p.from, p.to);

    if (error) throw mapPgError(error, 'Failed to list ledgers');
    return paginate((data ?? []) as AccLedger[], count ?? 0, p);
  }

  static async createLedger(scope: AccountsScope, input: Record<string, unknown>): Promise<AccLedger> {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const category = typeof input.category === 'string' ? input.category.trim() : '';
    const type = typeof input.type === 'string' ? input.type.trim() : 'general';
    if (!name) throw new AccountsServiceError('Ledger name is required', 400);
    if (!['asset', 'liability', 'equity', 'income', 'expense'].includes(category)) {
      throw new AccountsServiceError('Invalid ledger category', 400);
    }

    const openingBalance = round2(input.opening_balance);
    const openingType: AccBalanceType = input.opening_balance_type === 'CR' ? 'CR' : 'DR';

    const { data, error } = await supabase
      .from('acc_ledgers')
      .insert({
        organization_id: scope.organizationId,
        name,
        code: typeof input.code === 'string' && input.code.trim() ? input.code.trim() : null,
        parent_id: typeof input.parent_id === 'string' && input.parent_id ? input.parent_id : null,
        category,
        type,
        gstin: typeof input.gstin === 'string' && input.gstin.trim() ? input.gstin.trim().toUpperCase() : null,
        pan: typeof input.pan === 'string' && input.pan.trim() ? input.pan.trim().toUpperCase() : null,
        state_code: typeof input.state_code === 'string' && input.state_code.trim() ? input.state_code.trim() : null,
        opening_balance: Math.abs(openingBalance),
        opening_balance_type: openingType,
        current_balance: Math.abs(openingBalance),
        current_balance_type: openingType,
        metadata: typeof input.metadata === 'object' && input.metadata !== null ? input.metadata : {},
      })
      .select('*')
      .single();

    if (error) throw mapPgError(error, 'Failed to create ledger');
    return data as AccLedger;
  }

  static async updateLedger(scope: AccountsScope, id: string, input: Record<string, unknown>): Promise<AccLedger> {
    const patch: Record<string, unknown> = {};
    if (typeof input.name === 'string' && input.name.trim()) patch.name = input.name.trim();
    if (typeof input.code === 'string') patch.code = input.code.trim() || null;
    if (typeof input.gstin === 'string') patch.gstin = input.gstin.trim().toUpperCase() || null;
    if (typeof input.pan === 'string') patch.pan = input.pan.trim().toUpperCase() || null;
    if (typeof input.state_code === 'string') patch.state_code = input.state_code.trim() || null;
    if (typeof input.is_active === 'boolean') patch.is_active = input.is_active;
    if (Object.keys(patch).length === 0) throw new AccountsServiceError('No valid fields to update', 400);

    const { data, error } = await supabase
      .from('acc_ledgers')
      .update(patch)
      .eq('organization_id', scope.organizationId)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) throw mapPgError(error, 'Failed to update ledger');
    if (!data) throw new AccountsServiceError('Ledger not found', 404);
    return data as AccLedger;
  }

  // -------------------------------------------------------------------------
  // Cost Centers
  // -------------------------------------------------------------------------
  static async listCostCenters(
    scope: AccountsScope,
    query: { type?: unknown }
  ): Promise<AccCostCenter[]> {
    let q = supabase
      .from('acc_cost_centers')
      .select('*')
      .eq('organization_id', scope.organizationId)
      .order('cost_center_type', { ascending: true })
      .order('name', { ascending: true });

    if (typeof query.type === 'string' && query.type.trim()) {
      q = q.eq('cost_center_type', query.type.trim());
    }
    const { data, error } = await q;
    if (error) throw mapPgError(error, 'Failed to list cost centers');
    return (data ?? []) as AccCostCenter[];
  }

  static async createCostCenter(
    scope: AccountsScope,
    input: { name?: unknown; code?: unknown; cost_center_type?: unknown; source_ref_id?: unknown }
  ): Promise<AccCostCenter> {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name) throw new AccountsServiceError('Cost center name is required', 400);
    const validTypes: AccCostCenterType[] = [
      'project',
      'hms_department',
      'hrms_department',
      'branch',
      'general',
    ];
    const ccType =
      typeof input.cost_center_type === 'string' && validTypes.includes(input.cost_center_type as AccCostCenterType)
        ? (input.cost_center_type as AccCostCenterType)
        : 'general';

    const { data, error } = await supabase
      .from('acc_cost_centers')
      .insert({
        organization_id: scope.organizationId,
        name,
        code: typeof input.code === 'string' && input.code.trim() ? input.code.trim() : null,
        cost_center_type: ccType,
        source_ref_id: typeof input.source_ref_id === 'string' && input.source_ref_id ? input.source_ref_id : null,
      })
      .select('*')
      .single();

    if (error) throw mapPgError(error, 'Failed to create cost center');
    return data as AccCostCenter;
  }

  // -------------------------------------------------------------------------
  // Vouchers (atomic RPCs)
  // -------------------------------------------------------------------------
  static async listVouchers(
    scope: AccountsScope,
    query: {
      page?: unknown;
      limit?: unknown;
      search?: unknown;
      type?: unknown;
      status?: unknown;
      source_module?: unknown;
      from?: unknown;
      to?: unknown;
    }
  ): Promise<AccPaginatedResult<AccVoucher>> {
    const p = resolvePage(query);
    let q = supabase
      .from('acc_vouchers')
      .select('*, party:acc_ledgers!acc_vouchers_party_ledger_id_fkey(id, name)', { count: 'exact' })
      .eq('organization_id', scope.organizationId);

    if (typeof query.type === 'string' && query.type.trim() && query.type !== 'all') {
      q = q.eq('voucher_type', query.type.trim().replace(/-/g, '_'));
    }
    if (typeof query.status === 'string' && query.status.trim() && query.status !== 'all') {
      q = q.eq('status', query.status.trim());
    }
    if (typeof query.source_module === 'string' && query.source_module.trim() && query.source_module !== 'all') {
      q = q.eq('source_module', query.source_module.trim());
    }
    if (typeof query.from === 'string' && query.from.trim()) q = q.gte('voucher_date', query.from.trim());
    if (typeof query.to === 'string' && query.to.trim()) q = q.lte('voucher_date', query.to.trim());

    const search = sanitizeSearch(query.search);
    if (search) q = q.or(`voucher_no.ilike.%${search}%,reference_no.ilike.%${search}%,narration.ilike.%${search}%`);

    const { data, count, error } = await q
      .order('voucher_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(p.from, p.to);

    if (error) throw mapPgError(error, 'Failed to list vouchers');

    type RawRow = AccVoucher & { party?: { id: string; name: string } | null };
    const rows = ((data ?? []) as RawRow[]).map(({ party, ...rest }) => ({
      ...rest,
      party_name: party?.name ?? null,
    }));
    return paginate(rows, count ?? 0, p);
  }

  static async getVoucherById(scope: AccountsScope, id: string): Promise<AccVoucher> {
    const { data, error } = await supabase
      .from('acc_vouchers')
      .select(
        '*, party:acc_ledgers!acc_vouchers_party_ledger_id_fkey(id, name), lines:acc_voucher_lines(*, ledger:acc_ledgers(id, name))'
      )
      .eq('organization_id', scope.organizationId)
      .eq('id', id)
      .maybeSingle();

    if (error) throw mapPgError(error, 'Failed to load voucher');
    if (!data) throw new AccountsServiceError('Voucher not found', 404);

    type RawLine = Record<string, unknown> & { ledger?: { id: string; name: string } | null };
    const row = data as unknown as Omit<AccVoucher, 'lines'> & {
      party?: { id: string; name: string } | null;
      lines?: RawLine[];
    };
    const { party, lines, ...rest } = row;
    return {
      ...rest,
      party_name: party?.name ?? null,
      lines: (lines ?? []).map(({ ledger, ...l }) => ({
        ...(l as unknown as NonNullable<AccVoucher['lines']>[number]),
        ledger_name: ledger?.name ?? null,
      })),
    };
  }

  static async postVoucher(
    scope: AccountsScope,
    input: {
      voucher_type: AccVoucherType;
      voucher_no?: string | null;
      voucher_date?: string;
      effective_date?: string;
      financial_year?: string;
      party_ledger_id?: string | null;
      status?: AccVoucherStatus;
      reference_no?: string | null;
      reference_date?: string | null;
      narration?: string | null;
      round_off?: number;
      source_module?: AccSourceModule;
      source_entity_type?: string | null;
      source_entity_id?: string | null;
      metadata?: Record<string, unknown>;
      lines: AccVoucherLineInput[];
      bill_allocations?: AccBillAllocationInput[];
    }
  ): Promise<AccVoucher> {
    if (!input.voucher_type) throw new AccountsServiceError('voucher_type is required', 400);
    if (!Array.isArray(input.lines) || input.lines.length < 2) {
      throw new AccountsServiceError('A voucher requires at least 2 line entries', 400);
    }

    const payload = {
      organization_id: scope.organizationId,
      created_by: scope.actorId,
      voucher_type: input.voucher_type.replace(/-/g, '_'),
      voucher_no: input.voucher_no ?? null,
      voucher_date: input.voucher_date ?? new Date().toISOString().slice(0, 10),
      effective_date: input.effective_date ?? null,
      financial_year: input.financial_year ?? null,
      party_ledger_id: input.party_ledger_id ?? null,
      status: input.status ?? 'posted',
      reference_no: input.reference_no ?? null,
      reference_date: input.reference_date ?? null,
      narration: input.narration ?? null,
      round_off: round2(input.round_off),
      source_module: input.source_module ?? 'manual',
      source_entity_type: input.source_entity_type ?? null,
      source_entity_id: input.source_entity_id ?? null,
      metadata: input.metadata ?? {},
      lines: input.lines.map((line) => ({
        ...line,
        amount: round2(line.amount),
      })),
      bill_allocations: input.bill_allocations ?? [],
    };

    const { data, error } = await supabase.rpc('fn_acc_post_voucher', { p_payload: payload });
    if (error) throw mapPgError(error, 'Failed to post voucher');
    const created = data as { id: string };
    return this.getVoucherById(scope, created.id);
  }

  static async cancelVoucher(scope: AccountsScope, id: string, reason?: string): Promise<{ id: string; status: string }> {
    const { data, error } = await supabase.rpc('fn_acc_cancel_voucher', {
      p_organization_id: scope.organizationId,
      p_voucher_id: id,
      p_actor_id: scope.actorId,
      p_reason: reason?.trim() || null,
    });
    if (error) throw mapPgError(error, 'Failed to cancel voucher');
    return data as { id: string; status: string };
  }

  // -------------------------------------------------------------------------
  // Integration Outbox Queue & Posting Rules
  // -------------------------------------------------------------------------
  static async listIntegrationEvents(
    scope: AccountsScope,
    query: { page?: unknown; limit?: unknown; source_module?: unknown; status?: unknown }
  ): Promise<AccPaginatedResult<AccIntegrationEvent>> {
    const p = resolvePage(query);
    let q = supabase
      .from('acc_integration_events')
      .select('*', { count: 'exact' })
      .eq('organization_id', scope.organizationId);

    if (typeof query.source_module === 'string' && query.source_module.trim() && query.source_module !== 'all') {
      q = q.eq('source_module', query.source_module.trim());
    }
    if (typeof query.status === 'string' && query.status.trim() && query.status !== 'all') {
      q = q.eq('status', query.status.trim());
    }

    const { data, count, error } = await q.order('created_at', { ascending: false }).range(p.from, p.to);
    if (error) throw mapPgError(error, 'Failed to list integration events');
    return paginate((data ?? []) as AccIntegrationEvent[], count ?? 0, p);
  }

  static async enqueueIntegrationEvent(
    scope: AccountsScope,
    input: {
      source_module: Exclude<AccSourceModule, 'manual'>;
      event_type: string;
      source_entity_type: string;
      source_entity_id: string;
      event_date?: string;
      payload?: Record<string, unknown>;
    }
  ): Promise<AccIntegrationEvent> {
    const { data, error } = await supabase
      .from('acc_integration_events')
      .upsert(
        {
          organization_id: scope.organizationId,
          source_module: input.source_module,
          event_type: input.event_type,
          source_entity_type: input.source_entity_type,
          source_entity_id: input.source_entity_id,
          event_date: input.event_date ?? new Date().toISOString().slice(0, 10),
          payload: input.payload ?? {},
          status: 'pending' as AccIntegrationEventStatus,
        },
        {
          onConflict: 'organization_id,source_module,event_type,source_entity_type,source_entity_id',
          ignoreDuplicates: true,
        }
      )
      .select('*')
      .maybeSingle();

    if (error) throw mapPgError(error, 'Failed to enqueue integration event');
    if (data) return data as AccIntegrationEvent;

    const { data: existing, error: fetchError } = await supabase
      .from('acc_integration_events')
      .select('*')
      .eq('organization_id', scope.organizationId)
      .eq('source_module', input.source_module)
      .eq('event_type', input.event_type)
      .eq('source_entity_type', input.source_entity_type)
      .eq('source_entity_id', input.source_entity_id)
      .single();

    if (fetchError) throw mapPgError(fetchError, 'Failed to load existing integration event');
    return existing as AccIntegrationEvent;
  }

  static async listPostingRules(scope: AccountsScope) {
    const { data, error } = await supabase
      .from('acc_configurations')
      .select('*')
      .eq('organization_id', scope.organizationId)
      .eq('category', 'posting_rule')
      .order('config_key', { ascending: true });
    if (error) throw mapPgError(error, 'Failed to list posting rules');
    return data ?? [];
  }

  static async upsertPostingRule(
    scope: AccountsScope,
    configKey: string,
    configValue: Record<string, unknown>
  ) {
    const key = configKey.trim();
    if (!key) throw new AccountsServiceError('config_key is required', 400);

    const { data, error } = await supabase
      .from('acc_configurations')
      .upsert(
        {
          organization_id: scope.organizationId,
          category: 'posting_rule',
          config_key: key,
          config_value: configValue,
          is_active: true,
        },
        { onConflict: 'organization_id,category,config_key' }
      )
      .select('*')
      .single();

    if (error) throw mapPgError(error, 'Failed to save posting rule');
    return data;
  }

  // -------------------------------------------------------------------------
  // Reports & Dashboard Aggregates (powered by fn_acc_trial_balance RPC)
  // -------------------------------------------------------------------------
  static async getTrialBalance(
    scope: AccountsScope,
    query: { from?: unknown; to?: unknown; cost_center_id?: unknown }
  ): Promise<AccTrialBalanceRow[]> {
    const { data, error } = await supabase.rpc('fn_acc_trial_balance', {
      p_organization_id: scope.organizationId,
      p_from: typeof query.from === 'string' && query.from.trim() ? query.from.trim() : null,
      p_to: typeof query.to === 'string' && query.to.trim() ? query.to.trim() : null,
      p_cost_center_id:
        typeof query.cost_center_id === 'string' && query.cost_center_id.trim()
          ? query.cost_center_id.trim()
          : null,
    });
    if (error) throw mapPgError(error, 'Failed to compute trial balance');
    return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
      ledger_id: String(row.ledger_id),
      ledger_name: String(row.ledger_name),
      ledger_code: row.ledger_code ? String(row.ledger_code) : null,
      category: row.category as AccLedgerCategory,
      ledger_type: row.ledger_type as AccLedgerType,
      debit: round2(row.debit),
      credit: round2(row.credit),
      net_balance: round2(row.net_balance),
      balance_type: row.balance_type as AccBalanceType,
    }));
  }

  static async getDashboardSummary(scope: AccountsScope): Promise<AccDashboardSummary> {
    const [ledgersRes, recentRes, pendingRes, failedRes, tbRows, sourceRows] = await Promise.all([
      supabase
        .from('acc_ledgers')
        .select('category, type, current_balance, current_balance_type')
        .eq('organization_id', scope.organizationId)
        .neq('type', 'group')
        .eq('is_active', true),
      supabase
        .from('acc_vouchers')
        .select('*, party:acc_ledgers!acc_vouchers_party_ledger_id_fkey(id, name)')
        .eq('organization_id', scope.organizationId)
        .order('voucher_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(8),
      supabase
        .from('acc_integration_events')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', scope.organizationId)
        .eq('status', 'pending'),
      supabase
        .from('acc_integration_events')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', scope.organizationId)
        .eq('status', 'failed'),
      this.getTrialBalance(scope, {}),
      supabase
        .from('acc_vouchers')
        .select('source_module, total_amount')
        .eq('organization_id', scope.organizationId)
        .eq('status', 'posted')
        .eq('is_cancelled', false),
    ]);

    if (ledgersRes.error) throw mapPgError(ledgersRes.error, 'Failed to load ledger balances');
    if (recentRes.error) throw mapPgError(recentRes.error, 'Failed to load recent vouchers');

    let bankAndCash = 0;
    let receivables = 0;
    let payables = 0;

    for (const row of (ledgersRes.data ?? []) as Array<{
      category: string;
      type: string;
      current_balance: number | string;
      current_balance_type: string;
    }>) {
      const signed =
        row.current_balance_type === 'DR' ? round2(row.current_balance) : -round2(row.current_balance);
      if (row.type === 'bank' || row.type === 'cash') bankAndCash += signed;
      if (row.category === 'asset' && row.type === 'customer') receivables += Math.max(0, signed);
      if (row.category === 'liability' && row.type === 'vendor') payables += Math.max(0, -signed);
    }

    let revenueTotal = 0;
    let expenseTotal = 0;
    for (const r of tbRows) {
      const signed = r.balance_type === 'DR' ? r.net_balance : -r.net_balance;
      if (r.category === 'income') revenueTotal += -signed;
      if (r.category === 'expense') expenseTotal += signed;
    }

    const bySource: AccDashboardSummary['by_source_module'] = {
      manual: { count: 0, total_amount: 0 },
      crm: { count: 0, total_amount: 0 },
      hrms: { count: 0, total_amount: 0 },
      hospital: { count: 0, total_amount: 0 },
      factory: { count: 0, total_amount: 0 },
    };
    for (const row of (sourceRows.data ?? []) as Array<{ source_module: AccSourceModule; total_amount: number | string }>) {
      const bucket = bySource[row.source_module] ?? bySource.manual;
      bucket.count += 1;
      bucket.total_amount = round2(bucket.total_amount + round2(row.total_amount));
    }

    type RawVoucher = AccVoucher & { party?: { id: string; name: string } | null };
    const recentVouchers = ((recentRes.data ?? []) as RawVoucher[]).map(({ party, ...rest }) => ({
      ...rest,
      party_name: party?.name ?? null,
    }));

    return {
      financial_year: currentIndianFY(),
      bank_and_cash_balance: round2(bankAndCash),
      receivables_total: round2(receivables),
      payables_total: round2(payables),
      net_profit: round2(revenueTotal - expenseTotal),
      revenue_total: round2(revenueTotal),
      expense_total: round2(expenseTotal),
      pending_integration_events: pendingRes.count ?? 0,
      failed_integration_events: failedRes.count ?? 0,
      recent_vouchers: recentVouchers,
      by_source_module: bySource,
    };
  }
}

/**
 * Ledger lookups shared by the module bridges.
 *
 * `accountsCrmService`, `accountsHospitalService` and `accountsHrmsService`
 * each carried a byte-identical copy of both of these. They already import
 * from this file, so there is no cycle in exporting them here.
 */
export async function getLedgerMapByCode(
  scope: AccountsScope,
  codes: string[]
): Promise<Map<string, string>> {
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

/** Resolve a ledger id by code, or fail with a message that says what to do. */
export function requireLedger(map: Map<string, string>, code: string): string {
  const id = map.get(code);
  if (!id) {
    throw new AccountsServiceError(
      `Missing required ledger "${code}". Click "Setup Default CoA" on Accounts Dashboard first.`,
      422
    );
  }
  return id;
}
