import React, { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { StatCard } from '@shared/components/StatCards';
import type { CrmUserProfile } from '@shared/types/user';
import type { PayrollRunEmployee, PayrollRunStatus } from '../types';
import {
  useCalculateRun,
  usePayrollPreChecks,
  usePayrollRunDetail,
  usePayrollRuns,
  useReopenPayrollRun,
  useUpdateRunEmployeeOverrides,
  useUpdateRunEmployeeStatus,
  useUpdateRunStatus,
} from '../hooks/usePayrollQueries';
import { PayrollExportService } from '../api/payrollExportService';
import { PayrollRunService } from '../api/payrollRunService';
import { PayslipService } from '../api/payslipService';
import { generateDynamicPayslipPDF } from '../utils/payslipPdfGenerator';
import PayslipModal from './PayslipModal';

interface MonthlyProcessingTabProps {
  organizationId: string;
  month: number;
  year: number;
  onMonthYearChange: (m: number, y: number) => void;
  onGoToAssignments: () => void;
  viewerProfile: CrmUserProfile | null;
  isAdminApprover: boolean;
  canProcessPayroll: boolean;
  embeddedStepMode?: boolean;
  onProceedToApprove?: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WORKFLOW_STEPS: Array<{ key: PayrollRunStatus; label: string }> = [
  { key: 'draft', label: 'Draft' },
  { key: 'calculated', label: 'Calculated' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'approved', label: 'Admin Approved' },
  { key: 'locked', label: 'Locked & EMI Applied' },
  { key: 'paid', label: 'Paid' },
];

export default function MonthlyProcessingTab({
  organizationId,
  month,
  year,
  onMonthYearChange,
  onGoToAssignments,
  viewerProfile,
  isAdminApprover,
  canProcessPayroll,
  embeddedStepMode = false,
  onProceedToApprove,
}: MonthlyProcessingTabProps) {
  const { data: allRuns = [] } = usePayrollRuns(organizationId);
  const currentRunSummary = useMemo(
    () => allRuns.find((r) => r.month === month && r.year === year) || null,
    [allRuns, month, year]
  );

  const { data: runDetail, isLoading: loadingDetail } = usePayrollRunDetail(
    organizationId,
    currentRunSummary?.id || null
  );
  const { data: precheck } = usePayrollPreChecks(organizationId, month, year);

  const calcMutation = useCalculateRun();
  const statusMutation = useUpdateRunStatus();
  const reopenMutation = useReopenPayrollRun();
  const overrideMutation = useUpdateRunEmployeeOverrides();
  const holdMutation = useUpdateRunEmployeeStatus();

  const [calcProgress, setCalcProgress] = useState<{ pct: number; msg: string } | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'on_hold' | 'pending_assign'>('all');
  const [exportsOpen, setExportsOpen] = useState(false);

  // Modals / Drawers
  const [previewRunEmpId, setPreviewRunEmpId] = useState<string | null>(null);
  const [editingRow, setEditingRow] = useState<PayrollRunEmployee | null>(null);
  const [editPaidDays, setEditPaidDays] = useState('0');
  const [editLopDays, setEditLopDays] = useState('0');
  const [editPresentDays, setEditPresentDays] = useState('0');
  const [editOtHours, setEditOtHours] = useState('0');
  const [editNotes, setEditNotes] = useState('');

  const run = runDetail?.run || currentRunSummary;
  const runEmployees = useMemo(() => runDetail?.employees || [], [runDetail?.employees]);
  const isLockedOrPaid = run?.status === 'locked' || run?.status === 'paid';

  const unapprovedInRun = useMemo(
    () =>
      runEmployees.filter(
        (e) => e.status !== 'on_hold' && (e.notes || '').includes('PENDING_ASSIGNMENT_APPROVAL')
      ),
    [runEmployees]
  );

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runEmployees.filter((row) => {
      const isPendingAssign = (row.notes || '').includes('PENDING_ASSIGNMENT_APPROVAL');
      if (statusFilter === 'ok' && row.status !== 'ok') return false;
      if (statusFilter === 'on_hold' && row.status !== 'on_hold') return false;
      if (statusFilter === 'pending_assign' && !isPendingAssign) return false;

      if (q) {
        return (
          (row.employee?.name || '').toLowerCase().includes(q) ||
          (row.employee?.employee_id || '').toLowerCase().includes(q) ||
          (row.employee?.department || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [runEmployees, search, statusFilter]);

  const handleCalculatePayroll = async () => {
    if (!canProcessPayroll) return;
    setCalcProgress({ pct: 5, msg: 'Starting monthly payroll batch...' });
    try {
      await calcMutation.mutateAsync({
        organizationId,
        month,
        year,
        processedBy: viewerProfile?.id || null,
        runId: run?.id,
        onProgress: (pct, msg) => setCalcProgress({ pct, msg }),
      });
      await Swal.fire({
        icon: 'success',
        title: `${MONTH_NAMES[month - 1]} ${year} Payroll Calculated`,
        text: 'Attendance, approved leaves, holidays, weekly offs, advances & adjustments applied.',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Calculation Error', err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setCalcProgress(null);
    }
  };

  const handleTransition = async (nextStatus: PayrollRunStatus) => {
    if (!run) return;
    if (nextStatus === 'locked') {
      const conf = await Swal.fire({
        title: 'Lock Payroll & Post Advance Recoveries?',
        text: 'Locking prevents further edits, applies employee loan EMIs, and marks monthly adjustments as applied.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#0D9488',
        confirmButtonText: 'Lock Payroll Run',
      });
      if (!conf.isConfirmed) return;
    }

    try {
      await statusMutation.mutateAsync({
        organizationId,
        runId: run.id,
        newStatus: nextStatus,
        userId: viewerProfile?.id || undefined,
      });
      await Swal.fire({
        icon: 'success',
        title: `Run Marked ${nextStatus.replace(/_/g, ' ').toUpperCase()}`,
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Action Blocked', err instanceof Error ? err.message : 'Status update failed', 'error');
    }
  };

  const handleReopen = async () => {
    if (!run || !viewerProfile?.id || !isAdminApprover) return;
    const { value: reason, isDismissed } = await Swal.fire({
      title: 'Reopen Locked Payroll Run (Admin)',
      input: 'textarea',
      inputLabel: 'Mandatory Audit Reason (reverses loan EMI postings & unlocks adjustments)',
      inputPlaceholder: 'Explain why this locked payroll needs recalculation...',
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
        organizationId,
        runId: run.id,
        adminUserId: viewerProfile.id,
        reopenReason: reason,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Reopen failed', 'error');
    }
  };

  const openEditDaysModal = (row: PayrollRunEmployee) => {
    setEditingRow(row);
    setEditPaidDays(String(row.paid_days));
    setEditLopDays(String(row.lop_days));
    setEditPresentDays(String(row.present_days));
    setEditOtHours(String(row.overtime_hours || 0));
    setEditNotes(row.notes || '');
  };

  const handleSaveOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!run || !editingRow) return;
    try {
      await overrideMutation.mutateAsync({
        organizationId,
        runId: run.id,
        runEmployeeId: editingRow.id,
        overrides: {
          paid_days: Math.max(0, Number(editPaidDays || 0)),
          lop_days: Math.max(0, Number(editLopDays || 0)),
          present_days: Math.max(0, Number(editPresentDays || 0)),
          overtime_hours: Math.max(0, Number(editOtHours || 0)),
          notes: editNotes.trim() || null,
        },
      });
      setEditingRow(null);
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to recalculate row', 'error');
    }
  };

  const handleToggleHold = async (row: PayrollRunEmployee) => {
    if (!run || isLockedOrPaid) return;
    const isHold = row.status === 'on_hold';
    let holdReason: string | null = null;

    if (!isHold) {
      const { value, isDismissed } = await Swal.fire({
        title: `Put ${row.employee?.name || 'Employee'} On Hold?`,
        input: 'text',
        inputPlaceholder: 'Reason (e.g. Exit Clearance Pending, Unapproved Structure)',
        showCancelButton: true,
        confirmButtonText: 'Place On Hold',
      });
      if (isDismissed) return;
      holdReason = value || 'On Hold by Payroll Admin';
    }

    try {
      await holdMutation.mutateAsync({
        runId: run.id,
        runEmployeeId: row.id,
        status: isHold ? 'ok' : 'on_hold',
        holdReason,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDirectDownloadPdf = async (runEmployeeId: string) => {
    try {
      const detail = await PayslipService.getPayslipDetail(runEmployeeId);
      const doc = await generateDynamicPayslipPDF(detail);
      const mShort = MONTH_NAMES[detail.month - 1].slice(0, 3);
      const safeName = (detail.runEmployee.employee?.name || 'Employee').replace(/[^a-zA-Z0-9]+/g, '_');
      const fileName = `Payslip_${safeName}_${mShort}_${detail.year}.pdf`;
      doc.save(fileName);
      await PayslipService.recordPayslipGeneration(runEmployeeId, detail.template?.id || null, fileName);
    } catch (err: unknown) {
      await Swal.fire('PDF Error', err instanceof Error ? err.message : 'Failed to generate PDF', 'error');
    }
  };

  const handleExportVariance = async () => {
    if (!run) return;
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    const prevRunSummary = allRuns.find((r) => r.month === prevMonth && r.year === prevYear) || null;
    let prevEmployees: PayrollRunEmployee[] = [];
    if (prevRunSummary) {
      const prevDetail = await PayrollRunService.getRunById(organizationId, prevRunSummary.id);
      prevEmployees = prevDetail?.employees || [];
    }
    PayrollExportService.exportVarianceReport(run, prevRunSummary, runEmployees, prevEmployees);
    setExportsOpen(false);
  };

  const stepMonth = (delta: -1 | 1) => {
    let nextM = month + delta;
    let nextY = year;
    if (nextM < 1) {
      nextM = 12;
      nextY -= 1;
    } else if (nextM > 12) {
      nextM = 1;
      nextY += 1;
    }
    onMonthYearChange(nextM, nextY);
  };

  const currentStepIdx = WORKFLOW_STEPS.findIndex((s) => s.key === (run?.status || 'draft'));

  return (
    <div className="space-y-4">
      {/* Period Selector & Compile Action Bar */}
      <div className="bg-white rounded-2xl border border-neutral-200/80 p-3.5 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Month Switcher (hidden in stepper mode where parent owns period header) */}
          {!embeddedStepMode ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                className="w-8 h-8 rounded-lg border border-neutral-200 hover:bg-[#F4FBF9] flex items-center justify-center text-neutral-600 cursor-pointer"
              >
                <i className="fas fa-chevron-left text-xs" />
              </button>
              <select
                value={month}
                onChange={(e) => onMonthYearChange(Number(e.target.value), year)}
                className="px-3 py-1.5 text-xs font-bold border border-neutral-200 rounded-lg bg-white text-neutral-900"
              >
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={year}
                onChange={(e) => onMonthYearChange(month, Number(e.target.value))}
                className="px-3 py-1.5 text-xs font-bold border border-neutral-200 rounded-lg bg-white text-neutral-900"
              >
                {[year - 1, year, year + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                className="w-8 h-8 rounded-lg border border-neutral-200 hover:bg-[#F4FBF9] flex items-center justify-center text-neutral-600 cursor-pointer"
              >
                <i className="fas fa-chevron-right text-xs" />
              </button>

              {run && (
                <span className="ml-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase bg-[#F4FBF9] text-[#0D9488] border border-[#E2F2EE]">
                  {run.status.replace(/_/g, ' ')}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#F4FBF9] border border-[#E2F2EE] flex items-center justify-center text-[#0D9488]">
                <i className="fas fa-calculator text-xs" />
              </div>
              <div>
                <div className="text-xs font-bold text-neutral-900 flex items-center gap-2">
                  <span>
                    Salary Computation — {MONTH_NAMES[month - 1]} {year}
                  </span>
                  {run && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#F4FBF9] text-[#0D9488] border border-[#E2F2EE]">
                      {run.status.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-neutral-500">
                  Compute salaries using attendance, leaves, holidays, advances &amp; adjustments; fine-tune Paid/LOP days or hold payouts before Admin approval.
                </p>
              </div>
            </div>
          )}

          {/* Workflow & Export Buttons */}
          <div className="flex items-center flex-wrap gap-2">
            {canProcessPayroll && !isLockedOrPaid && (
              <button
                type="button"
                onClick={handleCalculatePayroll}
                disabled={calcMutation.isPending}
                className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-60"
              >
                <i className={`fas ${calcMutation.isPending ? 'fa-spinner fa-spin' : 'fa-play'}`} />
                <span>{run ? 'Recalculate Payroll' : 'Process Monthly Payroll'}</span>
              </button>
            )}

            {embeddedStepMode && run && run.status === 'calculated' && canProcessPayroll && (
              <button
                type="button"
                onClick={async () => {
                  await handleTransition('under_review');
                  onProceedToApprove?.();
                }}
                disabled={statusMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Submit &amp; Proceed to Approve</span>
                <i className="fas fa-arrow-right text-[10px]" />
              </button>
            )}

            {embeddedStepMode && run && run.status !== 'calculated' && onProceedToApprove && (
              <button
                type="button"
                onClick={onProceedToApprove}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Next: Approve</span>
                <i className="fas fa-arrow-right text-[10px]" />
              </button>
            )}

            {!embeddedStepMode && run && run.status === 'calculated' && canProcessPayroll && (
              <button
                type="button"
                onClick={() => handleTransition('under_review')}
                disabled={statusMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
              >
                Submit for Admin Review
              </button>
            )}

            {!embeddedStepMode && run && (run.status === 'calculated' || run.status === 'under_review') && isAdminApprover && (
              <button
                type="button"
                onClick={() => handleTransition('approved')}
                disabled={statusMutation.isPending || unapprovedInRun.length > 0}
                title={
                  unapprovedInRun.length > 0
                    ? `${unapprovedInRun.length} employees have pending salary assignments awaiting Admin approval`
                    : 'Approve Monthly Payroll Run'
                }
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <i className="fas fa-check-shield" />
                <span>Approve Payroll (Admin)</span>
              </button>
            )}

            {!embeddedStepMode && run && run.status === 'approved' && isAdminApprover && (
              <button
                type="button"
                onClick={() => handleTransition('locked')}
                disabled={statusMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <i className="fas fa-lock" />
                <span>Lock Run & Apply EMIs</span>
              </button>
            )}

            {!embeddedStepMode && run && run.status === 'locked' && isAdminApprover && (
              <button
                type="button"
                onClick={() => handleTransition('paid')}
                disabled={statusMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <i className="fas fa-check-double" />
                <span>Mark Paid</span>
              </button>
            )}

            {!embeddedStepMode && run && isLockedOrPaid && isAdminApprover && (
              <button
                type="button"
                onClick={handleReopen}
                disabled={reopenMutation.isPending}
                className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <i className="fas fa-unlock" />
                <span>Reopen Run</span>
              </button>
            )}

            {run && runEmployees.length > 0 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportsOpen(!exportsOpen)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fas fa-download text-[#0D9488]" />
                  <span>Exports</span>
                  <i className="fas fa-chevron-down text-[10px]" />
                </button>
                {exportsOpen && (
                  <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl border border-neutral-200 shadow-xl z-30 py-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        PayrollExportService.exportPayrollRegisterExcel(run, runEmployees);
                        setExportsOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4FBF9] text-neutral-800 flex items-center gap-2 cursor-pointer"
                    >
                      <i className="fas fa-file-excel text-emerald-600" />
                      <span>Payroll Register (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        PayrollExportService.exportDepartmentSummary(run, runEmployees);
                        setExportsOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4FBF9] text-neutral-800 flex items-center gap-2 cursor-pointer"
                    >
                      <i className="fas fa-building text-[#0D9488]" />
                      <span>Department Cost Summary (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportVariance}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4FBF9] text-neutral-800 flex items-center gap-2 cursor-pointer"
                    >
                      <i className="fas fa-balance-scale text-sky-600" />
                      <span>MoM Variance Report (.xlsx)</span>
                    </button>
                    <div className="my-1 border-t border-neutral-100" />
                    <button
                      type="button"
                      onClick={() => {
                        PayrollExportService.exportBankAdviceCsv(run, runEmployees);
                        setExportsOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4FBF9] text-neutral-800 flex items-center gap-2 cursor-pointer"
                    >
                      <i className="fas fa-university text-indigo-600" />
                      <span>Bank Advice NEFT (.csv)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        PayrollExportService.exportPfEcr(run, runEmployees);
                        setExportsOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4FBF9] text-neutral-800 flex items-center gap-2 cursor-pointer"
                    >
                      <i className="fas fa-file-alt text-amber-600" />
                      <span>EPFO PF ECR (.txt)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        PayrollExportService.exportEsiReturnCsv(run, runEmployees);
                        setExportsOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left hover:bg-[#F4FBF9] text-neutral-800 flex items-center gap-2 cursor-pointer"
                    >
                      <i className="fas fa-notes-medical text-rose-600" />
                      <span>ESIC Return (.csv)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Visual Stage Stepper (hidden when embedded in 6-step Monthly Run stepper) */}
        {!embeddedStepMode && (
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 pt-2 border-t border-neutral-100">
            {WORKFLOW_STEPS.map((st, idx) => {
              const reached = idx <= currentStepIdx && Boolean(run);
              const active = idx === currentStepIdx && Boolean(run);
              return (
                <div
                  key={st.key}
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 border ${
                    active
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : reached
                      ? 'bg-[#F4FBF9] text-[#0D9488] border-[#E2F2EE]'
                      : 'bg-neutral-50 text-neutral-400 border-neutral-200/70'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-white/20 flex items-center justify-center text-[9px] shrink-0">
                    {idx + 1}
                  </span>
                  <span className="truncate">{st.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Calculation Progress Bar */}
        {calcProgress && (
          <div className="bg-[#F4FBF9] border border-[#E2F2EE] rounded-xl p-3 space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[#0D9488]">
              <span>{calcProgress.msg}</span>
              <span>{calcProgress.pct}%</span>
            </div>
            <div className="w-full h-2 bg-white rounded-full overflow-hidden border border-[#E2F2EE]">
              <div
                className="h-full bg-[#0D9488] transition-all duration-300"
                style={{ width: `${calcProgress.pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Precheck Blockers & Readiness Banner */}
      {precheck && (precheck.blockers.length > 0 || precheck.warnings.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {precheck.blockers.length > 0 && (
            <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-rose-800 flex items-center gap-1.5">
                  <i className="fas fa-exclamation-triangle" />
                  Pre-Payroll Attention Required ({precheck.blockers.length})
                </span>
                <button
                  type="button"
                  onClick={onGoToAssignments}
                  className="text-[11px] font-bold text-rose-700 hover:underline cursor-pointer"
                >
                  Resolve in Assignments →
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
              <div className="font-bold text-amber-900 flex items-center justify-between">
                <span>
                  <i className="fas fa-info-circle mr-1.5" />
                  Attendance & Readiness Summary
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white text-amber-800 border border-amber-200">
                  {precheck.holidayCount} Public Holidays in {MONTH_NAMES[month - 1]}
                </span>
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

      {/* KPI Metrics Row */}
      {run && (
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
            title="Employer Cost"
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
      )}

      {/* Search & Status Filters for Run Employees */}
      {run && runEmployees.length > 0 && (
        <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee name, ID or dept..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#0D9488]"
            />
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {[
              { id: 'all', label: `All (${runEmployees.length})` },
              { id: 'ok', label: 'Ready' },
              { id: 'on_hold', label: 'On Hold' },
              { id: 'pending_assign', label: `Unapproved Structure (${unapprovedInRun.length})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id as typeof statusFilter)}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  statusFilter === f.id
                    ? 'bg-[#0D9488] text-white'
                    : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
        {loadingDetail ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            <i className="fas fa-spinner fa-spin mr-2 text-[#0D9488]" />
            Loading monthly payroll register...
          </div>
        ) : !run ? (
          <div className="bg-[#F4FBF9] p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-white border border-[#E2F2EE] text-[#0D9488] flex items-center justify-center mx-auto shadow-xs">
              <i className="fas fa-calculator text-xl" />
            </div>
            <h4 className="text-base font-bold text-neutral-900">
              No Payroll Run Created Yet for {MONTH_NAMES[month - 1]} {year}
            </h4>
            <p className="text-xs text-neutral-600 max-w-md mx-auto">
              Click <strong>Process Monthly Payroll</strong> to automatically aggregate Present Days, Approved Paid/Unpaid Leaves, Holidays, Weekly Offs, Active Advances, and One-Time Adjustments for all eligible staff.
            </p>
            {canProcessPayroll && (
              <button
                type="button"
                onClick={handleCalculatePayroll}
                disabled={calcMutation.isPending}
                className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <i className="fas fa-play" />
                <span>Calculate {MONTH_NAMES[month - 1]} {year} Payroll Now</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4FBF9] border-b border-[#E2F2EE] text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3">Attendance, Leaves & Holidays</th>
                  <th className="py-2.5 px-3 text-right">Earned Gross</th>
                  <th className="py-2.5 px-3 text-right">Deductions</th>
                  <th className="py-2.5 px-3 text-right">Net Payable</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3.5 text-right">Payslip & Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {filteredEmployees.map((row) => {
                  const hasPendingAssign = (row.notes || '').includes('PENDING_ASSIGNMENT_APPROVAL');
                  return (
                    <tr key={row.id} className="hover:bg-neutral-50/70">
                      <td className="py-2.5 px-3.5">
                        <div className="font-semibold text-neutral-900">
                          {row.employee?.name || 'Employee'}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {row.employee?.employee_id || row.employee_id.slice(0, 8)}
                          {row.employee?.department ? ` • ${row.employee.department}` : ''}
                        </div>
                        {hasPendingAssign && (
                          <span className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            <i className="fas fa-clock text-[9px]" />
                            Structure Awaiting Admin Approval
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-neutral-800">
                          Paid: <span className="text-[#0D9488]">{row.paid_days}</span> / {row.days_in_month} days
                          {row.lop_days > 0 && (
                            <span className="ml-1.5 text-rose-600 font-bold">
                              ({row.lop_days} LOP)
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-neutral-500 font-mono mt-0.5">
                          P:{row.present_days} • L:{row.leave_days} • H:{row.holidays} • WO:{row.weekly_offs}
                          {row.overtime_hours > 0 ? ` • OT:${row.overtime_hours}h` : ''}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-neutral-900">
                        ₹{row.gross.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-rose-600">
                        -₹{row.total_deductions.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-700">
                        ₹{row.net_pay.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>

                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            row.status === 'on_hold'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {row.status === 'on_hold' ? 'On Hold' : 'Ready'}
                        </span>
                      </td>

                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1 justify-end">
                          <button
                            type="button"
                            onClick={() => setPreviewRunEmpId(row.id)}
                            title="Preview Payslip & Trace"
                            className="px-2 py-1 rounded-lg bg-[#F4FBF9] border border-[#E2F2EE] text-[#0D9488] hover:bg-[#E7F7F3] text-[11px] font-semibold cursor-pointer"
                          >
                            <i className="fas fa-eye mr-1" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDirectDownloadPdf(row.id)}
                            title="Download Payslip PDF"
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <i className="fas fa-file-pdf text-xs" />
                          </button>

                          {!isLockedOrPaid && canProcessPayroll && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditDaysModal(row)}
                                title="Edit Paid Days / LOP / Overtime"
                                className="p-1.5 rounded-lg text-neutral-500 hover:text-[#0D9488] hover:bg-[#F4FBF9] cursor-pointer"
                              >
                                <i className="fas fa-edit text-xs" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleHold(row)}
                                title={row.status === 'on_hold' ? 'Release Hold' : 'Put Salary On Hold'}
                                className="p-1.5 rounded-lg text-neutral-500 hover:text-amber-700 hover:bg-amber-50 cursor-pointer"
                              >
                                <i className={`fas ${row.status === 'on_hold' ? 'fa-play-circle' : 'fa-pause-circle'} text-xs`} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Paid Days / LOP / OT Modal */}
      {editingRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  Adjust Days & Overtime — {editingRow.employee?.name}
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Recalculates pro-rata earnings, statutory deductions & run totals immediately
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>

            <form onSubmit={handleSaveOverrides} className="p-5 space-y-3 text-xs overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Paid Days (Max {editingRow.days_in_month})
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={editingRow.days_in_month}
                    value={editPaidDays}
                    onChange={(e) => {
                      const val = Number(e.target.value || 0);
                      setEditPaidDays(e.target.value);
                      setEditLopDays(String(Math.max(0, editingRow.days_in_month - val)));
                    }}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-rose-600 mb-1">LOP / Unpaid Days</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={editingRow.days_in_month}
                    value={editLopDays}
                    onChange={(e) => {
                      const val = Number(e.target.value || 0);
                      setEditLopDays(e.target.value);
                      setEditPaidDays(String(Math.max(0, editingRow.days_in_month - val)));
                    }}
                    className="w-full px-3 py-2 border border-rose-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Present Days</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={editPresentDays}
                    onChange={(e) => setEditPresentDays(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Overtime Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    value={editOtHours}
                    onChange={(e) => setEditOtHours(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Payroll Remarks</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={overrideMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-semibold cursor-pointer"
                >
                  {overrideMutation.isPending ? 'Recalculating...' : 'Apply & Recalculate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payslip Preview & PDF Download Modal */}
      <PayslipModal
        runEmployeeId={previewRunEmpId}
        isOpen={Boolean(previewRunEmpId)}
        onClose={() => setPreviewRunEmpId(null)}
        allowTrace={true}
      />
    </div>
  );
}
