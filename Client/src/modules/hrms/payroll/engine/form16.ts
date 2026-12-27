/**
 * Form 16: its lines, its totals and the income tax on them.
 *
 * `financialYear` is the year it starts in: 2025 is April 2025 to March 2026.
 */

export type TaxRegime = 'new' | 'old';

interface AmountLine {
  key: string;
  label: string;
  /** Section of the Income-tax Act, 1961, printed up to 2025-26. */
  section?: string;
  /** Not allowed under the new tax regime. */
  oldOnly?: boolean;
  cap?: number;
}

export const GROSS_LINES = [
  { key: 'salary', label: 'Salary', section: '17(1)' },
  { key: 'perquisites', label: 'Value of perquisites', section: '17(2)' },
  { key: 'profits', label: 'Profits in lieu of salary', section: '17(3)' },
] as const satisfies readonly AmountLine[];

export const EXEMPTION_LINES = [
  { key: 'exemptHra', label: 'House rent allowance', section: '10(13A)', oldOnly: true },
  { key: 'exemptLta', label: 'Travel concession', section: '10(5)', oldOnly: true },
  { key: 'exemptRetirement', label: 'Gratuity, pension and leave encashment', section: '10(10), 10(10A), 10(10AA)' },
  { key: 'exemptOther', label: 'Other exempt allowances', section: '10' },
] as const satisfies readonly AmountLine[];

export const SALARY_DEDUCTION_LINES = [
  { key: 'standardDeduction', label: 'Standard deduction', section: '16(ia)' },
  { key: 'entertainment', label: 'Entertainment allowance', section: '16(ii)', oldOnly: true },
  { key: 'professionalTax', label: 'Professional tax', section: '16(iii)', oldOnly: true },
] as const satisfies readonly AmountLine[];

export const OTHER_INCOME_LINES = [
  { key: 'houseProperty', label: 'Income (or loss) from house property' },
  { key: 'otherIncome', label: 'Income from other sources' },
] as const satisfies readonly AmountLine[];

export const INVESTMENT_LINES = [
  { key: 'd80C', label: 'PF, life insurance, tuition fees and similar', section: '80C, 80CCC, 80CCD(1)', oldOnly: true, cap: 150000 },
  { key: 'd80CCD1B', label: 'Own extra payment to NPS', section: '80CCD(1B)', oldOnly: true, cap: 50000 },
  { key: 'd80CCD2', label: 'Employer payment to NPS', section: '80CCD(2)' },
  { key: 'd80D', label: 'Health insurance', section: '80D', oldOnly: true },
  { key: 'd80E', label: 'Interest on education loan', section: '80E', oldOnly: true },
  { key: 'd80G', label: 'Donations', section: '80G', oldOnly: true },
  { key: 'd80TTA', label: 'Interest on savings account', section: '80TTA', oldOnly: true },
  { key: 'dOther', label: 'Other deductions', oldOnly: true },
] as const satisfies readonly AmountLine[];

const ADJUSTABLE_LINES: readonly AmountLine[] = [
  ...EXEMPTION_LINES,
  ...SALARY_DEDUCTION_LINES,
  ...INVESTMENT_LINES,
];

export type Form16AmountKey =
  | (typeof GROSS_LINES)[number]['key']
  | (typeof EXEMPTION_LINES)[number]['key']
  | (typeof SALARY_DEDUCTION_LINES)[number]['key']
  | (typeof OTHER_INCOME_LINES)[number]['key']
  | (typeof INVESTMENT_LINES)[number]['key']
  | 'previousEmployer'
  | 'relief'
  | keyof IncomeTax;

export type Form16Amounts = Record<Form16AmountKey, number>;

export interface IncomeTax {
  tax: number;
  rebate: number;
  surcharge: number;
  cess: number;
}

export const isAllowed = (line: AmountLine, regime: TaxRegime): boolean =>
  regime === 'old' || !line.oldOnly;

/** Form 16 became Form 130 from tax year 2026-27, under the Income-tax Act, 2025. */
export const certificateName = (financialYear: number): string =>
  financialYear >= 2026 ? 'Form 130' : 'Form 16';

export const financialYearLabel = (financialYear: number): string =>
  `${financialYear}-${String((financialYear + 1) % 100).padStart(2, '0')}`;

export const lineLabel = (line: AmountLine, financialYear: number): string =>
  line.section && financialYear < 2026 ? `${line.label} - ${line.section}` : line.label;

/** The last financial year that is over, which is the one certificates are due for. */
export function lastFinancialYear(today = new Date()): number {
  return today.getFullYear() - (today.getMonth() >= 3 ? 1 : 2);
}

export const standardDeduction = (financialYear: number, regime: TaxRegime): number =>
  regime === 'new' && financialYear >= 2024 ? 75000 : 50000;

/** Drops what the regime does not allow and holds the rest to its limit. */
export function applyRegime(amounts: Form16Amounts, regime: TaxRegime): Form16Amounts {
  const next = { ...amounts };
  for (const line of ADJUSTABLE_LINES) {
    const key = line.key as Form16AmountKey;
    next[key] = isAllowed(line, regime) ? Math.min(next[key], line.cap ?? Infinity) : 0;
  }
  next.houseProperty = Math.max(next.houseProperty, regime === 'old' ? -200000 : 0);
  return next;
}

