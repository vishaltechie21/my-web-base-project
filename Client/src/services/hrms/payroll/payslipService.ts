import { supabase } from '../../../lib/supabase';
import type { Payslip, PayslipTemplate, PayrollRunEmployee, PayrollRunLine } from '../../../types/payroll';

export interface PayslipDetailPayload {
  runEmployee: PayrollRunEmployee & {
    employee?: {
      id: string;
      name: string;
      email: string;
      employee_id?: string | null;
      department?: string | null;
      designation?: string | null;
      bank_account_number?: string | null;
      bank_ifsc?: string | null;
      bank_name?: string | null;
      pan_number?: string | null;
      uan_number?: string | null;
      esi_number?: string | null;
      joining_date?: string | null;
    };
    run?: {
      id: string;
      month: number;
      year: number;
      status: string;
    };
  };
  lines: PayrollRunLine[];
  template?: PayslipTemplate | null;
  payslipRecord?: Payslip | null;
}

export class PayslipService {
  /**
   * Fetch all payslip templates for the organization
   */
  static async getTemplates(organizationId: string): Promise<PayslipTemplate[]> {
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
   * Get default template for an organization
   */
  static async getDefaultTemplate(organizationId: string): Promise<PayslipTemplate | null> {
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
   * Create a new payslip template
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
   * Update an existing payslip template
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
      .update(updates)
      .eq('id', id)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) throw error;
    return data as PayslipTemplate;
  }

  /**
   * Delete a payslip template (cannot delete default if others exist)
   */
  static async deleteTemplate(id: string, organizationId: string): Promise<void> {
    const { data: existing } = await supabase
      .from('payslip_templates')
      .select('is_default')
      .eq('id', id)
      .eq('organization_id', organizationId)
      .single();

    if (existing?.is_default) {
      throw new Error('Cannot delete the default template. Please set another template as default first.');
    }

    const { error } = await supabase
      .from('payslip_templates')
      .delete()
      .eq('id', id)
      .eq('organization_id', organizationId);

    if (error) throw error;
  }

  /**
   * Get full payslip details for rendering or generating PDF
   */
  static async getPayslipDetail(runEmployeeId: string): Promise<PayslipDetailPayload> {
    // 1. Fetch run employee with nested run and employee info
    const { data: runEmp, error: runEmpErr } = await supabase
      .from('payroll_run_employees')
      .select(`
        *,
        run:payroll_runs (
          id,
          month,
          year,
          status,
          organization_id
        ),
        employee:users (
          id,
          name,
          email,
          employee_id,
          department,
          designation,
          bank_account_number,
          bank_ifsc,
          bank_name,
          pan_number,
          uan_number,
          esi_number,
          joining_date
        )
      `)
      .eq('id', runEmployeeId)
      .single();

    if (runEmpErr) throw runEmpErr;
    if (!runEmp) throw new Error('Payroll record not found');

    // 2. Fetch lines
    const { data: lines, error: linesErr } = await supabase
      .from('payroll_run_lines')
      .select('*')
      .eq('run_employee_id', runEmployeeId)
      .order('sort_order', { ascending: true });

    if (linesErr) throw linesErr;

    // 3. Fetch payslip record if exists
    const { data: payslipRecord } = await supabase
      .from('payslips')
      .select('*')
      .eq('run_employee_id', runEmployeeId)
      .maybeSingle();

    // 4. Fetch template (either from payslip record or default template)
    let template: PayslipTemplate | null = null;
    const orgId = (runEmp.run as { organization_id?: string })?.organization_id;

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

    return {
      runEmployee: runEmp as unknown as PayslipDetailPayload['runEmployee'],
      lines: (lines || []) as PayrollRunLine[],
      template,
      payslipRecord: (payslipRecord as Payslip) || null,
    };
  }

  /**
   * Fetch payslip history for employee self-service (all locked or paid runs)
   */
  static async getEmployeePayslipHistory(
    employeeId: string,
    organizationId: string
  ): Promise<Array<PayrollRunEmployee & { run: { month: number; year: number; status: string } }>> {
    const { data, error } = await supabase
      .from('payroll_run_employees')
      .select(`
        *,
        run:payroll_runs!inner (
          id,
          month,
          year,
          status,
          organization_id
        )
      `)
      .eq('employee_id', employeeId)
      .eq('run.organization_id', organizationId)
      .in('run.status', ['approved', 'locked', 'paid'])
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as unknown as Array<PayrollRunEmployee & { run: { month: number; year: number; status: string } }>;
  }

  /**
   * Record that a payslip has been generated / uploaded
   */
  static async recordPayslipGeneration(
    runEmployeeId: string,
    templateId?: string,
    pdfPath?: string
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
