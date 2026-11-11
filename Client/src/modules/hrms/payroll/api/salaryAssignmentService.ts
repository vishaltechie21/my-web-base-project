import { supabase } from '@core/supabase/client';
import type {
  EmployeeSalaryAssignment,
  EmployeeComponentOverride,
  AssignmentApprovalMeta,
  AssignmentApprovalStatus,
  PayrollAuditLog,
  SalaryComponent,
  SalaryStructure,
} from '../types';
import { SalaryAssignmentInputSchema } from '../engine/validation';
import { SalaryComponentService } from './salaryComponentService';
import { SalaryStructureService } from './salaryStructureService';
import { fetchPayrollUsersMap } from './payrollUsersHelper';
import { createPayrollId } from '../utils/id';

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
  actorName?: string | null;
  autoApprove?: boolean;
  overrides?: Array<{
    component_id: string;
    fixed_value?: number | null;
    percentage?: number | null;
  }>;
}

function subtractOneDayUtc(dateStr: string): string {
  const dt = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().split('T')[0];
}

function deriveApprovalFromLogs(
  logsForAssignment: PayrollAuditLog[]
): { status: AssignmentApprovalStatus; meta: AssignmentApprovalMeta } {
  if (!logsForAssignment || logsForAssignment.length === 0) {
    // Legacy rows without an approval audit entry remain usable
    return {
      status: 'approved',
      meta: { status: 'approved' },
    };
  }

  // Logs arrive ordered newest first
  const latest = logsForAssignment[0];
  const nv = (latest.new_value || {}) as Record<string, unknown>;
  let status: AssignmentApprovalStatus = 'pending';

  if (latest.action === 'ASSIGNMENT_APPROVED') status = 'approved';
  else if (latest.action === 'ASSIGNMENT_REJECTED') status = 'rejected';
  else status = 'pending';

  return {
    status,
    meta: {
      status,
      submitted_by: (nv.submitted_by as string) || latest.user_id || null,
      submitted_by_name: (nv.submitted_by_name as string) || null,
      submitted_at: (nv.submitted_at as string) || latest.at,
      reviewed_by: status !== 'pending' ? (nv.reviewed_by as string) || latest.user_id || null : null,
      reviewed_by_name: status !== 'pending' ? (nv.reviewed_by_name as string) || null : null,
      reviewed_at: status !== 'pending' ? (nv.reviewed_at as string) || latest.at : null,
      reason: (nv.reason as string) || null,
    },
  };
}

