/**
 * Unified Accounts Module Types (Client).
 * Mirrors Server/src/types/accounts.ts.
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
  cost_center_id?: string | null;
  line_narration?: string | null;
}

export interface AccVoucherLine {
  id: string;
  voucher_id: string;
  line_no: number;
  ledger_id: string;
  ledger_name?: string | null;
  dr_cr: AccBalanceType;
  amount: number;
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

// ── Phase 1: HRMS & Payroll Linked Types ──
export interface AccHrmsPayrollBreakdown {
  gross: number;
  emp_pf: number;
  emp_esi: number;
  pt: number;
  tds_192: number;
  loan_recovery: number;
  other_deductions: number;
  employer_pf: number;
  employer_esi: number;
  other_contributions: number;
  net_payable: number;
}

export interface AccHrmsPayrollRunRow {
  id: string;
  month: number;
  year: number;
  status: string;
  total_gross: number;
  total_deductions: number;
  total_contributions: number;
  total_net: number;
  employee_count: number;
  locked_at: string | null;
  paid_at: string | null;
  breakdown: AccHrmsPayrollBreakdown;
  posted_voucher: { id: string; voucher_no: string; voucher_date: string; total_amount: number } | null;
  posted_contrib_voucher: { id: string; voucher_no: string; voucher_date: string; total_amount: number } | null;
}

export interface AccHrmsStatutoryDue {
  code: string;
  label: string;
  due_rule: string;
  due_date: string;
  ledger_id: string | null;
  ledger_name: string;
  payable_amount: number;
  is_configured: boolean;
}

export interface AccHrmsLoanRow {
  id: string;
  employee_id: string;
  principal: number;
  emi: number;
  outstanding: number;
  start_month: number;
  start_year: number;
  status: string;
  reason: string | null;
  employee?: { id: string; name?: string | null; email?: string | null; department?: string | null } | null;
  disbursed_voucher: { id: string; voucher_no: string } | null;
}

export interface AccHrmsLoansResponse {
  loans: AccHrmsLoanRow[];
  advance_ledger_balance: number;
  advance_ledger_type: string;
}

export interface AccHrmsAdjustmentRow {
  id: string;
  month: number;
  year: number;
  label: string;
  type: 'earning' | 'deduction';
  amount: number;
  reason: string;
  status: string;
  employee?: { id: string; name?: string | null; email?: string | null; department?: string | null } | null;
}

// ── Phase 2: Hospital (HMS) Linked Types ──
export interface AccHmsInvoiceRow {
  id: string;
  invoice_no: string;
  invoice_date: string;
  encounter_type: string;
  grand_total: number;
  tax_amount: number;
  amount_paid: number;
  amount_due: number;
  payment_status: string;
  exempt_amount: number;
  taxable_amount: number;
  patient_name: string | null;
  patient_uhid: string | null;
  doctor_name: string | null;
  posted_voucher: { id: string; voucher_no: string } | null;
}

export interface AccHmsCashCounterSummary {
  date: string;
  net_total: number;
  cash_net: number;
  receipt_count: number;
  by_method: Array<{ payment_method: string; collected: number; refunded: number; count: number; net: number }>;
  deposits: Array<{ id: string; voucher_no: string; total_amount: number; reference_no: string | null; voucher_date: string }>;
}

export interface AccHmsTpaClaimRow {
  id: string;
  invoice_no: string;
  invoice_date: string;
  patient_name: string | null;
  patient_uhid: string | null;
  insurance_provider: string | null;
  insurance_policy_number: string | null;
  grand_total: number;
  amount_due: number;
  payment_status: string;
  settled_voucher: { id: string; voucher_no: string; total_amount: number } | null;
}

export interface AccHmsDoctorPayoutRow {
  id: string;
  doctor_name: string;
  email: string | null;
  department_name: string | null;
  specialization: string | null;
  consultation_fee: number;
  total_billed: number;
  total_paid_gross: number;
  payout_count: number;
  tds_threshold_exceeded: boolean;
}

export interface AccHmsPharmacyMovementRow {
  id: string;
  movement_type: string;
  quantity: number;
  unit_price: number;
  total_value: number;
  item_name: string;
  batch_number: string | null;
  supplier: string | null;
  notes: string | null;
  created_at: string;
  posted_voucher: { id: string; voucher_no: string } | null;
}

// ── Phase 3: CRM (Real Estate) Linked Types ──
export interface AccCrmProjectRow {
  id: string;
  name: string;
  address: string;
  number_of_plots: number;
}

export interface AccCrmQuotationRow {
  id: string;
  quotation_number: string;
  quotation_date: string;
  total_amount: number;
  project_id: string;
  project_name: string;
  lead_id: string;
  customer_name: string;
  customer_phone: string | null;
  tds_194ia_applicable: boolean;
  posted_demand: { id: string; voucher_no: string } | null;
}

export interface AccCrmVoucherRow {
  id: string;
  voucher_no: string;
  voucher_date: string;
  total_amount: number;
  reference_no: string | null;
  narration: string | null;
  status?: string;
  metadata?: Record<string, unknown> | null;
}

export interface AccCrmReraEscrowSummary {
  balances: Record<string, { name: string; balance: number; type: string }>;
  recent_receipts: AccCrmVoucherRow[];
}

export interface AccCrmCancellationRow {
  id: string;
  status: string;
  reason: string;
  requested_at: string;
  customer_name: string;
  customer_phone: string | null;
  refund_voucher: { id: string; voucher_no: string } | null;
}

/** A voucher as the reports read it. */
export interface AccReportVoucher {
  id: string;
  voucher_date: string;
  voucher_type: AccVoucherType;
  voucher_no: string;
  reference_no: string | null;
  narration: string | null;
  lines: Array<{ line_no: number; dr_cr: AccBalanceType; amount: number; ledger: { id: string; name: string; type: AccLedgerType } }>;
}

/** What one party owes, by the age of the oldest unpaid bills. */
export interface AccAgeingRow {
  ledger_id: string;
  name: string;
  d30: number;
  d60: number;
  d90: number;
  older: number;
  advance: number;
  balance: number;
}
