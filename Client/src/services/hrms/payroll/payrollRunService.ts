import { supabase } from '../../../lib/supabase';
import type {
  PayrollRun,
  PayrollRunEmployee,
  PayrollRunStatus,
  RunEmployeeStatus,
} from '../../../types/payroll';
import { calculateSalary } from '../../../lib/payroll/calculator';
import { SalaryComponentService } from './salaryComponentService';
import { SalaryStructureService } from './salaryStructureService';
import { SalaryAssignmentService } from './salaryAssignmentService';
import { StatutoryConfigService } from './statutoryConfigService';
import { PayrollSettingsService } from './payrollSettingsService';
import { PayrollAdjustmentService } from './payrollAdjustmentService';
import { LoanService } from './loanService';

export interface PrecheckReport {
  blockers: Array<{ code: string; message: string; count: number; employeeIds: string[] }>;
  warnings: Array<{ code: string; message: string; count: number; employeeIds: string[] }>;
  totalEmployees: number;
  eligibleEmployees: number;
}

export class PayrollRunService {
  /**
   * Fetch all payroll runs for an organization
   */
  static async getRuns(organizationId: string): Promise<PayrollRun[]> {
    if (!organizationId) return [];

    const { data, error } = await supabase
      .from('payroll_runs')
      .select('*')
      .eq('organization_id', organizationId)
      .order('year', { ascending: false })
      .order('month', { ascending: false });

    if (error) {
      console.error('Error fetching payroll runs:', error);
      throw new Error(error.message || 'Failed to fetch payroll runs');
    }

    return (data || []) as PayrollRun[];
  }

  /**
   * Fetch run details with employee rows and lines
   */
  static async getRunById(
    organizationId: string,
    runId: string
  ): Promise<{ run: PayrollRun; employees: PayrollRunEmployee[] } | null> {
    const { data: run, error: runErr } = await supabase
      .from('payroll_runs')
      .select('*, processed_user:users!payroll_runs_processed_by_fkey(name), approved_user:users!payroll_runs_approved_by_fkey(name)')
      .eq('id', runId)
      .eq('organization_id', organizationId)
      .single();

    if (runErr || !run) return null;

    const { data: employees, error: empErr } = await supabase
      .from('payroll_run_employees')
      .select('*, employee:users(id, name, email, employee_id, department, designation, pan_number, bank_account_number, bank_ifsc, bank_name, uan_number, esi_number), lines:payroll_run_lines(*)')
      .eq('run_id', runId)
      .order('gross', { ascending: false });

    if (empErr) {
      console.error('Error fetching run employees:', empErr);
      throw new Error(empErr.message || 'Failed to fetch run employees');
    }

    const sortedEmps = (employees || []).map((e: any) => ({
      ...e,
      lines: (e.lines || []).sort((a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0)),
    }));

    return { run: run as PayrollRun, employees: sortedEmps as PayrollRunEmployee[] };
  }