export class SalaryAssignmentService {
  /**
   * Fetch salary assignments for organization (optionally filtered by employee),
   * hydrating structure, component overrides, employee metadata, and Admin Approval status.
   */
  static async getAssignments(
    organizationId: string,
    employeeId?: string
  ): Promise<EmployeeSalaryAssignment[]> {
    if (!organizationId) return [];

    let query = supabase
      .from('employee_salary_assignments')
      .select('*')
      .eq('organization_id', organizationId);

    if (employeeId) {
      query = query.eq('employee_id', employeeId);
    }

    const [assignRes, structures, components] = await Promise.all([
      query
        .order('effective_from', { ascending: false })
        .order('created_at', { ascending: false }),
      SalaryStructureService.getStructures(organizationId),
      SalaryComponentService.getComponents(organizationId),
    ]);

    if (assignRes.error) {
      console.error('Error fetching salary assignments:', assignRes.error);
      throw new Error(assignRes.error.message || 'Failed to fetch assignments');
    }

    const rawAssignments = (assignRes.data || []) as EmployeeSalaryAssignment[];
    if (rawAssignments.length === 0) return [];

    const structMap = new Map<string, SalaryStructure>();
    for (const s of structures) {
      structMap.set(s.id, s);
    }

    const compMap = new Map<string, SalaryComponent>();
    for (const c of components) {
      compMap.set(c.id, c);
    }

    const assignmentIds = rawAssignments.map((a) => a.id);
    const [userMap, auditRes] = await Promise.all([
      fetchPayrollUsersMap(rawAssignments.map((a) => a.employee_id)),
      supabase
        .from('payroll_audit_log')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('entity', 'employee_salary_assignment')
        .in('entity_id', assignmentIds)
        .order('at', { ascending: false }),
    ]);

    const logsByAssignment = new Map<string, PayrollAuditLog[]>();
    for (const log of (auditRes.data || []) as PayrollAuditLog[]) {
      const list = logsByAssignment.get(log.entity_id) || [];
      list.push(log);
      logsByAssignment.set(log.entity_id, list);
    }

    return rawAssignments.map((a) => {
      const { status, meta } = deriveApprovalFromLogs(logsByAssignment.get(a.id) || []);
      const emp = userMap.get(a.employee_id);
      const rawOverrides = Array.isArray(a.overrides) ? a.overrides : [];
      const hydratedOverrides: EmployeeComponentOverride[] = rawOverrides
        .filter((ov) => ov && compMap.has(ov.component_id))
        .map((ov) => ({
          id: ov.id || `${a.id}:${ov.component_id}`,
          assignment_id: ov.assignment_id || a.id,
          component_id: ov.component_id,
          fixed_value:
            ov.fixed_value !== null && ov.fixed_value !== undefined
              ? Number(ov.fixed_value)
              : null,
          percentage:
            ov.percentage !== null && ov.percentage !== undefined ? Number(ov.percentage) : null,
          component: compMap.get(ov.component_id),
          created_at: ov.created_at || a.created_at,
          updated_at: ov.updated_at || a.updated_at,
        }));

      return {
        ...a,
        ctc_annual: Number(a.ctc_annual || 0),
        gross_monthly:
          a.gross_monthly !== null && a.gross_monthly !== undefined ? Number(a.gross_monthly) : null,
        structure: structMap.get(a.structure_id),
        overrides: hydratedOverrides,
        employee: emp,
        approval_status: status,
        approval_meta: meta,
      };
    });
  }

  /**
   * Fetch active assignment for an employee as of a specific date (defaults to today).
   */
  static async getActiveAssignment(
    organizationId: string,
    employeeId: string,
    asOfDate: string = new Date().toISOString().split('T')[0],
    options?: { approvedOnly?: boolean }
  ): Promise<EmployeeSalaryAssignment | null> {
    const assignments = await this.getAssignments(organizationId, employeeId);
    if (!assignments || assignments.length === 0) return null;

    const pool = options?.approvedOnly
      ? assignments.filter((a) => a.approval_status !== 'rejected' && a.approval_status === 'approved')
      : assignments.filter((a) => a.approval_status !== 'rejected');

    const active = pool.find((a) => {
      const from = a.effective_from.slice(0, 10);
      const to = a.effective_to ? a.effective_to.slice(0, 10) : null;
      return from <= asOfDate && (!to || to >= asOfDate);
    });

    if (active) return active;
    if (options?.approvedOnly) return null;
    return assignments[0] || null;
  }

