import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import {
  applyRegime,
  standardDeduction,
  type Form16Amounts,
  type TaxRegime,
} from '../engine/form16';

export interface Form16Employer {
  name: string;
  address: string;
  pan: string;
  tan: string;
  signatory: string;
  designation: string;
  place: string;
}

export interface Form16Data {
  regime: TaxRegime;
  certificateNo: string;
  employer: Form16Employer;
  employee: { name: string; code: string; designation: string; pan: string; from: string; to: string };
  /** April to June first. */
  quarters: Array<{ receiptNo: string; paid: number; deducted: number; deposited: number }>;
  amounts: Form16Amounts;
}

export interface Form16Certificate {
  id: string;
  employee_id: string;
  financial_year: number;
  status: 'draft' | 'issued';
  data: Form16Data;
  issued_at: string | null;
}

export interface Form16RegisterRow {
  employee_id: string;
  name: string;
  employee_code: string | null;
  department: string | null;
  pan_number: string | null;
  months: number;
  gross: number;
  tds: number;
  status: 'not_prepared' | 'draft' | 'issued';
  issued_at: string | null;
}

export interface Form16Detail {
  certificate: Form16Certificate | null;
  payroll: {
    months: number;
    salary: number;
    professionalTax: number;
    providentFund: number;
    quarters: Array<{ paid: number; tds: number }>;
  };
  employer: Form16Employer;
  employee: {
    id: string;
    name: string;
    employee_id: string | null;
    designation: string | null;
    pan_number: string | null;
    date_of_joining: string | null;
    date_of_exit: string | null;
    date_of_birth: string | null;
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/form16${path}`, { ...init, headers: getAuthHeaders() });
  const body = (await response.json().catch(() => ({}))) as { success?: boolean; error?: string; data?: T };
  if (!response.ok || !body.success) throw new Error(body.error || 'Could not load Form 16');
  return body.data as T;
}

const query = (organizationId: string, year?: number) =>
  `?${new URLSearchParams({ organization_id: organizationId, ...(year && { year: String(year) }) })}`;

export const form16Api = {
  mine: () => request<Form16Certificate[]>('/mine'),
  register: (organizationId: string, year: number) =>
    request<Form16RegisterRow[]>(`/${query(organizationId, year)}`),
  detail: (organizationId: string, employeeId: string, year: number) =>
    request<Form16Detail>(`/${employeeId}${query(organizationId, year)}`),
  save: (organizationId: string, employeeId: string, year: number, data: Form16Data, issue: boolean) =>
    request<Form16Certificate>(`/${employeeId}${query(organizationId, year)}`, {
      method: 'PUT',
      body: JSON.stringify({ data, issue }),
    }),
  withdraw: (organizationId: string, employeeId: string, year: number) =>
    request<Form16Certificate>(`/${employeeId}/withdraw${query(organizationId, year)}`, { method: 'POST' }),
  employer: (organizationId: string) => request<Form16Employer>(`/employer${query(organizationId)}`),
  saveEmployer: (organizationId: string, employer: Form16Employer) =>
    request<Form16Employer>(`/employer${query(organizationId)}`, {
      method: 'PUT',
      body: JSON.stringify(employer),
    }),
};

export function emptyAmounts(): Form16Amounts {
  return {
    salary: 0, perquisites: 0, profits: 0, previousEmployer: 0,
    exemptHra: 0, exemptLta: 0, exemptRetirement: 0, exemptOther: 0,
    standardDeduction: 0, entertainment: 0, professionalTax: 0,
    houseProperty: 0, otherIncome: 0,
    d80C: 0, d80CCD1B: 0, d80CCD2: 0, d80D: 0, d80E: 0, d80G: 0, d80TTA: 0, dOther: 0,
    tax: 0, rebate: 0, surcharge: 0, cess: 0, relief: 0,
  };
}

/** A first draft from payroll: HR adds only what payroll does not know. */
export function draftFromPayroll({ payroll, employer, employee }: Form16Detail, year: number): Form16Data {
  const start = `${year}-04-01`;
  const end = `${year + 1}-03-31`;
  const joined = employee.date_of_joining?.slice(0, 10) ?? start;
  const left = employee.date_of_exit?.slice(0, 10) ?? end;
  const regime = 'new';
  return {
    regime,
    certificateNo: '',
    employer,
    employee: {
      name: employee.name,
      code: employee.employee_id ?? '',
      designation: employee.designation ?? '',
      pan: employee.pan_number ?? '',
      from: joined > start ? joined : start,
      to: left < end ? left : end,
    },
    quarters: payroll.quarters.map(({ paid, tds }) => ({ receiptNo: '', paid, deducted: tds, deposited: 0 })),
    amounts: {
      ...emptyAmounts(),
      salary: payroll.salary,
      standardDeduction: standardDeduction(year, regime),
      professionalTax: payroll.professionalTax,
      d80C: payroll.providentFund,
    },
  };
}

/** What is stored: only amounts the chosen regime allows. */
export const finalForm16 = (data: Form16Data): Form16Data => ({
  ...data,
  amounts: applyRegime(data.amounts, data.regime),
});
