import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Swal from 'sweetalert2';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import PayrollAccessGate from '../components/PayrollAccessGate';
import SalaryAssignmentsTab from '../components/SalaryAssignmentsTab';
import AssignSalaryModal from '../components/AssignSalaryModal';
import SalaryCalculatorTab from '../components/SalaryCalculatorTab';
import { calculateSalary } from '../engine/calculator';
import { fetchHrmsRosterEmployees, type PayrollUserBasic } from '../api/payrollUsersHelper';
import { usePayrollAccess } from '../hooks/usePayrollAccess';
import {
  useApproveSalaryAssignment,
  useEmployeeAssignments,
  usePayrollSettings,
  useRejectSalaryAssignment,
  useResubmitSalaryAssignment,
  useSalaryComponents,
  useSalaryStructures,
  useStatutoryConfigs,
} from '../hooks/usePayrollQueries';
import type { EmployeeSalaryAssignment } from '../types';

type EmployeeSalaryTabKey = 'assign' | 'approve' | 'revisions';

export default function EmployeeSalaryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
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

  const rawTab = searchParams.get('tab') as EmployeeSalaryTabKey | null;
  const activeTab: EmployeeSalaryTabKey =
    rawTab && ['assign', 'approve', 'revisions'].includes(rawTab)
      ? rawTab
      : searchParams.get('status') === 'pending'
      ? 'approve'
      : 'assign';

  const { data: assignments = [] } = useEmployeeAssignments(effectiveOrgId);
  const { data: structures = [] } = useSalaryStructures(effectiveOrgId);
  const { data: components = [] } = useSalaryComponents(effectiveOrgId);
  const { data: statutoryConfig } = useStatutoryConfigs(effectiveOrgId);
  const { data: settings } = usePayrollSettings(effectiveOrgId);

  const approveMutation = useApproveSalaryAssignment();
  const rejectMutation = useRejectSalaryAssignment();
  const resubmitMutation = useResubmitSalaryAssignment();

  const [roster, setRoster] = useState<PayrollUserBasic[]>([]);
  const [selectedPendingIds, setSelectedPendingIds] = useState<string[]>([]);
  const [expandedPreviewId, setExpandedPreviewId] = useState<string | null>(null);
  const [revisionSearch, setRevisionSearch] = useState('');
  const [newRevisionModalOpen, setNewRevisionModalOpen] = useState(false);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);

  const canManagePayroll = canConfigurePayroll || canProcessPayroll;

  useEffect(() => {
    if (!effectiveOrgId) return;
    let active = true;
    fetchHrmsRosterEmployees(effectiveOrgId)
      .then((list) => {
        if (active) setRoster(list);
      })
      .catch((err) => console.error('Failed to load payroll roster:', err));
    return () => {
      active = false;
    };
  }, [effectiveOrgId]);

  const setTab = (nextTab: EmployeeSalaryTabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    next.delete('status');
    setSearchParams(next, { replace: true });
  };

  const pendingAssignments = useMemo(
    () => assignments.filter((a) => a.approval_status === 'pending'),
    [assignments]
  );

  const rejectedAssignments = useMemo(
    () => assignments.filter((a) => a.approval_status === 'rejected'),
    [assignments]
  );

  const approvedDistinctCount = useMemo(
    () => new Set(assignments.filter((a) => a.approval_status === 'approved').map((a) => a.employee_id)).size,
    [assignments]
  );

  // Compute prior assignment delta for revisions view
  const revisionsWithDelta = useMemo(() => {
    const byEmpAsc = new Map<string, EmployeeSalaryAssignment[]>();
    for (const a of assignments) {
      const list = byEmpAsc.get(a.employee_id) || [];
      list.push(a);
      byEmpAsc.set(a.employee_id, list);
    }

    const prevMap = new Map<string, EmployeeSalaryAssignment | null>();
    byEmpAsc.forEach((list) => {
      const sortedAsc = [...list].sort((x, y) =>
        x.effective_from.localeCompare(y.effective_from)
      );
      sortedAsc.forEach((item, idx) => {
        prevMap.set(item.id, idx > 0 ? sortedAsc[idx - 1] : null);
      });
    });

    const q = revisionSearch.trim().toLowerCase();
    return assignments
      .map((item) => {
        const previous = prevMap.get(item.id) || null;
        const currAmt = item.ctc_annual > 0 ? item.ctc_annual : Number(item.gross_monthly || 0) * 12;
        const prevAmt = previous
          ? previous.ctc_annual > 0
            ? previous.ctc_annual
            : Number(previous.gross_monthly || 0) * 12
          : 0;
        const deltaAmt = previous && prevAmt > 0 ? currAmt - prevAmt : null;
        const deltaPct =
          deltaAmt !== null && prevAmt > 0 ? Number(((deltaAmt / prevAmt) * 100).toFixed(1)) : null;

        return { item, previous, deltaAmt, deltaPct };
      })
      .filter(({ item }) => {
        if (!q) return true;
        return (
          (item.employee?.name || '').toLowerCase().includes(q) ||
          (item.employee?.employee_id || '').toLowerCase().includes(q) ||
          (item.employee?.department || '').toLowerCase().includes(q) ||
          (item.structure?.name || '').toLowerCase().includes(q) ||
          (item.revision_reason || '').toLowerCase().includes(q)
        );
      });
  }, [assignments, revisionSearch]);

  const computeAssignmentBreakdown = (assignment: EmployeeSalaryAssignment) => {
    const struct =
      assignment.structure || structures.find((s) => s.id === assignment.structure_id);
    if (!struct) return null;
    const isGrossMode =
      (!assignment.ctc_annual || assignment.ctc_annual === 0) &&
      Boolean(assignment.gross_monthly && assignment.gross_monthly > 0);
    return calculateSalary({
      structure: struct,
      componentsCatalog: components,
      employeeOverrides: assignment.overrides,
      inputMode: isGrossMode ? 'gross' : 'ctc',
      ctcAnnual: assignment.ctc_annual,
      grossMonthly: assignment.gross_monthly || undefined,
      attendanceSummary: {
        daysInMonth: 30,
        paidDays: 30,
        lopDays: 0,
        presentDays: 30,
        leaveDays: 0,
        holidays: 0,
        weeklyOffs: 0,
        overtimeHours: 0,
      },
      statutoryConfig: {
        PF: statutoryConfig?.PF || undefined,
        ESI: statutoryConfig?.ESI || undefined,
        PT: statutoryConfig?.PT || undefined,
      },
      settings: settings || undefined,
      state: assignment.employee?.state || 'Maharashtra',
    });
  };

  const handleApproveOne = async (assignment: EmployeeSalaryAssignment) => {
    if (!effectiveOrgId || !profile?.id || !isAdminApprover) return;
    try {
      await approveMutation.mutateAsync({
        organizationId: effectiveOrgId,
        assignmentId: assignment.id,
        adminUserId: profile.id,
        adminName: profile.name,
      });
      setSelectedPendingIds((prev) => prev.filter((id) => id !== assignment.id));
      await Swal.fire({
        icon: 'success',
        title: 'Salary Assignment Approved',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  const handleRejectOne = async (assignment: EmployeeSalaryAssignment) => {
    if (!effectiveOrgId || !profile?.id || !isAdminApprover) return;
    const { value: reason, isDismissed } = await Swal.fire({
      title: 'Reject Salary Assignment',
      input: 'textarea',
      inputLabel: `Reason for rejecting ${assignment.employee?.name || 'Employee'}'s salary structure`,
      inputPlaceholder: 'Explain required changes...',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Reject Assignment',
      inputValidator: (v) => (!v || v.trim().length < 3 ? 'Enter at least 3 characters' : null),
    });
    if (isDismissed || !reason) return;
    try {
      await rejectMutation.mutateAsync({
        organizationId: effectiveOrgId,
        assignmentId: assignment.id,
        adminUserId: profile.id,
        adminName: profile.name,
        reason,
      });
      setSelectedPendingIds((prev) => prev.filter((id) => id !== assignment.id));
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  };

  const handleResubmitOne = async (assignment: EmployeeSalaryAssignment) => {
    if (!effectiveOrgId || !profile?.id) return;
    try {
      await resubmitMutation.mutateAsync({
        organizationId: effectiveOrgId,
        assignmentId: assignment.id,
        userId: profile.id,
        userName: profile.name,
      });
      await Swal.fire({
        icon: 'success',
        title: 'Resubmitted for Admin Approval',
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Resubmit failed', 'error');
    }
  };

  const handleBulkApproveSelected = async () => {
    if (!effectiveOrgId || !profile?.id || !isAdminApprover || selectedPendingIds.length === 0) return;
    setBulkApproving(true);
    try {
      for (const id of selectedPendingIds) {
        await approveMutation.mutateAsync({
          organizationId: effectiveOrgId,
          assignmentId: id,
          adminUserId: profile.id,
          adminName: profile.name,
        });
      }
      setSelectedPendingIds([]);
      await Swal.fire({
        icon: 'success',
        title: `Approved ${selectedPendingIds.length} Salary Assignment(s)`,
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Bulk Approval Error', err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setBulkApproving(false);
    }
  };

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Employee Salaries..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title="Employee Salary Management"
          subtitle={`${organization?.name || 'Organization'} — Assign Structures, Manage Admin Approvals & Track Compensation Revisions`}
          icon={<i className="fas fa-user-check text-[#0D9488]" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSimulatorOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F4FBF9] border border-[#E2F2EE] text-[#0D9488] text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <i className="fas fa-calculator" />
                <span>CTC Simulator</span>
              </button>
              {canManagePayroll && (
                <button
                  type="button"
                  onClick={() => setNewRevisionModalOpen(true)}
                  disabled={structures.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  <i className="fas fa-plus" />
                  <span>Assign / Revise Salary</span>
                </button>
              )}
            </div>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard
              minimal
              title="Approved Staff"
              value={approvedDistinctCount}
              subtext={`of ${roster.length} roster active`}
              color="emerald"
              onClick={() => setTab('assign')}
            />
            <StatCard
              minimal
              title="Pending Admin Approval"
              value={pendingAssignments.length}
              subtext="Awaiting admin review"
              color="amber"
              onClick={() => setTab('approve')}
            />
            <StatCard
              minimal
              title="Rejected Assignments"
              value={rejectedAssignments.length}
              subtext="Needs HR correction"
              color="rose"
              onClick={() => setTab('approve')}
            />
            <StatCard
              minimal
              title="Total Salary Revisions"
              value={assignments.length}
              subtext="Recorded compensation changes"
              color="info"
              onClick={() => setTab('revisions')}
            />
          </div>
        </PageBanner>

        {/* Sub-Tabs: Assign | Approve | Revisions */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-1.5 inline-flex items-center gap-1 shadow-2xs flex-wrap">
          <button
            type="button"
            onClick={() => setTab('assign')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'assign'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
            }`}
          >
            <i className="fas fa-user-plus text-[11px]" />
            <span>Assign</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('approve')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'approve'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
            }`}
          >
            <i className="fas fa-user-shield text-[11px]" />
            <span>Approve</span>
            {pendingAssignments.length > 0 && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  activeTab === 'approve'
                    ? 'bg-white text-[#0D9488]'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingAssignments.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('revisions')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'revisions'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
            }`}
          >
            <i className="fas fa-history text-[11px]" />
            <span>Revisions ({assignments.length})</span>
          </button>
        </div>

        {/* TAB 1: ASSIGN */}
        {activeTab === 'assign' && (
          <SalaryAssignmentsTab
            organizationId={effectiveOrgId!}
            viewerProfile={profile}
            isAdminApprover={isAdminApprover}
            canManagePayroll={canManagePayroll}
            statutoryConfig={statutoryConfig}
            settings={settings}
            initialStatusFilter={searchParams.get('status') === 'pending' ? 'pending' : 'all'}
          />
        )}

        {/* TAB 2: APPROVE QUEUE */}
        {activeTab === 'approve' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 bg-[#F4FBF9] border-b border-[#E2F2EE] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">
                    Pending Admin Approvals ({pendingAssignments.length})
                  </h3>
                  <p className="text-[11px] text-neutral-500">
                    Review monthly salary breakdowns before approving staff into active payroll runs.
                  </p>
                </div>

                {isAdminApprover && pendingAssignments.length > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedPendingIds(
                          selectedPendingIds.length === pendingAssignments.length
                            ? []
                            : pendingAssignments.map((p) => p.id)
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 cursor-pointer"
                    >
                      {selectedPendingIds.length === pendingAssignments.length
                        ? 'Clear Selection'
                        : 'Select All'}
                    </button>
                    {selectedPendingIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleBulkApproveSelected}
                        disabled={bulkApproving}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <i className="fas fa-check-double mr-1.5" />
                        Approve Selected ({selectedPendingIds.length})
                      </button>
                    )}
                  </div>
                )}
              </div>

              {pendingAssignments.length === 0 ? (
                <div className="p-10 text-center text-xs text-neutral-500 space-y-1.5">
                  <i className="fas fa-check-circle text-2xl text-emerald-500" />
                  <p className="font-semibold text-neutral-700">No pending salary approvals</p>
                  <p>All active salary assignments have been reviewed by Administration.</p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {pendingAssignments.map((item) => {
                    const isChecked = selectedPendingIds.includes(item.id);
                    const isExpanded = expandedPreviewId === item.id;
                    const breakdown = isExpanded ? computeAssignmentBreakdown(item) : null;

                    return (
                      <div key={item.id} className="p-4 space-y-3 hover:bg-neutral-50/50">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {isAdminApprover && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={(e) =>
                                  setSelectedPendingIds((prev) =>
                                    e.target.checked
                                      ? [...prev, item.id]
                                      : prev.filter((x) => x !== item.id)
                                  )
                                }
                                className="mt-1 rounded text-[#0D9488] cursor-pointer"
                              />
                            )}
                            <div>
                              <div className="text-xs font-bold text-neutral-900 flex items-center gap-2 flex-wrap">
                                <span>{item.employee?.name || 'Employee'}</span>
                                {item.employee?.employee_id && (
                                  <span className="font-mono text-[11px] text-neutral-500">
                                    ({item.employee.employee_id})
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                  Pending Approval
                                </span>
                              </div>
                              <div className="text-[11px] text-neutral-600 mt-0.5">
                                Structure: <strong>{item.structure?.name || 'Custom'}</strong> •{' '}
                                {item.ctc_annual > 0
                                  ? `₹${Number(item.ctc_annual).toLocaleString('en-IN')}/yr CTC`
                                  : `₹${Number(item.gross_monthly || 0).toLocaleString('en-IN')}/mo Gross`}{' '}
                                • Effective <span className="font-mono">{item.effective_from.slice(0, 10)}</span>
                              </div>
                              <div className="text-[11px] text-neutral-400 mt-0.5">
                                Submitted by {item.approval_meta?.submitted_by_name || 'HR'}
                                {item.revision_reason ? ` • "${item.revision_reason}"` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPreviewId(isExpanded ? null : item.id)
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
                            >
                              <i className={`fas ${isExpanded ? 'fa-chevron-up' : 'fa-eye'} mr-1`} />
                              {isExpanded ? 'Hide Breakup' : 'Monthly Breakup'}
                            </button>
                            {isAdminApprover && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApproveOne(item)}
                                  disabled={approveMutation.isPending}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <i className="fas fa-check mr-1" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectOne(item)}
                                  disabled={rejectMutation.isPending}
                                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {isExpanded && breakdown && (
                          <div className="ml-0 sm:ml-7 p-3.5 rounded-xl bg-[#F4FBF9] border border-[#E2F2EE] space-y-2.5 text-xs">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <div className="bg-white p-2 rounded-lg border border-[#E2F2EE]">
                                <div className="text-[10px] uppercase text-neutral-400 font-bold">
                                  Monthly Gross
                                </div>
                                <div className="font-mono font-bold text-neutral-900">
                                  ₹{Math.round(breakdown.gross).toLocaleString('en-IN')}
                                </div>
                              </div>
                              <div className="bg-white p-2 rounded-lg border border-[#E2F2EE]">
                                <div className="text-[10px] uppercase text-neutral-400 font-bold">
                                  Deductions
                                </div>
                                <div className="font-mono font-bold text-rose-600">
                                  ₹{Math.round(breakdown.totalDeductions).toLocaleString('en-IN')}
                                </div>
                              </div>
                              <div className="bg-white p-2 rounded-lg border border-[#E2F2EE]">
                                <div className="text-[10px] uppercase text-neutral-400 font-bold">
                                  Employer Share
                                </div>
                                <div className="font-mono font-bold text-amber-700">
                                  ₹{Math.round(breakdown.totalContributions).toLocaleString('en-IN')}
                                </div>
                              </div>
                              <div className="bg-white p-2 rounded-lg border border-[#0D9488]/30">
                                <div className="text-[10px] uppercase text-[#0D9488] font-bold">
                                  Monthly Net Take-Home
                                </div>
                                <div className="font-mono font-extrabold text-emerald-700">
                                  ₹{Math.round(breakdown.netPay).toLocaleString('en-IN')}
                                </div>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                              {breakdown.lines.map((l) => (
                                <div
                                  key={l.componentCode}
                                  className="flex justify-between bg-white px-2.5 py-1 rounded border border-neutral-100"
                                >
                                  <span className="text-neutral-600 truncate pr-2">
                                    {l.componentName}
                                  </span>
                                  <span className="font-mono font-semibold text-neutral-900 shrink-0">
                                    ₹{Math.round(l.amount).toLocaleString('en-IN')}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {rejectedAssignments.length > 0 && (
              <div className="bg-white rounded-2xl border border-rose-200/80 shadow-2xs overflow-hidden">
                <div className="px-4 py-2.5 bg-rose-50 border-b border-rose-200 text-xs font-bold text-rose-800">
                  Rejected Assignments Awaiting HR Correction ({rejectedAssignments.length})
                </div>
                <div className="divide-y divide-neutral-100 text-xs">
                  {rejectedAssignments.map((rej) => (
                    <div key={rej.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-bold text-neutral-900">
                          {rej.employee?.name || 'Employee'} • {rej.structure?.name || 'Custom'}
                        </div>
                        <div className="text-[11px] text-rose-600">
                          Reason: {rej.approval_meta?.reason || 'Rejected by Admin'}
                        </div>
                      </div>
                      {canManagePayroll && (
                        <button
                          type="button"
                          onClick={() => handleResubmitOne(rej)}
                          disabled={resubmitMutation.isPending}
                          className="px-3 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-semibold cursor-pointer"
                        >
                          Resubmit for Approval
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: REVISIONS */}
        {activeTab === 'revisions' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
                <input
                  type="text"
                  value={revisionSearch}
                  onChange={(e) => setRevisionSearch(e.target.value)}
                  placeholder="Search revisions by employee, structure, or revision note..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              {canManagePayroll && (
                <button
                  type="button"
                  onClick={() => setNewRevisionModalOpen(true)}
                  disabled={structures.length === 0}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  + Issue Salary Revision
                </button>
              )}
            </div>

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              {revisionsWithDelta.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  No salary assignments or revisions recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F4FBF9] border-b border-[#E2F2EE] text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                        <th className="py-2.5 px-3.5">Employee</th>
                        <th className="py-2.5 px-3">Structure</th>
                        <th className="py-2.5 px-3">New Compensation</th>
                        <th className="py-2.5 px-3">Revision Delta</th>
                        <th className="py-2.5 px-3">Effective Window</th>
                        <th className="py-2.5 px-3">Reason</th>
                        <th className="py-2.5 px-3.5 text-center">Approval</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs">
                      {revisionsWithDelta.map(({ item, deltaAmt, deltaPct }) => (
                        <tr key={item.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-neutral-900">
                              {item.employee?.name || 'Employee'}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              {item.employee?.employee_id || ''}
                              {item.employee?.department ? ` • ${item.employee.department}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-neutral-800">
                            {item.structure?.name || 'Custom Structure'}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-neutral-900">
                            {item.ctc_annual > 0
                              ? `₹${Number(item.ctc_annual).toLocaleString('en-IN')}/yr`
                              : `₹${Number(item.gross_monthly || 0).toLocaleString('en-IN')}/mo`}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            {deltaAmt === null ? (
                              <span className="text-[11px] text-neutral-400">Initial</span>
                            ) : (
                              <span
                                className={`font-bold ${
                                  deltaAmt >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                {deltaAmt >= 0 ? '+' : ''}
                                ₹{Math.round(deltaAmt).toLocaleString('en-IN')}
                                {deltaPct !== null ? ` (${deltaPct >= 0 ? '+' : ''}${deltaPct}%)` : ''}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-700">
                            {item.effective_from.slice(0, 10)} →{' '}
                            {item.effective_to ? item.effective_to.slice(0, 10) : 'Present'}
                          </td>
                          <td className="py-2.5 px-3 text-neutral-600 max-w-[180px] truncate">
                            {item.revision_reason || '—'}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                item.approval_status === 'approved'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : item.approval_status === 'rejected'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {item.approval_status || 'approved'}
                            </span>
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

        {/* Assign / Revise Salary Modal */}
        <AssignSalaryModal
          isOpen={newRevisionModalOpen}
          onClose={() => setNewRevisionModalOpen(false)}
          organizationId={effectiveOrgId!}
          viewerProfile={profile}
          isAdminApprover={isAdminApprover}
          employees={roster}
          structures={structures}
          components={components}
          statutoryConfig={statutoryConfig}
          settings={settings}
          mode="single"
        />

        {/* Quick CTC Simulator Modal */}
        {simulatorOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">CTC &amp; LOP Simulator</h3>
                  <p className="text-[11px] text-neutral-500">
                    Test CTC packages and pro-rata calculations using active structures &amp; slabs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSimulatorOpen(false)}
                  className="text-neutral-400 hover:text-neutral-700 p-1.5 cursor-pointer"
                >
                  <i className="fas fa-times" />
                </button>
              </div>
              <div className="p-4 sm:p-5 overflow-y-auto bg-neutral-50/40">
                <SalaryCalculatorTab
                  structures={structures}
                  components={components}
                  statutoryConfig={statutoryConfig}
                  settings={settings}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </PayrollAccessGate>
  );
}
