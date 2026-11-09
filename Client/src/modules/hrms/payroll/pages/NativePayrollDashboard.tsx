import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { usePermissions } from '@core/auth/permissions-context';
import Loader from '@shared/components/Loader';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import {
  useEmployeeAssignments,
  usePayrollAuditLogs,
  usePayrollRuns,
  usePayrollSettings,
  useSalaryComponents,
  useSalaryStructures,
  useStatutoryConfigs,
} from '../hooks/usePayrollQueries';
import MonthlyProcessingTab from '../components/MonthlyProcessingTab';
import SalaryAssignmentsTab from '../components/SalaryAssignmentsTab';
import SalaryStructuresTab from '../components/SalaryStructuresTab';
import SalaryComponentsTab from '../components/SalaryComponentsTab';
import AdvancesAndAdjustmentsTab from '../components/AdvancesAndAdjustmentsTab';
import SalaryCalculatorTab from '../components/SalaryCalculatorTab';
import PayrollSettingsTab from '../components/PayrollSettingsTab';

type PayrollTabKey =
  | 'processing'
  | 'assignments'
  | 'structures'
  | 'components'
  | 'advances'
  | 'calculator'
  | 'settings';

const TAB_ITEMS: Array<{ key: PayrollTabKey; label: string; icon: string }> = [
  { key: 'processing', label: 'Monthly Processing', icon: 'fas fa-play-circle' },
  { key: 'assignments', label: 'Assign & Approve Salaries', icon: 'fas fa-user-check' },
  { key: 'structures', label: 'Salary Structures', icon: 'fas fa-layer-group' },
  { key: 'components', label: 'Salary Components', icon: 'fas fa-cubes' },
  { key: 'advances', label: 'Advances & Adjustments', icon: 'fas fa-hand-holding-usd' },
  { key: 'calculator', label: 'CTC Simulator', icon: 'fas fa-calculator' },
  { key: 'settings', label: 'Settings & Slabs', icon: 'fas fa-cog' },
];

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

