import type {
  SalaryComponent,
  SalaryStructure,
  SalaryStructureComponent,
  EmployeeComponentOverride,
  StatutoryConfig,
  PFConfig,
  ESIConfig,
  PTConfig,
  PayrollSettings,
  CalculationTrace,
  ComponentType,
} from '../../types/payroll';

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
