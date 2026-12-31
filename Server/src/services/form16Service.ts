import { supabase } from '../config/database.js';
import { ServiceError } from '../utils/serviceHelpers.js';
import {
  cleanEmployer,
  cleanForm16Data,
  issueProblem,
  summarizePayroll,
  type Form16Data,
  type Form16Employer,
  type PayrollMonthRow,
  type PayrollYear,
} from './form16Data.js';

const TABLE = 'form16_certificates';
const CERTIFICATE = 'id, employee_id, financial_year, status, data, issued_at';
const PAGE = 1000;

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
  payroll: PayrollYear;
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

/** Table, column or function that comes with the migration is not there yet. */
const NOT_SET_UP = new Set(['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205']);

function check(error: { code?: string; message: string } | null): void {
  if (!error) return;
  if (error.code && NOT_SET_UP.has(error.code)) {
    throw new ServiceError('Form 16 is not set up yet. Run migrations_old/102_form16.sql in Supabase first.', 503);
  }
  throw new Error(error.message);
}

export class Form16Service {
  static async register(organizationId: string, year: number): Promise<Form16RegisterRow[]> {
    const all: Form16RegisterRow[] = [];
    // Supabase returns at most 1000 rows at a time.
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .rpc('form16_register', { p_organization_id: organizationId, p_year: year })
        .range(from, from + PAGE - 1);
      check(error);
      const rows = (data ?? []) as Form16RegisterRow[];
      all.push(...rows.map((row) => ({ ...row, gross: Number(row.gross), tds: Number(row.tds) })));
      if (rows.length < PAGE) return all;
    }
  }

  static async getEmployer(organizationId: string): Promise<Form16Employer> {
    const [settings, organization] = await Promise.all([
      supabase.from('payroll_settings').select('form16_employer').eq('organization_id', organizationId).maybeSingle(),
      supabase.from('users').select('name, address, city, state, pan_number').eq('id', organizationId).maybeSingle(),
    ]);
    check(settings.error);
    check(organization.error);

    const saved = cleanEmployer(settings.data?.form16_employer);
    const own = organization.data;
    return {
      ...saved,
      name: saved.name || own?.name || '',
      address: saved.address || [own?.address, own?.city, own?.state].filter(Boolean).join(', '),
      pan: saved.pan || own?.pan_number || '',
      place: saved.place || own?.city || '',
    };
  }

  static async saveEmployer(organizationId: string, input: unknown): Promise<Form16Employer> {
    const { error } = await supabase.from('payroll_settings').upsert(
      {
        organization_id: organizationId,
        form16_employer: cleanEmployer(input),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id' }
    );
    check(error);
    return this.getEmployer(organizationId);
  }

  static async detail(organizationId: string, employeeId: string, year: number): Promise<Form16Detail> {
    const [employee, certificate, employer, runs, untaxed] = await Promise.all([
      this.findEmployee(organizationId, employeeId),
      this.findCertificate(organizationId, employeeId, year),
      this.getEmployer(organizationId),
      supabase
        .from('payroll_run_employees')
        .select('gross, lines, run:payroll_runs!inner(month, year)')
        .eq('employee_id', employeeId)
        .eq('status', 'ok')
        .eq('run.organization_id', organizationId)
        .in('run.status', ['approved', 'locked', 'paid'])
        .in('run.year', [year, year + 1]),
      supabase
        .from('salary_components')
        .select('code')
        .eq('organization_id', organizationId)
        .eq('type', 'income')
        .eq('is_taxable', false),
    ]);
    check(runs.error);
    check(untaxed.error);

    const inYear = ((runs.data ?? []) as unknown as PayrollMonthRow[]).filter(
      ({ run }) => run.year === (run.month >= 4 ? year : year + 1)
    );
    return {
      certificate,
      employee,
      employer,
      payroll: summarizePayroll(inYear, new Set((untaxed.data ?? []).map((row) => row.code))),
    };
  }

  /** Saves a draft, and with `issue` also makes it visible to the employee. */
  static async save(
    organizationId: string,
    employeeId: string,
    year: number,
    input: unknown,
    issue: boolean,
    actorId: string
  ): Promise<Form16Certificate> {
    const [, existing] = await Promise.all([
      this.findEmployee(organizationId, employeeId),
      this.findCertificate(organizationId, employeeId, year),
    ]);
    if (existing?.status === 'issued') {
      throw new ServiceError('This one is already issued. Withdraw it first to change it.', 409);
    }

    const clean = cleanForm16Data(input);
    const problem = issue ? issueProblem(clean, year) : null;
    if (problem) throw new ServiceError(problem, 400);

    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from(TABLE)
      .upsert(
        {
          organization_id: organizationId,
          employee_id: employeeId,
          financial_year: year,
          status: issue ? 'issued' : 'draft',
          data: clean,
          issued_at: issue ? now : null,
          updated_by: actorId,
          updated_at: now,
        },
        { onConflict: 'organization_id,financial_year,employee_id' }
      )
      .select(CERTIFICATE)
      .single();
    check(error);
    const saved = data as Form16Certificate;
    if (issue) await this.log(organizationId, saved.id, 'FORM16_ISSUED', actorId);
    return saved;
  }

  /** Takes an issued certificate back to draft, which hides it from the employee. */
  static async withdraw(
    organizationId: string,
    employeeId: string,
    year: number,
    actorId: string
  ): Promise<Form16Certificate> {
    const { data, error } = await supabase
      .from(TABLE)
      .update({ status: 'draft', issued_at: null, updated_by: actorId, updated_at: new Date().toISOString() })
      .eq('organization_id', organizationId)
      .eq('employee_id', employeeId)
      .eq('financial_year', year)
      .eq('status', 'issued')
      .select(CERTIFICATE)
      .maybeSingle();
    check(error);
    if (!data) throw new ServiceError('There is no issued certificate to withdraw.', 404);
    const saved = data as Form16Certificate;
    await this.log(organizationId, saved.id, 'FORM16_WITHDRAWN', actorId);
    return saved;
  }

  /** What an employee sees in self-service: their own, once issued. */
  static async issuedTo(employeeId: string): Promise<Form16Certificate[]> {
    const { data, error } = await supabase
      .from(TABLE)
      .select(CERTIFICATE)
      .eq('employee_id', employeeId)
      .eq('status', 'issued')
      .order('financial_year', { ascending: false });
    check(error);
    return (data ?? []) as Form16Certificate[];
  }

  private static async findEmployee(organizationId: string, employeeId: string): Promise<Form16Detail['employee']> {
    const { data, error } = await supabase
      .from('users')
      .select('id, name, employee_id, designation, pan_number, date_of_joining, date_of_exit, date_of_birth')
      .eq('id', employeeId)
      .eq('organization_id', organizationId)
      .maybeSingle();
    check(error);
    if (!data) throw new ServiceError('Employee not found', 404);
    return data;
  }

  private static async findCertificate(
    organizationId: string,
    employeeId: string,
    year: number
  ): Promise<Form16Certificate | null> {
    const { data, error } = await supabase
      .from(TABLE)
      .select(CERTIFICATE)
      .eq('organization_id', organizationId)
      .eq('employee_id', employeeId)
      .eq('financial_year', year)
      .maybeSingle();
    check(error);
    return data as Form16Certificate | null;
  }

  private static async log(organizationId: string, id: string, action: string, actorId: string): Promise<void> {
    const { error } = await supabase.from('payroll_audit_log').insert({
      organization_id: organizationId,
      entity: TABLE,
      entity_id: id,
      action,
      user_id: actorId,
    });
    if (error) console.error('[form16] audit log failed:', error.message);
  }
}
