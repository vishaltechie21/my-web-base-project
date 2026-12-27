import { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { usePermissions } from '@core/auth/permissions-context';
import type { CrmUserProfile } from '@shared/types/user';
import { StatCard } from '@shared/components/StatCards';
import type { PayrollUserBasic } from '../api/payrollUsersHelper';
import { PayslipService } from '../api/payslipService';
import { generateDynamicPayslipPDF } from '../utils/payslipPdfGenerator';
import { calculateSalary } from '../engine/calculator';
import {
  useActiveSalaryAssignment,
  useApproveSalaryAssignment,
  useAssignmentHistory,
  useEmployeeLoans,
  useEmployeePayrollRuns,
  useEmployeePayslipHistory,
  usePayrollSettings,
  useRejectSalaryAssignment,
  useResubmitSalaryAssignment,
  useSalaryComponents,
  useSalaryStructures,
  useStatutoryConfigs,
} from '../hooks/usePayrollQueries';
import type { AssignmentApprovalStatus, EmployeeSalaryAssignment, PayrollRunEmployee } from '../types';
import AssignSalaryModal from '../components/AssignSalaryModal';
import PayslipModal from '../components/PayslipModal';

interface EmployeePayrollViewProps {
  employee: CrmUserProfile;
  viewerProfile: CrmUserProfile | null;
  organizationIdOverride?: string | null;
  selfServiceOnly?: boolean;
}

type RunHistoryRow = PayrollRunEmployee & {
  run: { id: string; month: number; year: number; status: string };
};

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function toPayrollUserBasic(emp: CrmUserProfile): PayrollUserBasic {
  return {
    id: emp.id,
    name: emp.name || 'Employee',
    email: emp.email || '',
    role: emp.role,
    status: emp.status,
    employee_id: emp.employee_id || null,
    department: emp.department || null,
    designation: emp.designation || null,
    date_of_joining: emp.date_of_joining || null,
    date_of_exit: emp.date_of_exit || null,
    working_day_plan_id: emp.working_day_plan_id || null,
    state: emp.state || null,
    pan_number: emp.pan_number || null,
    bank_account_number: emp.bank_account_number || null,
    bank_ifsc: emp.bank_ifsc || null,
    bank_name: emp.bank_name || null,
    uan_number: emp.uan_number || null,
    esi_number: emp.esi_number || null,
    hrms_team_only: emp.hrms_team_only ?? null,
  };
}

function ApprovalStatusBadge({ status }: { status?: AssignmentApprovalStatus }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
        <i className="fas fa-clock text-[10px]" />
        Pending Admin Approval
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
        <i className="fas fa-times-circle text-[10px]" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
      <i className="fas fa-check-circle text-[10px]" />
      Admin Approved
    </span>
  );
}

