import { supabase } from '@core/supabase/client';
import type {
  Payslip,
  PayslipTemplate,
  PayrollRunEmployee,
  PayrollRunLine,
  PayrollRun,
  PayslipDetailPayload,
} from '../types';
import { PayrollSettingsService } from './payrollSettingsService';
import { PAYROLL_USER_SELECT, type PayrollUserBasic } from './payrollUsersHelper';
import { createPayrollId } from '../utils/id';

function normalizeTemplates(
  raw: unknown,
  organizationId: string
): PayslipTemplate[] {
  if (!Array.isArray(raw)) return [];
  const nowIso = new Date().toISOString();
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : createPayrollId(),
      organization_id:
        typeof item.organization_id === 'string' && item.organization_id
          ? item.organization_id
          : organizationId,
      name: typeof item.name === 'string' ? item.name : 'Payslip Template',
      layout: (item.layout && typeof item.layout === 'object'
        ? item.layout
        : {}) as PayslipTemplate['layout'],
      is_default: Boolean(item.is_default),
      created_at: typeof item.created_at === 'string' ? item.created_at : nowIso,
      updated_at: typeof item.updated_at === 'string' ? item.updated_at : nowIso,
    }))
    .sort((a, b) => {
      if (a.is_default !== b.is_default) return a.is_default ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
}

export class PayslipService {
  /**
   * Fetch all payslip templates for the organization (from payroll_settings.payslip_templates).
   */
  static async getTemplates(organizationId: string): Promise<PayslipTemplate[]> {
    if (!organizationId) return [];

    const { data, error } = await supabase
      .from('payroll_settings')
      .select('payslip_templates')
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (error) throw new Error(error.message || 'Failed to fetch payslip templates');
    return normalizeTemplates(data?.payslip_templates, organizationId);
  }

  /**
   * Get default payslip template for an organization.
   */
  static async getDefaultTemplate(organizationId: string): Promise<PayslipTemplate | null> {
    if (!organizationId) return null;
    const templates = await this.getTemplates(organizationId);
    return templates.find((t) => t.is_default) || templates[0] || null;
  }

  /**
   * Create a new payslip template in payroll_settings.payslip_templates.
   */
  static async createTemplate(
    organizationId: string,
    payload: Omit<PayslipTemplate, 'id' | 'organization_id' | 'created_at' | 'updated_at'>
  ): Promise<PayslipTemplate> {
    const settingsRow = await PayrollSettingsService.getSettings(organizationId);
    const existing = normalizeTemplates(settingsRow?.payslip_templates, organizationId);

    const trimmedName = payload.name.trim();
    if (existing.some((t) => t.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new Error(`A payslip template named "${trimmedName}" already exists.`);
    }

    const nowIso = new Date().toISOString();
    const makeDefault = Boolean(payload.is_default) || existing.length === 0;
    const updatedList = existing.map((t) =>
      makeDefault ? { ...t, is_default: false, updated_at: nowIso } : t
    );

    const created: PayslipTemplate = {
      id: createPayrollId(),
      organization_id: organizationId,
      name: trimmedName,
      layout: payload.layout || {},
      is_default: makeDefault,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const nextList = [...updatedList, created];
    const { error } = await supabase
      .from('payroll_settings')
      .update({
        payslip_templates: nextList,
        updated_at: nowIso,
      })
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to create payslip template');
    return created;
  }

  /**
   * Update an existing payslip template in payroll_settings.payslip_templates.
   */
  static async updateTemplate(
    id: string,
    organizationId: string,
    updates: Partial<Omit<PayslipTemplate, 'id' | 'organization_id' | 'created_at' | 'updated_at'>>
  ): Promise<PayslipTemplate> {
    const settingsRow = await PayrollSettingsService.getSettings(organizationId);
    const existing = normalizeTemplates(settingsRow?.payslip_templates, organizationId);
    const target = existing.find((t) => t.id === id);

    if (!target) {
      throw new Error('Payslip template not found');
    }

    if (
      updates.name &&
      existing.some(
        (t) => t.id !== id && t.name.toLowerCase() === updates.name!.trim().toLowerCase()
      )
    ) {
      throw new Error(`A payslip template named "${updates.name.trim()}" already exists.`);
    }

    const nowIso = new Date().toISOString();
    let updatedTemplate: PayslipTemplate = target;

    const nextList = existing.map((t) => {
      if (t.id === id) {
        updatedTemplate = {
          ...t,
          ...updates,
          name: updates.name !== undefined ? updates.name.trim() : t.name,
          updated_at: nowIso,
        };
        return updatedTemplate;
      }
      if (updates.is_default) {
        return { ...t, is_default: false, updated_at: nowIso };
      }
      return t;
    });

    const { error } = await supabase
      .from('payroll_settings')
      .update({
        payslip_templates: nextList,
        updated_at: nowIso,
      })
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to update payslip template');
    return updatedTemplate;
  }

  /**
   * Delete a payslip template (blocks deleting active default template).
   */
  static async deleteTemplate(id: string, organizationId: string): Promise<void> {
    const existing = await this.getTemplates(organizationId);
    const target = existing.find((t) => t.id === id);

    if (!target) return;
    if (target.is_default) {
      throw new Error('Cannot delete the default template. Set another template as default first.');
    }

    const nextList = existing.filter((t) => t.id !== id);
    const { error } = await supabase
      .from('payroll_settings')
      .update({
        payslip_templates: nextList,
        updated_at: new Date().toISOString(),
      })
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to delete payslip template');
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

    const [empRes, orgRes, settingsRes] = await Promise.all([
      supabase.from('users').select(PAYROLL_USER_SELECT).eq('id', runEmpRow.employee_id).maybeSingle(),
      orgId
        ? supabase.from('users').select('id, name, address, city, state').eq('id', orgId).maybeSingle()
        : Promise.resolve({ data: null }),
      orgId
        ? supabase
            .from('payroll_settings')
            .select('payslip_templates')
            .eq('organization_id', orgId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const payslipRecord = (runEmpRow.payslip_meta as Payslip | null) || null;
    const templates = orgId
      ? normalizeTemplates(
          (settingsRes.data as { payslip_templates?: unknown } | null)?.payslip_templates,
          orgId
        )
      : [];

    const template =
      (payslipRecord?.template_id
        ? templates.find((t) => t.id === payslipRecord.template_id)
        : null) ||
      templates.find((t) => t.is_default) ||
      templates[0] ||
      null;

    const orgData = orgRes.data as { name?: string; address?: string; city?: string; state?: string } | null;
    const addressParts = [orgData?.address, orgData?.city, orgData?.state].filter(Boolean);

    const rawLines = Array.isArray(runEmpRow.lines) ? (runEmpRow.lines as PayrollRunLine[]) : [];
    const normalizedLines: PayrollRunLine[] = rawLines
      .map((l, idx) => ({
        ...l,
        id: l.id || `${runEmployeeId}:${l.component_code}:${idx}`,
        run_employee_id: l.run_employee_id || runEmployeeId,
        amount: Number(l.amount || 0),
        sort_order: Number(l.sort_order ?? idx),
      }))
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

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
      lines: normalizedLines,
      payslip_meta: payslipRecord,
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

    if (error) throw new Error(error.message || 'Failed to load payslip history');

    const list = ((data || []) as Array<
      PayrollRunEmployee & { run: { id: string; month: number; year: number; status: string } }
    >).map((row) => ({
      ...row,
      lines: Array.isArray(row.lines)
        ? (row.lines as PayrollRunLine[])
            .map((l, idx) => ({
              ...l,
              id: l.id || `${row.id}:${l.component_code}:${idx}`,
              run_employee_id: l.run_employee_id || row.id,
              amount: Number(l.amount || 0),
              sort_order: Number(l.sort_order ?? idx),
            }))
            .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        : [],
    }));

    list.sort((a, b) => {
      if (b.run.year !== a.run.year) return b.run.year - a.run.year;
      return b.run.month - a.run.month;
    });

    return list;
  }

  /**
   * Record payslip PDF download / generation audit version inside payroll_run_employees.payslip_meta.
   */
  static async recordPayslipGeneration(
    runEmployeeId: string,
    templateId?: string | null,
    pdfPath?: string | null
  ): Promise<Payslip> {
    const { data: row, error: fetchErr } = await supabase
      .from('payroll_run_employees')
      .select('id, payslip_meta')
      .eq('id', runEmployeeId)
      .maybeSingle();

    if (fetchErr) throw new Error(fetchErr.message || 'Failed to read payslip metadata');

    const nowIso = new Date().toISOString();
    const existing = (row?.payslip_meta as Payslip | null) || null;

    const nextMeta: Payslip = existing
      ? {
          ...existing,
          template_id: templateId || existing.template_id || null,
          pdf_path: pdfPath || existing.pdf_path || null,
          generated_at: nowIso,
          version: (existing.version || 1) + 1,
          updated_at: nowIso,
        }
      : {
          id: createPayrollId(),
          run_employee_id: runEmployeeId,
          template_id: templateId || null,
          pdf_path: pdfPath || null,
          generated_at: nowIso,
          emailed_at: null,
          version: 1,
          created_at: nowIso,
          updated_at: nowIso,
        };

    const { error: updErr } = await supabase
      .from('payroll_run_employees')
      .update({
        payslip_meta: nextMeta,
        updated_at: nowIso,
      })
      .eq('id', runEmployeeId);

    if (updErr) throw new Error(updErr.message || 'Failed to record payslip generation');
    return nextMeta;
  }
}