export interface Form16Totals {
  grossSalary: number;
  exemptions: number;
  netSalary: number;
  salaryDeductions: number;
  salaryIncome: number;
  otherIncome: number;
  grossTotalIncome: number;
  investments: number;
  taxableIncome: number;
  taxPayable: number;
  netTaxPayable: number;
}

/** Expects amounts that went through `applyRegime`. */
export function form16Totals(amounts: Form16Amounts): Form16Totals {
  const sum = (lines: readonly { key: Form16AmountKey }[]) =>
    lines.reduce((total, { key }) => total + amounts[key], 0);

  const grossSalary = sum(GROSS_LINES);
  const exemptions = Math.min(sum(EXEMPTION_LINES), grossSalary);
  const netSalary = grossSalary - exemptions;
  const salaryDeductions = Math.min(sum(SALARY_DEDUCTION_LINES), netSalary + amounts.previousEmployer);
  const salaryIncome = netSalary + amounts.previousEmployer - salaryDeductions;
  const otherIncome = sum(OTHER_INCOME_LINES);
  const grossTotalIncome = Math.max(0, salaryIncome + otherIncome);
  const investments = Math.min(sum(INVESTMENT_LINES), grossTotalIncome);
  const taxPayable = Math.max(0, amounts.tax - amounts.rebate + amounts.surcharge + amounts.cess);
  return {
    grossSalary,
    exemptions,
    netSalary,
    salaryDeductions,
    salaryIncome,
    otherIncome,
    grossTotalIncome,
    investments,
    // Income is rounded to the nearest ten rupees before tax.
    taxableIncome: Math.round((grossTotalIncome - investments) / 10) * 10,
    taxPayable,
    netTaxPayable: Math.max(0, taxPayable - amounts.relief),
  };
}

/** [income above this, percent on it] */
type Slab = readonly [number, number];

const NEW_REGIME: Record<number, { slabs: readonly Slab[]; rebateLimit: number }> = {
  2024: {
    slabs: [[300000, 5], [700000, 10], [1000000, 15], [1200000, 20], [1500000, 30]],
    rebateLimit: 700000,
  },
  2025: {
    slabs: [[400000, 5], [800000, 10], [1200000, 15], [1600000, 20], [2000000, 25], [2400000, 30]],
    rebateLimit: 1200000,
  },
};
// Budget 2026 left the rates as they were.
NEW_REGIME[2026] = NEW_REGIME[2025];

const SURCHARGE: readonly Slab[] = [[5000000, 10], [10000000, 15], [20000000, 25], [50000000, 37]];

export const hasTaxRates = (financialYear: number): boolean => financialYear in NEW_REGIME;

function slabTax(income: number, slabs: readonly Slab[]): number {
  return slabs.reduce((tax, [from, percent], index) => {
    const to = slabs[index + 1]?.[0] ?? Infinity;
    return tax + (Math.max(0, Math.min(income, to) - from) * percent) / 100;
  }, 0);
}

function oldSlabs(age: number): readonly Slab[] {
  if (age >= 80) return [[500000, 20], [1000000, 30]];
  return [[age >= 60 ? 300000 : 250000, 5], [500000, 20], [1000000, 30]];
}

/**
 * Income tax for a resident individual, with no income taxed at special rates.
 * Null for a year whose rates are not known here: the figures are then typed in.
 */
export function incomeTax(
  financialYear: number,
  regime: TaxRegime,
  income: number,
  age = 0
): IncomeTax | null {
  const year = NEW_REGIME[financialYear];
  if (!year) return null;

  const slabs = regime === 'new' ? year.slabs : oldSlabs(age);
  const tax = slabTax(income, slabs);

  let rebate = 0;
  if (regime === 'old') {
    if (income <= 500000) rebate = Math.min(tax, 12500);
  } else {
    // Just over the limit, tax is held to the income above it.
    rebate = income <= year.rebateLimit ? tax : Math.max(0, tax - (income - year.rebateLimit));
  }

  // The highest surcharge under the new regime is 25%.
  const steps = regime === 'new' ? SURCHARGE.slice(0, 3) : SURCHARGE;
  const step = steps.filter(([from]) => income > from).length - 1;
  let surcharge = 0;
  if (step >= 0) {
    const [threshold, percent] = steps[step];
    const taxAtThreshold = slabTax(threshold, slabs) * (1 + (steps[step - 1]?.[1] ?? 0) / 100);
    const most = taxAtThreshold + (income - threshold);
    surcharge = Math.max(0, Math.min((tax * percent) / 100, most - tax));
  }

  const [wholeTax, wholeRebate, wholeSurcharge] = [tax, rebate, surcharge].map(Math.round);
  return {
    tax: wholeTax,
    rebate: wholeRebate,
    surcharge: wholeSurcharge,
    cess: Math.round((wholeTax - wholeRebate + wholeSurcharge) * 0.04),
  };
}
