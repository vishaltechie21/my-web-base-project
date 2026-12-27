import { useMemo } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import PayrollAccessGate from '../components/PayrollAccessGate';
import PayrollPeriodPicker from '../components/PayrollPeriodPicker';
import { usePayrollAccess } from '../hooks/usePayrollAccess';
import { buildPayrollPath, MONTH_NAMES, MONTH_SHORT, usePayrollPeriod } from '../hooks/usePayrollPeriod';
import {
  useEmployeeAssignments,
  usePayrollPreChecks,
  usePayrollRuns,
  useSalaryComponents,
  useSalaryStructures,
} from '../hooks/usePayrollQueries';
import type { PayrollRunStatus } from '../types';

const STATUS_BADGE: Record<PayrollRunStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-neutral-100 text-neutral-700 border-neutral-200' },
  calculated: { label: 'Calculated', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  under_review: { label: 'Under Review', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  approved: { label: 'Approved', cls: 'bg-teal-50 text-[#0D9488] border-[#E2F2EE]' },
  locked: { label: 'Closed / Locked', cls: 'bg-neutral-800 text-white border-neutral-800' },
  paid: { label: 'Paid & Closed', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

const STEPPER_SUMMARY = [
  { key: 'attendance', label: 'Attendance', icon: 'fas fa-calendar-check' },
  { key: 'inputs', label: 'Inputs', icon: 'fas fa-hand-holding-usd' },
  { key: 'calculate', label: 'Calculate', icon: 'fas fa-calculator' },
  { key: 'approve', label: 'Approve', icon: 'fas fa-user-shield' },
  { key: 'pay', label: 'Pay', icon: 'fas fa-university' },
  { key: 'close', label: 'Close', icon: 'fas fa-lock' },
];

function getCompletedStepIndex(status?: PayrollRunStatus): number {
  switch (status) {
    case 'calculated':
      return 2;
    case 'under_review':
      return 3;
    case 'approved':
      return 4;
    case 'locked':
    case 'paid':
      return 5;
    case 'draft':
    default:
      return 0;
  }
}

export default function NativePayrollDashboard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { month, year, setMonthYear } = usePayrollPeriod();
  const {
    organization,
    effectiveOrgId,
    loading,
    hasPayrollAccess,
  } = usePayrollAccess();

  const { data: components = [] } = useSalaryComponents(effectiveOrgId);
  const { data: structures = [] } = useSalaryStructures(effectiveOrgId);
  const { data: assignments = [] } = useEmployeeAssignments(effectiveOrgId);
  const { data: runs = [] } = usePayrollRuns(effectiveOrgId);
  const { data: precheck } = usePayrollPreChecks(effectiveOrgId, month, year);

  const kpis = useMemo(() => {
    const activeAssignments = new Set<string>();
    let pendingApprovals = 0;
    const seenEmpPending = new Set<string>();

    assignments.forEach((a) => {
      if (a.approval_status === 'pending' && !seenEmpPending.has(a.employee_id)) {
        seenEmpPending.add(a.employee_id);
        pendingApprovals += 1;
      }
      if (a.approval_status === 'approved') {
        activeAssignments.add(a.employee_id);
      }
    });

    const selectedRun = runs.find((r) => r.month === month && r.year === year) || null;
    const activeStructuresCount = structures.filter((s) => s.is_active).length;

    return {
      selectedRun,
      selectedRunNet: selectedRun?.total_net || 0,
      selectedRunStatus: selectedRun?.status || null,
      approvedEmployeesCount: activeAssignments.size,
      pendingApprovals,
      activeStructuresCount,
    };
  }, [assignments, runs, structures, month, year]);

  // Backward-compatible redirects if any bookmark uses old ?tab=... params
  const legacyTab = searchParams.get('tab');
  if (legacyTab === 'processing') {
    return <Navigate to={buildPayrollPath('/hrms/payroll/monthly-run', month, year)} replace />;
  }
  if (legacyTab === 'advances') {
    return (
      <Navigate
        to={buildPayrollPath('/hrms/payroll/monthly-run', month, year, { step: 'inputs' })}
        replace
      />
    );
  }
  if (legacyTab === 'assignments') {
    return <Navigate to="/hrms/payroll/employee-salary" replace />;
  }
  if (legacyTab === 'structures') {
    return <Navigate to="/hrms/payroll/masters/salary-setup?tab=structures" replace />;
  }
  if (legacyTab === 'components') {
    return <Navigate to="/hrms/payroll/masters/salary-setup?tab=components" replace />;
  }
  if (legacyTab === 'calculator') {
    return <Navigate to="/hrms/payroll/masters/salary-setup?simulator=open" replace />;
  }
  if (legacyTab === 'settings') {
    return <Navigate to="/hrms/payroll/masters/settings" replace />;
  }

  const completedStepIdx = getCompletedStepIndex(kpis.selectedRun?.status);

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Payroll Dashboard..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title="Payroll Dashboard"
          subtitle={`${organization?.name || 'Organization'} — Monthly Payout Health, Approval Queue & Compliance Overview`}
          icon={<i className="fas fa-chart-pie text-primary" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PayrollPeriodPicker month={month} year={year} onChange={setMonthYear} />
              <button
                type="button"
                onClick={() => navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year))}
                className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <i className="fas fa-play-circle" />
                <span>{kpis.selectedRun ? 'Continue Monthly Run' : 'Start Monthly Run'}</span>
              </button>
            </div>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard
              minimal
              title={`${MONTH_SHORT[month - 1]} Net Payout`}
              value={`₹${Math.round(kpis.selectedRunNet).toLocaleString('en-IN')}`}
              subtext={
                kpis.selectedRunStatus
                  ? kpis.selectedRunStatus.replace(/_/g, ' ').toUpperCase()
                  : 'NOT STARTED'
              }
              color="emerald"
              onClick={() => navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year))}
            />
            <StatCard
              minimal
              title="Approved Staff Assigned"
              value={kpis.approvedEmployeesCount}
              subtext="Ready for payroll run"
              color="primary"
              onClick={() => navigate('/hrms/payroll/employee-salary')}
            />
            <StatCard
              minimal
              title="Pending Admin Approvals"
              value={kpis.pendingApprovals}
              subtext="Salary structures awaiting sign-off"
              color="amber"
              onClick={() => navigate('/hrms/payroll/employee-salary?tab=approve')}
            />
            <StatCard
              minimal
              title="Structures & Components"
              value={`${kpis.activeStructuresCount} / ${components.length}`}
              subtext="Masters configured"
              color="info"
              onClick={() => navigate('/hrms/payroll/masters/salary-setup')}
            />
          </div>
        </PageBanner>

        {/* Overview & Navigation Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Selected Month Run Pipeline */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200/80 p-4 sm:p-5 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-neutral-900">
                  {MONTH_NAMES[month - 1]} {year} Payroll Cycle
                </h2>
                <p className="text-xs text-neutral-500">
                  Step-by-step progress across Attendance, Inputs, Calculation, Approval, Payment &amp; Close
                </p>
              </div>
              {kpis.selectedRun ? (
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    STATUS_BADGE[kpis.selectedRun.status].cls
                  }`}
                >
                  {STATUS_BADGE[kpis.selectedRun.status].label}
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-neutral-100 text-neutral-600 border border-neutral-200">
                  Not Initiated
                </span>
              )}
            </div>

            {/* Clickable 6-step pipeline */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {STEPPER_SUMMARY.map((st, idx) => {
                const isDone = Boolean(kpis.selectedRun) && idx <= completedStepIdx;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() =>
                      navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year, { step: st.key }))
                    }
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isDone
                        ? 'bg-primary-50 border-primary/40 text-primary-700 hover:bg-primary-100'
                        : 'bg-neutral-50/70 border-neutral-200 text-neutral-600 hover:bg-primary-50 hover:border-primary-100'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="w-5 h-5 rounded-full bg-white border border-current/20 flex items-center justify-center text-[10px] font-bold">
                        {isDone ? <i className="fas fa-check text-[9px]" /> : idx + 1}
                      </span>
                      <i className={`${st.icon} text-xs opacity-80`} />
                    </div>
                    <div className="text-[11px] font-bold truncate">{st.label}</div>
                  </button>
                );
              })}
            </div>

            {/* Period Financial Totals */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/70">
                <div className="text-[10px] font-bold uppercase text-neutral-400">Earned Gross</div>
                <div className="text-sm font-extrabold text-neutral-900 font-mono mt-0.5">
                  ₹{Math.round(kpis.selectedRun?.total_gross || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/70">
                <div className="text-[10px] font-bold uppercase text-neutral-400">Deductions</div>
                <div className="text-sm font-extrabold text-rose-600 font-mono mt-0.5">
                  ₹{Math.round(kpis.selectedRun?.total_deductions || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/70">
                <div className="text-[10px] font-bold uppercase text-neutral-400">Employer Cost</div>
                <div className="text-sm font-extrabold text-amber-700 font-mono mt-0.5">
                  ₹{Math.round(kpis.selectedRun?.total_contributions || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-primary-50 border border-primary-100">
                <div className="text-[10px] font-bold uppercase text-primary">Processed Staff</div>
                <div className="text-sm font-extrabold text-neutral-900 font-mono mt-0.5">
                  {kpis.selectedRun?.employee_count || 0}
                </div>
              </div>
            </div>

            {/* Readiness Blockers & Alerts */}
            {precheck && (
              <div className="space-y-2">
                {precheck.blockers.length > 0 && (
                  <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200 text-xs flex flex-wrap items-center justify-between gap-2">
                    <div className="text-rose-800 space-y-0.5">
                      <div className="font-bold flex items-center gap-1.5">
                        <i className="fas fa-exclamation-triangle" />
                        {precheck.blockers.length} Pre-Payroll Action{precheck.blockers.length > 1 ? 's' : ''} Needed
                      </div>
                      <div className="text-[11px] text-rose-700">
                        {precheck.blockers.map((b) => b.message).join(' ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/hrms/payroll/employee-salary')}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Resolve Salaries →
                    </button>
                  </div>
                )}
                {precheck.warnings.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px]">
                      <i className="fas fa-info-circle mr-1.5" />
                      {precheck.warnings[0].message}
                      {precheck.warnings.length > 1 && ` (+${precheck.warnings.length - 1} more checks)`}
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[10px] font-bold">
                      {precheck.holidayCount} Holidays Configured
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quick Links Tile Menu */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200/80 p-4 sm:p-5 space-y-3 shadow-2xs">
            <h2 className="text-sm font-bold text-neutral-900">Payroll Workspace Modules</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {[
                {
                  title: 'Monthly Run',
                  desc: '6-step workflow: Attendance → Inputs → Calculate → Approve → Pay → Close',
                  icon: 'fas fa-play-circle',
                  to: buildPayrollPath('/hrms/payroll/monthly-run', month, year),
                },
                {
                  title: 'Employee Salary',
                  desc: 'Assign structures, Admin approval queue & revision history',
                  icon: 'fas fa-user-check',
                  badge: kpis.pendingApprovals > 0 ? `${kpis.pendingApprovals} pending` : undefined,
                  to: '/hrms/payroll/employee-salary',
                },
                {
                  title: 'Payslips',
                  desc: 'Preview employee payslips, inspect traces & batch download PDFs',
                  icon: 'fas fa-file-invoice-dollar',
                  to: buildPayrollPath('/hrms/payroll/payslips', month, year),
                },
                {
                  title: 'Statutory & Audit Reports',
                  desc: 'PF ECR, ESI return, State PT, Bank Advice NEFT & Audit Log',
                  icon: 'fas fa-chart-line',
                  to: buildPayrollPath('/hrms/payroll/reports', month, year),
                },
                {
                  title: 'Masters: Salary Setup',
                  desc: `${components.length} components & ${structures.length} salary structures`,
                  icon: 'fas fa-layer-group',
                  to: '/hrms/payroll/masters/salary-setup',
                },
                {
                  title: 'Masters: Settings',
                  desc: 'PF/ESI/PT slabs, Pay Rules & Payslip PDF template branding',
                  icon: 'fas fa-sliders-h',
                  to: '/hrms/payroll/masters/settings',
                },
              ].map((card) => (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => navigate(card.to)}
                  className="p-2.5 rounded-xl border border-neutral-200/80 hover:border-primary hover:bg-primary-50 transition-all text-left flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-primary-50 border border-primary-100 text-primary flex items-center justify-center shrink-0 group-hover:bg-white">
                      <i className={`${card.icon} text-xs`} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-neutral-900 flex items-center gap-1.5">
                        <span>{card.title}</span>
                        {card.badge && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            {card.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate">{card.desc}</div>
                    </div>
                  </div>
                  <i className="fas fa-chevron-right text-[10px] text-neutral-300 group-hover:text-primary" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Recent Payroll Runs History */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 shadow-2xs overflow-hidden">
          <div className="px-4 py-3 border-b border-neutral-100 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-neutral-900">Recent Payroll Runs</h3>
              <p className="text-[11px] text-neutral-500">
                Historical monthly runs across your organization
              </p>
            </div>
            <span className="text-xs font-semibold text-neutral-500">{runs.length} total runs</span>
          </div>

          {runs.length === 0 ? (
            <div className="p-10 text-center text-xs text-neutral-500 space-y-2">
              <p>No monthly payroll runs have been processed yet.</p>
              <button
                type="button"
                onClick={() => navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year))}
                className="px-4 py-2 rounded-xl bg-primary text-white font-semibold cursor-pointer"
              >
                Start {MONTH_NAMES[month - 1]} {year} Payroll Run
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    <th className="py-2.5 px-4">Period</th>
                    <th className="py-2.5 px-3 text-center">Employees</th>
                    <th className="py-2.5 px-3 text-right">Earned Gross</th>
                    <th className="py-2.5 px-3 text-right">Deductions</th>
                    <th className="py-2.5 px-3 text-right">Net Payable</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-4 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {runs.slice(0, 12).map((r) => {
                    const badge = STATUS_BADGE[r.status] || STATUS_BADGE.draft;
                    return (
                      <tr key={r.id} className="hover:bg-neutral-50/70">
                        <td className="py-2.5 px-4 font-bold text-neutral-900">
                          {MONTH_NAMES[r.month - 1]} {r.year}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono">{r.employee_count}</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          ₹{Math.round(r.total_gross).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono text-rose-600">
                          ₹{Math.round(r.total_deductions).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-700">
                          ₹{Math.round(r.total_net).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(buildPayrollPath('/hrms/payroll/monthly-run', r.month, r.year))}
                              className="px-2.5 py-1 rounded-lg bg-primary-50 hover:bg-primary-100 border border-primary-100 text-primary-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Run
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(buildPayrollPath('/hrms/payroll/payslips', r.month, r.year))}
                              className="px-2 py-1 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Payslips
                            </button>
                            <button
                              type="button"
                              onClick={() => navigate(buildPayrollPath('/hrms/payroll/reports', r.month, r.year))}
                              className="px-2 py-1 rounded-lg border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-[11px] font-semibold cursor-pointer"
                            >
                              Reports
                            </button>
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
      </div>
    </PayrollAccessGate>
  );
}
