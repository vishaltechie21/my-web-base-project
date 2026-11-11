import React, { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import { StatCard } from '@shared/components/StatCards';
import type { CrmUserProfile } from '@shared/types/user';
import type { AdjustmentType, EmployeeLoan } from '../types';
import { findAssignmentForPeriod, getMonthBounds } from '../api/payrollRunService';
import { fetchHrmsRosterEmployees, type PayrollUserBasic } from '../api/payrollUsersHelper';
import {
  useCreateEmployeeLoan,
  useCreatePayrollAdjustment,
  useDeletePayrollAdjustment,
  useEmployeeAssignments,
  useEmployeeLoans,
  useLoanRepayments,
  usePayrollAdjustments,
  useUpdateEmployeeLoan,
} from '../hooks/usePayrollQueries';

interface AdvancesAndAdjustmentsTabProps {
  organizationId: string;
  month: number;
  year: number;
  onMonthYearChange: (m: number, y: number) => void;
  viewerProfile: CrmUserProfile | null;
  canManagePayroll: boolean;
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

export default function AdvancesAndAdjustmentsTab({
  organizationId,
  month,
  year,
  onMonthYearChange,
  viewerProfile,
  canManagePayroll,
}: AdvancesAndAdjustmentsTabProps) {
  const [subTab, setSubTab] = useState<'loans' | 'adjustments'>('loans');
  const [roster, setRoster] = useState<PayrollUserBasic[]>([]);

  const { data: loans = [], isLoading: loadingLoans } = useEmployeeLoans(organizationId);
  const { data: assignments = [] } = useEmployeeAssignments(organizationId);
  const { data: adjustments = [], isLoading: loadingAdjustments } = usePayrollAdjustments(
    organizationId,
    month,
    year
  );

  const createLoanMutation = useCreateEmployeeLoan();
  const updateLoanMutation = useUpdateEmployeeLoan();
  const createAdjMutation = useCreatePayrollAdjustment();
  const deleteAdjMutation = useDeletePayrollAdjustment();

  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [loanEmpId, setLoanEmpId] = useState('');
  const [loanPrincipal, setLoanPrincipal] = useState('');
  const [loanEmi, setLoanEmi] = useState('');
  const [loanStartMonth, setLoanStartMonth] = useState(month);
  const [loanStartYear, setLoanStartYear] = useState(year);
  const [loanReason, setLoanReason] = useState('');
  const [repaymentLoan, setRepaymentLoan] = useState<EmployeeLoan | null>(null);

  const [adjModalOpen, setAdjModalOpen] = useState(false);
  const [adjEmpId, setAdjEmpId] = useState('');
  const [adjType, setAdjType] = useState<AdjustmentType>('earning');
  const [adjLabel, setAdjLabel] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  useEffect(() => {
    let active = true;
    fetchHrmsRosterEmployees(organizationId)
      .then((list) => {
        if (active) setRoster(list);
      })
      .catch((e) => console.error(e));
    return () => {
      active = false;
    };
  }, [organizationId]);

  const adjEligibleRoster = useMemo(() => {
    const { monthStart, monthEnd } = getMonthBounds(month, year);
    return roster.filter((emp) => {
      const a = findAssignmentForPeriod(assignments, emp.id, monthStart, monthEnd);
      return Boolean(a && a.approval_status !== 'rejected');
    });
  }, [roster, assignments, month, year]);

  const loanEligibleRoster = useMemo(() => {
    const runBounds = getMonthBounds(month, year);
    const startBounds = getMonthBounds(loanStartMonth, loanStartYear);
    return roster.filter((emp) => {
      const aRun = findAssignmentForPeriod(assignments, emp.id, runBounds.monthStart, runBounds.monthEnd);
      if (aRun && aRun.approval_status !== 'rejected') return true;
      const aStart = findAssignmentForPeriod(
        assignments,
        emp.id,
        startBounds.monthStart,
        startBounds.monthEnd
      );
      return Boolean(aStart && aStart.approval_status !== 'rejected');
    });
  }, [roster, assignments, month, year, loanStartMonth, loanStartYear]);

  useEffect(() => {
    if (loanEligibleRoster.length === 0) {
      setLoanEmpId('');
    } else if (!loanEligibleRoster.some((e) => e.id === loanEmpId)) {
      setLoanEmpId(loanEligibleRoster[0].id);
    }
  }, [loanEligibleRoster, loanEmpId]);

  useEffect(() => {
    if (adjEligibleRoster.length === 0) {
      setAdjEmpId('');
    } else if (!adjEligibleRoster.some((e) => e.id === adjEmpId)) {
      setAdjEmpId(adjEligibleRoster[0].id);
    }
  }, [adjEligibleRoster, adjEmpId]);

  const { data: repayments = [], isLoading: loadingRepayments } = useLoanRepayments(
    repaymentLoan?.id || null
  );

  const loanStats = useMemo(() => {
    const active = loans.filter((l) => l.status === 'active');
    const principalTotal = loans.reduce((s, l) => s + l.principal, 0);
    const outstandingTotal = loans.reduce((s, l) => s + l.outstanding, 0);
    const monthlyRecovery = active.reduce((s, l) => s + Math.min(l.emi, l.outstanding), 0);
    return {
      activeCount: active.length,
      principalTotal,
      outstandingTotal,
      monthlyRecovery,
    };
  }, [loans]);

  const adjStats = useMemo(() => {
    const earnings = adjustments
      .filter((a) => a.type === 'earning')
      .reduce((s, a) => s + a.amount, 0);
    const deductions = adjustments
      .filter((a) => a.type === 'deduction')
      .reduce((s, a) => s + a.amount, 0);
    return { count: adjustments.length, earnings, deductions };
  }, [adjustments]);

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createLoanMutation.mutateAsync({
        organizationId,
        payload: {
          employee_id: loanEmpId,
          principal: Number(loanPrincipal),
          emi: Number(loanEmi),
          outstanding: Number(loanPrincipal),
          start_month: loanStartMonth,
          start_year: loanStartYear,
          reason: loanReason.trim() || 'Salary Advance',
        },
      });
      setLoanModalOpen(false);
      setLoanPrincipal('');
      setLoanEmi('');
      setLoanReason('');
      await Swal.fire({
        icon: 'success',
        title: 'Advance / Loan Created',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to create loan', 'error');
    }
  };

  const handleCreateAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdjMutation.mutateAsync({
        organizationId,
        payload: {
          employee_id: adjEmpId,
          month,
          year,
          label: adjLabel.trim(),
          type: adjType,
          amount: Number(adjAmount),
          reason: adjReason.trim(),
          status: 'pending',
          created_by: viewerProfile?.id || null,
        },
      });
      setAdjModalOpen(false);
      setAdjLabel('');
      setAdjAmount('');
      setAdjReason('');
      await Swal.fire({
        icon: 'success',
        title: 'Adjustment Added',
        text: `Will automatically apply in ${MONTH_NAMES[month - 1]} ${year} payroll run.`,
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to create adjustment', 'error');
    }
  };

  const handleLoanStatusChange = async (loan: EmployeeLoan, nextStatus: 'active' | 'paused' | 'closed') => {
    try {
      await updateLoanMutation.mutateAsync({
        organizationId,
        loanId: loan.id,
        updates: {
          status: nextStatus,
          ...(nextStatus === 'closed' ? { outstanding: 0 } : {}),
        },
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const handleDeleteAdj = async (adjId: string) => {
    const res = await Swal.fire({
      title: 'Delete Pending Adjustment?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Delete',
    });
    if (!res.isConfirmed) return;
    try {
      await deleteAdjMutation.mutateAsync({ organizationId, adjustmentId: adjId });
    } catch (err: unknown) {
      await Swal.fire('Cannot Delete', err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-tab Switcher & Period Selector */}
      <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="inline-flex rounded-xl bg-[#F4FBF9] border border-[#E2F2EE] p-1">
          <button
            type="button"
            onClick={() => setSubTab('loans')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === 'loans' ? 'bg-[#0D9488] text-white shadow-2xs' : 'text-neutral-700'
            }`}
          >
            <i className="fas fa-hand-holding-usd" />
            <span>Salary Advances & Loans ({loans.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('adjustments')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              subTab === 'adjustments' ? 'bg-[#0D9488] text-white shadow-2xs' : 'text-neutral-700'
            }`}
          >
            <i className="fas fa-sliders-h" />
            <span>Monthly Bonuses & Adjustments ({adjustments.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'adjustments' && (
            <div className="flex items-center gap-1.5">
              <select
                value={month}
                onChange={(e) => onMonthYearChange(Number(e.target.value), year)}
                className="px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded-lg bg-white"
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
                className="px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded-lg bg-white"
              >
                {[year - 1, year, year + 1].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {canManagePayroll && subTab === 'loans' && (
            <button
              type="button"
              onClick={() => {
                setLoanStartMonth(month);
                setLoanStartYear(year);
                setLoanModalOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fas fa-plus" />
              <span>Issue Advance / Loan</span>
            </button>
          )}

          {canManagePayroll && subTab === 'adjustments' && (
            <button
              type="button"
              onClick={() => setAdjModalOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <i className="fas fa-plus" />
              <span>Add Monthly Adjustment</span>
            </button>
          )}
        </div>
      </div>

      {/* LOANS VIEW */}
      {subTab === 'loans' && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard minimal title="Active Advances" value={loanStats.activeCount} color="primary" />
            <StatCard
              minimal
              title="Total Disbursed"
              value={`₹${Math.round(loanStats.principalTotal).toLocaleString('en-IN')}`}
              color="info"
            />
            <StatCard
              minimal
              title="Remaining Balance"
              value={`₹${Math.round(loanStats.outstandingTotal).toLocaleString('en-IN')}`}
              color="amber"
            />
            <StatCard
              minimal
              title="Monthly EMI Pool"
              value={`₹${Math.round(loanStats.monthlyRecovery).toLocaleString('en-IN')}`}
              color="emerald"
            />
          </div>

          <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
            {loadingLoans ? (
              <div className="p-8 text-center text-xs text-neutral-500">Loading advances...</div>
            ) : loans.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                No salary advances or loans recorded. Active EMIs automatically deduct during monthly payroll processing without pushing Net Pay negative.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F4FBF9] border-b border-[#E2F2EE] text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      <th className="py-2.5 px-3.5">Employee</th>
                      <th className="py-2.5 px-3">Principal</th>
                      <th className="py-2.5 px-3">Monthly EMI</th>
                      <th className="py-2.5 px-3">Recovery Progress</th>
                      <th className="py-2.5 px-3">Start Period</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-xs">
                    {loans.map((loan) => {
                      const recovered = Math.max(0, loan.principal - loan.outstanding);
                      const pct = loan.principal > 0 ? Math.min(100, Math.round((recovered / loan.principal) * 100)) : 0;

                      return (
                        <tr key={loan.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3.5">
                            <div className="font-semibold text-neutral-900">
                              {loan.employee?.name || 'Employee'}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              {loan.reason || 'Salary Advance'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold">
                            ₹{loan.principal.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-semibold text-[#0D9488]">
                            ₹{loan.emi.toLocaleString('en-IN')}/mo
                          </td>
                          <td className="py-2.5 px-3 min-w-[160px]">
                            <div className="flex justify-between text-[10px] mb-1">
                              <span className="text-neutral-500">
                                Left: ₹{loan.outstanding.toLocaleString('en-IN')}
                              </span>
                              <span className="font-bold text-emerald-700">{pct}%</span>
                            </div>
                            <div className="w-full h-1.5 bg-neutral-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0D9488] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {MONTH_NAMES[loan.start_month - 1]?.slice(0, 3)} {loan.start_year}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                loan.status === 'active'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : loan.status === 'paused'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-neutral-200 text-neutral-600'
                              }`}
                            >
                              {loan.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setRepaymentLoan(loan)}
                                title="Repayment Ledger"
                                className="px-2 py-1 rounded-lg bg-[#F4FBF9] text-[#0D9488] border border-[#E2F2EE] text-[11px] font-semibold cursor-pointer"
                              >
                                Ledger
                              </button>
                              {canManagePayroll && loan.status === 'active' && (
                                <button
                                  type="button"
                                  onClick={() => handleLoanStatusChange(loan, 'paused')}
                                  className="px-2 py-1 rounded-lg bg-amber-50 text-amber-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Pause
                                </button>
                              )}
                              {canManagePayroll && loan.status === 'paused' && (
                                <button
                                  type="button"
                                  onClick={() => handleLoanStatusChange(loan, 'active')}
                                  className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                                >
                                  Resume
                                </button>
                              )}
                              {canManagePayroll && loan.status !== 'closed' && (
                                <button
                                  type="button"
                                  onClick={() => handleLoanStatusChange(loan, 'closed')}
                                  className="px-2 py-1 rounded-lg bg-neutral-100 text-neutral-600 text-[11px] font-semibold cursor-pointer"
                                >
                                  Close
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
        </>
      )}

      {/* ADJUSTMENTS VIEW */}
      {subTab === 'adjustments' && (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <StatCard minimal title="Total Adjustments" value={adjStats.count} color="primary" />
            <StatCard
              minimal
              title="One-Time Additions"
              value={`+₹${Math.round(adjStats.earnings).toLocaleString('en-IN')}`}
              color="emerald"
            />
            <StatCard
              minimal
              title="One-Time Deductions"
              value={`-₹${Math.round(adjStats.deductions).toLocaleString('en-IN')}`}
              color="rose"
            />
          </div>

          <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
            {loadingAdjustments ? (
              <div className="p-8 text-center text-xs text-neutral-500">Loading adjustments...</div>
            ) : adjustments.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                No one-time bonuses, arrears, reimbursements, or custom deductions added for{' '}
                <strong>
                  {MONTH_NAMES[month - 1]} {year}
                </strong>
                .
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F4FBF9] border-b border-[#E2F2EE] text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                      <th className="py-2.5 px-3.5">Employee</th>
                      <th className="py-2.5 px-3">Adjustment Label & Reason</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-center">Status</th>
                      {canManagePayroll && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-xs">
                    {adjustments.map((adj) => (
                      <tr key={adj.id} className="hover:bg-neutral-50/70">
                        <td className="py-2.5 px-3.5">
                          <div className="font-semibold text-neutral-900">
                            {adj.employee?.name || 'Employee'}
                          </div>
                          {adj.employee?.department && (
                            <div className="text-[11px] text-neutral-500">{adj.employee.department}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-neutral-800">{adj.label}</div>
                          <div className="text-[11px] text-neutral-500">{adj.reason}</div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              adj.type === 'earning'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {adj.type}
                          </span>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-mono font-bold ${
                            adj.type === 'earning' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {adj.type === 'earning' ? '+' : '-'}₹{adj.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              adj.status === 'applied'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {adj.status}
                          </span>
                        </td>
                        {canManagePayroll && (
                          <td className="py-2.5 px-3.5 text-right">
                            {adj.status !== 'applied' ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteAdj(adj.id)}
                                className="p-1.5 text-neutral-400 hover:text-rose-600 rounded-lg cursor-pointer"
                                title="Delete Pending Adjustment"
                              >
                                <i className="fas fa-trash-alt" />
                              </button>
                            ) : (
                              <span className="text-[10px] text-neutral-400">Locked</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Create Loan Modal */}
      {loanModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-neutral-900">Issue Employee Salary Advance / Loan</h3>
              <button
                type="button"
                onClick={() => setLoanModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <form onSubmit={handleCreateLoan} className="p-5 space-y-3 text-xs overflow-y-auto">
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Employee (Salary Structure Assigned)
                </label>
                <select
                  value={loanEmpId}
                  onChange={(e) => setLoanEmpId(e.target.value)}
                  required
                  disabled={loanEligibleRoster.length === 0}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white disabled:bg-neutral-50"
                >
                  {loanEligibleRoster.length === 0 ? (
                    <option value="">No employees with assigned salary structure</option>
                  ) : (
                    loanEligibleRoster.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} {e.employee_id ? `(${e.employee_id})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Principal Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={loanPrincipal}
                    onChange={(e) => setLoanPrincipal(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Monthly EMI (₹)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={loanEmi}
                    onChange={(e) => setLoanEmi(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Recovery Start Month</label>
                  <select
                    value={loanStartMonth}
                    onChange={(e) => setLoanStartMonth(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white"
                  >
                    {MONTH_NAMES.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Recovery Start Year</label>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={loanStartYear}
                    onChange={(e) => setLoanStartYear(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Reason / Reference</label>
                <input
                  type="text"
                  value={loanReason}
                  onChange={(e) => setLoanReason(e.target.value)}
                  placeholder="e.g. Medical Emergency Advance"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLoanModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createLoanMutation.isPending || loanEligibleRoster.length === 0}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save Advance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Adjustment Modal */}
      {adjModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden">
            <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-neutral-900">
                Add Adjustment ({MONTH_NAMES[month - 1]} {year})
              </h3>
              <button
                type="button"
                onClick={() => setAdjModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <form onSubmit={handleCreateAdjustment} className="p-5 space-y-3 text-xs overflow-y-auto">
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Employee (Salary Structure Assigned)
                </label>
                <select
                  value={adjEmpId}
                  onChange={(e) => setAdjEmpId(e.target.value)}
                  required
                  disabled={adjEligibleRoster.length === 0}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white disabled:bg-neutral-50"
                >
                  {adjEligibleRoster.length === 0 ? (
                    <option value="">No employees with assigned salary structure</option>
                  ) : (
                    adjEligibleRoster.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} {e.employee_id ? `(${e.employee_id})` : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Type</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as AdjustmentType)}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white"
                  >
                    <option value="earning">Earning (Bonus / Arrears)</option>
                    <option value="deduction">One-time Deduction</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Payslip Line Label</label>
                <input
                  type="text"
                  required
                  value={adjLabel}
                  onChange={(e) => setAdjLabel(e.target.value)}
                  placeholder="e.g. Q3 Performance Bonus / Notice Recovery"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Reason / Audit Notes</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  placeholder="Detailed justification"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdjModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-neutral-200 text-neutral-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createAdjMutation.isPending || adjEligibleRoster.length === 0}
                  className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  Save Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Repayment Ledger Modal */}
      {repaymentLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  EMI Recovery Ledger — {repaymentLoan.employee?.name}
                </h3>
                <p className="text-xs text-neutral-500">
                  Principal ₹{repaymentLoan.principal.toLocaleString('en-IN')} • Outstanding ₹
                  {repaymentLoan.outstanding.toLocaleString('en-IN')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRepaymentLoan(null)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <div className="p-5 max-h-80 overflow-y-auto space-y-2 text-xs">
              {loadingRepayments ? (
                <div className="text-center py-4 text-neutral-500">Loading ledger...</div>
              ) : repayments.length === 0 ? (
                <div className="text-center py-6 text-neutral-500">
                  No EMI recoveries recorded yet. Recoveries post automatically when a monthly payroll run is Locked or Paid.
                </div>
              ) : (
                repayments.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-2.5 rounded-xl border border-neutral-200 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-neutral-800">
                        {rep.notes || 'Payroll EMI Recovery'}
                      </div>
                      <div className="text-[11px] text-neutral-400 font-mono">
                        {rep.repayment_date}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-emerald-700">
                      -₹{rep.amount.toLocaleString('en-IN')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