  /**
   * Run pre-checks for a payroll month to identify blockers and warnings
   */
  static async getPrecheckBlockers(
    organizationId: string,
    month: number,
    year: number
  ): Promise<PrecheckReport> {
    const blockers: PrecheckReport['blockers'] = [];
    const warnings: PrecheckReport['warnings'] = [];

    // 1. Fetch active employees
    const { data: allUsers } = await supabase
      .from('users')
      .select('id, name, employee_id, role, status, pan_number, bank_account_number, bank_ifsc, uan_number')
      .eq('organization_id', organizationId)
      .eq('status', 'active');

    const employees = (allUsers || []).filter(
      (u) => u.role !== 'administrator' && u.role !== 'organization'
    );
    const totalCount = employees.length;

    // 2. Check salary assignments
    const assignments = await SalaryAssignmentService.getAssignments(organizationId);
    const assignedEmpIds = new Set(assignments.map((a) => a.employee_id));

    const missingAssignments = employees.filter((e) => !assignedEmpIds.has(e.id)).map((e) => e.id);
    if (missingAssignments.length > 0) {
      blockers.push({
        code: 'MISSING_SALARY_ASSIGNMENT',
        message: `${missingAssignments.length} employees do not have an active salary structure assigned.`,
        count: missingAssignments.length,
        employeeIds: missingAssignments,
      });
    }

    // 3. Check missing bank details
    const missingBank = employees.filter((e) => !e.bank_account_number || !e.bank_ifsc).map((e) => e.id);
    if (missingBank.length > 0) {
      warnings.push({
        code: 'MISSING_BANK_DETAILS',
        message: `${missingBank.length} employees are missing bank account or IFSC information.`,
        count: missingBank.length,
        employeeIds: missingBank,
      });
    }

    // 4. Check missing PAN
    const missingPan = employees.filter((e) => !e.pan_number).map((e) => e.id);
    if (missingPan.length > 0) {
      warnings.push({
        code: 'MISSING_PAN',
        message: `${missingPan.length} employees do not have a PAN number on file.`,
        count: missingPan.length,
        employeeIds: missingPan,
      });
    }

    // 5. Check pending leaves in this month
    const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    const { data: pendingLeaves } = await supabase
      .from('leave_requests')
      .select('user_id')
      .eq('status', 'pending')
      .gte('start_date', monthStart)
      .lte('end_date', monthEnd);

    if (pendingLeaves && pendingLeaves.length > 0) {
      const pendingLeaveEmpIds = Array.from(new Set(pendingLeaves.map((l) => l.user_id)));
      warnings.push({
        code: 'PENDING_LEAVE_APPROVALS',
        message: `${pendingLeaveEmpIds.length} employees have pending leave requests awaiting manager approval.`,
        count: pendingLeaveEmpIds.length,
        employeeIds: pendingLeaveEmpIds,
      });
    }

    // 6. Check holidays configured
    const { data: holidays } = await supabase
      .from('holidays')
      .select('id')
      .eq('organization_id', organizationId)
      .gte('date', monthStart)
      .lte('date', monthEnd);

    if (!holidays || holidays.length === 0) {
      warnings.push({
        code: 'NO_HOLIDAYS_CONFIGURED',
        message: `No public holidays are listed for this month (${month}/${year}).`,
        count: 0,
        employeeIds: [],
      });
    }

    const eligibleEmployees = Math.max(0, totalCount - missingAssignments.length);

    return {
      blockers,
      warnings,
      totalEmployees: totalCount,
      eligibleEmployees,
    };
  }

  /**
   * Create or fetch a draft payroll run
   */
  static async createRun(
    organizationId: string,
    month: number,
    year: number,
    processedBy?: string | null
  ): Promise<PayrollRun> {
    const { data: existing } = await supabase
      .from('payroll_runs')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('month', month)
      .eq('year', year)
      .maybeSingle();

    if (existing) {
      return existing as PayrollRun;
    }

    const { data, error } = await supabase
      .from('payroll_runs')
      .insert([{
        organization_id: organizationId,
        month,
        year,
        status: 'draft',
        processed_by: processedBy || null,
      }])
      .select()
      .single();

    if (error) throw new Error(error.message || 'Failed to create payroll run');
    return data as PayrollRun;
  }

