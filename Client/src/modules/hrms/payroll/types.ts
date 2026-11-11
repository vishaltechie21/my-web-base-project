/**
 * Comprehensive TypeScript definitions for the Vishray HRMS Native Payroll Module.
 * Aligned with Supabase consolidated 9-table schema (096_consolidate_payroll_schema).
 */

export type PayCycle = 'monthly' | 'bi_weekly' | 'weekly';
export type DaysBasis = 'calendar' | 'fixed_30' | 'working_days';
export type RoundingRule = 'round_half_up' | 'round_up' | 'round_down' | 'nearest_whole_rupee' | 'none';

export interface PayrollSettings {
  id: string;
  organization_id: string;
  financial_year_start_month: number; // 1-12, default 4 (April)
  pay_cycle: PayCycle;
  days_basis: DaysBasis;
  rounding_rule: RoundingRule;
  round_net_to_whole_rupee: boolean;
  pay_day: number; // 1-31
  lop_from_attendance: boolean;
  include_weekly_off_as_paid: boolean;
  currency: string;
  statutory_configs?: Partial<Record<StatutoryType, StatutoryConfig<Record<string, unknown>>>> | null;
  payslip_templates?: PayslipTemplate[] | null;
  created_at: string;
  updated_at: string;
}

export type ComponentType = 'income' | 'deduction' | 'contribution';
export type ComponentCalcType = 'fixed' | 'percentage' | 'formula' | 'attendance_based' | 'slab';

