import { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { StatCard } from '@shared/components/StatCards';
import type { CrmUserProfile } from '@shared/types/user';
import type {
  AssignmentApprovalStatus,
  EmployeeSalaryAssignment,
  PayrollSettings,
} from '../types';
import type { StatutoryConfigsMap } from '../api/statutoryConfigService';
import { fetchHrmsRosterEmployees, type PayrollUserBasic } from '../api/payrollUsersHelper';
import {
  useApproveSalaryAssignment,
  useAssignmentHistory,
  useDeleteSalaryAssignment,
  useEmployeeAssignments,
  useRejectSalaryAssignment,
  useResubmitSalaryAssignment,
  useSalaryComponents,
  useSalaryStructures,
} from '../hooks/usePayrollQueries';
import AssignSalaryModal from './AssignSalaryModal';

interface SalaryAssignmentsTabProps {
  organizationId: string;
  viewerProfile: CrmUserProfile | null;
  isAdminApprover: boolean;
  canManagePayroll: boolean;
  statutoryConfig?: StatutoryConfigsMap;
  settings?: PayrollSettings | null;
  initialStatusFilter?: StatusFilter;
}

type StatusFilter = 'all' | 'approved' | 'pending' | 'rejected' | 'unassigned';

function getApprovalBadge(status?: AssignmentApprovalStatus) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
        <i className="fas fa-clock text-[9px]" />
        Pending Admin Approval
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200">
        <i className="fas fa-times-circle text-[9px]" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
      <i className="fas fa-check-circle text-[9px]" />
      Approved
    </span>
  );
}