  /**
   * Heavy batch calculation for an organization's payroll run.
   * Fully idempotent: recalculating a draft run deletes and replaces previous calculation lines.
   */
  static async calculateRun(
    organizationId: string,
    runId: string,
    onProgress?: (progress: number, message: string) => void
  ): Promise<{ run: PayrollRun; employees: PayrollRunEmployee[] }> {
    onProgress?.(5, 'Fetching organization configuration and settings...');

    const settings = await PayrollSettingsService.getSettings(organizationId);
    const components = await SalaryComponentService.getComponents(organizationId);
    const structures = await SalaryStructureService.getStructures(organizationId);
    const statutory = await StatutoryConfigService.getConfigs(organizationId);

    const { data: run } = await supabase
      .from('payroll_runs')
      .select('*')
      .eq('id', runId)
      .single();

    if (!run) throw new Error('Payroll run not found');
    if (run.status === 'locked' || run.status === 'paid') {
      throw new Error('Cannot recalculate a locked or paid payroll run.');
    }

    onProgress?.(15, 'Loading eligible employees and salary assignments...');

    // Fetch active employees
    const { data: employees } = await supabase
      .from('users')
      .select('id, name, email, employee_id, department, designation, date_of_joining, date_of_exit, state')
      .eq('organization_id', organizationId)
      .eq('status', 'active');

    const empList = (employees || []).filter(
      (u: any) => u.role !== 'administrator' && u.role !== 'organization'
    );

    const assignments = await SalaryAssignmentService.getAssignments(organizationId);
    const adjustments = await PayrollAdjustmentService.getAdjustments(organizationId, run.month, run.year);
    const loans = await LoanService.getLoans(organizationId);

    const daysInMonth = new Date(run.year, run.month, 0).getDate();

    // Idempotent clean-up of previous lines if recalculating
    onProgress?.(25, 'Preparing draft calculation ledger...');
    await supabase.from('payroll_run_employees').delete().eq('run_id', runId);

    let totalGrossSum = 0;
    let totalDeductionsSum = 0;
    let totalContributionsSum = 0;
    let totalNetSum = 0;
    let employeeCount = 0;

    const batchSize = 10;
    const totalBatches = Math.ceil(empList.length / batchSize);

    for (let b = 0; b < totalBatches; b++) {
      const batch = empList.slice(b * batchSize, (b + 1) * batchSize);
      const progressPercent = Math.min(90, Math.round(25 + ((b + 1) / totalBatches) * 65));
      onProgress?.(progressPercent, `Calculating batch ${b + 1} of ${totalBatches}...`);

      for (const emp of batch) {
        const empAssignment = assignments.find((a) => a.employee_id === emp.id);
        if (!empAssignment) continue; // Skip employees without active salary assignment

        const struct = structures.find((s) => s.id === empAssignment.structure_id);
        if (!struct) continue;

        // Fetch attendance logs for the employee in this month
        const monthStart = `${run.year}-${String(run.month).padStart(2, '0')}-01`;
        const monthEnd = `${run.year}-${String(run.month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

        const { data: attendanceRecords } = await supabase
          .from('attendance')
          .select('status, total_work_hours')
          .eq('user_id', emp.id)
          .gte('date', monthStart)
          .lte('date', monthEnd);

        let presentDays = 0;
        let absentDays = 0;
        let halfDays = 0;
        let leaveDays = 0;
        let overtimeHours = 0;

        if (attendanceRecords && attendanceRecords.length > 0) {
          for (const att of attendanceRecords) {
            if (att.status === 'present') presentDays += 1;
            else if (att.status === 'half_day') {
              presentDays += 0.5;
              halfDays += 1;
            } else if (att.status === 'absent') absentDays += 1;
            else if (att.status === 'on_leave') leaveDays += 1;
          }
        } else {
          // If no biometric attendance, default to full working presence
          presentDays = daysInMonth;
        }

        const lopDays = absentDays + halfDays * 0.5;
        const paidDays = Math.max(0, daysInMonth - lopDays);

        const empAdjustments = adjustments
          .filter((a) => a.employee_id === emp.id && a.status === 'pending')
          .map((a) => ({
            label: a.label,
            type: a.type,
            amount: Number(a.amount),
            reason: a.reason,
          }));

        const empLoans = loans
          .filter((l) => l.employee_id === emp.id && l.status === 'active' && l.outstanding > 0)
          .map((l) => ({
            loanId: l.id,
            emi: Number(l.emi),
            outstanding: Number(l.outstanding),
          }));

        // Execute Calculation Engine
        const calcResult = calculateSalary({
          structure: struct,
          componentsCatalog: components,
          employeeOverrides: empAssignment.overrides,
          ctcAnnual: empAssignment.ctc_annual,
          grossMonthly: empAssignment.gross_monthly || undefined,
          attendanceSummary: {
            daysInMonth,
            paidDays,
            lopDays,
            presentDays,
            leaveDays,
            holidays: 0,
            weeklyOffs: 4,
            overtimeHours,
            joinDate: emp.date_of_joining,
            exitDate: emp.date_of_exit,
          },
          adjustments: empAdjustments,
          loans: empLoans,
          statutoryConfig: statutory as any,
          settings: settings || undefined,
          state: emp.state || 'Maharashtra',
          month: run.month,
          year: run.year,
        });

        // Insert run employee record
        const { data: runEmpRecord, error: empInsertErr } = await supabase
          .from('payroll_run_employees')
          .insert([{
            run_id: runId,
            employee_id: emp.id,
            days_in_month: daysInMonth,
            paid_days: calcResult.paidDays,
            lop_days: calcResult.lopDays,
            present_days: presentDays,
            leave_days: leaveDays,
            holidays: 0,
            weekly_offs: 4,
            overtime_hours: overtimeHours,
            gross: calcResult.gross,
            total_deductions: calcResult.totalDeductions,
            total_contributions: calcResult.totalContributions,
            net_pay: calcResult.netPay,
            status: 'ok',
          }])
          .select()
          .single();

        if (empInsertErr || !runEmpRecord) {
          console.error('Failed to insert run employee:', empInsertErr);
          continue;
        }

        // Insert individual line items with calculation trace
        const lineRows = calcResult.lines.map((l) => ({
          run_employee_id: runEmpRecord.id,
          component_id: l.componentId || null,
          component_code: l.componentCode,
          component_name: l.componentName,
          type: l.type,
          amount: l.amount,
          calculation_trace: l.trace,
          sort_order: l.sortOrder,
        }));

        await supabase.from('payroll_run_lines').insert(lineRows);

        totalGrossSum += calcResult.gross;
        totalDeductionsSum += calcResult.totalDeductions;
        totalContributionsSum += calcResult.totalContributions;
        totalNetSum += calcResult.netPay;
        employeeCount += 1;
      }
    }

    onProgress?.(95, 'Finalizing payroll run summary totals...');

    // Update run header totals and status
    const { data: updatedRun } = await supabase
      .from('payroll_runs')
      .update({
        status: 'calculated',
        total_gross: totalGrossSum,
        total_deductions: totalDeductionsSum,
        total_contributions: totalContributionsSum,
        total_net: totalNetSum,
        employee_count: employeeCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', runId)
      .select()
      .single();

    onProgress?.(100, 'Calculation complete!');

    const detailed = await this.getRunById(organizationId, runId);
    return detailed!;
  }

  /**
   * Transition payroll run status through approval and lock workflow
   * Workflow: Draft -> Calculated -> Under Review -> Approved -> Locked -> Paid
   */
  static async updateRunStatus(
    organizationId: string,
    runId: string,
    newStatus: PayrollRunStatus,
    userId?: string | null,
    reason?: string
  ): Promise<PayrollRun> {
    const updatePayload: any = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };

    if (newStatus === 'approved') {
      updatePayload.approved_by = userId || null;
    } else if (newStatus === 'locked') {
      updatePayload.locked_at = new Date().toISOString();
    } else if (newStatus === 'paid') {
      updatePayload.paid_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('payroll_runs')
      .update(updatePayload)
      .eq('id', runId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) throw new Error(error.message || 'Failed to update run status');

    // Audit log entry
    await supabase.from('payroll_audit_log').insert([{
      organization_id: organizationId,
      entity: 'payroll_run',
      entity_id: runId,
      action: `STATUS_CHANGE_TO_${newStatus.toUpperCase()}`,
      new_value: { status: newStatus, reason: reason || null },
      user_id: userId || null,
    }]);

    return data as PayrollRun;
  }

  /**
   * Reopen a locked payroll run (Admin action with required audit reason)
   */
  static async reopenRun(
    organizationId: string,
    runId: string,
    adminUserId: string,
    reopenReason: string
  ): Promise<PayrollRun> {
    if (!reopenReason || reopenReason.trim().length < 5) {
      throw new Error('A detailed reason is required to reopen a locked payroll run.');
    }

    const { data, error } = await supabase
      .from('payroll_runs')
      .update({
        status: 'under_review',
        locked_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', runId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) throw new Error(error.message || 'Failed to reopen payroll run');

    // Log in audit log
    await supabase.from('payroll_audit_log').insert([{
      organization_id: organizationId,
      entity: 'payroll_run',
      entity_id: runId,
      action: 'REOPEN_RUN',
      new_value: { reason: reopenReason },
      user_id: adminUserId,
    }]);

    return data as PayrollRun;
  }

  /**
   * Update employee status in a run (ok, on_hold, error)
   */
  static async updateRunEmployeeStatus(
    runId: string,
    runEmployeeId: string,
    status: RunEmployeeStatus,
    holdReason?: string | null
  ): Promise<void> {
    const { error } = await supabase
      .from('payroll_run_employees')
      .update({
        status,
        hold_reason: holdReason || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', runEmployeeId)
      .eq('run_id', runId);

    if (error) throw new Error(error.message || 'Failed to update employee status');
  }
}
