/** What a Form 16 holds, and the checks on it. No database access here. */

const EMPLOYER_FIELDS = ['name', 'address', 'pan', 'tan', 'signatory', 'designation', 'place'] as const;
const EMPLOYEE_FIELDS = ['name', 'code', 'designation', 'pan', 'from', 'to'] as const;
const AMOUNT_FIELDS = [
  'salary', 'perquisites', 'profits', 'previousEmployer',
  'exemptHra', 'exemptLta', 'exemptRetirement', 'exemptOther',
  'standardDeduction', 'entertainment', 'professionalTax',
  'houseProperty', 'otherIncome',
  'd80C', 'd80CCD1B', 'd80CCD2', 'd80D', 'd80E', 'd80G', 'd80TTA', 'dOther',
  'tax', 'rebate', 'surcharge', 'cess', 'relief',
] as const;

type TextFields<K extends string> = Record<K, string>;

export type Form16Employer = TextFields<(typeof EMPLOYER_FIELDS)[number]>;
export type Form16Employee = TextFields<(typeof EMPLOYEE_FIELDS)[number]>;
export type Form16Amounts = Record<(typeof AMOUNT_FIELDS)[number], number>;

export interface Form16Quarter {
  receiptNo: string;
  paid: number;
  deducted: number;
  deposited: number;
}

export interface Form16Data {
  regime: 'new' | 'old';
  certificateNo: string;
  employer: Form16Employer;
  employee: Form16Employee;
  quarters: Form16Quarter[];
  amounts: Form16Amounts;
}

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const TAN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;
const MAX_AMOUNT = 1e11;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown, limit = 300): string {
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

function money(value: unknown, allowNegative = false): number {
  const amount = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(amount) || Math.abs(amount) > MAX_AMOUNT) return 0;
  return amount < 0 && !allowNegative ? 0 : amount;
}

function texts<K extends string>(fields: readonly K[], input: unknown): TextFields<K> {
  const source = asRecord(input);
  return Object.fromEntries(
    fields.map((key) => {
      const value = text(source[key]);
      return [key, key === 'pan' || key === 'tan' ? value.toUpperCase() : value];
    })
  ) as TextFields<K>;
}

export const cleanEmployer = (input: unknown): Form16Employer => texts(EMPLOYER_FIELDS, input);

/** Keeps the known fields with usable values and drops everything else. */
export function cleanForm16Data(input: unknown): Form16Data {
  const source = asRecord(input);
  const quarters = Array.isArray(source.quarters) ? source.quarters : [];
  const amounts = asRecord(source.amounts);
  return {
    regime: source.regime === 'old' ? 'old' : 'new',
    certificateNo: text(source.certificateNo, 40),
    employer: cleanEmployer(source.employer),
    employee: texts(EMPLOYEE_FIELDS, source.employee),
    quarters: [0, 1, 2, 3].map((index) => {
      const quarter = asRecord(quarters[index]);
      return {
        receiptNo: text(quarter.receiptNo, 40),
        paid: money(quarter.paid),
        deducted: money(quarter.deducted),
        deposited: money(quarter.deposited),
      };
    }),
    // A loss from house property is the one amount that may be below zero.
    amounts: Object.fromEntries(
      AMOUNT_FIELDS.map((key) => [key, money(amounts[key], key === 'houseProperty')])
    ) as Form16Amounts,
  };
}

/** The first thing that stops this certificate from being issued, if any. */
export function issueProblem(data: Form16Data, financialYear: number, today = new Date()): string | null {
  if (today < new Date(financialYear + 1, 3, 1)) {
    return 'This financial year is not over yet. Save it as a draft and issue it after 31 March.';
  }
  const { employer, employee, amounts } = data;
  if (!employer.name || !employer.address) return 'Enter the employer name and address.';
  if (!PAN.test(employer.pan)) return 'Enter a valid employer PAN, such as ABCDE1234F.';
  if (!TAN.test(employer.tan)) return 'Enter a valid employer TAN, such as ABCD12345E.';
  if (!employer.signatory) return 'Enter who signs for the employer.';
  if (!employee.name) return 'Enter the employee name.';
  if (!PAN.test(employee.pan)) return 'Enter a valid employee PAN, such as ABCDE1234F.';
  if (amounts.salary + amounts.perquisites + amounts.profits <= 0) return 'Enter the salary paid in the year.';
  return null;
}

export interface PayrollMonthRow {
  gross: number | string | null;
  lines: unknown;
  run: { month: number; year: number };
}

export interface PayrollYear {
  months: number;
  salary: number;
  professionalTax: number;
  providentFund: number;
  quarters: Array<{ paid: number; tds: number }>;
}

/**
 * Adds up a year of payslips. Reimbursements and other lines marked not taxable
 * are left out of salary, and so is pay lost to unpaid leave.
 */
export function summarizePayroll(rows: PayrollMonthRow[], nonTaxableCodes: ReadonlySet<string>): PayrollYear {
  const year: PayrollYear = {
    months: rows.length,
    salary: 0,
    professionalTax: 0,
    providentFund: 0,
    quarters: [0, 1, 2, 3].map(() => ({ paid: 0, tds: 0 })),
  };

  for (const row of rows) {
    const lines = (Array.isArray(row.lines) ? row.lines : []).map(asRecord);
    const total = (match: (line: Record<string, unknown>) => boolean) =>
      lines.reduce((sum, line) => (match(line) ? sum + (Number(line.amount) || 0) : sum), 0);
    const code = (name: string) => total((line) => line.component_code === name);

    const untaxed = total(
      (line) => line.type === 'income' && nonTaxableCodes.has(String(line.component_code))
    );
    const salary = Math.max(0, Number(row.gross ?? 0) - untaxed - code('LOP'));
    // April to June is the first quarter; January to March the last.
    const quarter = year.quarters[Math.floor(((row.run.month + 8) % 12) / 3)]!;

    year.salary += salary;
    year.professionalTax += code('PT');
    year.providentFund += code('PF_EE');
    quarter.paid += salary;
    quarter.tds += code('TDS');
  }

  year.salary = money(year.salary);
  year.professionalTax = money(year.professionalTax);
  year.providentFund = money(year.providentFund);
  year.quarters = year.quarters.map(({ paid, tds }) => ({ paid: money(paid), tds: money(tds) }));
  return year;
}
