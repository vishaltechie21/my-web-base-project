import { supabase } from '@core/supabase/client';
import type {
  Payslip,
  PayslipTemplate,
  PayrollRunEmployee,
  PayrollRunLine,
  PayrollRun,
  PayslipDetailPayload,
} from '../types';
import { PAYROLL_USER_SELECT, type PayrollUserBasic } from './payrollUsersHelper';

export class PayslipService {
  /**
   * Fetch all payslip templates for the organization.
   */
  static async getTemplates(organizationId: string): Promise<PayslipTemplate[]> {
    if (!organizationId) return [];
    const { data, error } = await supabase
      .from('payslip_templates')
      .select('*')
      .eq('organization_id', organizationId)
      .order('is_default', { ascending: false })
      .order('name', { ascending: true });

    if (error) throw error;
    return (data || []) as PayslipTemplate[];
  }

  /**
   * Get default payslip template for an organization.
   */
  static async getDefaultTemplate(organizationId: string): Promise<PayslipTemplate | null> {
    if (!organizationId) return null;
    const { data, error } = await supabase
      .from('payslip_templates')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_default', true)
      .maybeSingle();

    if (error) throw error;
    return data as PayslipTemplate | null;
  }

  /**
   * Create a new payslip template.
   */
  static async createTemplate(
    organizationId: string,
    payload: Omit<PayslipTemplate, 'id' | 'organization_id' | 'created_at' | 'updated_at'>
  ): Promise<PayslipTemplate> {
    if (payload.is_default) {
      await supabase
        .from('payslip_templates')
        .update({ is_default: false })
        .eq('organization_id', organizationId);
    }

    const { data, error } = await supabase
      .from('payslip_templates')
      .insert({
        organization_id: organizationId,
        name: payload.name,
        layout: payload.layout || {},
        is_default: !!payload.is_default,
      })
      .select()
      .single();

    if (error) throw error;
    return data as PayslipTemplate;
  }

