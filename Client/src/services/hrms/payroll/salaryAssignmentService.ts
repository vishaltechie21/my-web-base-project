import { supabase } from '@core/supabase/client';
import type { EmployeeSalaryAssignment } from '../../../types/payroll';
import { SalaryAssignmentInputSchema } from '../../../lib/payroll/validation';

export interface AssignSalaryPayload {
  id?: string;
  employee_id: string;
  structure_id: string;
  ctc_annual: number;
  gross_monthly?: number | null;
  effective_from: string; // YYYY-MM-DD
  effective_to?: string | null;
  revision_reason?: string | null;
  created_by?: string | null;
  overrides?: Array<{
    component_id: string;
    fixed_value?: number | null;
    percentage?: number | null;
  }>;
}

export class SalaryAssignmentService {
  /**
   * Fetch salary assignments for organization (optionally filtered by employee)
   */
  static async getAssignments(
    organizationId: string,
    employeeId?: string
  ): Promise<EmployeeSalaryAssignment[]> {
    if (!organizationId) return [];

    let query = supabase
      .from('employee_salary_assignments')
      .select('*, structure:salary_structures(*), employee:users(id, name, email, employee_id, department, designation, pan_number, bank_account_number, bank_ifsc, bank_name, uan_number, esi_number), overrides:employee_component_overrides(*, component:salary_components(*))')
      .eq('organization_id', organizationId);

    if (employeeId) {
      query = query.eq('employee_id', employeeId);
    }

    const { data, error } = await query.order('effective_from', { ascending: false });

    if (error) {
      console.error('Error fetching salary assignments:', error);
      throw new Error(error.message || 'Failed to fetch assignments');
    }

    return (data || []) as EmployeeSalaryAssignment[];
  }

  /**
   * Fetch active assignment for an employee as of a specific date (defaults to today)
   */
  static async getActiveAssignment(
    organizationId: string,
    employeeId: string,
    asOfDate: string = new Date().toISOString().split('T')[0]
  ): Promise<EmployeeSalaryAssignment | null> {
    const assignments = await this.getAssignments(organizationId, employeeId);
    if (!assignments || assignments.length === 0) return null;

    // Find assignment where effective_from <= asOfDate and (effective_to is null or effective_to >= asOfDate)
    const active = assignments.find((a) => {
      const from = a.effective_from;
      const to = a.effective_to;
      return from <= asOfDate && (!to || to >= asOfDate);
    });

    return active || assignments[0] || null;
  }

  /**
   * Create or Revise a salary assignment.
   * If revising an existing active assignment, automatically caps the previous assignment's effective_to.
   */
  static async assignSalary(
    organizationId: string,
    payload: AssignSalaryPayload
  ): Promise<EmployeeSalaryAssignment> {
    const input = {
      ...payload,
      organization_id: organizationId,
      ctc_annual: Number(payload.ctc_annual || 0),
      gross_monthly: payload.gross_monthly ? Number(payload.gross_monthly) : null,
    };

    const validated = SalaryAssignmentInputSchema.parse(input);

    // Auto-cap previous active assignment if new assignment starts today or in the future
    const { data: existingActive } = await supabase
      .from('employee_salary_assignments')
      .select('id, effective_from, effective_to')
      .eq('organization_id', organizationId)
      .eq('employee_id', validated.employee_id)
      .is('effective_to', null)
      .order('effective_from', { ascending: false })
      .maybeSingle();

    if (existingActive && existingActive.id !== validated.id) {
      const prevFrom = new Date(existingActive.effective_from);
      const newFrom = new Date(validated.effective_from);

      if (newFrom > prevFrom) {
        // Cap previous assignment to 1 day before new effective date
        const prevEnd = new Date(newFrom);
        prevEnd.setDate(prevEnd.getDate() - 1);
        const prevEndDateStr = prevEnd.toISOString().split('T')[0];

        await supabase
          .from('employee_salary_assignments')
          .update({ effective_to: prevEndDateStr })
          .eq('id', existingActive.id);
      }
    }

    let assignmentId = validated.id;

    if (assignmentId) {
      const { data, error } = await supabase
        .from('employee_salary_assignments')
        .update({
          structure_id: validated.structure_id,
          ctc_annual: validated.ctc_annual,
          gross_monthly: validated.gross_monthly,
          effective_from: validated.effective_from,
          effective_to: validated.effective_to,
          revision_reason: validated.revision_reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', assignmentId)
        .eq('organization_id', organizationId)
        .select()
        .single();

      if (error) throw new Error(error.message || 'Failed to update assignment');
      // Clear old overrides
      await supabase.from('employee_component_overrides').delete().eq('assignment_id', assignmentId);
    } else {
      const { data, error } = await supabase
        .from('employee_salary_assignments')
        .insert([{
          organization_id: organizationId,
          employee_id: validated.employee_id,
          structure_id: validated.structure_id,
          ctc_annual: validated.ctc_annual,
          gross_monthly: validated.gross_monthly,
          effective_from: validated.effective_from,
          effective_to: validated.effective_to,
          revision_reason: validated.revision_reason,
          created_by: validated.created_by || null,
        }])
        .select()
        .single();

      if (error || !data) throw new Error(error?.message || 'Failed to create assignment');
      assignmentId = data.id;
    }

    // Save component overrides if any
    if (assignmentId && validated.overrides && validated.overrides.length > 0) {
      const overrideRows = validated.overrides.map((o) => ({
        assignment_id: assignmentId,
        component_id: o.component_id,
        fixed_value: o.fixed_value !== undefined ? o.fixed_value : null,
        percentage: o.percentage !== undefined ? o.percentage : null,
      }));

      await supabase.from('employee_component_overrides').insert(overrideRows);
    }

    const saved = await this.getActiveAssignment(organizationId, validated.employee_id, validated.effective_from);
    return saved!;
  }

  /**
   * Bulk assign salaries (e.g. from Bulk Assign modal or CSV upload)
   */
  static async bulkAssignSalary(
    organizationId: string,
    assignments: AssignSalaryPayload[]
  ): Promise<{ successCount: number; errors: Array<{ employee_id: string; error: string }> }> {
    let successCount = 0;
    const errors: Array<{ employee_id: string; error: string }> = [];

    for (const item of assignments) {
      try {
        await this.assignSalary(organizationId, item);
        successCount++;
      } catch (err: any) {
        errors.push({ employee_id: item.employee_id, error: err.message || 'Failed to assign' });
      }
    }

    return { successCount, errors };
  }

  /**
   * Get salary revision history for an employee
   */
  static async getRevisionHistory(
    organizationId: string,
    employeeId: string
  ): Promise<EmployeeSalaryAssignment[]> {
    return this.getAssignments(organizationId, employeeId);
  }
}