  /**
   * Create or Revise a salary assignment with embedded overrides JSONB.
   * Caps overlapping previous open assignments cleanly to prevent DB overlap trigger errors,
   * and logs submission (or immediate Admin approval if autoApprove=true) in payroll_audit_log.
   */
  static async assignSalary(
    organizationId: string,
    payload: AssignSalaryPayload
  ): Promise<EmployeeSalaryAssignment> {
    const input = {
      ...payload,
      organization_id: organizationId,
      ctc_annual: Number(payload.ctc_annual || 0),
      gross_monthly:
        payload.gross_monthly !== null && payload.gross_monthly !== undefined && Number(payload.gross_monthly) > 0
          ? Number(payload.gross_monthly)
          : null,
    };

    const validated = SalaryAssignmentInputSchema.parse(input);
    const newFrom = validated.effective_from.slice(0, 10);
    const newTo = validated.effective_to ? validated.effective_to.slice(0, 10) : null;

    // Fetch existing assignments for this employee to safely resolve overlaps before insert/update
    const { data: existingRows } = await supabase
      .from('employee_salary_assignments')
      .select('id, effective_from, effective_to')
      .eq('organization_id', organizationId)
      .eq('employee_id', validated.employee_id)
      .order('effective_from', { ascending: false });

    for (const row of existingRows || []) {
      if (validated.id && row.id === validated.id) continue;
      const exFrom = String(row.effective_from).slice(0, 10);
      const exTo = row.effective_to ? String(row.effective_to).slice(0, 10) : null;

      const overlaps =
        (!newTo && (!exTo || exTo >= newFrom)) ||
        (!!newTo && exFrom <= newTo && (!exTo || exTo >= newFrom));

      if (!overlaps) continue;

      if (exFrom < newFrom) {
        const cappedTo = subtractOneDayUtc(newFrom);
        const { error: capErr } = await supabase
          .from('employee_salary_assignments')
          .update({ effective_to: cappedTo })
          .eq('id', row.id);
        if (capErr) {
          throw new Error(capErr.message || 'Failed to cap previous salary assignment end date');
        }
      } else {
        throw new Error(
          `Another salary assignment already exists starting ${exFrom}. Adjust its effective dates or edit that assignment instead.`
        );
      }
    }

    const assignmentId = validated.id || createPayrollId();
    const nowIso = new Date().toISOString();

    const overrideRows = (validated.overrides || [])
      .filter(
        (o) =>
          (o.fixed_value !== null && o.fixed_value !== undefined) ||
          (o.percentage !== null && o.percentage !== undefined)
      )
      .map((o) => ({
        id: createPayrollId(),
        assignment_id: assignmentId,
        component_id: o.component_id,
        fixed_value: o.fixed_value !== undefined ? o.fixed_value : null,
        percentage: o.percentage !== undefined ? o.percentage : null,
        created_at: nowIso,
        updated_at: nowIso,
      }));

    if (validated.id) {
      const { error } = await supabase
        .from('employee_salary_assignments')
        .update({
          structure_id: validated.structure_id,
          ctc_annual: validated.ctc_annual,
          gross_monthly: validated.gross_monthly,
          effective_from: newFrom,
          effective_to: newTo,
          revision_reason: validated.revision_reason || null,
          overrides: overrideRows,
          updated_at: nowIso,
        })
        .eq('id', assignmentId)
        .eq('organization_id', organizationId);

      if (error) throw new Error(error.message || 'Failed to update assignment');
    } else {
      const { error } = await supabase
        .from('employee_salary_assignments')
        .insert([
          {
            id: assignmentId,
            organization_id: organizationId,
            employee_id: validated.employee_id,
            structure_id: validated.structure_id,
            ctc_annual: validated.ctc_annual,
            gross_monthly: validated.gross_monthly,
            effective_from: newFrom,
            effective_to: newTo,
            revision_reason: validated.revision_reason || null,
            created_by: validated.created_by || null,
            overrides: overrideRows,
          },
        ]);

      if (error) throw new Error(error.message || 'Failed to create salary assignment');
    }

    // Record submission or immediate Admin approval in audit log
    const auditAction = payload.autoApprove ? 'ASSIGNMENT_APPROVED' : 'ASSIGNMENT_SUBMITTED';
    const auditPayload: Record<string, unknown> = payload.autoApprove
      ? {
          status: 'approved',
          submitted_by: payload.created_by || null,
          submitted_by_name: payload.actorName || 'Admin',
          submitted_at: nowIso,
          reviewed_by: payload.created_by || null,
          reviewed_by_name: payload.actorName || 'Admin',
          reviewed_at: nowIso,
          reason: validated.revision_reason || 'Saved & approved by Admin',
        }
      : {
          status: 'pending',
          submitted_by: payload.created_by || null,
          submitted_by_name: payload.actorName || 'HR / Manager',
          submitted_at: nowIso,
          reason: validated.revision_reason || null,
        };

    await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'employee_salary_assignment',
        entity_id: assignmentId,
        action: auditAction,
        new_value: auditPayload,
        user_id: payload.created_by || null,
      },
    ]);

    const refreshed = await this.getAssignments(organizationId, validated.employee_id);
    const saved = refreshed.find((r) => r.id === assignmentId) || refreshed[0];
    return saved!;
  }

  /**
   * Approve an assigned salary structure (Admin action).
   */
  static async approveAssignment(
    organizationId: string,
    assignmentId: string,
    adminUserId: string,
    adminName?: string | null,
    reason?: string | null
  ): Promise<void> {
    const { data: existingLogs } = await supabase
      .from('payroll_audit_log')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('entity', 'employee_salary_assignment')
      .eq('entity_id', assignmentId)
      .order('at', { ascending: false })
      .limit(1);

    const prevNv = ((existingLogs?.[0]?.new_value as Record<string, unknown>) || {}) as Record<
      string,
      unknown
    >;
    const nowIso = new Date().toISOString();

    const { error } = await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'employee_salary_assignment',
        entity_id: assignmentId,
        action: 'ASSIGNMENT_APPROVED',
        old_value: prevNv,
        new_value: {
          status: 'approved',
          submitted_by: prevNv.submitted_by || null,
          submitted_by_name: prevNv.submitted_by_name || null,
          submitted_at: prevNv.submitted_at || null,
          reviewed_by: adminUserId,
          reviewed_by_name: adminName || 'Admin',
          reviewed_at: nowIso,
          reason: reason || 'Approved by Administrator',
        },
        user_id: adminUserId,
      },
    ]);

    if (error) throw new Error(error.message || 'Failed to approve salary assignment');
  }

  /**
   * Reject an assigned salary structure (Admin action with reason).
   */
  static async rejectAssignment(
    organizationId: string,
    assignmentId: string,
    adminUserId: string,
    adminName: string | null | undefined,
    reason: string
  ): Promise<void> {
    if (!reason || reason.trim().length < 3) {
      throw new Error('Please provide a rejection reason.');
    }

    const { data: existingLogs } = await supabase
      .from('payroll_audit_log')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('entity', 'employee_salary_assignment')
      .eq('entity_id', assignmentId)
      .order('at', { ascending: false })
      .limit(1);

    const prevNv = ((existingLogs?.[0]?.new_value as Record<string, unknown>) || {}) as Record<
      string,
      unknown
    >;
    const nowIso = new Date().toISOString();

    const { error } = await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'employee_salary_assignment',
        entity_id: assignmentId,
        action: 'ASSIGNMENT_REJECTED',
        old_value: prevNv,
        new_value: {
          status: 'rejected',
          submitted_by: prevNv.submitted_by || null,
          submitted_by_name: prevNv.submitted_by_name || null,
          submitted_at: prevNv.submitted_at || null,
          reviewed_by: adminUserId,
          reviewed_by_name: adminName || 'Admin',
          reviewed_at: nowIso,
          reason: reason.trim(),
        },
        user_id: adminUserId,
      },
    ]);

    if (error) throw new Error(error.message || 'Failed to reject salary assignment');
  }

  /**
   * Resubmit a rejected salary assignment for Admin approval.
   */
  static async resubmitAssignment(
    organizationId: string,
    assignmentId: string,
    userId: string,
    userName?: string | null,
    reason?: string | null
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    const { error } = await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'employee_salary_assignment',
        entity_id: assignmentId,
        action: 'ASSIGNMENT_SUBMITTED',
        new_value: {
          status: 'pending',
          submitted_by: userId,
          submitted_by_name: userName || 'HR',
          submitted_at: nowIso,
          reason: reason || 'Resubmitted for Admin review',
        },
        user_id: userId,
      },
    ]);

    if (error) throw new Error(error.message || 'Failed to resubmit assignment');
  }

  /**
   * Bulk assign salaries to multiple employees sequentially so overlap checks remain atomic.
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
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Failed to assign';
        errors.push({ employee_id: item.employee_id, error: message });
      }
    }

    return { successCount, errors };
  }

  /**
   * Delete an unapproved/superseded salary assignment.
   */
  static async deleteAssignment(organizationId: string, assignmentId: string): Promise<void> {
    const { error } = await supabase
      .from('employee_salary_assignments')
      .delete()
      .eq('id', assignmentId)
      .eq('organization_id', organizationId);

    if (error) throw new Error(error.message || 'Failed to delete salary assignment');
  }

  /**
   * Get full salary revision history for an employee.
   */
  static async getRevisionHistory(
    organizationId: string,
    employeeId: string
  ): Promise<EmployeeSalaryAssignment[]> {
    return this.getAssignments(organizationId, employeeId);
  }
}
