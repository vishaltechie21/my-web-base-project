import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Swal from 'sweetalert2';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import PayrollAccessGate from '../components/PayrollAccessGate';
import PayrollPeriodPicker from '../components/PayrollPeriodPicker';
import AdvancesAndAdjustmentsTab from '../components/AdvancesAndAdjustmentsTab';
import MonthlyProcessingTab from '../components/MonthlyProcessingTab';
import { PayrollExportService } from '../api/payrollExportService';
import { usePayrollAccess } from '../hooks/usePayrollAccess';
import { buildPayrollPath, MONTH_NAMES, MONTH_SHORT, usePayrollPeriod } from '../hooks/usePayrollPeriod';
import {
  useMonthlyAttendancePreview,
  usePayrollPreChecks,
  usePayrollRunDetail,
  usePayrollRuns,
  useReopenPayrollRun,
  useUpdateRunStatus,
} from '../hooks/usePayrollQueries';
import type { PayrollRunStatus } from '../types';

type MonthlyRunStep = 'attendance' | 'inputs' | 'calculate' | 'approve' | 'pay' | 'close';

const STEPS: Array<{
  key: MonthlyRunStep;
  num: number;
  label: string;
  subtitle: string;
  icon: string;
}> = [
  { key: 'attendance', num: 1, label: 'Attendance', subtitle: 'Leaves & holidays', icon: 'fas fa-calendar-check' },
  { key: 'inputs', num: 2, label: 'Inputs', subtitle: 'Advances & bonus', icon: 'fas fa-hand-holding-usd' },
  { key: 'calculate', num: 3, label: 'Calculate', subtitle: 'Salary & LOP', icon: 'fas fa-calculator' },
  { key: 'approve', num: 4, label: 'Approve', subtitle: 'Admin sign-off', icon: 'fas fa-user-shield' },
  { key: 'pay', num: 5, label: 'Pay', subtitle: 'NEFT bank advice', icon: 'fas fa-university' },
  { key: 'close', num: 6, label: 'Close', subtitle: 'Lock & EMIs', icon: 'fas fa-lock' },
];

function inferDefaultStep(status?: PayrollRunStatus): MonthlyRunStep {
  switch (status) {
    case 'calculated':
      return 'calculate';
    case 'under_review':
      return 'approve';
    case 'approved':
      return 'pay';
    case 'locked':
    case 'paid':
      return 'close';
    case 'draft':
    default:
      return 'attendance';
  }
}

function isStepCompleted(step: MonthlyRunStep, status?: PayrollRunStatus): boolean {
  if (!status) return false;
  if (step === 'attendance' || step === 'inputs') {
    return status !== 'draft';
  }
  if (step === 'calculate') {
    return ['calculated', 'under_review', 'approved', 'locked', 'paid'].includes(status);
  }
  if (step === 'approve') {
    return ['approved', 'locked', 'paid'].includes(status);
  }
  if (step === 'pay') {
    return status === 'paid';
  }
  if (step === 'close') {
    return status === 'locked' || status === 'paid';
  }
  return false;
}

