import { holidaysOfMonth } from '@hrms/attendance/utils/attendanceCalendar';
import { supabase } from '@core/supabase/client';
import type {
  PayrollRun,
  PayrollRunEmployee,
  PayrollRunLine,
  PayrollRunStatus,
  RunEmployeeStatus,
  PayrollAuditLog,
  EmployeeSalaryAssignment,
  EmployeeLoanRepayment,
  MonthlyAttendanceAggregate,
  AssignmentApprovalStatus,
} from '../types';
import { calculateSalary } from '../engine/calculator';
import {
  computeEmployeeMonthlyAttendance,
  type AttendanceRowInput,
  type LeaveRequestInput,
  type LeaveTypeInput,
  type HolidayInput,
  type WorkingDayPlanInput,
} from '../engine/attendanceAggregator';
import { SalaryComponentService } from './salaryComponentService';
import { SalaryStructureService } from './salaryStructureService';
import { SalaryAssignmentService } from './salaryAssignmentService';
import { StatutoryConfigService } from './statutoryConfigService';
import { PayrollSettingsService } from './payrollSettingsService';
import { PayrollAdjustmentService } from './payrollAdjustmentService';
import { LoanService } from './loanService';
import {
  fetchHrmsRosterEmployees,
  fetchPayrollUsersMap,
  type PayrollUserBasic,
} from './payrollUsersHelper';
import { createPayrollId } from '../utils/id';

const READ_CHUNK = 1000;

/**
 * The database gives at most 1000 rows for one question and says nothing about
 * the rest, which is about 32 people for a month. Reading on until a short part
 * comes keeps the days of everybody else from counting as absent.
 */
async function monthAttendance(employeeIds: string[], monthStart: string, monthEnd: string): Promise<AttendanceRowInput[]> {
  const rows: AttendanceRowInput[] = [];
  for (let from = 0; ; from += READ_CHUNK) {
    const { data, error } = await supabase
      .from('attendance')
      .select('user_id, date, status, total_work_hours, remarks')
      .in('user_id', employeeIds)
      .gte('date', monthStart)
      .lte('date', monthEnd)
      .order('id')
      .range(from, from + READ_CHUNK - 1);
    // Going on without attendance would pay everybody as absent.
    if (error) throw new Error(`Attendance could not be read: ${error.message}`);
    rows.push(...((data ?? []) as AttendanceRowInput[]));
    if ((data?.length ?? 0) < READ_CHUNK) return rows;
  }
}

export interface PrecheckItem {
  code: string;
  message: string;
  count: number;
  employeeIds: string[];
  employeeNames?: string[];
}

export interface PrecheckReport {
  blockers: PrecheckItem[];
  warnings: PrecheckItem[];
  totalEmployees: number;
  assignedEmployeesCount: number;
  eligibleEmployees: number;
  approvedAssignedCount: number;
  pendingApprovalCount: number;
  rejectedApprovalCount: number;
  holidayCount: number;
}

export interface MonthlyAttendancePreviewRow {
  employee: PayrollUserBasic;
  assignment: {
    id: string;
    structureName: string;
    approvalStatus: AssignmentApprovalStatus;
    ctcAnnual: number;
  };
  aggregate: MonthlyAttendanceAggregate;
  pendingLeavesCount: number;
}

export function getMonthBounds(month: number, year: number): {
  daysInMonth: number;
  monthStart: string;
  monthEnd: string;
} {
  const daysInMonth = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  const monthStart = `${year}-${mm}-01`;
  const monthEnd = `${year}-${mm}-${String(daysInMonth).padStart(2, '0')}`;
  return { daysInMonth, monthStart, monthEnd };
}

export function findAssignmentForPeriod(
  assignments: EmployeeSalaryAssignment[],
  employeeId: string,
  monthStart: string,
  monthEnd: string
): EmployeeSalaryAssignment | null {
  const empAssignments = assignments.filter((a) => a.employee_id === employeeId);
  if (empAssignments.length === 0) return null;

  const overlapsMonth = (a: EmployeeSalaryAssignment) => {
    const from = a.effective_from.slice(0, 10);
    const to = a.effective_to ? a.effective_to.slice(0, 10) : null;
    return from <= monthEnd && (!to || to >= monthStart);
  };

  // Prefer approved assignment active in the month
  const approvedInPeriod = empAssignments.find(
    (a) => a.approval_status === 'approved' && overlapsMonth(a)
  );
  if (approvedInPeriod) return approvedInPeriod;

  // Next prefer pending assignment over rejected
  const pendingInPeriod = empAssignments.find(
    (a) => a.approval_status === 'pending' && overlapsMonth(a)
  );
  if (pendingInPeriod) return pendingInPeriod;

  // Otherwise return rejected/other assignment covering the period so precheck can report it
  const anyInPeriod = empAssignments.find(overlapsMonth);
  return anyInPeriod || null;
}

/** The paid holidays of one month: the company's own and the national ones. */
async function fetchMonthHolidays(organizationId: string, month: number, year: number): Promise<HolidayInput[]> {
  const { data, error } = await supabase
    .from('holidays')
    .select('name, date, is_recurring')
    .eq('organization_id', organizationId);
  // Going on without the holidays would cut a day's pay from everybody.
  if (error) throw new Error(`Could not load the holidays: ${error.message}`);
  return holidaysOfMonth(data || [], month, year);
}

function normalizeRunLines(rawLines: unknown, runEmployeeId: string): PayrollRunLine[] {
  if (!Array.isArray(rawLines)) return [];
  return (rawLines as PayrollRunLine[])
    .map((l, idx) => ({
      ...l,
      id: l.id || `${runEmployeeId}:${l.component_code}:${idx}`,
      run_employee_id: l.run_employee_id || runEmployeeId,
      amount: Number(l.amount || 0),
      sort_order: Number(l.sort_order ?? idx),
    }))
    .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
}