export default function EmployeePayrollView({
  employee,
  viewerProfile,
  organizationIdOverride,
  selfServiceOnly = false,
}: EmployeePayrollViewProps) {
  const { hasPermission } = usePermissions();

  const organizationId =
    organizationIdOverride ||
    (employee.role === 'organization' ? employee.id : employee.organization_id) ||
    (viewerProfile?.role === 'organization' ? viewerProfile.id : viewerProfile?.organization_id) ||
    '';

  const isAdminApprover =
    !selfServiceOnly &&
    Boolean(
      viewerProfile?.role === 'administrator' ||
        viewerProfile?.role === 'organization' ||
        hasPermission('approve_payroll_admin') ||
        hasPermission('approve_payroll_org')
    );

  const canManageSalary =
    !selfServiceOnly &&
    Boolean(
      isAdminApprover ||
        hasPermission('manage_payroll_management') ||
        hasPermission('configure_payroll')
    );

  const canViewManagerHistory =
    !selfServiceOnly &&
    Boolean(
      isAdminApprover ||
        viewerProfile?.role === 'hr' ||
        hasPermission('view_payroll') ||
        hasPermission('manage_payroll_management') ||
        hasPermission('generate_payroll')
    );

  const { data: activeAssignment, isLoading: loadingAssignment } = useActiveSalaryAssignment(
    organizationId,
    employee.id
  );
  const { data: history = [] } = useAssignmentHistory(organizationId, employee.id);
  const { data: structures = [] } = useSalaryStructures(canManageSalary ? organizationId : null);
  const { data: components = [] } = useSalaryComponents(organizationId);
  const { data: statutoryConfig } = useStatutoryConfigs(organizationId);
  const { data: settings } = usePayrollSettings(organizationId);
  const { data: loans = [] } = useEmployeeLoans(organizationId, employee.id);

  const { data: managerRuns = [], isLoading: loadingManagerRuns } = useEmployeePayrollRuns(
    canViewManagerHistory ? organizationId : null,
    canViewManagerHistory ? employee.id : null
  );
  const { data: selfPayslips = [], isLoading: loadingSelfPayslips } = useEmployeePayslipHistory(
    !canViewManagerHistory ? organizationId : null,
    !canViewManagerHistory ? employee.id : null
  );

  const approveMutation = useApproveSalaryAssignment();
  const rejectMutation = useRejectSalaryAssignment();
  const resubmitMutation = useResubmitSalaryAssignment();

  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<EmployeeSalaryAssignment | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [previewRunEmpId, setPreviewRunEmpId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const payslipRows: RunHistoryRow[] = canViewManagerHistory ? managerRuns : selfPayslips;
  const loadingRuns = canViewManagerHistory ? loadingManagerRuns : loadingSelfPayslips;

  const computedBreakup = useMemo(() => {
    if (!activeAssignment?.structure) return null;
    const isGrossMode =
      (!activeAssignment.ctc_annual || activeAssignment.ctc_annual === 0) &&
      Boolean(activeAssignment.gross_monthly && activeAssignment.gross_monthly > 0);
    try {
      return calculateSalary({
        structure: activeAssignment.structure,
        componentsCatalog: components,
        employeeOverrides: activeAssignment.overrides,
        inputMode: isGrossMode ? 'gross' : 'ctc',
        ctcAnnual: activeAssignment.ctc_annual || 0,
        grossMonthly: activeAssignment.gross_monthly || 0,
        attendanceSummary: {
          daysInMonth: 30,
          paidDays: 30,
          lopDays: 0,
          presentDays: 26,
          leaveDays: 0,
          holidays: 0,
          weeklyOffs: 4,
          joinDate: employee.date_of_joining || null,
          exitDate: employee.date_of_exit || null,
        },
        statutoryConfig: {
          PF: statutoryConfig?.PF || undefined,
          ESI: statutoryConfig?.ESI || undefined,
          PT: statutoryConfig?.PT || undefined,
        },
        settings: settings || undefined,
        state: employee.state || 'Maharashtra',
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
      });
    } catch {
      return null;
    }
  }, [activeAssignment, components, statutoryConfig, settings, employee]);

  const handleApprove = async (a: EmployeeSalaryAssignment) => {
    if (!viewerProfile || !organizationId) return;
    const confirm = await Swal.fire({
      title: 'Approve Assigned Salary Structure?',
      text: `Confirm ${employee.name}'s compensation (${a.structure?.name || 'Structure'}) for monthly payroll runs.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Approve Assignment',
    });
    if (!confirm.isConfirmed) return;

    try {
      await approveMutation.mutateAsync({
        organizationId,
        assignmentId: a.id,
        adminUserId: viewerProfile.id,
        adminName: viewerProfile.name,
      });
      await Swal.fire({
        icon: 'success',
        title: 'Assignment Approved',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  const handleReject = async (a: EmployeeSalaryAssignment) => {
    if (!viewerProfile || !organizationId) return;
    const { value: reason, isDismissed } = await Swal.fire({
      title: 'Reject Salary Assignment',
      input: 'textarea',
      inputPlaceholder: 'Enter revision instructions or reason for rejection...',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Reject Assignment',
      inputValidator: (v) => (!v || v.trim().length < 3 ? 'Please enter a clear reason' : null),
    });
    if (isDismissed || !reason) return;

    try {
      await rejectMutation.mutateAsync({
        organizationId,
        assignmentId: a.id,
        adminUserId: viewerProfile.id,
        adminName: viewerProfile.name,
        reason: reason.trim(),
      });
      await Swal.fire({
        icon: 'info',
        title: 'Assignment Rejected',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  };

  const handleResubmit = async (a: EmployeeSalaryAssignment) => {
    if (!viewerProfile || !organizationId) return;
    try {
      await resubmitMutation.mutateAsync({
        organizationId,
        assignmentId: a.id,
        userId: viewerProfile.id,
        userName: viewerProfile.name,
      });
      await Swal.fire({
        icon: 'success',
        title: 'Resubmitted for Admin Approval',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Resubmit failed', 'error');
    }
  };

  const handleDirectDownloadPdf = async (row: RunHistoryRow) => {
    setDownloadingId(row.id);
    try {
      const detail = await PayslipService.getPayslipDetail(row.id);
      const doc = await generateDynamicPayslipPDF(detail);
      const monthName = MONTH_SHORT[(row.run.month || 1) - 1] || 'Mon';
      const safeName = (employee.name || 'Employee').replace(/[^a-zA-Z0-9]+/g, '_');
      const fileName = `Payslip_${safeName}_${monthName}_${row.run.year}.pdf`;
      doc.save(fileName);
      await PayslipService.recordPayslipGeneration(row.id, detail.template?.id || null, fileName);
    } catch (err: unknown) {
      await Swal.fire('PDF Error', err instanceof Error ? err.message : 'Download failed', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const activeLoans = loans.filter((l) => l.status !== 'closed');

  return (
    <div className="space-y-4">
      {/* Compensation Structure Header Card */}
      <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-2xs overflow-hidden">
        <div className="bg-primary-50 border-b border-primary-100 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-primary-100 flex items-center justify-center text-primary shadow-2xs">
              <i className="fas fa-money-check-alt" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Salary Structure & Compensation Breakup
              </h3>
              <p className="text-xs text-neutral-500">
                Active package, component formula calculation, and Admin approval verification
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-history mr-1.5 text-neutral-500" />
                Revisions ({history.length})
              </button>
            )}
            {canManageSalary && activeAssignment && (
              <button
                type="button"
                onClick={() => {
                  setEditingAssignment(activeAssignment);
                  setAssignModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-edit mr-1.5 text-primary" />
                Edit Current
              </button>
            )}
            {canManageSalary && (
              <button
                type="button"
                onClick={() => {
                  setEditingAssignment(null);
                  setAssignModalOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <i className="fas fa-plus-circle" />
                <span>{activeAssignment ? 'Revise Salary' : 'Assign Structure'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-5">
          {loadingAssignment ? (
            <div className="py-8 text-center text-xs text-neutral-500">
              <i className="fas fa-spinner fa-spin mr-2 text-primary" />
              Loading assigned salary structure...
            </div>
          ) : !activeAssignment ? (
            <div className="py-8 text-center space-y-2 bg-neutral-50/70 rounded-xl border border-dashed border-neutral-200">
              <i className="fas fa-file-invoice-dollar text-2xl text-neutral-300" />
              <div className="text-sm font-bold text-neutral-700">No Salary Structure Assigned</div>
              <p className="text-xs text-neutral-500 max-w-md mx-auto">
                {canManageSalary
                  ? 'Assign a salary structure with Annual CTC or Monthly Gross to include this employee in monthly payroll processing.'
                  : 'HR / Admin has not assigned a salary structure to this profile yet.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Approval Banner if Pending / Rejected */}
              {activeAssignment.approval_status === 'pending' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-amber-900">
                    <strong>Pending Admin Approval:</strong> Assigned salary structure must be approved by an Administrator before payroll locking.
                  </div>
                  {isAdminApprover && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleApprove(activeAssignment)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <i className="fas fa-check mr-1" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(activeAssignment)}
                        className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <i className="fas fa-times mr-1" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeAssignment.approval_status === 'rejected' && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-rose-900">
                    <strong>Rejected by {activeAssignment.approval_meta?.reviewed_by_name || 'Admin'}:</strong>{' '}
                    {activeAssignment.approval_meta?.reason || 'Needs revision'}
                  </div>
                  {canManageSalary && (
                    <button
                      type="button"
                      onClick={() => handleResubmit(activeAssignment)}
                      className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <i className="fas fa-paper-plane mr-1" /> Resubmit
                    </button>
                  )}
                </div>
              )}

              {/* Summary KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                <StatCard
                  minimal
                  title="Structure Template"
                  value={activeAssignment.structure?.name || 'Custom'}
                  color="primary"
                />
                <StatCard
                  minimal
                  title="Annual CTC"
                  value={
                    computedBreakup
                      ? `₹${Math.round(computedBreakup.ctcAnnual).toLocaleString('en-IN')}`
                      : `₹${Math.round(activeAssignment.ctc_annual || 0).toLocaleString('en-IN')}`
                  }
                  color="info"
                />
                <StatCard
                  minimal
                  title="Full-Month Gross"
                  value={
                    computedBreakup
                      ? `₹${Math.round(computedBreakup.fullMonthGross).toLocaleString('en-IN')}`
                      : `₹${Math.round(activeAssignment.gross_monthly || 0).toLocaleString('en-IN')}`
                  }
                  color="amber"
                />
                <StatCard
                  minimal
                  title="Est. Take-Home (30/30)"
                  value={
                    computedBreakup
                      ? `₹${Math.round(computedBreakup.netPay).toLocaleString('en-IN')}`
                      : '—'
                  }
                  color="emerald"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-600 pt-1">
                <ApprovalStatusBadge status={activeAssignment.approval_status} />
                <span>
                  <i className="fas fa-calendar-alt mr-1 text-primary" />
                  Effective: <strong>{activeAssignment.effective_from.slice(0, 10)}</strong>
                  {activeAssignment.effective_to ? ` → ${activeAssignment.effective_to.slice(0, 10)}` : ' (Open)'}
                </span>
                {activeAssignment.revision_reason && (
                  <span className="text-neutral-500">
                    • {activeAssignment.revision_reason}
                  </span>
                )}
              </div>

              {/* Computed Breakup */}
              {computedBreakup && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-2">
                  <div className="border border-neutral-200 rounded-xl overflow-hidden">
                    <div className="px-3.5 py-2 bg-primary-50 border-b border-primary-100 font-bold text-primary flex justify-between">
                      <span>Monthly Earnings</span>
                      <span>₹{Math.round(computedBreakup.gross).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="divide-y divide-neutral-100">
                      {computedBreakup.lines
                        .filter((l) => l.type === 'income')
                        .map((l) => (
                          <div key={l.componentCode} className="px-3.5 py-2 flex justify-between">
                            <span className="font-medium text-neutral-800">{l.componentName}</span>
                            <span className="font-mono font-semibold text-neutral-900">
                              ₹{l.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>

                  <div className="border border-neutral-200 rounded-xl overflow-hidden">
                    <div className="px-3.5 py-2 bg-neutral-50 border-b border-neutral-200 font-bold text-neutral-800 flex justify-between">
                      <span>Deductions & Employer CTC Contributions</span>
                      <span className="text-rose-600">
                        -₹{Math.round(computedBreakup.totalDeductions).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="divide-y divide-neutral-100">
                      {computedBreakup.lines
                        .filter((l) => l.type === 'deduction' || l.type === 'contribution')
                        .map((l) => (
                          <div key={l.componentCode} className="px-3.5 py-2 flex justify-between">
                            <div>
                              <span className="font-medium text-neutral-800">{l.componentName}</span>
                              <span className="ml-1.5 text-[10px] uppercase font-bold text-neutral-400">
                                {l.type === 'contribution' ? 'ER CTC' : 'EE Ded'}
                              </span>
                            </div>
                            <span
                              className={`font-mono font-semibold ${
                                l.type === 'deduction' ? 'text-rose-600' : 'text-sky-700'
                              }`}
                            >
                              {l.type === 'deduction' ? '-' : ''}₹
                              {l.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Revision History Drawer */}
              {showHistory && history.length > 0 && (
                <div className="border border-neutral-200 rounded-xl overflow-hidden mt-3">
                  <div className="px-3.5 py-2 bg-neutral-50 border-b border-neutral-200 text-xs font-bold text-neutral-800">
                    Salary Assignment & Approval Revision History
                  </div>
                  <div className="divide-y divide-neutral-100">
                    {history.map((h) => (
                      <div
                        key={h.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-neutral-800">
                            {h.structure?.name || 'Structure'} •{' '}
                            {h.ctc_annual > 0
                              ? `₹${h.ctc_annual.toLocaleString('en-IN')} / yr`
                              : `₹${(h.gross_monthly || 0).toLocaleString('en-IN')} / mo Gross`}
                          </div>
                          <div className="text-[11px] text-neutral-500">
                            {h.effective_from.slice(0, 10)} →{' '}
                            {h.effective_to ? h.effective_to.slice(0, 10) : 'Present'}
                            {h.revision_reason ? ` • ${h.revision_reason}` : ''}
                          </div>
                        </div>
                        <ApprovalStatusBadge status={h.approval_status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Active Salary Advances / Loans */}
      {activeLoans.length > 0 && (
        <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-2xs p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-neutral-700">
              <i className="fas fa-hand-holding-usd mr-1.5 text-primary" />
              Active Salary Advances & Loans ({activeLoans.length})
            </h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {activeLoans.map((loan) => (
              <div
                key={loan.id}
                className="p-3 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-neutral-900">
                    {loan.reason || 'Employee Advance'}
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    Principal ₹{loan.principal.toLocaleString('en-IN')} • Monthly EMI ₹
                    {loan.emi.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-rose-700">
                    ₹{loan.outstanding.toLocaleString('en-IN')} left
                  </div>
                  <span className="text-[10px] uppercase font-bold text-primary">{loan.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Monthly Payslips History */}
      <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 bg-neutral-50/70 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-neutral-900">Monthly Payslip History</h4>
            <p className="text-xs text-neutral-500">
              {canViewManagerHistory
                ? 'Calculated & approved monthly payroll runs with preview & PDF download'
                : 'Released & approved monthly payslips available for preview and PDF download'}
            </p>
          </div>
        </div>

        {/* Mobile card list (<768px) */}
        <div className="md:hidden divide-y divide-neutral-100">
          {loadingRuns ? (
            <div className="py-8 text-center text-neutral-500 text-xs">
              Loading payslips...
            </div>
          ) : payslipRows.length === 0 ? (
            <div className="py-8 text-center text-neutral-500 text-xs">
              No monthly payslips generated yet.
            </div>
          ) : (
            payslipRows.map((row) => (
              <div key={row.id} className="p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-neutral-900">
                    {MONTH_SHORT[(row.run.month || 1) - 1]} {row.run.year}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-primary-50 text-primary border border-primary-200">
                      {row.run.status.replace(/_/g, ' ')}
                    </span>
                    {row.status === 'on_hold' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                        On Hold
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-neutral-50 rounded-lg p-2.5">
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Net Payable</span>
                    <span className="font-mono font-extrabold text-sm text-emerald-700">
                      ₹{Number(row.net_pay || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-neutral-500 text-[11px] block">Gross / Deductions</span>
                    <span className="font-mono font-semibold text-neutral-800">
                      ₹{Number(row.gross || 0).toLocaleString('en-IN')}{' '}
                      <span className="text-rose-600 font-normal">
                        (-₹{Number(row.total_deductions || 0).toLocaleString('en-IN')})
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-neutral-500 font-mono">
                  <span>{row.paid_days}/{row.days_in_month} paid • {row.lop_days} LOP</span>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewRunEmpId(row.id)}
                      className="px-2.5 py-1 rounded-lg bg-primary-50 hover:bg-primary hover:text-white text-primary border border-primary-100 font-semibold text-xs cursor-pointer transition-colors"
                    >
                      <i className="fas fa-eye mr-1" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDirectDownloadPdf(row)}
                      disabled={downloadingId === row.id}
                      className="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold text-xs cursor-pointer disabled:opacity-50"
                    >
                      <i
                        className={`fas ${
                          downloadingId === row.id ? 'fa-spinner fa-spin' : 'fa-download'
                        } mr-1`}
                      />
                      PDF
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop table (>=768px) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200 text-[11px] font-bold text-neutral-500 uppercase tracking-wider">
                <th className="py-2.5 px-4">Pay Period</th>
                <th className="py-2.5 px-4">Run Status</th>
                <th className="py-2.5 px-4">Paid / LOP / Holidays</th>
                <th className="py-2.5 px-4 text-right">Gross Earnings</th>
                <th className="py-2.5 px-4 text-right">Deductions</th>
                <th className="py-2.5 px-4 text-right">Net Payable</th>
                <th className="py-2.5 px-4 text-right">Payslip Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {loadingRuns ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-neutral-500">
                    Loading payslips...
                  </td>
                </tr>
              ) : payslipRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-500">
                    No monthly payslips generated yet.
                  </td>
                </tr>
              ) : (
                payslipRows.map((row) => (
                  <tr key={row.id} className="hover:bg-primary-50/50 transition-colors">
                    <td className="py-3 px-4 font-bold text-neutral-900">
                      {MONTH_SHORT[(row.run.month || 1) - 1]} {row.run.year}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-primary-50 text-primary border border-primary-200">
                        {row.run.status.replace(/_/g, ' ')}
                      </span>
                      {row.status === 'on_hold' && (
                        <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                          On Hold
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-neutral-600">
                      {row.paid_days}/{row.days_in_month} paid • {row.lop_days} LOP • {row.leave_days}L /{' '}
                      {row.holidays}H
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-neutral-800">
                      ₹{Number(row.gross || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-rose-600">
                      -₹{Number(row.total_deductions || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-extrabold text-emerald-700">
                      ₹{Number(row.net_pay || 0).toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewRunEmpId(row.id)}
                          className="px-2.5 py-1 rounded-lg bg-primary-50 hover:bg-primary hover:text-white text-primary border border-primary-100 font-semibold cursor-pointer transition-colors"
                        >
                          <i className="fas fa-eye mr-1" />
                          Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDirectDownloadPdf(row)}
                          disabled={downloadingId === row.id}
                          className="px-2.5 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <i
                            className={`fas ${
                              downloadingId === row.id ? 'fa-spinner fa-spin' : 'fa-download'
                            } mr-1`}
                          />
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assign / Revise Salary Modal */}
      {canManageSalary && (
        <AssignSalaryModal
          isOpen={assignModalOpen}
          onClose={() => {
            setAssignModalOpen(false);
            setEditingAssignment(null);
          }}
          organizationId={organizationId}
          viewerProfile={viewerProfile}
          isAdminApprover={isAdminApprover}
          employees={[toPayrollUserBasic(employee)]}
          structures={structures}
          components={components}
          statutoryConfig={statutoryConfig}
          settings={settings}
          initialEmployeeId={employee.id}
          editingAssignment={editingAssignment}
          mode="single"
        />
      )}

      {/* Payslip Preview & PDF Download Modal */}
      <PayslipModal
        runEmployeeId={previewRunEmpId}
        isOpen={Boolean(previewRunEmpId)}
        onClose={() => setPreviewRunEmpId(null)}
        allowTrace={canViewManagerHistory}
      />
    </div>
  );
}