export default function PayrollMonthlyRunPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { month, year, setMonthYear } = usePayrollPeriod();
  const {
    profile,
    organization,
    effectiveOrgId,
    loading,
    isAdminApprover,
    hasPayrollAccess,
    canConfigurePayroll,
    canProcessPayroll,
  } = usePayrollAccess();

  const { data: allRuns = [] } = usePayrollRuns(effectiveOrgId);
  const currentRunSummary = useMemo(
    () => allRuns.find((r) => r.month === month && r.year === year) || null,
    [allRuns, month, year]
  );

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const prevRunSummary = useMemo(
    () => allRuns.find((r) => r.month === prevMonth && r.year === prevYear) || null,
    [allRuns, prevMonth, prevYear]
  );

  const { data: runDetail } = usePayrollRunDetail(effectiveOrgId, currentRunSummary?.id || null);
  const { data: prevRunDetail } = usePayrollRunDetail(effectiveOrgId, prevRunSummary?.id || null);
  const { data: precheck } = usePayrollPreChecks(effectiveOrgId, month, year);

  const rawStepParam = searchParams.get('step') as MonthlyRunStep | null;
  const validSteps = STEPS.map((s) => s.key);
  const activeStep: MonthlyRunStep =
    rawStepParam && validSteps.includes(rawStepParam)
      ? rawStepParam
      : inferDefaultStep(currentRunSummary?.status);

  const { data: attendancePreview = [], isLoading: loadingAttendancePreview } =
    useMonthlyAttendancePreview(
      activeStep === 'attendance' ? effectiveOrgId : null,
      month,
      year
    );

  const statusMutation = useUpdateRunStatus();
  const reopenMutation = useReopenPayrollRun();
  const [attendanceSearch, setAttendanceSearch] = useState('');

  const run = runDetail?.run || currentRunSummary;
  const runEmployees = useMemo(() => runDetail?.employees || [], [runDetail?.employees]);
  const isLockedOrPaid = run?.status === 'locked' || run?.status === 'paid';

  const setStep = (nextStep: MonthlyRunStep) => {
    const next = new URLSearchParams(searchParams);
    next.set('step', nextStep);
    next.set('month', String(month));
    next.set('year', String(year));
    setSearchParams(next, { replace: true });
  };

  const filteredAttendanceRows = useMemo(() => {
    const q = attendanceSearch.trim().toLowerCase();
    if (!q) return attendancePreview;
    return attendancePreview.filter(
      (item) =>
        item.employee.name.toLowerCase().includes(q) ||
        (item.employee.employee_id || '').toLowerCase().includes(q) ||
        (item.employee.department || '').toLowerCase().includes(q) ||
        item.assignment.structureName.toLowerCase().includes(q)
    );
  }, [attendancePreview, attendanceSearch]);

  const attendanceTotals = useMemo(() => {
    if (attendancePreview.length === 0) {
      return { avgPaid: 0, totalLop: 0, totalOt: 0 };
    }
    const sumPaid = attendancePreview.reduce((s, r) => s + r.aggregate.paidDays, 0);
    const totalLop = attendancePreview.reduce((s, r) => s + r.aggregate.lopDays, 0);
    const totalOt = attendancePreview.reduce((s, r) => s + (r.aggregate.overtimeHours ?? 0), 0);
    return {
      avgPaid: Number((sumPaid / attendancePreview.length).toFixed(1)),
      totalLop: Number(totalLop.toFixed(1)),
      totalOt: Number(totalOt.toFixed(1)),
    };
  }, [attendancePreview]);

  const unapprovedInRun = useMemo(
    () =>
      runEmployees.filter(
        (e) => e.status !== 'on_hold' && (e.notes || '').includes('PENDING_ASSIGNMENT_APPROVAL')
      ),
    [runEmployees]
  );

  const varianceRows = useMemo(() => {
    const prevMap = new Map((prevRunDetail?.employees || []).map((e) => [e.employee_id, e]));
    return runEmployees.map((cur) => {
      const prev = prevMap.get(cur.employee_id);
      const prevNet = prev ? prev.net_pay : 0;
      const diff = cur.net_pay - prevNet;
      return { cur, prevNet, diff };
    });
  }, [runEmployees, prevRunDetail?.employees]);

  const payableStats = useMemo(() => {
    const readyList = runEmployees.filter((e) => e.status !== 'on_hold' && e.net_pay > 0);
    const missingBank = readyList.filter(
      (e) => !e.employee?.bank_account_number || !e.employee?.bank_ifsc
    );
    const onHoldCount = runEmployees.filter((e) => e.status === 'on_hold').length;
    const totalTransfer = readyList.reduce((s, e) => s + e.net_pay, 0);
    return {
      readyList,
      missingBank,
      bankReadyCount: readyList.length - missingBank.length,
      onHoldCount,
      totalTransfer,
    };
  }, [runEmployees]);

  const handleTransition = async (nextStatus: PayrollRunStatus, nextStepOnSuccess?: MonthlyRunStep) => {
    if (!run || !effectiveOrgId) return;

    if (nextStatus === 'paid') {
      const conf = await Swal.fire({
        title: `Confirm ${MONTH_NAMES[month - 1]} ${year} Salary Payment?`,
        text: `Marks run Paid (${payableStats.readyList.length} payouts totaling ₹${Math.round(payableStats.totalTransfer).toLocaleString('en-IN')}) and posts advance EMI recoveries.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: 'var(--color-primary)',
        confirmButtonText: 'Mark Paid',
      });
      if (!conf.isConfirmed) return;
    } else if (nextStatus === 'locked') {
      const conf = await Swal.fire({
        title: 'Lock Payroll Period & Apply EMIs?',
        text: 'Prevents further calculation edits, deducts scheduled advance EMIs, and finalizes one-time adjustments.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: 'var(--color-primary)',
        confirmButtonText: 'Lock Period',
      });
      if (!conf.isConfirmed) return;
    }

    try {
      await statusMutation.mutateAsync({
        organizationId: effectiveOrgId,
        runId: run.id,
        newStatus: nextStatus,
        userId: profile?.id || undefined,
      });
      await Swal.fire({
        icon: 'success',
        title: `Run Marked ${nextStatus.replace(/_/g, ' ').toUpperCase()}`,
        timer: 1500,
        showConfirmButton: false,
      });
      if (nextStepOnSuccess) setStep(nextStepOnSuccess);
    } catch (err: unknown) {
      await Swal.fire('Action Blocked', err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleReopen = async () => {
    if (!run || !effectiveOrgId || !profile?.id || !isAdminApprover) return;
    const { value: reason, isDismissed } = await Swal.fire({
      title: 'Reopen Payroll Run (Admin)',
      input: 'textarea',
      inputLabel: 'Mandatory Audit Reason (reverses loan EMI postings & unlocks adjustments)',
      inputPlaceholder: 'Explain why this period needs recalculation...',
      showCancelButton: true,
      confirmButtonColor: '#D97706',
      confirmButtonText: 'Reopen Run',
      inputValidator: (v) => {
        if (!v || v.trim().length < 5) return 'Please provide at least 5 characters';
        return null;
      },
    });
    if (isDismissed || !reason) return;

    try {
      await reopenMutation.mutateAsync({
        organizationId: effectiveOrgId,
        runId: run.id,
        adminUserId: profile.id,
        reopenReason: reason,
      });
      await Swal.fire({
        icon: 'success',
        title: 'Payroll Run Reopened',
        text: 'Moved back to Under Review. You can now edit inputs or recalculate.',
        timer: 1800,
        showConfirmButton: false,
      });
      setStep('calculate');
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Reopen failed', 'error');
    }
  };

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Monthly Payroll Run..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title={`Monthly Payroll Run — ${MONTH_NAMES[month - 1]} ${year}`}
          subtitle={`${organization?.name || 'Organization'} — Guided 6-step cycle: Attendance, Inputs, Calculate, Approve, Pay & Close`}
          icon={<i className="fas fa-play-circle text-primary" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PayrollPeriodPicker month={month} year={year} onChange={setMonthYear} />
              {run && (
                <span className="px-3 py-1.5 rounded-xl bg-white border border-primary-100 text-xs font-bold uppercase text-primary shadow-2xs">
                  {run.status.replace(/_/g, ' ')}
                </span>
              )}
            </div>
          }
        />

        {/* 6-Step Horizontal Interactive Stepper */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-2.5 shadow-2xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {STEPS.map((st) => {
              const isActive = activeStep === st.key;
              const isDone = isStepCompleted(st.key, run?.status);
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStep(st.key)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                    isActive
                      ? 'bg-primary text-white border-primary shadow-xs'
                      : isDone
                      ? 'bg-primary-50 text-primary-700 border-primary-100 hover:bg-primary-100'
                      : 'bg-neutral-50/70 text-neutral-600 border-neutral-200/80 hover:bg-neutral-100/80'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                      isActive
                        ? 'bg-white text-primary'
                        : isDone
                        ? 'bg-primary text-white'
                        : 'bg-white border border-neutral-200 text-neutral-500'
                    }`}
                  >
                    {isDone && !isActive ? <i className="fas fa-check text-[10px]" /> : st.num}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight truncate">{st.label}</div>
                    <div
                      className={`text-[10px] truncate ${
                        isActive ? 'text-white/85' : 'text-neutral-400'
                      }`}
                    >
                      {st.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 1: ATTENDANCE */}
        {activeStep === 'attendance' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatCard
                minimal
                title="Assigned Staff"
                value={attendancePreview.length}
                subtext="Salary structure assigned"
                color="primary"
              />
              <StatCard
                minimal
                title="Public Holidays"
                value={precheck?.holidayCount ?? 0}
                subtext={`${MONTH_SHORT[month - 1]} ${year}`}
                color="info"
              />
              <StatCard
                minimal
                title="Avg Projected Paid Days"
                value={attendanceTotals.avgPaid}
                color="emerald"
              />
              <StatCard
                minimal
                title="Total Projected LOP Days"
                value={attendanceTotals.totalLop}
                subtext={`${attendanceTotals.totalOt}h total OT`}
                color="amber"
              />
            </div>

            {precheck && (precheck.blockers.length > 0 || precheck.warnings.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {precheck.blockers.length > 0 && (
                  <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-rose-800 flex items-center gap-1.5">
                        <i className="fas fa-exclamation-triangle" />
                        Structure / Assignment Blockers ({precheck.blockers.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/hrms/payroll/employee-salary')}
                        className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                      >
                        Open Employee Salary →
                      </button>
                    </div>
                    <ul className="space-y-1 text-rose-700">
                      {precheck.blockers.map((b) => (
                        <li key={b.code}>• {b.message}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {precheck.warnings.length > 0 && (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-900 flex items-center gap-1.5">
                        <i className="fas fa-info-circle" />
                        Attendance &amp; Compliance Checks
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/hrms/leaves/approvals')}
                        className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                      >
                        Review Leaves →
                      </button>
                    </div>
                    <ul className="space-y-1 text-amber-800">
                      {precheck.warnings.map((w) => (
                        <li key={w.code}>• {w.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
                <input
                  type="text"
                  value={attendanceSearch}
                  onChange={(e) => setAttendanceSearch(e.target.value)}
                  placeholder="Search staff by name, ID, structure or department..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/hrms/attendance')}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-xs font-semibold cursor-pointer"
                >
                  <i className="fas fa-external-link-alt mr-1.5 text-[10px]" />
                  Open Attendance Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setStep('inputs')}
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next: Inputs</span>
                  <i className="fas fa-arrow-right text-[10px]" />
                </button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              {loadingAttendancePreview ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  <i className="fas fa-spinner fa-spin mr-2 text-primary" />
                  Aggregating attendance, leaves, holidays &amp; weekly offs...
                </div>
              ) : filteredAttendanceRows.length === 0 ? (
                attendancePreview.length === 0 ? (
                  <div className="p-8 text-center space-y-2.5">
                    <div className="w-10 h-10 rounded-xl bg-primary-50 border border-primary-100 text-primary flex items-center justify-center mx-auto">
                      <i className="fas fa-user-slash text-sm" />
                    </div>
                    <div className="text-xs font-semibold text-neutral-800">
                      No employees have a salary structure assigned for {MONTH_NAMES[month - 1]} {year}.
                    </div>
                    <p className="text-[11px] text-neutral-500 max-w-md mx-auto">
                      Only employees with an assigned salary structure appear in Monthly Payroll Run.
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate('/hrms/payroll/employee-salary')}
                      className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Assign Salary Structure</span>
                      <i className="fas fa-arrow-right text-[10px]" />
                    </button>
                  </div>
                ) : (
                  <div className="p-8 text-center space-y-2 text-xs text-neutral-500">
                    <div>No assigned employees match &ldquo;{attendanceSearch}&rdquo;.</div>
                    <button
                      type="button"
                      onClick={() => setAttendanceSearch('')}
                      className="text-primary font-semibold hover:underline cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                )
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                        <th className="py-2.5 px-3.5">Employee</th>
                        <th className="py-2.5 px-2.5 text-center">Present</th>
                        <th className="py-2.5 px-2.5 text-center">Paid Leave</th>
                        <th className="py-2.5 px-2.5 text-center">Absent / Unpaid</th>
                        <th className="py-2.5 px-2.5 text-center">Holidays / WO</th>
                        <th className="py-2.5 px-2.5 text-center">Projected Paid Days</th>
                        <th className="py-2.5 px-2.5 text-center">LOP Days</th>
                        <th className="py-2.5 px-3 text-center">OT Hrs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs">
                      {filteredAttendanceRows.map(({ employee, assignment, aggregate, pendingLeavesCount }) => (
                        <tr key={employee.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-neutral-900 flex flex-wrap items-center gap-1.5">
                              <span>{employee.name}</span>
                              {assignment.approvalStatus === 'pending' && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  Pending Approval
                                </span>
                              )}
                              {pendingLeavesCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                  {pendingLeavesCount} pending leave
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              {employee.employee_id || employee.id.slice(0, 8)}
                              {employee.department ? ` • ${employee.department}` : ''}
                              {` • ${assignment.structureName}`}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono">
                            {aggregate.presentDays}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono text-emerald-700">
                            {aggregate.paidLeaveDays}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono text-neutral-600">
                            {Number((aggregate.absentDays + aggregate.unpaidLeaveDays).toFixed(2))}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono text-neutral-500">
                            {aggregate.holidays}H / {aggregate.weeklyOffs}WO
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono font-bold text-primary">
                            {aggregate.paidDays} / {aggregate.daysInMonth}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-mono">
                            {aggregate.lopDays > 0 ? (
                              <span className="text-rose-600 font-bold">{aggregate.lopDays}</span>
                            ) : (
                              <span className="text-neutral-400">0</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-neutral-600">
                            {aggregate.overtimeHours ?? 0}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: INPUTS (Advances & Adjustments) */}
        {activeStep === 'inputs' && (
          <div className="space-y-4">
            {isLockedOrPaid && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>
                  <i className="fas fa-lock mr-1.5" />
                  This payroll run is locked/paid. New one-time adjustments for {MONTH_NAMES[month - 1]} require reopening the run in Step 6.
                </span>
                <button
                  type="button"
                  onClick={() => setStep('close')}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                >
                  Go to Close / Reopen
                </button>
              </div>
            )}

            <AdvancesAndAdjustmentsTab
              organizationId={effectiveOrgId!}
              month={month}
              year={year}
              onMonthYearChange={setMonthYear}
              viewerProfile={profile}
              canManagePayroll={canProcessPayroll || canConfigurePayroll}
            />

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep('attendance')}
                className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                ← Back: Attendance
              </button>
              <button
                type="button"
                onClick={() => setStep('calculate')}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer"
              >
                Next: Calculate Payroll →
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: CALCULATE */}
        {activeStep === 'calculate' && (
          <div className="space-y-4">
            <MonthlyProcessingTab
              organizationId={effectiveOrgId!}
              month={month}
              year={year}
              onMonthYearChange={setMonthYear}
              onGoToAssignments={() => navigate('/hrms/payroll/employee-salary')}
              viewerProfile={profile}
              isAdminApprover={isAdminApprover}
              canProcessPayroll={canProcessPayroll}
              embeddedStepMode={true}
              onProceedToApprove={() => setStep('approve')}
            />

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep('inputs')}
                className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                ← Back: Inputs
              </button>
              <button
                type="button"
                onClick={() => setStep('approve')}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer"
              >
                Next: Approve →
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: APPROVE */}
        {activeStep === 'approve' && (
          <div className="space-y-4">
            {!run ? (
              <div className="bg-white rounded-2xl border border-neutral-200/80 p-10 text-center space-y-3 shadow-2xs">
                <i className="fas fa-calculator text-3xl text-primary" />
                <h3 className="text-base font-bold text-neutral-900">
                  Run Not Calculated Yet for {MONTH_NAMES[month - 1]} {year}
                </h3>
                <p className="text-xs text-neutral-500 max-w-md mx-auto">
                  Calculate salaries in Step 3 before reviewing variances and granting Admin Approval.
                </p>
                <button
                  type="button"
                  onClick={() => setStep('calculate')}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold cursor-pointer"
                >
                  Go to Calculate Step →
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <StatCard minimal title="Processed Staff" value={run.employee_count} color="primary" />
                  <StatCard
                    minimal
                    title="Total Earned Gross"
                    value={`₹${Math.round(run.total_gross).toLocaleString('en-IN')}`}
                    color="info"
                  />
                  <StatCard
                    minimal
                    title="Total Deductions"
                    value={`₹${Math.round(run.total_deductions).toLocaleString('en-IN')}`}
                    color="rose"
                  />
                  <StatCard
                    minimal
                    title="Employer Contributions"
                    value={`₹${Math.round(run.total_contributions).toLocaleString('en-IN')}`}
                    color="amber"
                  />
                  <StatCard
                    minimal
                    title="Net Payable Pool"
                    value={`₹${Math.round(run.total_net).toLocaleString('en-IN')}`}
                    color="emerald"
                  />
                </div>

                {unapprovedInRun.length > 0 && (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="text-rose-800 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <i className="fas fa-ban" />
                        Approval Blocked: {unapprovedInRun.length} Employee Salary Structure
                        {unapprovedInRun.length > 1 ? 's' : ''} Pending Admin Approval
                      </div>
                      <div>
                        Affected: {unapprovedInRun.map((e) => e.employee?.name || e.employee_id).join(', ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/hrms/payroll/employee-salary?tab=approve')}
                      className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                    >
                      Approve Salaries First →
                    </button>
                  </div>
                )}

                <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">
                      Admin Verification &amp; Approval Gate
                    </h3>
                    <p className="text-xs text-neutral-500">
                      {run.approved_by
                        ? `Approved by ${run.approved_user?.name || 'Administrator'}`
                        : `Verify headcount, LOP impacts, and MoM variance against ${MONTH_SHORT[prevMonth - 1]} ${prevYear}.`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => PayrollExportService.exportPayrollRegisterExcel(run, runEmployees)}
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
                    >
                      <i className="fas fa-file-excel text-emerald-600 mr-1.5" />
                      Register (.xlsx)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        PayrollExportService.exportVarianceReport(
                          run,
                          prevRunSummary,
                          runEmployees,
                          prevRunDetail?.employees || []
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
                    >
                      <i className="fas fa-balance-scale text-sky-600 mr-1.5" />
                      MoM Variance (.xlsx)
                    </button>

                    {run.status === 'calculated' && canProcessPayroll && (
                      <button
                        type="button"
                        onClick={() => handleTransition('under_review')}
                        disabled={statusMutation.isPending}
                        className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Submit for Review
                      </button>
                    )}

                    {(run.status === 'calculated' || run.status === 'under_review') &&
                      isAdminApprover && (
                        <button
                          type="button"
                          onClick={() => handleTransition('approved', 'pay')}
                          disabled={statusMutation.isPending || unapprovedInRun.length > 0}
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <i className="fas fa-check-shield" />
                          <span>Approve Payroll</span>
                        </button>
                      )}

                    {['approved', 'locked', 'paid'].includes(run.status) && (
                      <button
                        type="button"
                        onClick={() => setStep('pay')}
                        className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer"
                      >
                        Proceed to Pay →
                      </button>
                    )}
                  </div>
                </div>

                {/* Month-over-Month Comparison Table */}
                <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
                  <div className="px-4 py-2.5 bg-primary-50 border-b border-primary-100 flex items-center justify-between text-xs">
                    <span className="font-bold text-neutral-800">
                      Net Pay Review &amp; MoM Variance ({MONTH_SHORT[prevMonth - 1]} vs {MONTH_SHORT[month - 1]})
                    </span>
                    <span className="text-neutral-500">
                      {varianceRows.length} employees in run
                    </span>
                  </div>
                  <div className="overflow-x-auto max-h-[380px]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-bold uppercase text-neutral-600">
                          <th className="py-2 px-3.5">Employee</th>
                          <th className="py-2 px-3 text-center">Paid / LOP</th>
                          <th className="py-2 px-3 text-right">Prev Net</th>
                          <th className="py-2 px-3 text-right">Current Net</th>
                          <th className="py-2 px-3.5 text-right">Variance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 text-xs">
                        {varianceRows.map(({ cur, prevNet, diff }) => (
                          <tr key={cur.id} className="hover:bg-neutral-50/70">
                            <td className="py-2 px-3.5">
                              <div className="font-semibold text-neutral-900">
                                {cur.employee?.name || 'Employee'}
                              </div>
                              <div className="text-[11px] text-neutral-500">
                                {cur.employee?.department || '—'}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-center font-mono">
                              {cur.paid_days}
                              {cur.lop_days > 0 && (
                                <span className="ml-1 text-rose-600 font-bold">({cur.lop_days} LOP)</span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-neutral-500">
                              ₹{prevNet.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-neutral-900">
                              ₹{cur.net_pay.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </td>
                            <td
                              className={`py-2 px-3.5 text-right font-mono font-bold ${
                                diff > 0
                                  ? 'text-emerald-700'
                                  : diff < 0
                                  ? 'text-rose-600'
                                  : 'text-neutral-400'
                              }`}
                            >
                              {diff > 0 ? '+' : ''}
                              {diff !== 0 ? `₹${Math.round(diff).toLocaleString('en-IN')}` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep('calculate')}
                className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                ← Back: Calculate
              </button>
              <button
                type="button"
                onClick={() => setStep('pay')}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer"
              >
                Next: Pay →
              </button>
            </div>
          </div>
        )}

        {/* STEP 5: PAY */}
        {activeStep === 'pay' && (
          <div className="space-y-4">
            {!run ? (
              <div className="bg-white rounded-2xl border border-neutral-200/80 p-10 text-center space-y-3 shadow-2xs">
                <i className="fas fa-university text-3xl text-primary" />
                <h3 className="text-base font-bold text-neutral-900">No Payroll Run to Disburse</h3>
                <button
                  type="button"
                  onClick={() => setStep('calculate')}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold cursor-pointer"
                >
                  Go to Calculate →
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <StatCard
                    minimal
                    title="Total NEFT Transfer"
                    value={`₹${Math.round(payableStats.totalTransfer).toLocaleString('en-IN')}`}
                    color="emerald"
                  />
                  <StatCard
                    minimal
                    title="Bank-Ready Payouts"
                    value={payableStats.bankReadyCount}
                    subtext={`of ${payableStats.readyList.length} payable`}
                    color="primary"
                  />
                  <StatCard
                    minimal
                    title="Missing Bank / IFSC"
                    value={payableStats.missingBank.length}
                    color={payableStats.missingBank.length > 0 ? 'amber' : 'info'}
                  />
                  <StatCard
                    minimal
                    title="Excluded (On Hold)"
                    value={payableStats.onHoldCount}
                    color="rose"
                  />
                </div>

                {run.status !== 'approved' && run.status !== 'locked' && run.status !== 'paid' && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <span>
                      <i className="fas fa-exclamation-circle mr-1.5" />
                      Payroll must pass <strong>Step 4 (Admin Approval)</strong> before confirming disbursement.
                    </span>
                    <button
                      type="button"
                      onClick={() => setStep('approve')}
                      className="px-3 py-1 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      Go to Approve →
                    </button>
                  </div>
                )}

                {payableStats.missingBank.length > 0 && (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900">
                    <div className="font-bold mb-1">
                      <i className="fas fa-university mr-1.5" />
                      Incomplete Bank Details ({payableStats.missingBank.length})
                    </div>
                    <p className="text-[11px] text-amber-800">
                      Update account numbers &amp; IFSC in Employee Profiles before uploading NEFT CSV:{' '}
                      {payableStats.missingBank.map((e) => e.employee?.name || e.employee_id).join(', ')}
                    </p>
                  </div>
                )}

                <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">
                      Bank Advice &amp; Salary Disbursement
                    </h3>
                    <p className="text-xs text-neutral-500">
                      {run.paid_at
                        ? `Disbursed & Marked Paid on ${new Date(run.paid_at).toLocaleString()}`
                        : 'Download the NEFT CSV batch file for your corporate bank portal and confirm once transferred.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => PayrollExportService.exportBankAdviceCsv(run, runEmployees)}
                      disabled={payableStats.readyList.length === 0}
                      className="px-3.5 py-2 rounded-xl border border-primary-100 bg-primary-50 hover:bg-primary-100 text-primary-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <i className="fas fa-download" />
                      <span>Download Bank Advice NEFT (.csv)</span>
                    </button>

                    {(run.status === 'approved' || run.status === 'locked') && isAdminApprover && (
                      <button
                        type="button"
                        onClick={() => handleTransition('paid', 'close')}
                        disabled={statusMutation.isPending}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <i className="fas fa-check-double" />
                        <span>Confirm Disbursement &amp; Mark Paid</span>
                      </button>
                    )}

                    {run.status === 'paid' && (
                      <button
                        type="button"
                        onClick={() => setStep('close')}
                        className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold cursor-pointer"
                      >
                        Proceed to Close →
                      </button>
                    )}
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
                  <div className="overflow-x-auto max-h-[380px]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase text-neutral-600">
                          <th className="py-2.5 px-3.5">Beneficiary</th>
                          <th className="py-2.5 px-3">Bank Name</th>
                          <th className="py-2.5 px-3">Account Number</th>
                          <th className="py-2.5 px-3">IFSC Code</th>
                          <th className="py-2.5 px-3 text-right">Net Transfer</th>
                          <th className="py-2.5 px-3.5 text-center">Bank Ready</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 text-xs">
                        {payableStats.readyList.map((row) => {
                          const hasBank = Boolean(
                            row.employee?.bank_account_number && row.employee?.bank_ifsc
                          );
                          return (
                            <tr key={row.id} className="hover:bg-neutral-50/70">
                              <td className="py-2.5 px-3.5 font-semibold text-neutral-900">
                                {row.employee?.name || 'Employee'}
                              </td>
                              <td className="py-2.5 px-3 text-neutral-600">
                                {row.employee?.bank_name || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-neutral-700">
                                {row.employee?.bank_account_number || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-neutral-700">
                                {row.employee?.bank_ifsc || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                                ₹{row.net_pay.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-2.5 px-3.5 text-center">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    hasBank
                                      ? 'bg-emerald-100 text-emerald-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {hasBank ? 'Ready' : 'Missing Details'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep('approve')}
                className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                ← Back: Approve
              </button>
              <button
                type="button"
                onClick={() => setStep('close')}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold cursor-pointer"
              >
                Next: Close →
              </button>
            </div>
          </div>
        )}

        {/* STEP 6: CLOSE */}
        {activeStep === 'close' && (
          <div className="space-y-4">
            {!run ? (
              <div className="bg-white rounded-2xl border border-neutral-200/80 p-10 text-center space-y-3 shadow-2xs">
                <i className="fas fa-lock text-3xl text-primary" />
                <h3 className="text-base font-bold text-neutral-900">
                  No Payroll Run Found for {MONTH_NAMES[month - 1]} {year}
                </h3>
                <button
                  type="button"
                  onClick={() => setStep('attendance')}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold cursor-pointer"
                >
                  Start from Attendance →
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200/80 p-5 space-y-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-neutral-900">
                        Month-End Close &amp; Ledger Finalization
                      </h3>
                      <p className="text-xs text-neutral-500">
                        Post advance EMIs, mark monthly bonuses applied, lock register &amp; distribute payslips.
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-primary-50 text-primary border border-primary-100">
                      {run.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {[
                      {
                        label: 'Admin Payroll Approval',
                        done: ['approved', 'locked', 'paid'].includes(run.status),
                        detail: run.approved_user?.name
                          ? `Approved by ${run.approved_user.name}`
                          : 'Required in Step 4 before closing',
                      },
                      {
                        label: 'Advance / Loan EMIs & One-Time Adjustments Locked',
                        done: isLockedOrPaid,
                        detail: run.locked_at
                          ? `Locked ${new Date(run.locked_at).toLocaleString()}`
                          : 'Applies EMIs & marks pending adjustments applied',
                      },
                      {
                        label: 'Disbursement Confirmation (Paid)',
                        done: run.status === 'paid',
                        detail: run.paid_at
                          ? `Marked paid ${new Date(run.paid_at).toLocaleString()}`
                          : 'Confirm NEFT transfer in Step 5',
                      },
                      {
                        label: 'Employee Self-Service Payslips Live',
                        done: ['approved', 'locked', 'paid'].includes(run.status),
                        detail: `${run.employee_count} employees processed (My Salary & PDF ready)`,
                      },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="p-3 rounded-xl border border-neutral-200/80 flex items-center justify-between gap-3 bg-neutral-50/40"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] ${
                              row.done
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-neutral-200 text-neutral-500'
                            }`}
                          >
                            <i className={`fas ${row.done ? 'fa-check' : 'fa-clock'}`} />
                          </span>
                          <div>
                            <div className="font-bold text-neutral-900">{row.label}</div>
                            <div className="text-[11px] text-neutral-500">{row.detail}</div>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            row.done ? 'text-emerald-700' : 'text-neutral-400'
                          }`}
                        >
                          {row.done ? 'Done' : 'Pending'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-neutral-100">
                    {run.status === 'approved' && isAdminApprover && (
                      <button
                        type="button"
                        onClick={() => handleTransition('locked')}
                        disabled={statusMutation.isPending}
                        className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <i className="fas fa-lock" />
                        <span>Lock Period &amp; Apply EMIs</span>
                      </button>
                    )}

                    {isLockedOrPaid && isAdminApprover && (
                      <button
                        type="button"
                        onClick={handleReopen}
                        disabled={reopenMutation.isPending}
                        className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <i className="fas fa-unlock" />
                        <span>Reopen Locked Run</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Post-Close Quick Actions */}
                <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200/80 p-5 space-y-3 shadow-2xs">
                  <h3 className="text-sm font-bold text-neutral-900">Next Deliverables</h3>
                  <p className="text-xs text-neutral-500">
                    Review released PDF payslips or generate statutory &amp; audit returns for {MONTH_NAMES[month - 1]} {year}.
                  </p>
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => navigate(buildPayrollPath('/hrms/payroll/payslips', month, year))}
                      className="w-full p-3 rounded-xl border border-primary-100 bg-primary-50 hover:bg-primary-100 text-left flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 text-xs">
                        <i className="fas fa-file-invoice-dollar text-primary" />
                        <div>
                          <div className="font-bold text-neutral-900">Open Employee Payslips</div>
                          <div className="text-[11px] text-neutral-500">Preview &amp; batch download PDFs</div>
                        </div>
                      </div>
                      <i className="fas fa-arrow-right text-xs text-primary" />
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate(buildPayrollPath('/hrms/payroll/reports', month, year))}
                      className="w-full p-3 rounded-xl border border-neutral-200 hover:border-primary hover:bg-primary-50 text-left flex items-center justify-between cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 text-xs">
                        <i className="fas fa-chart-line text-primary" />
                        <div>
                          <div className="font-bold text-neutral-900">Open Statutory &amp; Audit Reports</div>
                          <div className="text-[11px] text-neutral-500">PF ECR, ESI Return, PT, Bank Advice &amp; Audit</div>
                        </div>
                      </div>
                      <i className="fas fa-arrow-right text-xs text-neutral-400" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep('pay')}
                className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                ← Back: Pay
              </button>
              <button
                type="button"
                onClick={() => navigate('/hrms/payroll/dashboard')}
                className="px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold cursor-pointer"
              >
                Back to Payroll Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </PayrollAccessGate>
  );
}
