import { z } from 'zod';
import { evaluateFormula } from './expression';

/**
 * Validates that a formula parses safely and evaluates with test numbers
 */
export function validateFormulaSyntax(formula: string | null | undefined): boolean {
  if (!formula || !formula.trim()) return true;
  try {
    const sampleVars = {
      CTC: 600000,
      CTC_MONTHLY: 50000,
      GROSS: 45000,
      BASIC: 20000,
      HRA: 10000,
      DA: 0,
      CONV: 1600,
      PF_ER: 1800,
      ESI_ER: 0,
      EDLI: 75,
      EPF_ADMIN: 75,
      GRATUITY: 962,
      PAID_DAYS: 30,
      DAYS_IN_MONTH: 30,
      LOP_DAYS: 0,
      OT_HOURS: 0,
      PRESENT_DAYS: 30,
      LEAVE_DAYS: 0,
      HOLIDAYS: 0,
      WEEKLY_OFFS: 0,
    };
    const result = evaluateFormula(formula, sampleVars);
    return !Number.isNaN(result.toNumber()) && Number.isFinite(result.toNumber());
  } catch {
    return false;
  }
}

// 1. Salary Component Zod Schema
export const SalaryComponentInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    organization_id: z.string().uuid(),
    code: z
      .string()
      .min(2, 'Code must be at least 2 characters')
      .max(20, 'Code max 20 characters')
      .regex(/^[A-Z0-9_]+$/, 'Code must be uppercase letters, numbers, or underscores'),
    name: z.string().min(2, 'Name must be at least 2 characters').max(100),
    type: z.enum(['income', 'deduction', 'contribution']),
    calc_type: z.enum(['fixed', 'percentage', 'formula', 'attendance_based', 'slab']),
    percentage_of: z.string().nullable().optional(),
    default_value: z.number().min(0, 'Default value cannot be negative').default(0),
    formula: z.string().nullable().optional(),
    is_taxable: z.boolean().default(true),
    is_statutory: z.boolean().default(false),
    is_part_of_ctc: z.boolean().default(true),
    is_pro_rata: z.boolean().default(true),
    is_recurring: z.boolean().default(true),
    show_on_payslip: z.boolean().default(true),
    payslip_order: z.number().int().min(0).default(0),
    min_value: z.number().nullable().optional(),
    max_value: z.number().nullable().optional(),
    effective_from: z.string().nullable().optional(),
    effective_to: z.string().nullable().optional(),
    is_active: z.boolean().default(true),
  })
  .refine(
    (data) => {
      if (data.calc_type === 'percentage') {
        return data.default_value >= 0 && data.default_value <= 100;
      }
      return true;
    },
    { message: 'Percentage value must be between 0 and 100', path: ['default_value'] }
  )
  .refine(
    (data) => {
      if (data.calc_type === 'formula') {
        return validateFormulaSyntax(data.formula);
      }
      return true;
    },
    { message: 'Formula syntax error or unsupported function', path: ['formula'] }
  )
  .refine(
    (data) => {
      if (data.min_value !== null && data.min_value !== undefined && data.max_value !== null && data.max_value !== undefined) {
        return data.min_value <= data.max_value;
      }
      return true;
    },
    { message: 'Min value cannot be greater than Max value', path: ['max_value'] }
  );

// 2. Salary Structure Zod Schema
export const SalaryStructureInputSchema = z.object({
  id: z.string().uuid().optional(),
  organization_id: z.string().uuid(),
  name: z.string().min(2, 'Structure name required').max(100),
  description: z.string().nullable().optional(),
  is_active: z.boolean().default(true),
  components: z
    .array(
      z.object({
        component_id: z.string().uuid(),
        sort_order: z.number().int().min(0),
        override_calc_type: z.enum(['fixed', 'percentage', 'formula', 'attendance_based', 'slab']).nullable().optional(),
        override_value: z.number().nullable().optional(),
        override_formula: z.string().nullable().optional(),
      })
    )
    .min(1, 'Structure must have at least one component'),
});

// 3. Employee Salary Assignment Zod Schema
export const SalaryAssignmentInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    organization_id: z.string().uuid(),
    employee_id: z.string().uuid(),
    structure_id: z.string().uuid(),
    ctc_annual: z.number().min(0, 'CTC Annual cannot be negative'),
    gross_monthly: z.number().min(0).nullable().optional(),
    effective_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD date required'),
    effective_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid YYYY-MM-DD date required').nullable().optional(),
    revision_reason: z.string().max(255).nullable().optional(),
    created_by: z.string().uuid().nullable().optional(),
    overrides: z
      .array(
        z.object({
          component_id: z.string().uuid(),
          fixed_value: z.number().nullable().optional(),
          percentage: z.number().min(0).max(100).nullable().optional(),
        })
      )
      .optional(),
  })
  .refine(
    (data) => {
      if (data.effective_to) {
        return new Date(data.effective_from) <= new Date(data.effective_to);
      }
      return true;
    },
    { message: 'Effective To must be on or after Effective From', path: ['effective_to'] }
  );

// 4. Payroll Adjustment Zod Schema
export const PayrollAdjustmentInputSchema = z.object({
  id: z.string().uuid().optional(),
  organization_id: z.string().uuid(),
  employee_id: z.string().uuid(),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  component_id: z.string().uuid().nullable().optional(),
  label: z.string().min(2, 'Label required').max(100),
  type: z.enum(['earning', 'deduction']),
  amount: z.number().positive('Amount must be positive'),
  reason: z.string().min(3, 'Reason required'),
});

// 5. Employee Loan Zod Schema
export const EmployeeLoanInputSchema = z.object({
  id: z.string().uuid().optional(),
  organization_id: z.string().uuid(),
  employee_id: z.string().uuid(),
  principal: z.number().positive('Principal must be positive'),
  emi: z.number().positive('Monthly EMI must be positive'),
  start_month: z.number().int().min(1).max(12),
  start_year: z.number().int().min(2000).max(2100),
  outstanding: z.number().min(0, 'Outstanding balance cannot be negative'),
  reason: z.string().nullable().optional(),
});

// 6. Payroll Settings Zod Schema
export const PayrollSettingsInputSchema = z.object({
  id: z.string().uuid().optional(),
  organization_id: z.string().uuid(),
  financial_year_start_month: z.number().int().min(1).max(12).default(4),
  pay_cycle: z.enum(['monthly', 'bi_weekly', 'weekly']).default('monthly'),
  days_basis: z.enum(['calendar', 'fixed_30', 'working_days']).default('calendar'),
  rounding_rule: z.enum(['round_half_up', 'round_up', 'round_down', 'nearest_whole_rupee', 'none']).default('round_half_up'),
  round_net_to_whole_rupee: z.boolean().default(true),
  pay_day: z.number().int().min(1).max(31).default(1),
  lop_from_attendance: z.boolean().default(true),
  include_weekly_off_as_paid: z.boolean().default(true),
  currency: z.string().default('INR'),
});

// 7. Statutory Config Zod Schema
export const StatutoryConfigInputSchema = z.object({
  id: z.string().uuid().optional(),
  organization_id: z.string().uuid(),
  type: z.enum(['PF', 'ESI', 'PT', 'LWF', 'TDS']),
  config: z.record(z.any()),
  effective_from: z.string(),
  effective_to: z.string().nullable().optional(),
});