export default function NativePayrollDashboard() {
  const { data: profile, loading: profileLoading } = useProfile();
  const { organization, organizationId, loading: orgLoading } = useHRMSOrganization();
  const { hasPermission } = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as PayrollTabKey) || 'processing';
  const validTabKeys = TAB_ITEMS.map((t) => t.key);
  const activeTab: PayrollTabKey = validTabKeys.includes(initialTab) ? initialTab : 'processing';

  const now = new Date();
  const [month, setMonth] = useState<number>(() => {
    const qm = Number(searchParams.get('month'));
    return qm >= 1 && qm <= 12 ? qm : now.getMonth() + 1;
  });
  const [year, setYear] = useState<number>(() => {
    const qy = Number(searchParams.get('year'));
    return qy >= 2000 && qy <= 2100 ? qy : now.getFullYear();
  });
  const [auditOpen, setAuditOpen] = useState(false);

  const isAdminApprover = Boolean(
    profile?.role === 'administrator' ||
      profile?.role === 'organization' ||
      hasPermission('approve_payroll_admin') ||
      hasPermission('approve_payroll_org')
  );

  const hasAnyHrPayrollPerm = Boolean(
    hasPermission('manage_payroll_management') ||
      hasPermission('view_payroll') ||
      hasPermission('generate_payroll') ||
      hasPermission('configure_payroll') ||
      hasPermission('approve_payroll_admin') ||
      hasPermission('approve_payroll_org')
  );

  const hasPayrollAccess =
    isAdminApprover ||
    hasAnyHrPayrollPerm ||
    (profile?.role !== 'hr' && hasAnyHrPayrollPerm);

  const canConfigurePayroll = Boolean(
    isAdminApprover || hasPermission('configure_payroll') || hasPermission('manage_payroll_management')
  );

  const canProcessPayroll = Boolean(
    isAdminApprover || hasPermission('generate_payroll') || hasPermission('manage_payroll_management')
  );

  const effectiveOrgId = hasPayrollAccess ? organizationId : null;

  const { data: settings } = usePayrollSettings(effectiveOrgId);
  const { data: statutoryConfig } = useStatutoryConfigs(effectiveOrgId);
  const { data: components = [] } = useSalaryComponents(effectiveOrgId);
  const { data: structures = [] } = useSalaryStructures(effectiveOrgId);
  const { data: assignments = [] } = useEmployeeAssignments(effectiveOrgId);
  const { data: runs = [] } = usePayrollRuns(effectiveOrgId);
  const { data: auditLogs = [] } = usePayrollAuditLogs(auditOpen ? effectiveOrgId : null, 40);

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
      selectedRunNet: selectedRun?.total_net || 0,
      selectedRunStatus: selectedRun?.status || 'not_started',
      approvedEmployeesCount: activeAssignments.size,
      pendingApprovals,
      activeStructuresCount,
    };
  }, [assignments, runs, structures, month, year]);

  const setTab = (nextTab: PayrollTabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const handleMonthYearChange = (nextMonth: number, nextYear: number) => {
    setMonth(nextMonth);
    setYear(nextYear);
    const next = new URLSearchParams(searchParams);
    next.set('month', String(nextMonth));
    next.set('year', String(nextYear));
    setSearchParams(next, { replace: true });
  };

  if (profileLoading || (profile?.role === 'administrator' && orgLoading)) {
    return <Loader label="Loading Payroll Workspace..." />;
  }

  if (!hasPayrollAccess) {
    return (
      <div className="mx-auto w-full max-w-4xl py-12 px-4">
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-2 shadow-2xs">
          <i className="fas fa-lock text-3xl text-rose-500" />
          <h2 className="text-lg font-bold text-neutral-900">Payroll Access Restricted</h2>
          <p className="text-xs text-neutral-500 max-w-md mx-auto">
            You do not currently have payroll permissions assigned. Contact your Organization Administrator to grant view, processing, or approval rights.
          </p>
        </div>
      </div>
    );
  }

  if (!effectiveOrgId) {
    return (
      <div className="mx-auto w-full max-w-4xl py-12 px-4">
        <div className="bg-[#F4FBF9] rounded-2xl border border-[#E2F2EE] p-8 text-center space-y-2 shadow-2xs">
          <i className="fas fa-building text-3xl text-[#0D9488]" />
          <h2 className="text-lg font-bold text-neutral-900">No Organization Selected</h2>
          <p className="text-xs text-neutral-500">
            Select an organization from the HRMS switcher to configure and process payroll.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
      <PageBanner
        title="Payroll Management"
        subtitle={`${organization?.name || 'Organization'} — Salary Components, Structures, Admin Approvals, Attendance & Payslips`}
        icon={<i className="fas fa-calculator text-[#0D9488]" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E2F2EE] text-xs font-bold text-[#0D9488] shadow-2xs">
              <i className="fas fa-calendar-alt mr-1.5" />
              {MONTH_SHORT[month - 1]} {year}
            </span>
            {kpis.pendingApprovals > 0 && (
              <button
                type="button"
                onClick={() => setTab('assignments')}
                className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold shadow-2xs cursor-pointer"
              >
                <i className="fas fa-clock mr-1.5" />
                {kpis.pendingApprovals} Salary Approval{kpis.pendingApprovals > 1 ? 's' : ''} Pending
              </button>
            )}
            <button
              type="button"
              onClick={() => setAuditOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-700 text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <i className="fas fa-shield-alt mr-1.5 text-[#0D9488]" />
              Audit Trail
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatCard
            minimal
            title={`${MONTH_SHORT[month - 1]} Net Payout`}
            value={`₹${Math.round(kpis.selectedRunNet).toLocaleString('en-IN')}`}
            subtext={kpis.selectedRunStatus.replace(/_/g, ' ').toUpperCase()}
            color="emerald"
          />
          <StatCard
            minimal
            title="Approved Staff Assigned"
            value={kpis.approvedEmployeesCount}
            subtext="Ready for payroll run"
            color="primary"
          />
          <StatCard
            minimal
            title="Pending Admin Approvals"
            value={kpis.pendingApprovals}
            subtext="Salary assignments in queue"
            color="amber"
            onClick={() => setTab('assignments')}
          />
          <StatCard
            minimal
            title="Structures & Components"
            value={`${kpis.activeStructuresCount} / ${components.length}`}
            subtext="Active templates / components"
            color="info"
            onClick={() => setTab('structures')}
          />
        </div>
      </PageBanner>

      {/* Navigation Tabs */}
      <div className="bg-white rounded-2xl border border-neutral-200/80 p-1.5 flex items-center gap-1 overflow-x-auto shadow-2xs">
        {TAB_ITEMS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTab(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#0D9488] text-white shadow-xs'
                  : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
              }`}
            >
              <i className={`${tab.icon} text-[11px]`} />
              <span>{tab.label}</span>
              {tab.key === 'assignments' && kpis.pendingApprovals > 0 && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    isActive ? 'bg-white text-[#0D9488]' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {kpis.pendingApprovals}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div>
        {activeTab === 'processing' && (
          <MonthlyProcessingTab
            organizationId={effectiveOrgId}
            month={month}
            year={year}
            onMonthYearChange={handleMonthYearChange}
            onGoToAssignments={() => setTab('assignments')}
            viewerProfile={profile}
            isAdminApprover={isAdminApprover}
            canProcessPayroll={canProcessPayroll}
          />
        )}

        {activeTab === 'assignments' && (
          <SalaryAssignmentsTab
            organizationId={effectiveOrgId}
            viewerProfile={profile}
            isAdminApprover={isAdminApprover}
            canManagePayroll={canConfigurePayroll || canProcessPayroll}
            statutoryConfig={statutoryConfig}
            settings={settings}
          />
        )}

        {activeTab === 'structures' && (
          <SalaryStructuresTab
            organizationId={effectiveOrgId}
            canConfigure={canConfigurePayroll}
            statutoryConfig={statutoryConfig}
            settings={settings}
          />
        )}

        {activeTab === 'components' && (
          <SalaryComponentsTab organizationId={effectiveOrgId} canConfigure={canConfigurePayroll} />
        )}

        {activeTab === 'advances' && (
          <AdvancesAndAdjustmentsTab
            organizationId={effectiveOrgId}
            month={month}
            year={year}
            onMonthYearChange={handleMonthYearChange}
            viewerProfile={profile}
            canManagePayroll={canProcessPayroll || canConfigurePayroll}
          />
        )}

        {activeTab === 'calculator' && (
          <SalaryCalculatorTab
            structures={structures}
            components={components}
            statutoryConfig={statutoryConfig}
            settings={settings}
          />
        )}

        {activeTab === 'settings' && (
          <PayrollSettingsTab
            organizationId={effectiveOrgId}
            viewerProfile={profile}
            canConfigure={canConfigurePayroll}
          />
        )}
      </div>

      {/* Audit Trail Modal */}
      {auditOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden">
            <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <i className="fas fa-shield-alt text-[#0D9488]" />
                <div>
                  <h3 className="text-sm font-bold text-neutral-900">Payroll Audit Trail</h3>
                  <p className="text-[11px] text-neutral-500">
                    Immutable log of salary assignments, Admin approvals, run locks, reopens & rule updates
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAuditOpen(false)}
                className="text-neutral-400 hover:text-neutral-700 p-1 cursor-pointer"
              >
                <i className="fas fa-times" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 p-4 space-y-1 text-xs">
              {auditLogs.length === 0 ? (
                <div className="py-10 text-center text-neutral-400">No audit records logged yet.</div>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 text-[#0D9488] font-mono text-[10px] font-bold">
                          {log.action}
                        </span>
                        <span className="text-neutral-600 font-semibold">{log.entity}</span>
                      </div>
                      {log.new_value && (
                        <div className="text-[11px] text-neutral-500 font-mono mt-1 break-all">
                          {JSON.stringify(log.new_value)}
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                      {new Date(log.at).toLocaleString()}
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