export interface SalaryComponent {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  type: ComponentType;
  calc_type: ComponentCalcType;
  percentage_of?: string | null; // e.g. 'BASIC', 'GROSS', 'CTC'
  default_value: number;
  formula?: string | null;
  is_taxable: boolean;
  is_statutory: boolean;
  is_part_of_ctc: boolean;
  is_pro_rata: boolean;
  is_recurring: boolean;
  show_on_payslip: boolean;
  payslip_order: number;
  min_value?: number | null;
  max_value?: number | null;
  effective_from?: string | null;
  effective_to?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SalaryStructure {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  is_active: boolean;
  components?: SalaryStructureComponent[];
  created_at: string;
  updated_at: string;
}

export interface SalaryStructureComponent {
  id: string;
  structure_id: string;
  component_id: string;
  sort_order: number;
  override_calc_type?: ComponentCalcType | null;
  override_value?: number | null;
  override_formula?: string | null;
  component?: SalaryComponent;
  created_at: string;
  updated_at: string;
}

export type AssignmentApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface AssignmentApprovalMeta {
  status: AssignmentApprovalStatus;
  submitted_by?: string | null;
  submitted_by_name?: string | null;
  submitted_at?: string | null;
  reviewed_by?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  reason?: string | null;
}

export interface EmployeeSalaryAssignment {
  id: string;
  organization_id: string;
  employee_id: string;
  structure_id: string;
  ctc_annual: number;
  gross_monthly?: number | null;
  effective_from: string; // YYYY-MM-DD
  effective_to?: string | null; // YYYY-MM-DD
  revision_reason?: string | null;
  created_by?: string | null;
  structure?: SalaryStructure;
  employee?: {
    id: string;
    name: string;
    email: string;
    employee_id?: string | null;
    department?: string | null;
    designation?: string | null;
    uan_number?: string | null;
    esi_number?: string | null;
    bank_account_number?: string | null;
    bank_ifsc?: string | null;
    bank_name?: string | null;
    pan_number?: string | null;
    date_of_joining?: string | null;
    date_of_exit?: string | null;
    state?: string | null;
  };
  overrides?: EmployeeComponentOverride[];
  approval_status?: AssignmentApprovalStatus;
  approval_meta?: AssignmentApprovalMeta;
  created_at: string;
  updated_at: string;
}

export interface EmployeeComponentOverride {
  id: string;
  assignment_id: string;
  component_id: string;
  fixed_value?: number | null;
  percentage?: number | null;
  component?: SalaryComponent;
  created_at: string;
  updated_at: string;
}

export type StatutoryType = 'PF' | 'ESI' | 'PT' | 'LWF' | 'TDS';

export interface StatutoryConfig<T = Record<string, unknown>> {
  id: string;
  organization_id: string;
  type: StatutoryType;
  config: T;
  effective_from: string;
  effective_to?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PFConfig {
  ee_rate_percent: number;
  er_rate_percent: number;
  wage_ceiling: number;
  eps_rate_percent: number;
  epf_diff_rate_percent: number;
  edli_rate_percent: number;
  admin_rate_percent: number;
  allow_actual_wage: boolean;
  notice?: string;
}

export interface ESIConfig {
  ee_rate_percent: number;
  er_rate_percent: number;
  wage_ceiling: number;
  round_rule: string;
  notice?: string;
}

export interface PTSlab {
  min_gross: number;
  max_gross: number | null;
  tax: number;
  february_tax?: number;
}

export interface PTConfig {
  states: Record<
    string,
    {
      slabs?: PTSlab[];
      male_slabs?: PTSlab[];
      female_slabs?: PTSlab[];
    }
  >;
  notice?: string;
}

export type PayrollRunStatus = 'draft' | 'calculated' | 'under_review' | 'approved' | 'locked' | 'paid';

export interface PayrollRun {
  id: string;
  organization_id: string;
  month: number;
  year: number;
  status: PayrollRunStatus;
  total_gross: number;
  total_deductions: number;
  total_contributions: number;
  total_net: number;
  employee_count: number;
  processed_by?: string | null;
  approved_by?: string | null;
  locked_at?: string | null;
  paid_at?: string | null;
  metadata?: Record<string, unknown>;
  processed_user?: { name: string } | null;
  approved_user?: { name: string } | null;
  created_at: string;
  updated_at: string;
}

export type RunEmployeeStatus = 'ok' | 'on_hold' | 'error';

export interface PayrollRunEmployee {
  id: string;
  run_id: string;
  employee_id: string;
  days_in_month: number;
  paid_days: number;
  lop_days: number;
  present_days: number;
  leave_days: number;
  holidays: number;
  weekly_offs: number;
  overtime_hours: number;
  gross: number;
  total_deductions: number;
  total_contributions: number;
  net_pay: number;
  status: RunEmployeeStatus;
  hold_reason?: string | null;
  notes?: string | null;
  lines?: PayrollRunLine[];
  payslip_meta?: Payslip | null;
  employee?: {
    id: string;
    name: string;
    email: string;
    employee_id?: string | null;
    department?: string | null;
    designation?: string | null;
    date_of_joining?: string | null;
    date_of_exit?: string | null;
    bank_account_number?: string | null;
    bank_ifsc?: string | null;
    bank_name?: string | null;
    pan_number?: string | null;
    uan_number?: string | null;
    esi_number?: string | null;
    state?: string | null;
  };
  created_at: string;
  updated_at: string;
}

export interface CalculationTrace {
  formula?: string;
  inputs?: Record<string, number | string | boolean>;
  pro_rata_factor?: number;
  raw_value?: number;
  rounded_value?: number;
  capped_min?: number;
  capped_max?: number;
  applied_rule?: string;
  notes?: string;
}

export interface PayrollRunLine {
  id: string;
  run_employee_id: string;
  component_id?: string | null;
  component_code: string;
  component_name: string;
  type: ComponentType;
  amount: number;
  calculation_trace: CalculationTrace;
  sort_order: number;
  created_at: string;
}

export type AdjustmentType = 'earning' | 'deduction';
export type AdjustmentStatus = 'pending' | 'applied' | 'cancelled';

export interface PayrollAdjustment {
  id: string;
  organization_id: string;
  employee_id: string;
  month: number;
  year: number;
  component_id?: string | null;
  label: string;
  type: AdjustmentType;
  amount: number;
  reason: string;
  status: AdjustmentStatus;
  created_by?: string | null;
  employee?: {
    id: string;
    name: string;
    email: string;
    employee_id?: string | null;
    department?: string | null;
    designation?: string | null;
  };
  created_at: string;
  updated_at: string;
}

export type LoanStatus = 'active' | 'paused' | 'closed';

export interface EmployeeLoan {
  id: string;
  organization_id: string;
  employee_id: string;
  principal: number;
  emi: number;
  start_month: number;
  start_year: number;
  outstanding: number;
  status: LoanStatus;
  reason?: string | null;
  repayments?: EmployeeLoanRepayment[];
  employee?: {
    id: string;
    name: string;
    email: string;
    employee_id?: string | null;
    department?: string | null;
    designation?: string | null;
  };
  created_at: string;
  updated_at: string;
}

export interface EmployeeLoanRepayment {
  id: string;
  loan_id: string;
  run_employee_id?: string | null;
  amount: number;
  repayment_date: string;
  notes?: string | null;
  created_at: string;
}

export interface PayslipTemplateLayout {
  header?: {
    showLogo?: boolean;
    companyName?: boolean;
    showAddress?: boolean;
    primaryColor?: string;
  };
  employeeDetails?: {
    showPan?: boolean;
    showUan?: boolean;
    showEsi?: boolean;
    showBank?: boolean;
    showDoj?: boolean;
    showDepartment?: boolean;
    showDesignation?: boolean;
  };
  attendance?: {
    showPresent?: boolean;
    showLop?: boolean;
    showHolidays?: boolean;
    showWeeklyOffs?: boolean;
    showTotalDays?: boolean;
  };
  earnings?: {
    title?: string;
    showArrears?: boolean;
  };
  deductions?: {
    title?: string;
  };
  contributions?: {
    title?: string;
    show?: boolean;
  };
  netPay?: {
    showInWords?: boolean;
    currencySymbol?: string;
  };
  footer?: {
    note?: string;
    showSignatory?: boolean;
    signatoryLabel?: string;
  };
}

export interface PayslipTemplate {
  id: string;
  organization_id: string;
  name: string;
  layout: PayslipTemplateLayout;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface Payslip {
  id: string;
  run_employee_id: string;
  template_id?: string | null;
  pdf_path?: string | null;
  generated_at: string;
  emailed_at?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface PayrollAuditLog {
  id: string;
  organization_id: string;
  entity: string;
  entity_id: string;
  action: string;
  old_value?: Record<string, unknown> | null;
  new_value?: Record<string, unknown> | null;
  user_id?: string | null;
  at: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Calculation Engine & Attendance Aggregator Types
// ─────────────────────────────────────────────────────────────────────────────

export interface AttendanceSummary {
  daysInMonth: number;
  paidDays: number;
  lopDays: number;
  presentDays: number;
  leaveDays: number;
  holidays: number;
  weeklyOffs: number;
  overtimeHours?: number;
  joinDate?: string | null; // YYYY-MM-DD
  exitDate?: string | null; // YYYY-MM-DD
}

export interface MonthlyAttendanceAggregate extends AttendanceSummary {
  activeDays: number;
  lateDays: number;
  halfDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  absentDays: number;
  shortLeaveDays: number;
  hasAttendanceLogs: boolean;
  isPartialMonth: boolean;
  upcomingDays: number;
}

export interface AdjustmentInput {
  componentCode?: string;
  label: string;
  type: 'earning' | 'deduction';
  amount: number;
  reason?: string;
}

export interface LoanInput {
  loanId: string;
  emi: number;
  outstanding: number;
  allowPartial?: boolean;
}

export interface CalculateSalaryInput {
  structure: SalaryStructure & { components?: SalaryStructureComponent[] };
  componentsCatalog?: SalaryComponent[];
  employeeOverrides?: EmployeeComponentOverride[];
  inputMode?: 'ctc' | 'gross';
  ctcAnnual?: number;
  grossMonthly?: number;
  attendanceSummary: AttendanceSummary;
  adjustments?: AdjustmentInput[];
  loans?: LoanInput[];
  statutoryConfig?: {
    PF?: StatutoryConfig<PFConfig>;
    ESI?: StatutoryConfig<ESIConfig>;
    PT?: StatutoryConfig<PTConfig>;
    TDS?: StatutoryConfig<{ fixed_amount?: number }>;
  };
  settings?: Partial<PayrollSettings>;
  state?: string;
  gender?: 'male' | 'female' | 'other';
  month?: number; // 1-12
  year?: number;
}

export interface PayrollLineResult {
  componentId?: string | null;
  componentCode: string;
  componentName: string;
  type: ComponentType;
  amount: number;
  fullMonthAmount: number;
  isProRata: boolean;
  sortOrder: number;
  trace: CalculationTrace;
}

export interface LoanRecoveryResult {
  loanId: string;
  requestedEmi: number;
  recoveredAmount: number;
  remainingOutstanding: number;
  carriedShortfall: number;
}

export interface CalculateSalaryOutput {
  lines: PayrollLineResult[];
  fullMonthGross: number;
  proRataReductionAmount: number;
  gross: number;
  totalDeductions: number;
  totalContributions: number;
  netPay: number;
  ctcMonthly: number;
  ctcAnnual: number;
  paidDays: number;
  lopDays: number;
  daysBasis: number;
  loanRecoveries: LoanRecoveryResult[];
  trace: Record<string, CalculationTrace>;
}

export interface PayslipDetailPayload {
  run?: Partial<PayrollRun> | null;
  runEmployee: PayrollRunEmployee;
  month: number;
  year: number;
  template?: PayslipTemplate | null;
  organizationName?: string;
  organizationAddress?: string;
}
