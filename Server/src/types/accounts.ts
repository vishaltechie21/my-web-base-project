/**
 * Unified Accounts Module Types (Server).
 * Mirrors migrations_old/095_accounts_module_core_schema.sql and migrations_old/099_accounts_cross_module_links.sql.
 */

export type AccLedgerCategory = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export type AccLedgerType =
  | 'group'
  | 'bank'
  | 'cash'
  | 'customer'
  | 'vendor'
  | 'tax'
  | 'fixed_asset'
  | 'general';
export type AccBalanceType = 'DR' | 'CR';

export type AccVoucherType =
  | 'payment'
  | 'receipt'
  | 'contra'
  | 'journal'
  | 'cheque_return'
  | 'reversing_journal'
  | 'memorandum'
  | 'sales_invoice'
  | 'credit_note'
  | 'sales_debit_note'
  | 'purchase_invoice'
  | 'debit_note';

export type AccVoucherStatus = 'draft' | 'pending_approval' | 'posted' | 'cancelled';
export type AccSourceModule = 'manual' | 'crm' | 'hrms' | 'hospital' | 'factory';
export type AccCostCenterType =
  | 'project'
  | 'hms_department'
  | 'hrms_department'
  | 'branch'
  | 'general';
export type AccIntegrationEventStatus = 'pending' | 'posted' | 'failed' | 'ignored';

export interface AccLedger {
  id: string;
  organization_id: string;
  name: string;
  code: string | null;
  parent_id: string | null;
  category: AccLedgerCategory;
  type: AccLedgerType;
  gstin: string | null;
  pan: string | null;
  state_code: string | null;
  currency: string;
  opening_balance: number;
  opening_balance_type: AccBalanceType;
  current_balance: number;
  current_balance_type: AccBalanceType;
  is_active: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AccCostCenter {
  id: string;
  organization_id: string;
  name: string;
  code: string | null;
  cost_center_type: AccCostCenterType;
  source_ref_id: string | null;
  is_active: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface AccVoucherLineInput {
  ledger_id: string;
  dr_cr: AccBalanceType;
  amount: number;
  item_name?: string | null;
  quantity?: number | null;
  rate?: number | null;
  unit?: string | null;
  hsn_sac_code?: string | null;
  gst_rate?: number;
  cgst_amount?: number;
  sgst_amount?: number;
  igst_amount?: number;
  cost_center_id?: string | null;
  line_narration?: string | null;
}

export interface AccBillAllocationInput {
  party_ledger_id: string;
  ref_type: 'new_ref' | 'agst_ref' | 'advance' | 'on_account';
  ref_no: string;
  due_date?: string | null;
  allocated_amount: number;
  dr_cr: AccBalanceType;
}

export interface AccVoucherLine {
  id: string;
  voucher_id: string;
  line_no: number;
  ledger_id: string;
  ledger_name?: string | null;
  dr_cr: AccBalanceType;
  amount: number;
  item_name: string | null;
  quantity: number | null;
  rate: number | null;
  unit: string | null;
  hsn_sac_code: string | null;
  gst_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cost_center_id: string | null;
  line_narration: string | null;
}

export interface AccVoucher {
  id: string;
  organization_id: string;
  voucher_type: AccVoucherType;
  voucher_no: string;
  voucher_date: string;
  effective_date: string;
  financial_year: string;
  party_ledger_id: string | null;
  party_name?: string | null;
  total_amount: number;
  tax_amount: number;
  round_off: number;
  currency: string;
  status: AccVoucherStatus;
  reference_no: string | null;
  reference_date: string | null;
  narration: string | null;
  source_module: AccSourceModule;
  source_entity_type: string | null;
  source_entity_id: string | null;
  is_cancelled: boolean;
  cancelled_reason: string | null;
  created_at: string;
  updated_at: string;
  lines?: AccVoucherLine[];
}

export interface AccIntegrationEvent {
  id: string;
  organization_id: string;
  source_module: Exclude<AccSourceModule, 'manual'>;
  event_type: string;
  source_entity_type: string;
  source_entity_id: string;
  event_date: string;
  payload: Record<string, unknown>;
  status: AccIntegrationEventStatus;
  voucher_id: string | null;
  error_message: string | null;
  attempts: number;
  processed_at: string | null;
  created_at: string;
}

export interface AccTrialBalanceRow {
  ledger_id: string;
  ledger_name: string;
  ledger_code: string | null;
  category: AccLedgerCategory;
  ledger_type: AccLedgerType;
  debit: number;
  credit: number;
  net_balance: number;
  balance_type: AccBalanceType;
}

export interface AccDashboardSummary {
  financial_year: string;
  bank_and_cash_balance: number;
  receivables_total: number;
  payables_total: number;
  net_profit: number;
  revenue_total: number;
  expense_total: number;
  pending_integration_events: number;
  failed_integration_events: number;
  recent_vouchers: AccVoucher[];
  by_source_module: Record<AccSourceModule, { count: number; total_amount: number }>;
}

export interface AccPaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