export class PayrollRunService {
  /**
   * Fetch all payroll runs for an organization.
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

    const runs = (data || []) as PayrollRun[];
    const actorIds = runs.flatMap((r) => [r.processed_by || '', r.approved_by || '']).filter(Boolean);
    const actorMap = await fetchPayrollUsersMap(actorIds);

    return runs.map((r) => ({
      ...r,
      total_gross: Number(r.total_gross || 0),
      total_deductions: Number(r.total_deductions || 0),
      total_contributions: Number(r.total_contributions || 0),
      total_net: Number(r.total_net || 0),
      processed_user: r.processed_by ? { name: actorMap.get(r.processed_by)?.name || 'HR/Admin' } : null,
      approved_user: r.approved_by ? { name: actorMap.get(r.approved_by)?.name || 'Admin' } : null,
    }));
  }

  /**
   * Fetch single run details with employee rows and embedded calculation lines.
   */
  static async getRunById(
    organizationId: string,
    runId: string
  ): Promise<{ run: PayrollRun; employees: PayrollRunEmployee[] } | null> {
    const { data: runRow, error: runErr } = await supabase
      .from('payroll_runs')
      .select('*')
      .eq('id', runId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (runErr || !runRow) return null;

    const { data: empRows, error: empErr } = await supabase
      .from('payroll_run_employees')
      .select('*')
      .eq('run_id', runId)
      .order('gross', { ascending: false });

    if (empErr) {
      console.error('Error fetching run employees:', empErr);
      throw new Error(empErr.message || 'Failed to fetch run employees');
    }

    const rawEmployees = (empRows || []) as PayrollRunEmployee[];
    const userIdsToLoad = [
      ...rawEmployees.map((e) => e.employee_id),
      runRow.processed_by || '',
      runRow.approved_by || '',
    ].filter(Boolean);

    const userMap = await fetchPayrollUsersMap(userIdsToLoad);

    const employees: PayrollRunEmployee[] = rawEmployees.map((e) => ({
      ...e,
      days_in_month: Number(e.days_in_month || 0),
      paid_days: Number(e.paid_days || 0),
      lop_days: Number(e.lop_days || 0),
      present_days: Number(e.present_days || 0),
      leave_days: Number(e.leave_days || 0),
      holidays: Number(e.holidays || 0),
      weekly_offs: Number(e.weekly_offs || 0),
      overtime_hours: Number(e.overtime_hours || 0),
      gross: Number(e.gross || 0),
      total_deductions: Number(e.total_deductions || 0),
      total_contributions: Number(e.total_contributions || 0),
      net_pay: Number(e.net_pay || 0),
      employee: userMap.get(e.employee_id),
      lines: normalizeRunLines(e.lines, e.id),
    }));

    const run: PayrollRun = {
      ...(runRow as PayrollRun),
      total_gross: Number(runRow.total_gross || 0),
      total_deductions: Number(runRow.total_deductions || 0),
      total_contributions: Number(runRow.total_contributions || 0),
      total_net: Number(runRow.total_net || 0),
      processed_user: runRow.processed_by
        ? { name: userMap.get(runRow.processed_by)?.name || 'HR / Admin' }
        : null,
      approved_user: runRow.approved_by
        ? { name: userMap.get(runRow.approved_by)?.name || 'Admin' }
        : null,
    };

    return { run, employees };
  }

  /**
   * Run pre-checks for a payroll month to surface blockers (missing/unapproved assignments) and warnings.
   */
  static async getPrecheckBlockers(
    organizationId: string,
    month: number,
    year: number
  ): Promise<PrecheckReport> {
    const blockers: PrecheckItem[] = [];
    const warnings: PrecheckItem[] = [];
    const { monthStart, monthEnd } = getMonthBounds(month, year);

    const employees = await fetchHrmsRosterEmployees(organizationId);
    const totalCount = employees.length;

    const assignments = await SalaryAssignmentService.getAssignments(organizationId);

    const approvedEmployees: typeof employees = [];
    const pendingApprovals: typeof employees = [];
    const rejectedApprovals: typeof employees = [];

    for (const emp of employees) {
      const active = findAssignmentForPeriod(assignments, emp.id, monthStart, monthEnd);
      if (!active) {
        continue;
      } else if (active.approval_status === 'pending') {
        pendingApprovals.push(emp);
      } else if (active.approval_status === 'rejected') {
        rejectedApprovals.push(emp);
      } else {
        approvedEmployees.push(emp);
      }
    }

    const assignedCount = approvedEmployees.length + pendingApprovals.length + rejectedApprovals.length;
    const eligibleEmployeesList = [...approvedEmployees, ...pendingApprovals];

    if (assignedCount === 0) {
      blockers.push({
        code: 'MISSING_SALARY_ASSIGNMENT',
        message: `No employees have a salary structure assigned for ${month}/${year}. Assign at least one salary structure in Employee Salary first.`,
        count: totalCount,
        employeeIds: employees.map((e) => e.id),
        employeeNames: employees.map((e) => e.name),
      });
    }

    if (pendingApprovals.length > 0) {
      blockers.push({
        code: 'UNAPPROVED_SALARY_ASSIGNMENT',
        message: `${pendingApprovals.length} assigned salary structure${pendingApprovals.length > 1 ? 's are' : ' is'} pending Admin approval before final payout.`,
        count: pendingApprovals.length,
        employeeIds: pendingApprovals.map((e) => e.id),
        employeeNames: pendingApprovals.map((e) => e.name),
      });
    }

    if (rejectedApprovals.length > 0) {
      blockers.push({
        code: 'REJECTED_SALARY_ASSIGNMENT',
        message: `${rejectedApprovals.length} salary assignment${rejectedApprovals.length > 1 ? 's were' : ' was'} rejected by Admin and need revision/resubmission.`,
        count: rejectedApprovals.length,
        employeeIds: rejectedApprovals.map((e) => e.id),
        employeeNames: rejectedApprovals.map((e) => e.name),
      });
    }

    const missingBank = eligibleEmployeesList.filter((e) => !e.bank_account_number || !e.bank_ifsc);
    if (missingBank.length > 0) {
      warnings.push({
        code: 'MISSING_BANK_DETAILS',
        message: `${missingBank.length} payroll-assigned employee${missingBank.length > 1 ? 's are' : ' is'} missing bank account or IFSC details (required for Bank Advice CSV).`,
        count: missingBank.length,
        employeeIds: missingBank.map((e) => e.id),
        employeeNames: missingBank.map((e) => e.name),
      });
    }

    const missingPan = eligibleEmployeesList.filter((e) => !e.pan_number);
    if (missingPan.length > 0) {
      warnings.push({
        code: 'MISSING_PAN',
        message: `${missingPan.length} payroll-assigned employee${missingPan.length > 1 ? 's do' : ' does'} not have a PAN number on file.`,
        count: missingPan.length,
        employeeIds: missingPan.map((e) => e.id),
      });
    }

    const eligibleEmpIds = eligibleEmployeesList.map((e) => e.id);
    if (eligibleEmpIds.length > 0) {
      const { data: pendingLeaves } = await supabase
        .from('leave_requests')
        .select('user_id')
        .in('user_id', eligibleEmpIds)
        .eq('status', 'pending')
        .lte('start_date', monthEnd)
        .gte('end_date', monthStart);

      if (pendingLeaves && pendingLeaves.length > 0) {
        const pendingLeaveEmpIds = Array.from(
          new Set(pendingLeaves.map((l: { user_id: string }) => l.user_id))
        );
        warnings.push({
          code: 'PENDING_LEAVE_APPROVALS',
          message: `${pendingLeaveEmpIds.length} payroll-assigned employee${pendingLeaveEmpIds.length > 1 ? 's have' : ' has'} pending leave requests in ${month}/${year} awaiting manager approval.`,
          count: pendingLeaveEmpIds.length,
          employeeIds: pendingLeaveEmpIds,
        });
      }
    }

    const monthHolidays = await fetchMonthHolidays(organizationId, month, year);

    if (monthHolidays.length === 0) {
      warnings.push({
        code: 'NO_HOLIDAYS_CONFIGURED',
        message: `No public holidays configured for ${month}/${year}. Weekly offs & leaves will still apply automatically.`,
        count: 0,
        employeeIds: [],
      });
    }

    const eligibleEmployees = eligibleEmployeesList.length;

    return {
      blockers,
      warnings,
      totalEmployees: totalCount,
      assignedEmployeesCount: assignedCount,
      eligibleEmployees,
      approvedAssignedCount: approvedEmployees.length,
      pendingApprovalCount: pendingApprovals.length,
      rejectedApprovalCount: rejectedApprovals.length,
      holidayCount: monthHolidays.length,
    };
  }

  /**
   * Create or fetch an existing payroll run for (organization, month, year).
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
      .insert([
        {
          organization_id: organizationId,
          month,
          year,
          status: 'draft',
          processed_by: processedBy || null,
        },
      ])
      .select('*')
      .single();

    if (error) throw new Error(error.message || 'Failed to create payroll run');
    return data as PayrollRun;
  }

  /**
   * Batch-calculates a monthly payroll run using batched Attendance, Approved Leaves,
   * Holidays, Working Day Plans, Advances/Loans, and One-time Adjustments.
   * Fully idempotent on non-locked runs.
   */
  static async calculateRun(
    organizationId: string,
    runId: string,
    onProgress?: (progress: number, message: string) => void
  ): Promise<{ run: PayrollRun; employees: PayrollRunEmployee[] }> {
    onProgress?.(5, 'Fetching payroll settings, components, structures, and statutory slabs...');

    const [settings, components, structures, statutory, runRes] = await Promise.all([
      PayrollSettingsService.getSettings(organizationId),
      SalaryComponentService.getComponents(organizationId),
      SalaryStructureService.getStructures(organizationId),
      StatutoryConfigService.getConfigs(organizationId),
      supabase.from('payroll_runs').select('*').eq('id', runId).eq('organization_id', organizationId).single(),
    ]);

    const run = runRes.data as PayrollRun | null;
    if (!run) throw new Error('Payroll run not found');
    if (run.status === 'locked' || run.status === 'paid') {
      throw new Error('Cannot recalculate a locked or paid payroll run. Reopen it first.');
    }

    const { daysInMonth, monthStart, monthEnd } = getMonthBounds(run.month, run.year);

    onProgress?.(18, 'Batch-loading employees, salary assignments, attendance, leaves & holidays...');

    const [employees, assignments, adjustments, loans, holidays, leaveTypesRes, plansRes] =
      await Promise.all([
        fetchHrmsRosterEmployees(organizationId),
        SalaryAssignmentService.getAssignments(organizationId),
        PayrollAdjustmentService.getAdjustments(organizationId, run.month, run.year),
        LoanService.getLoans(organizationId),
        fetchMonthHolidays(organizationId, run.month, run.year),
        supabase.from('leave_types').select('id, name, is_paid, is_short_leave').eq('organization_id', organizationId),
        supabase.from('working_day_plans').select('id, working_days').eq('organization_id', organizationId),
      ]);

    const empIds = employees.map((e) => e.id);

    // Batch-fetch attendance & approved leaves for ALL organization roster employees in 2 queries
    let allAttendance: AttendanceRowInput[] = [];
    let allApprovedLeaves: LeaveRequestInput[] = [];

    if (empIds.length > 0) {
      const [attendance, leaveRes] = await Promise.all([
        monthAttendance(empIds, monthStart, monthEnd),
        supabase
          .from('leave_requests')
          .select('user_id, start_date, end_date, total_days, leave_type_id, is_short_leave, sl_date, status')
          .in('user_id', empIds)
          .eq('status', 'approved')
          .or(
            `and(start_date.lte.${monthEnd},end_date.gte.${monthStart}),and(is_short_leave.eq.true,sl_date.gte.${monthStart},sl_date.lte.${monthEnd})`
          ),
      ]);

      if (leaveRes.error) console.warn('Leave batch fetch warning:', leaveRes.error.message);

      allAttendance = attendance;
      allApprovedLeaves = (leaveRes.data || []) as LeaveRequestInput[];
    }

    // Index batch records by user_id
    const attByEmp = new Map<string, AttendanceRowInput[]>();
    for (const row of allAttendance) {
      if (!row.user_id) continue;
      const list = attByEmp.get(row.user_id) || [];
      list.push(row);
      attByEmp.set(row.user_id, list);
    }

    const leavesByEmp = new Map<string, LeaveRequestInput[]>();
    for (const lr of allApprovedLeaves) {
      if (!lr.user_id) continue;
      const list = leavesByEmp.get(lr.user_id) || [];
      list.push(lr);
      leavesByEmp.set(lr.user_id, list);
    }

    const leaveTypesMap = new Map<string, LeaveTypeInput>();
    for (const lt of (leaveTypesRes.data || []) as LeaveTypeInput[]) {
      leaveTypesMap.set(lt.id, lt);
    }

    const plansMap = new Map<string, WorkingDayPlanInput>();
    for (const p of (plansRes.data || []) as WorkingDayPlanInput[]) {
      if (p.id) plansMap.set(p.id, p);
    }

    onProgress?.(32, 'Clearing prior draft calculation lines...');
    await supabase.from('payroll_run_employees').delete().eq('run_id', runId);

    let totalGrossSum = 0;
    let totalDeductionsSum = 0;
    let totalContributionsSum = 0;
    let totalNetSum = 0;
    let employeeCount = 0;
    let unapprovedAssignmentCount = 0;
    let skippedNoAssignment = 0;

    const batchSize = 10;
    const totalBatches = Math.max(1, Math.ceil(employees.length / batchSize));

    for (let b = 0; b < totalBatches; b++) {
      const batch = employees.slice(b * batchSize, (b + 1) * batchSize);
      const pct = Math.min(90, Math.round(35 + ((b + 1) / totalBatches) * 55));
      onProgress?.(pct, `Processing payroll batch ${b + 1} of ${totalBatches}...`);

      const batchRows: Array<Record<string, unknown>> = [];
      let batchGross = 0;
      let batchDeductions = 0;
      let batchContributions = 0;
      let batchNet = 0;
      const nowIso = new Date().toISOString();

      for (const emp of batch) {
        const empAssignment = findAssignmentForPeriod(assignments, emp.id, monthStart, monthEnd);
        if (!empAssignment || empAssignment.approval_status === 'rejected') {
          skippedNoAssignment += 1;
          continue;
        }

        const struct = structures.find((s) => s.id === empAssignment.structure_id);
        if (!struct) {
          skippedNoAssignment += 1;
          continue;
        }

        const isPendingApproval = empAssignment.approval_status === 'pending';
        if (isPendingApproval) {
          unapprovedAssignmentCount += 1;
        }

        // Aggregate real attendance, leaves, holidays & weekly offs
        const agg = computeEmployeeMonthlyAttendance({
          month: run.month,
          year: run.year,
          employee: {
            id: emp.id,
            date_of_joining: emp.date_of_joining,
            date_of_exit: emp.date_of_exit,
            working_day_plan_id: emp.working_day_plan_id,
          },
          attendanceRecords: attByEmp.get(emp.id) || [],
          approvedLeaves: leavesByEmp.get(emp.id) || [],
          leaveTypesMap,
          holidays,
          workingDayPlan: emp.working_day_plan_id ? plansMap.get(emp.working_day_plan_id) || null : null,
          settings: {
            include_weekly_off_as_paid: settings?.include_weekly_off_as_paid ?? true,
            lop_from_attendance: settings?.lop_from_attendance ?? true,
          },
        });

        const empAdjustments = adjustments
          .filter((a) => a.employee_id === emp.id && a.status === 'pending')
          .map((a) => ({
            label: a.label,
            type: a.type,
            amount: Number(a.amount),
            reason: a.reason,
          }));

        const empLoans = loans
          .filter(
            (l) =>
              l.employee_id === emp.id &&
              l.status === 'active' &&
              l.outstanding > 0 &&
              (l.start_year < run.year || (l.start_year === run.year && l.start_month <= run.month))
          )
          .map((l) => ({
            loanId: l.id,
            emi: Number(l.emi),
            outstanding: Number(l.outstanding),
          }));

        const inputMode =
          (!empAssignment.ctc_annual || empAssignment.ctc_annual === 0) &&
          Boolean(empAssignment.gross_monthly && empAssignment.gross_monthly > 0)
            ? 'gross'
            : 'ctc';

        const calcResult = calculateSalary({
          structure: struct,
          componentsCatalog: components,
          employeeOverrides: empAssignment.overrides,
          inputMode,
          ctcAnnual: empAssignment.ctc_annual,
          grossMonthly: empAssignment.gross_monthly || undefined,
          attendanceSummary: {
            daysInMonth: agg.daysInMonth,
            paidDays: agg.paidDays,
            lopDays: agg.lopDays,
            presentDays: agg.presentDays,
            leaveDays: agg.paidLeaveDays + agg.unpaidLeaveDays,
            holidays: agg.holidays,
            weeklyOffs: agg.weeklyOffs,
            overtimeHours: agg.overtimeHours,
            joinDate: agg.joinDate,
            exitDate: agg.exitDate,
          },
          adjustments: empAdjustments,
          loans: empLoans,
          statutoryConfig: {
            PF: statutory.PF || undefined,
            ESI: statutory.ESI || undefined,
            PT: statutory.PT || undefined,
            TDS: statutory.TDS as { config: { fixed_amount?: number } } & typeof statutory.TDS || undefined,
          },
          settings: settings || undefined,
          state: emp.state || 'Maharashtra',
          month: run.month,
          year: run.year,
        });

        const noteParts: string[] = [];
        if (isPendingApproval) {
          noteParts.push('PENDING_ASSIGNMENT_APPROVAL: Salary assignment awaiting Admin approval.');
        }
        if (agg.paidLeaveDays > 0 || agg.unpaidLeaveDays > 0) {
          noteParts.push(`Leaves: ${agg.paidLeaveDays} paid / ${agg.unpaidLeaveDays} LOP`);
        }
        if (agg.holidays > 0) {
          noteParts.push(`Holidays: ${agg.holidays}`);
        }

        const runEmpId = createPayrollId();
        const linesJson: PayrollRunLine[] = calcResult.lines.map((l) => ({
          id: createPayrollId(),
          run_employee_id: runEmpId,
          component_id: l.componentId || null,
          component_code: l.componentCode,
          component_name: l.componentName,
          type: l.type,
          amount: l.amount,
          calculation_trace: l.trace,
          sort_order: l.sortOrder,
          created_at: nowIso,
        }));

        batchRows.push({
          id: runEmpId,
          run_id: runId,
          employee_id: emp.id,
          days_in_month: daysInMonth,
          paid_days: calcResult.paidDays,
          lop_days: calcResult.lopDays,
          present_days: agg.presentDays,
          leave_days: Number((agg.paidLeaveDays + agg.unpaidLeaveDays).toFixed(2)),
          holidays: agg.holidays,
          weekly_offs: agg.weeklyOffs,
          overtime_hours: agg.overtimeHours,
          gross: calcResult.gross,
          total_deductions: calcResult.totalDeductions,
          total_contributions: calcResult.totalContributions,
          net_pay: calcResult.netPay,
          status: 'ok',
          notes: noteParts.length > 0 ? noteParts.join(' | ') : null,
          lines: linesJson,
        });

        batchGross += calcResult.gross;
        batchDeductions += calcResult.totalDeductions;
        batchContributions += calcResult.totalContributions;
        batchNet += calcResult.netPay;
      }

      if (batchRows.length > 0) {
        const { error: empInsertErr } = await supabase
          .from('payroll_run_employees')
          .insert(batchRows);

        if (empInsertErr) {
          console.error('Failed to insert run employees batch:', empInsertErr);
          throw new Error(empInsertErr.message || 'Failed to save calculated payroll records');
        }

        totalGrossSum += batchGross;
        totalDeductionsSum += batchDeductions;
        totalContributionsSum += batchContributions;
        totalNetSum += batchNet;
        employeeCount += batchRows.length;
      }
    }

    onProgress?.(95, 'Finalizing payroll run summary totals...');

    const { error: updErr } = await supabase
      .from('payroll_runs')
      .update({
        status: 'calculated',
        total_gross: Number(totalGrossSum.toFixed(2)),
        total_deductions: Number(totalDeductionsSum.toFixed(2)),
        total_contributions: Number(totalContributionsSum.toFixed(2)),
        total_net: Number(totalNetSum.toFixed(2)),
        employee_count: employeeCount,
        metadata: {
          ...(run.metadata || {}),
          calculated_at: new Date().toISOString(),
          unapproved_assignment_count: unapprovedAssignmentCount,
          skipped_no_assignment_count: skippedNoAssignment,
          holiday_count: holidays.length,
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', runId);

    if (updErr) throw new Error(updErr.message || 'Failed to update payroll run totals');

    await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'payroll_run',
        entity_id: runId,
        action: 'CALCULATE_RUN',
        new_value: {
          employee_count: employeeCount,
          total_gross: totalGrossSum,
          total_net: totalNetSum,
          unapproved_assignment_count: unapprovedAssignmentCount,
        },
        user_id: run.processed_by || null,
      },
    ]);

    onProgress?.(100, 'Payroll calculation complete!');

    const detailed = await this.getRunById(organizationId, runId);
    return detailed!;
  }

  /**
   * Manually adjust paid days / LOP days / overtime hours for one employee in a draft/calculated run
   * and recalculate their salary lines + run totals immediately.
   */
  static async updateRunEmployeeOverrides(
    organizationId: string,
    runId: string,
    runEmployeeId: string,
    overrides: {
      paid_days: number;
      lop_days: number;
      present_days: number;
      overtime_hours: number;
      notes?: string | null;
    }
  ): Promise<PayrollRunEmployee> {
    const detailed = await this.getRunById(organizationId, runId);
    if (!detailed) throw new Error('Payroll run not found');
    if (detailed.run.status === 'locked' || detailed.run.status === 'paid') {
      throw new Error('Cannot edit employee days on a locked or paid run');
    }

    const runEmp = detailed.employees.find((e) => e.id === runEmployeeId);
    if (!runEmp) throw new Error('Employee row not found in run');

    const { run } = detailed;
    const { monthStart, monthEnd } = getMonthBounds(run.month, run.year);

    const [settings, components, structures, statutory, assignments, adjustments, loans] =
      await Promise.all([
        PayrollSettingsService.getSettings(organizationId),
        SalaryComponentService.getComponents(organizationId),
        SalaryStructureService.getStructures(organizationId),
        StatutoryConfigService.getConfigs(organizationId),
        SalaryAssignmentService.getAssignments(organizationId, runEmp.employee_id),
        PayrollAdjustmentService.getAdjustments(organizationId, run.month, run.year, runEmp.employee_id),
        LoanService.getLoans(organizationId, runEmp.employee_id),
      ]);

    const empAssignment = findAssignmentForPeriod(assignments, runEmp.employee_id, monthStart, monthEnd);
    if (!empAssignment) throw new Error('Active salary assignment not found for employee');
    const struct = structures.find((s) => s.id === empAssignment.structure_id);
    if (!struct) throw new Error('Assigned salary structure not found');

    const empAdjustments = adjustments
      .filter((a) => a.status === 'pending')
      .map((a) => ({ label: a.label, type: a.type, amount: Number(a.amount), reason: a.reason }));

    const empLoans = loans
      .filter(
        (l) =>
          l.status === 'active' &&
          l.outstanding > 0 &&
          (l.start_year < run.year || (l.start_year === run.year && l.start_month <= run.month))
      )
      .map((l) => ({ loanId: l.id, emi: Number(l.emi), outstanding: Number(l.outstanding) }));

    const inputMode =
      (!empAssignment.ctc_annual || empAssignment.ctc_annual === 0) &&
      Boolean(empAssignment.gross_monthly && empAssignment.gross_monthly > 0)
        ? 'gross'
        : 'ctc';

    const calcResult = calculateSalary({
      structure: struct,
      componentsCatalog: components,
      employeeOverrides: empAssignment.overrides,
      inputMode,
      ctcAnnual: empAssignment.ctc_annual,
      grossMonthly: empAssignment.gross_monthly || undefined,
      attendanceSummary: {
        daysInMonth: runEmp.days_in_month,
        paidDays: overrides.paid_days,
        lopDays: overrides.lop_days,
        presentDays: overrides.present_days,
        leaveDays: runEmp.leave_days,
        holidays: runEmp.holidays,
        weeklyOffs: runEmp.weekly_offs,
        overtimeHours: overrides.overtime_hours,
        joinDate: runEmp.employee?.date_of_joining,
        exitDate: runEmp.employee?.date_of_exit,
      },
      adjustments: empAdjustments,
      loans: empLoans,
      statutoryConfig: {
        PF: statutory.PF || undefined,
        ESI: statutory.ESI || undefined,
        PT: statutory.PT || undefined,
      },
      settings: settings || undefined,
      state: runEmp.employee?.state || 'Maharashtra',
      month: run.month,
      year: run.year,
    });

    const nowIso = new Date().toISOString();
    const linesJson: PayrollRunLine[] = calcResult.lines.map((l) => ({
      id: createPayrollId(),
      run_employee_id: runEmployeeId,
      component_id: l.componentId || null,
      component_code: l.componentCode,
      component_name: l.componentName,
      type: l.type,
      amount: l.amount,
      calculation_trace: l.trace,
      sort_order: l.sortOrder,
      created_at: nowIso,
    }));

    const { error: updEmpErr } = await supabase
      .from('payroll_run_employees')
      .update({
        paid_days: calcResult.paidDays,
        lop_days: calcResult.lopDays,
        present_days: overrides.present_days,
        overtime_hours: overrides.overtime_hours,
        gross: calcResult.gross,
        total_deductions: calcResult.totalDeductions,
        total_contributions: calcResult.totalContributions,
        net_pay: calcResult.netPay,
        lines: linesJson,
        notes: overrides.notes !== undefined ? overrides.notes : runEmp.notes,
        updated_at: nowIso,
      })
      .eq('id', runEmployeeId)
      .eq('run_id', runId);

    if (updEmpErr) throw new Error(updEmpErr.message || 'Failed to update employee payroll row');

    // Recalculate run totals
    const refreshedAfter = await this.getRunById(organizationId, runId);
    if (refreshedAfter) {
      const totalGross = refreshedAfter.employees.reduce((s, e) => s + e.gross, 0);
      const totalDed = refreshedAfter.employees.reduce((s, e) => s + e.total_deductions, 0);
      const totalContrib = refreshedAfter.employees.reduce((s, e) => s + e.total_contributions, 0);
      const totalNet = refreshedAfter.employees.reduce((s, e) => s + e.net_pay, 0);

      await supabase
        .from('payroll_runs')
        .update({
          total_gross: Number(totalGross.toFixed(2)),
          total_deductions: Number(totalDed.toFixed(2)),
          total_contributions: Number(totalContrib.toFixed(2)),
          total_net: Number(totalNet.toFixed(2)),
          updated_at: new Date().toISOString(),
        })
        .eq('id', runId);

      const updatedEmp = refreshedAfter.employees.find((e) => e.id === runEmployeeId);
      if (updatedEmp) return updatedEmp;
    }

    return runEmp;
  }

  /**
   * Transition payroll run status through approval and lock workflow:
   * Draft -> Calculated -> Under Review -> Approved (Admin) -> Locked -> Paid.
   * When locking/marking paid, idempotently records loan repayments and marks adjustments applied.
   */
  static async updateRunStatus(
    organizationId: string,
    runId: string,
    newStatus: PayrollRunStatus,
    userId?: string | null,
    reason?: string
  ): Promise<PayrollRun> {
    const detailed = await this.getRunById(organizationId, runId);
    if (!detailed) throw new Error('Payroll run not found');

    // Before approving/locking, ensure no included employee has an unapproved salary assignment
    if (newStatus === 'approved' || newStatus === 'locked' || newStatus === 'paid') {
      const unapprovedRows = detailed.employees.filter(
        (e) => e.status !== 'on_hold' && (e.notes || '').includes('PENDING_ASSIGNMENT_APPROVAL')
      );
      if (unapprovedRows.length > 0) {
        const names = unapprovedRows.map((e) => e.employee?.name || e.employee_id).join(', ');
        throw new Error(
          `Cannot ${newStatus} payroll while salary assignments are awaiting Admin approval: ${names}. Approve their salary assignments in the Salary Assignments tab and recalculate first.`
        );
      }
    }

    const updatePayload: Record<string, unknown> = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };

    if (newStatus === 'approved') {
      updatePayload.approved_by = userId || null;
    } else if (newStatus === 'locked') {
      updatePayload.locked_at = detailed.run.locked_at || new Date().toISOString();
      if (!detailed.run.approved_by && userId) updatePayload.approved_by = userId;
    } else if (newStatus === 'paid') {
      updatePayload.paid_at = new Date().toISOString();
      if (!detailed.run.locked_at) updatePayload.locked_at = new Date().toISOString();
    }

    const { data, error } = await supabase
      .from('payroll_runs')
      .update(updatePayload)
      .eq('id', runId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();

    if (error) throw new Error(error.message || 'Failed to update run status');

    // Side-effects on Lock / Paid (strictly idempotent)
    if (newStatus === 'locked' || newStatus === 'paid') {
      await this.applyPostLockSideEffects(organizationId, detailed.run, detailed.employees);
    }

    await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'payroll_run',
        entity_id: runId,
        action: `STATUS_CHANGE_TO_${newStatus.toUpperCase()}`,
        old_value: { status: detailed.run.status },
        new_value: { status: newStatus, reason: reason || null },
        user_id: userId || null,
      },
    ]);

    return data as PayrollRun;
  }

  /**
   * Idempotently applies loan EMI repayments & marks monthly adjustments 'applied' upon locking/paying.
   */
  private static async applyPostLockSideEffects(
    organizationId: string,
    run: PayrollRun,
    employees: PayrollRunEmployee[]
  ): Promise<void> {
    const activeEmployees = employees.filter((e) => e.status === 'ok');
    const activeEmpIds = activeEmployees.map((e) => e.employee_id);

    // 1. Mark pending adjustments for processed employees in this month/year as 'applied'
    if (activeEmpIds.length > 0) {
      await supabase
        .from('payroll_adjustments')
        .update({ status: 'applied', updated_at: new Date().toISOString() })
        .eq('organization_id', organizationId)
        .eq('month', run.month)
        .eq('year', run.year)
        .eq('status', 'pending')
        .in('employee_id', activeEmpIds);
    }

    // 2. Apply Loan/Advance EMI repayments idempotently inside employee_loans.repayments
    const pendingRecoveries = new Map<
      string,
      Array<{ runEmployeeId: string; amount: number }>
    >();

    for (const runEmp of activeEmployees) {
      const emiLines = (runEmp.lines || []).filter(
        (l) => l.component_code.startsWith('ADV_EMI_') && l.amount > 0
      );

      for (const line of emiLines) {
        const loanId = (line.calculation_trace?.inputs?.loanId as string) || '';
        if (!loanId) continue;
        const list = pendingRecoveries.get(loanId) || [];
        list.push({ runEmployeeId: runEmp.id, amount: Number(line.amount || 0) });
        pendingRecoveries.set(loanId, list);
      }
    }

    const loanIds = Array.from(pendingRecoveries.keys());
    if (loanIds.length > 0) {
      const { data: loanRows, error: loanFetchErr } = await supabase
        .from('employee_loans')
        .select('id, outstanding, status, repayments')
        .eq('organization_id', organizationId)
        .in('id', loanIds);

      if (loanFetchErr) {
        console.error('Error fetching loans for EMI recovery:', loanFetchErr);
      } else {
        const nowIso = new Date().toISOString();
        const repaymentDate = nowIso.split('T')[0];
        const monthLabel = new Date(run.year, run.month - 1, 1).toLocaleString('default', {
          month: 'short',
          year: 'numeric',
        });

        for (const loanRow of (loanRows || []) as Array<{
          id: string;
          outstanding: number;
          status: string;
          repayments?: unknown;
        }>) {
          const existingRepayments: EmployeeLoanRepayment[] = Array.isArray(loanRow.repayments)
            ? (loanRow.repayments as EmployeeLoanRepayment[])
            : [];

          let nextOutstanding = Number(loanRow.outstanding || 0);
          const nextRepayments = [...existingRepayments];
          let changed = false;

          for (const rec of pendingRecoveries.get(loanRow.id) || []) {
            const alreadyLogged = nextRepayments.some(
              (r) => r.run_employee_id === rec.runEmployeeId
            );
            if (alreadyLogged) continue;

            nextRepayments.push({
              id: createPayrollId(),
              loan_id: loanRow.id,
              run_employee_id: rec.runEmployeeId,
              amount: rec.amount,
              repayment_date: repaymentDate,
              notes: `Recovered in ${monthLabel} payroll run`,
              created_at: nowIso,
            });
            nextOutstanding = Math.max(0, nextOutstanding - rec.amount);
            changed = true;
          }

          if (changed) {
            const roundedOutstanding = Number(nextOutstanding.toFixed(2));
            await supabase
              .from('employee_loans')
              .update({
                repayments: nextRepayments,
                outstanding: roundedOutstanding,
                status: roundedOutstanding <= 0.01 ? 'closed' : 'active',
                updated_at: nowIso,
              })
              .eq('id', loanRow.id)
              .eq('organization_id', organizationId);
          }
        }
      }
    }
  }

  /**
   * Reopen a locked payroll run (Admin action with mandatory audit justification).
   * Reverses loan repayments created by that run and restores adjustments back to pending.
   */
  static async reopenRun(
    organizationId: string,
    runId: string,
    adminUserId: string,
    reopenReason: string
  ): Promise<PayrollRun> {
    if (!reopenReason || reopenReason.trim().length < 5) {
      throw new Error('A detailed audit reason (minimum 5 characters) is required to reopen a locked run.');
    }

    const detailed = await this.getRunById(organizationId, runId);
    if (!detailed) throw new Error('Payroll run not found');

    const { data, error } = await supabase
      .from('payroll_runs')
      .update({
        status: 'under_review',
        locked_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', runId)
      .eq('organization_id', organizationId)
      .select('*')
      .single();

    if (error) throw new Error(error.message || 'Failed to reopen payroll run');

    // Reverse loan repayments linked to this run's run_employee_id rows
    const runEmpIds = detailed.employees.map((e) => e.id);
    if (runEmpIds.length > 0) {
      const runEmpIdSet = new Set(runEmpIds);
      const { data: orgLoans } = await supabase
        .from('employee_loans')
        .select('id, outstanding, repayments')
        .eq('organization_id', organizationId);

      const nowIso = new Date().toISOString();
      for (const loanRow of (orgLoans || []) as Array<{
        id: string;
        outstanding: number;
        repayments?: unknown;
      }>) {
        const currentReps: EmployeeLoanRepayment[] = Array.isArray(loanRow.repayments)
          ? (loanRow.repayments as EmployeeLoanRepayment[])
          : [];

        const matched = currentReps.filter(
          (r) => r.run_employee_id && runEmpIdSet.has(r.run_employee_id)
        );
        if (matched.length === 0) continue;

        const reversedTotal = matched.reduce((sum, r) => sum + Number(r.amount || 0), 0);
        const remainingReps = currentReps.filter(
          (r) => !r.run_employee_id || !runEmpIdSet.has(r.run_employee_id)
        );
        const restoredOutstanding = Number(
          (Number(loanRow.outstanding || 0) + reversedTotal).toFixed(2)
        );

        await supabase
          .from('employee_loans')
          .update({
            repayments: remainingReps,
            outstanding: restoredOutstanding,
            status: 'active',
            updated_at: nowIso,
          })
          .eq('id', loanRow.id)
          .eq('organization_id', organizationId);
      }

      // Restore applied adjustments for the period back to pending so recalculation picks them up
      const empIds = detailed.employees.map((e) => e.employee_id);
      if (empIds.length > 0) {
        await supabase
          .from('payroll_adjustments')
          .update({ status: 'pending', updated_at: new Date().toISOString() })
          .eq('organization_id', organizationId)
          .eq('month', detailed.run.month)
          .eq('year', detailed.run.year)
          .eq('status', 'applied')
          .in('employee_id', empIds);
      }
    }

    await supabase.from('payroll_audit_log').insert([
      {
        organization_id: organizationId,
        entity: 'payroll_run',
        entity_id: runId,
        action: 'REOPEN_RUN',
        old_value: { status: detailed.run.status },
        new_value: { status: 'under_review', reason: reopenReason.trim() },
        user_id: adminUserId,
      },
    ]);

    return data as PayrollRun;
  }

  /**
   * Put an employee on hold or mark OK within an unlocked run.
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

    if (error) throw new Error(error.message || 'Failed to update employee hold status');
  }

  /**
   * Fetch all run rows for a specific employee (used by Admin/HR EmployeeProfile tab).
   */
  static async getEmployeePayrollRuns(
    organizationId: string,
    employeeId: string
  ): Promise<Array<PayrollRunEmployee & { run: PayrollRun }>> {
    if (!organizationId || !employeeId) return [];

    const { data, error } = await supabase
      .from('payroll_run_employees')
      .select('*, run:payroll_runs!inner(*)')
      .eq('employee_id', employeeId)
      .eq('run.organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching employee payroll runs:', error);
      throw new Error(error.message || 'Failed to load employee payroll history');
    }

    const rows = ((data || []) as Array<PayrollRunEmployee & { run: PayrollRun }>).map((row) => ({
      ...row,
      lines: normalizeRunLines(row.lines, row.id),
    }));
    rows.sort((a, b) => {
      if (b.run.year !== a.run.year) return b.run.year - a.run.year;
      return b.run.month - a.run.month;
    });
    return rows;
  }

  /**
   * Preview attendance, leaves, holidays & weekly offs across employees with an assigned
   * salary structure for the selected month/year (Step 1 of Monthly Run).
   */
  static async getMonthlyAttendancePreview(
    organizationId: string,
    month: number,
    year: number
  ): Promise<MonthlyAttendancePreviewRow[]> {
    if (!organizationId) return [];
    const { monthStart, monthEnd } = getMonthBounds(month, year);

    const [settings, employees, assignments, holidays, leaveTypesRes, plansRes] =
      await Promise.all([
        PayrollSettingsService.getSettings(organizationId),
        fetchHrmsRosterEmployees(organizationId),
        SalaryAssignmentService.getAssignments(organizationId),
        fetchMonthHolidays(organizationId, month, year),
        supabase.from('leave_types').select('id, name, is_paid, is_short_leave').eq('organization_id', organizationId),
        supabase.from('working_day_plans').select('id, working_days').eq('organization_id', organizationId),
      ]);

    const assignedEntries: Array<{
      employee: PayrollUserBasic;
      empAssignment: EmployeeSalaryAssignment;
    }> = [];

    for (const emp of employees) {
      const empAssignment = findAssignmentForPeriod(assignments, emp.id, monthStart, monthEnd);
      if (!empAssignment || empAssignment.approval_status === 'rejected') {
        continue;
      }
      assignedEntries.push({ employee: emp, empAssignment });
    }

    const empIds = assignedEntries.map((entry) => entry.employee.id);
    if (empIds.length === 0) return [];

    const [attendance, leaveRes, pendingLeaveRes] = await Promise.all([
      monthAttendance(empIds, monthStart, monthEnd),
      supabase
        .from('leave_requests')
        .select('user_id, start_date, end_date, total_days, leave_type_id, is_short_leave, sl_date, status')
        .in('user_id', empIds)
        .eq('status', 'approved')
        .or(
          `and(start_date.lte.${monthEnd},end_date.gte.${monthStart}),and(is_short_leave.eq.true,sl_date.gte.${monthStart},sl_date.lte.${monthEnd})`
        ),
      supabase
        .from('leave_requests')
        .select('user_id')
        .in('user_id', empIds)
        .eq('status', 'pending')
        .lte('start_date', monthEnd)
        .gte('end_date', monthStart),
    ]);

    const attByEmp = new Map<string, AttendanceRowInput[]>();
    for (const row of attendance) {
      if (!row.user_id) continue;
      const list = attByEmp.get(row.user_id) || [];
      list.push(row);
      attByEmp.set(row.user_id, list);
    }

    const leavesByEmp = new Map<string, LeaveRequestInput[]>();
    for (const lr of (leaveRes.data || []) as LeaveRequestInput[]) {
      if (!lr.user_id) continue;
      const list = leavesByEmp.get(lr.user_id) || [];
      list.push(lr);
      leavesByEmp.set(lr.user_id, list);
    }

    const pendingCountMap = new Map<string, number>();
    for (const row of (pendingLeaveRes.data || []) as Array<{ user_id: string }>) {
      if (!row.user_id) continue;
      pendingCountMap.set(row.user_id, (pendingCountMap.get(row.user_id) || 0) + 1);
    }

    const leaveTypesMap = new Map<string, LeaveTypeInput>();
    for (const lt of (leaveTypesRes.data || []) as LeaveTypeInput[]) {
      leaveTypesMap.set(lt.id, lt);
    }

    const plansMap = new Map<string, WorkingDayPlanInput>();
    for (const p of (plansRes.data || []) as WorkingDayPlanInput[]) {
      if (p.id) plansMap.set(p.id, p);
    }

    return assignedEntries.map(({ employee: emp, empAssignment }) => ({
      employee: emp,
      assignment: {
        id: empAssignment.id,
        structureName: empAssignment.structure?.name || 'Assigned Structure',
        approvalStatus: empAssignment.approval_status || 'approved',
        ctcAnnual: Number(empAssignment.ctc_annual || 0),
      },
      aggregate: computeEmployeeMonthlyAttendance({
        month,
        year,
        employee: {
          id: emp.id,
          date_of_joining: emp.date_of_joining,
          date_of_exit: emp.date_of_exit,
          working_day_plan_id: emp.working_day_plan_id,
        },
        attendanceRecords: attByEmp.get(emp.id) || [],
        approvedLeaves: leavesByEmp.get(emp.id) || [],
        leaveTypesMap,
        holidays,
        workingDayPlan: emp.working_day_plan_id ? plansMap.get(emp.working_day_plan_id) || null : null,
        settings: {
          include_weekly_off_as_paid: settings?.include_weekly_off_as_paid ?? true,
          lop_from_attendance: settings?.lop_from_attendance ?? true,
        },
      }),
      pendingLeavesCount: pendingCountMap.get(emp.id) || 0,
    }));
  }

  /**
   * Fetch recent payroll audit logs for the organization.
   */
  static async getAuditLogs(organizationId: string, limit = 50): Promise<PayrollAuditLog[]> {
    if (!organizationId) return [];
    const { data, error } = await supabase
      .from('payroll_audit_log')
      .select('*')
      .eq('organization_id', organizationId)
      .order('at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching payroll audit logs:', error);
      return [];
    }
    return (data || []) as PayrollAuditLog[];
  }
}