export default function SalaryAssignmentsTab({
  organizationId,
  viewerProfile,
  isAdminApprover,
  canManagePayroll,
  statutoryConfig,
  settings,
  initialStatusFilter = 'all',
}: SalaryAssignmentsTabProps) {
  const { data: assignments = [], isLoading } = useEmployeeAssignments(organizationId);
  const { data: structures = [] } = useSalaryStructures(organizationId);
  const { data: components = [] } = useSalaryComponents(organizationId);

  const approveMutation = useApproveSalaryAssignment();
  const rejectMutation = useRejectSalaryAssignment();
  const resubmitMutation = useResubmitSalaryAssignment();
  const deleteMutation = useDeleteSalaryAssignment();

  const [roster, setRoster] = useState<PayrollUserBasic[]>([]);
  const [loadingRoster, setLoadingRoster] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatusFilter);

  // Modals / Drawers
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignModalMode, setAssignModalMode] = useState<'single' | 'bulk'>('single');
  const [initialEmpId, setInitialEmpId] = useState<string | null>(null);
  const [editingAssignment, setEditingAssignment] = useState<EmployeeSalaryAssignment | null>(null);
  const [bulkPreselectedIds, setBulkPreselectedIds] = useState<string[]>([]);
  const [historyEmployee, setHistoryEmployee] = useState<PayrollUserBasic | null>(null);

  useEffect(() => {
    let active = true;
    const loadRoster = async () => {
      if (!organizationId) return;
      setLoadingRoster(true);
      try {
        const list = await fetchHrmsRosterEmployees(organizationId);
        if (active) setRoster(list);
      } catch (err) {
        console.error('Failed to load HRMS roster:', err);
      } finally {
        if (active) setLoadingRoster(false);
      }
    };
    void loadRoster();
    return () => {
      active = false;
    };
  }, [organizationId]);

  const { data: historyRows = [] } = useAssignmentHistory(
    organizationId,
    historyEmployee?.id || null
  );

  // Pick current/most recent assignment per employee for today
  const rosterWithAssignment = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    const byEmp = new Map<string, EmployeeSalaryAssignment[]>();

    for (const a of assignments) {
      const list = byEmp.get(a.employee_id) || [];
      list.push(a);
      byEmp.set(a.employee_id, list);
    }

    return roster.map((emp) => {
      const list = byEmp.get(emp.id) || [];
      const current =
        list.find((a) => {
          const from = a.effective_from.slice(0, 10);
          const to = a.effective_to ? a.effective_to.slice(0, 10) : null;
          return from <= today && (!to || to >= today);
        }) || list[0] || null;

      return {
        employee: emp,
        assignment: current,
        totalRevisions: list.length,
      };
    });
  }, [roster, assignments]);

  const stats = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let rejected = 0;
    let unassigned = 0;
    const unassignedIds: string[] = [];

    rosterWithAssignment.forEach(({ employee, assignment }) => {
      if (!assignment) {
        unassigned += 1;
        unassignedIds.push(employee.id);
      } else if (assignment.approval_status === 'pending') {
        pending += 1;
      } else if (assignment.approval_status === 'rejected') {
        rejected += 1;
      } else {
        approved += 1;
      }
    });

    return {
      total: rosterWithAssignment.length,
      approved,
      pending,
      rejected,
      unassigned,
      unassignedIds,
    };
  }, [rosterWithAssignment]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rosterWithAssignment.filter(({ employee, assignment }) => {
      if (statusFilter === 'unassigned' && assignment) return false;
      if (statusFilter === 'approved' && (!assignment || assignment.approval_status !== 'approved')) return false;
      if (statusFilter === 'pending' && (!assignment || assignment.approval_status !== 'pending')) return false;
      if (statusFilter === 'rejected' && (!assignment || assignment.approval_status !== 'rejected')) return false;

      if (q) {
        return (
          employee.name.toLowerCase().includes(q) ||
          (employee.employee_id || '').toLowerCase().includes(q) ||
          (employee.department || '').toLowerCase().includes(q) ||
          (assignment?.structure?.name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rosterWithAssignment, search, statusFilter]);

  const handleApprove = async (assignment: EmployeeSalaryAssignment) => {
    if (!viewerProfile?.id || !isAdminApprover) return;
    try {
      await approveMutation.mutateAsync({
        organizationId,
        assignmentId: assignment.id,
        adminUserId: viewerProfile.id,
        adminName: viewerProfile.name,
      });
      await Swal.fire({
        icon: 'success',
        title: 'Assignment Approved',
        text: `${assignment.employee?.name || 'Employee'}'s salary structure is now approved for payroll.`,
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Approval failed', 'error');
    }
  };

  const handleReject = async (assignment: EmployeeSalaryAssignment) => {
    if (!viewerProfile?.id || !isAdminApprover) return;
    const { value: reason, isDismissed } = await Swal.fire({
      title: `Reject Salary Assignment`,
      input: 'textarea',
      inputLabel: `Reason for rejecting ${assignment.employee?.name || 'Employee'}'s salary assignment`,
      inputPlaceholder: 'Explain what needs revision (minimum 3 characters)...',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Reject Assignment',
      inputValidator: (val) => {
        if (!val || val.trim().length < 3) return 'Please provide a clear rejection reason';
        return null;
      },
    });

    if (isDismissed || !reason) return;

    try {
      await rejectMutation.mutateAsync({
        organizationId,
        assignmentId: assignment.id,
        adminUserId: viewerProfile.id,
        adminName: viewerProfile.name,
        reason,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Rejection failed', 'error');
    }
  };

  const handleResubmit = async (assignment: EmployeeSalaryAssignment) => {
    if (!viewerProfile?.id) return;
    try {
      await resubmitMutation.mutateAsync({
        organizationId,
        assignmentId: assignment.id,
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

  const handleDeleteAssignment = async (assignment: EmployeeSalaryAssignment) => {
    const res = await Swal.fire({
      title: 'Delete Salary Assignment?',
      text: `Remove effective ${assignment.effective_from} assignment for ${assignment.employee?.name || 'this employee'}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Delete',
    });
    if (!res.isConfirmed) return;

    try {
      await deleteMutation.mutateAsync({ organizationId, assignmentId: assignment.id });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* KPI Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <StatCard
          minimal
          title="Active Staff Roster"
          value={stats.total}
          color="primary"
          onClick={() => setStatusFilter('all')}
          isActive={statusFilter === 'all'}
        />
        <StatCard
          minimal
          title="Approved Structures"
          value={stats.approved}
          color="emerald"
          onClick={() => setStatusFilter('approved')}
          isActive={statusFilter === 'approved'}
        />
        <StatCard
          minimal
          title="Pending Admin Approval"
          value={stats.pending}
          color="amber"
          onClick={() => setStatusFilter('pending')}
          isActive={statusFilter === 'pending'}
        />
        <StatCard
          minimal
          title="Rejected"
          value={stats.rejected}
          color="rose"
          onClick={() => setStatusFilter('rejected')}
          isActive={statusFilter === 'rejected'}
        />
        <StatCard
          minimal
          title="Unassigned Staff"
          value={stats.unassigned}
          color="info"
          onClick={() => setStatusFilter('unassigned')}
          isActive={statusFilter === 'unassigned'}
        />
      </div>

      {/* Pending Admin Approval Alert Banner */}
      {stats.pending > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <i className="fas fa-user-shield" />
            </div>
            <div>
              <div className="font-bold">
                {stats.pending} Employee Salary Assignment{stats.pending > 1 ? 's' : ''} Pending Admin Approval
              </div>
              <div className="text-amber-700">
                Payroll runs cannot be approved or locked until assigned salary structures are approved by an Administrator.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'pending' ? 'all' : 'pending')}
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
          >
            {statusFilter === 'pending' ? 'Show All Employees' : 'Filter Pending Queue'}
          </button>
        </div>
      )}

      {/* Search & Action Toolbar */}
      <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search employee name, ID, dept, or structure..."
            className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
          />
        </div>

        {canManagePayroll && (
          <div className="flex items-center gap-2 flex-wrap">
            {stats.unassigned > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingAssignment(null);
                  setInitialEmpId(null);
                  setBulkPreselectedIds(stats.unassignedIds);
                  setAssignModalMode('bulk');
                  setAssignModalOpen(true);
                }}
                disabled={structures.length === 0}
                className="px-3 py-1.5 rounded-lg border border-[#E2F2EE] bg-[#F4FBF9] text-[#0D9488] hover:bg-[#E7F7F3] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <i className="fas fa-users" />
                <span>Bulk Assign Unassigned ({stats.unassigned})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingAssignment(null);
                setInitialEmpId(null);
                setBulkPreselectedIds([]);
                setAssignModalMode('single');
                setAssignModalOpen(true);
              }}
              disabled={structures.length === 0}
              className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <i className="fas fa-plus" />
              <span>Assign / Revise Salary</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Assignments Table */}
      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
        {isLoading || loadingRoster ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            <i className="fas fa-spinner fa-spin mr-2 text-[#0D9488]" />
            Loading employee salary assignments...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-neutral-500">
            No employees match the selected search or status filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F4FBF9] border-b border-[#E2F2EE] text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  <th className="py-2.5 px-3.5">Employee</th>
                  <th className="py-2.5 px-3">Assigned Structure</th>
                  <th className="py-2.5 px-3">Compensation</th>
                  <th className="py-2.5 px-3">Effective Period</th>
                  <th className="py-2.5 px-3">Admin Approval</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {filteredRows.map(({ employee, assignment, totalRevisions }) => {
                  const isGrossMode =
                    assignment &&
                    (!assignment.ctc_annual || assignment.ctc_annual === 0) &&
                    Boolean(assignment.gross_monthly && assignment.gross_monthly > 0);

                  return (
                    <tr key={employee.id} className="hover:bg-neutral-50/70 transition-colors">
                      <td className="py-2.5 px-3.5">
                        <div className="font-semibold text-neutral-900">{employee.name}</div>
                        <div className="text-[11px] text-neutral-500 flex items-center gap-1.5">
                          {employee.employee_id && (
                            <span className="font-mono">{employee.employee_id}</span>
                          )}
                          {employee.department && <span>• {employee.department}</span>}
                        </div>
                      </td>

                      <td className="py-2.5 px-3">
                        {assignment ? (
                          <div>
                            <div className="font-semibold text-neutral-800">
                              {assignment.structure?.name || 'Custom Structure'}
                            </div>
                            {assignment.overrides && assignment.overrides.length > 0 && (
                              <span className="text-[10px] text-[#0D9488] font-medium">
                                +{assignment.overrides.length} employee override
                                {assignment.overrides.length > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-neutral-100 text-neutral-500">
                            Not Assigned
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        {assignment ? (
                          <div>
                            {isGrossMode ? (
                              <div className="font-bold text-neutral-900">
                                ₹{Number(assignment.gross_monthly || 0).toLocaleString('en-IN')}{' '}
                                <span className="text-[10px] font-normal text-neutral-500">/mo (Gross)</span>
                              </div>
                            ) : (
                              <>
                                <div className="font-bold text-neutral-900">
                                  ₹{Number(assignment.ctc_annual || 0).toLocaleString('en-IN')}{' '}
                                  <span className="text-[10px] font-normal text-neutral-500">/yr CTC</span>
                                </div>
                                {assignment.gross_monthly && (
                                  <div className="text-[11px] text-neutral-500">
                                    Gross ~₹{Number(assignment.gross_monthly).toLocaleString('en-IN')}/mo
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-neutral-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        {assignment ? (
                          <div>
                            <div className="font-mono text-[11px] text-neutral-700">
                              {assignment.effective_from.slice(0, 10)} →{' '}
                              {assignment.effective_to ? assignment.effective_to.slice(0, 10) : 'Present'}
                            </div>
                            {assignment.revision_reason && (
                              <div className="text-[10px] text-neutral-400 truncate max-w-[160px]">
                                {assignment.revision_reason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-neutral-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3">
                        {assignment ? (
                          <div className="space-y-1">
                            {getApprovalBadge(assignment.approval_status)}
                            {assignment.approval_status === 'rejected' &&
                              assignment.approval_meta?.reason && (
                                <div
                                  className="text-[10px] text-rose-600 max-w-[200px] truncate"
                                  title={assignment.approval_meta.reason}
                                >
                                  Reason: {assignment.approval_meta.reason}
                                </div>
                              )}
                            {assignment.approval_status === 'approved' &&
                              assignment.approval_meta?.reviewed_by_name && (
                                <div className="text-[10px] text-neutral-400">
                                  By {assignment.approval_meta.reviewed_by_name}
                                </div>
                              )}
                          </div>
                        ) : (
                          <span className="text-neutral-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                          {assignment && assignment.approval_status === 'pending' && isAdminApprover && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApprove(assignment)}
                                disabled={approveMutation.isPending}
                                title="Approve Salary Assignment"
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <i className="fas fa-check text-[10px]" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReject(assignment)}
                                disabled={rejectMutation.isPending}
                                title="Reject Salary Assignment"
                                className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold cursor-pointer"
                              >
                                <i className="fas fa-times text-[10px]" />
                              </button>
                            </>
                          )}

                          {assignment && assignment.approval_status === 'rejected' && canManagePayroll && (
                            <button
                              type="button"
                              onClick={() => handleResubmit(assignment)}
                              disabled={resubmitMutation.isPending}
                              className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold cursor-pointer"
                            >
                              Resubmit
                            </button>
                          )}

                          {canManagePayroll && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAssignment(assignment);
                                setInitialEmpId(employee.id);
                                setAssignModalMode('single');
                                setAssignModalOpen(true);
                              }}
                              disabled={structures.length === 0}
                              title={assignment ? 'Edit Assignment' : 'Assign Salary'}
                              className="px-2.5 py-1 rounded-lg border border-[#E2F2EE] bg-[#F4FBF9] hover:bg-[#E7F7F3] text-[#0D9488] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              {assignment ? 'Revise / Edit' : 'Assign'}
                            </button>
                          )}

                          {assignment && totalRevisions > 0 && (
                            <button
                              type="button"
                              onClick={() => setHistoryEmployee(employee)}
                              title="View Revision History"
                              className="p-1.5 text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg cursor-pointer"
                            >
                              <i className="fas fa-history text-xs" />
                            </button>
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

      {/* Assign / Bulk Assign Modal */}
      <AssignSalaryModal
        isOpen={assignModalOpen}
        onClose={() => {
          setAssignModalOpen(false);
          setEditingAssignment(null);
          setInitialEmpId(null);
          setBulkPreselectedIds([]);
        }}
        organizationId={organizationId}
        viewerProfile={viewerProfile}
        isAdminApprover={isAdminApprover}
        employees={roster}
        structures={structures}
        components={components}
        statutoryConfig={statutoryConfig}
        settings={settings}
        initialEmployeeId={initialEmpId}
        editingAssignment={editingAssignment}
        mode={assignModalMode}
        preselectedEmployeeIds={bulkPreselectedIds}
      />

      {/* Revision History Modal */}
      {historyEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  Salary Revision History — {historyEmployee.name}
                </h3>
                <p className="text-xs text-neutral-500">
                  Chronological salary structure assignments & Admin approval log
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryEmployee(null)}
                className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3">
              {canManagePayroll && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const empId = historyEmployee.id;
                      setHistoryEmployee(null);
                      setEditingAssignment(null);
                      setInitialEmpId(empId);
                      setAssignModalMode('single');
                      setAssignModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                  >
                    + New Salary Revision
                  </button>
                </div>
              )}

              {historyRows.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3.5 rounded-xl border border-neutral-200 bg-white flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-neutral-900">
                        {rev.structure?.name || 'Structure'}
                      </span>
                      {getApprovalBadge(rev.approval_status)}
                    </div>
                    <div className="text-xs text-neutral-700">
                      {rev.ctc_annual > 0
                        ? `Annual CTC: ₹${Number(rev.ctc_annual).toLocaleString('en-IN')}`
                        : `Monthly Gross: ₹${Number(rev.gross_monthly || 0).toLocaleString('en-IN')}`}
                      {' • '}
                      <span className="font-mono">
                        {rev.effective_from.slice(0, 10)} →{' '}
                        {rev.effective_to ? rev.effective_to.slice(0, 10) : 'Present'}
                      </span>
                    </div>
                    {rev.revision_reason && (
                      <div className="text-[11px] text-neutral-500">
                        Note: {rev.revision_reason}
                      </div>
                    )}
                    {rev.approval_status === 'rejected' && rev.approval_meta?.reason && (
                      <div className="text-[11px] text-rose-600">
                        Rejected: {rev.approval_meta.reason}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {rev.approval_status === 'pending' && isAdminApprover && (
                      <button
                        type="button"
                        onClick={() => handleApprove(rev)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {canManagePayroll && rev.approval_status !== 'approved' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAssignment(rev)}
                        className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-lg cursor-pointer"
                        title="Delete Revision"
                      >
                        <i className="fas fa-trash-alt text-xs" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