  /**
   * Update an existing payslip template.
   */
  static async updateTemplate(
    id: string,
    organizationId: string,
    updates: Partial<Omit<PayslipTemplate, 'id' | 'organization_id' | 'created_at' | 'updated_at'>>
  ): Promise<PayslipTemplate> {
    if (updates.is_default) {
      await supabase
        .from('payslip_templates')
        .update({ is_default: false })
        .eq('organization_id', organizationId)
        .neq('id', id);
    }

    const { data, error } = await supabase
      .from('payslip_templates')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) throw error;
    return data as PayslipTemplate;
  }

  /**
   * Delete a payslip template (blocks deleting active default template).
   */
  static async deleteTemplate(id: string, organizationId: string): Promise<void> {
    const { data: existing } = await supabase
      .from('payslip_templates')
      .select('is_default')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (existing?.is_default) {
      throw new Error('Cannot delete the default template. Set another template as default first.');
    }

    const { error } = await supabase
      .from('payslip_templates')
      .delete()
      .eq('id', id)
      .eq('organization_id', organizationId);

    if (error) throw error;
  }

  /**
   * Fetch full payslip payload for interactive modal & PDF download.
   */
  static async getPayslipDetail(
    runEmployeeId: string
  ): Promise<PayslipDetailPayload & { payslipRecord?: Payslip | null }> {
    const { data: runEmpRow, error: runEmpErr } = await supabase
      .from('payroll_run_employees')
      .select('*, run:payroll_runs(*)')
      .eq('id', runEmployeeId)
      .single();

    if (runEmpErr) throw new Error(runEmpErr.message || 'Failed to load payroll record');
    if (!runEmpRow) throw new Error('Payroll record not found');

    const run = (runEmpRow as { run: PayrollRun }).run;
    const orgId = run?.organization_id;

    const [linesRes, empRes, orgRes, payslipRes] = await Promise.all([
      supabase
        .from('payroll_run_lines')
        .select('*')
        .eq('run_employee_id', runEmployeeId)
        .order('sort_order', { ascending: true }),
      supabase.from('users').select(PAYROLL_USER_SELECT).eq('id', runEmpRow.employee_id).maybeSingle(),
      orgId
        ? supabase.from('users').select('id, name, address, city, state').eq('id', orgId).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from('payslips').select('*').eq('run_employee_id', runEmployeeId).maybeSingle(),
    ]);

    if (linesRes.error) throw new Error(linesRes.error.message || 'Failed to load payslip lines');

    const payslipRecord = (payslipRes.data as Payslip) || null;
    let template: PayslipTemplate | null = null;

    if (payslipRecord?.template_id) {
      const { data: tpl } = await supabase
        .from('payslip_templates')
        .select('*')
        .eq('id', payslipRecord.template_id)
        .maybeSingle();
      template = tpl as PayslipTemplate | null;
    }

    if (!template && orgId) {
      template = await this.getDefaultTemplate(orgId);
    }

    const orgData = orgRes.data as { name?: string; address?: string; city?: string; state?: string } | null;
    const addressParts = [orgData?.address, orgData?.city, orgData?.state].filter(Boolean);

    const enrichedRunEmployee: PayrollRunEmployee = {
      ...(runEmpRow as PayrollRunEmployee),
      days_in_month: Number(runEmpRow.days_in_month || 0),
      paid_days: Number(runEmpRow.paid_days || 0),
      lop_days: Number(runEmpRow.lop_days || 0),
      present_days: Number(runEmpRow.present_days || 0),
      leave_days: Number(runEmpRow.leave_days || 0),
      holidays: Number(runEmpRow.holidays || 0),
      weekly_offs: Number(runEmpRow.weekly_offs || 0),
      overtime_hours: Number(runEmpRow.overtime_hours || 0),
      gross: Number(runEmpRow.gross || 0),
      total_deductions: Number(runEmpRow.total_deductions || 0),
      total_contributions: Number(runEmpRow.total_contributions || 0),
      net_pay: Number(runEmpRow.net_pay || 0),
      employee: (empRes.data as PayrollUserBasic | null) || undefined,
      lines: ((linesRes.data || []) as PayrollRunLine[]).map((l) => ({
        ...l,
        amount: Number(l.amount || 0),
      })),
    };

    return {
      run,
      runEmployee: enrichedRunEmployee,
      month: run.month,
      year: run.year,
      template,
      organizationName: orgData?.name || 'Organization Payroll',
      organizationAddress:
        addressParts.length > 0 ? addressParts.join(', ') : 'Human Resources & Payroll Division',
      payslipRecord,
    };
  }

  /**
   * Fetch released payslip history for employee self-service (/hrms/my-salary).
   * Excludes employees currently placed on_hold or unapproved/draft runs.
   */
  static async getEmployeePayslipHistory(
    employeeId: string,
    organizationId: string
  ): Promise<
    Array<PayrollRunEmployee & { run: { id: string; month: number; year: number; status: string } }>
  > {
    if (!employeeId || !organizationId) return [];

    const { data, error } = await supabase
      .from('payroll_run_employees')
      .select('*, run:payroll_runs!inner(id, month, year, status, organization_id)')
      .eq('employee_id', employeeId)
      .eq('run.organization_id', organizationId)
      .in('run.status', ['approved', 'locked', 'paid'])
      .neq('status', 'on_hold')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const list = (data || []) as Array<
      PayrollRunEmployee & { run: { id: string; month: number; year: number; status: string } }
    >;

    list.sort((a, b) => {
      if (b.run.year !== a.run.year) return b.run.year - a.run.year;
      return b.run.month - a.run.month;
    });

    return list;
  }

  /**
   * Record payslip PDF download / generation audit version in payslips table.
   */
  static async recordPayslipGeneration(
    runEmployeeId: string,
    templateId?: string | null,
    pdfPath?: string | null
  ): Promise<Payslip> {
    const { data: existing } = await supabase
      .from('payslips')
      .select('*')
      .eq('run_employee_id', runEmployeeId)
      .maybeSingle();

    if (existing) {
      const { data, error } = await supabase
        .from('payslips')
        .update({
          template_id: templateId || existing.template_id,
          pdf_path: pdfPath || existing.pdf_path,
          generated_at: new Date().toISOString(),
          version: (existing.version || 1) + 1,
        })
        .eq('id', existing.id)
        .select()
        .single();

      if (error) throw error;
      return data as Payslip;
    }

    const { data, error } = await supabase
      .from('payslips')
      .insert({
        run_employee_id: runEmployeeId,
        template_id: templateId || null,
        pdf_path: pdfPath || null,
        generated_at: new Date().toISOString(),
        version: 1,
      })
      .select()
      .single();

    if (error) throw error;
    return data as Payslip;
  }
}
