/**
 * Server-side TypeScript definitions for Vishray Dynamic Payroll module
 * Fully compatible with new dynamic schema and legacy payrollEngineService.
 */

export type LegacySalaryComponentType = 'fixed' | 'percentage';
export type SalaryComponentType = LegacySalaryComponentType;
export type PayrollStatus = 'draft' | 'generated' | 'admin_approved' | 'org_approved' | 'paid';

export type PayCycle = 'monthly' | 'bi_weekly' | 'weekly';
export type DaysBasis = 'calendar' | 'fixed_30' | 'working_days';
export type RoundingRule = 'round_half_up' | 'round_up' | 'round_down' | 'nearest_whole_rupee' | 'none';

export interface PayrollSettings {
  id: string;
  organization_id: string;
  financial_year_start_month: number;
  pay_cycle: PayCycle;
  days_basis: DaysBasis;
  rounding_rule: RoundingRule;
  round_net_to_whole_rupee: boolean;
  pay_day: number;
  lop_from_attendance: boolean;
  include_weekly_off_as_paid: boolean;
  currency: string;
  created_at: string;
  updated_at: string;
}

export type ComponentType = 'income' | 'deduction' | 'contribution';
export type ComponentCalcType = 'fixed' | 'percentage' | 'formula' | 'attendance_based' | 'slab';

export interface SalaryComponent {
  id?: string;
  organization_id?: string;
  code?: string;
  name: string;
  amount: number; // legacy support for users.salary_allowances
  type: ComponentType | LegacySalaryComponentType;
  calc_type?: ComponentCalcType;
  percentage_of?: string | null;
  default_value?: number;
  formula?: string | null;
  is_taxable?: boolean;
  is_statutory?: boolean;
  is_part_of_ctc?: boolean;
  is_pro_rata?: boolean;
  is_recurring?: boolean;
  show_on_payslip?: boolean;
  payslip_order?: number;
  min_value?: number | null;
  max_value?: number | null;
  effective_from?: string | null;
  effective_to?: string | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface SalaryStructure {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  is_active: boolean;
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
  created_at: string;
  updated_at: string;
}

export interface EmployeeSalaryAssignment {
  id: string;
  organization_id: string;
  employee_id: string;
  structure_id: string;
  ctc_annual: number;
  gross_monthly?: number | null;
  effective_from: string;
  effective_to?: string | null;
  revision_reason?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmployeeComponentOverride {
  id: string;
  assignment_id: string;
  component_id: string;
  fixed_value?: number | null;
  percentage?: number | null;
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
  created_at: string;
  updated_at: string;
}

export interface PayrollRunLine {
  id: string;
  run_employee_id: string;
  component_id?: string | null;
  component_code: string;
  component_name: string;
  type: ComponentType;
  amount: number;
  calculation_trace: Record<string, unknown>;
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

export interface PayslipTemplate {
  id: string;
  organization_id: string;
  name: string;
  layout: Record<string, unknown>;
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
