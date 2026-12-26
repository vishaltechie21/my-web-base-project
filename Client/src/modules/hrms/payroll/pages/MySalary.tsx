import { useState } from 'react';
import { useProfile } from '@shared/hooks/useProfile';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { isHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly';
import Loader from '@shared/components/Loader';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import {
  useActiveSalaryAssignment,
  useEmployeePayslipHistory,
  usePayrollSettings,
  useSalaryComponents,
  useSalaryStructures,
  useStatutoryConfigs,
} from '../hooks/usePayrollQueries';
import SalaryCalculatorTab from '../components/SalaryCalculatorTab';
import EmployeePayrollView from './EmployeePayrollView';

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

export default function MySalary({ embedded = false }: { embedded?: boolean } = {}) {
  const { data: profile, loading: profileLoading } = useProfile();
  const { organizationId, loading: orgLoading } = useHRMSOrganization();
  const [tab, setTab] = useState<'payslips' | 'simulator'>('payslips');

  const isTeamOnly = isHrmsTeamOnly(profile);
  const effectiveOrgId = profile && !isTeamOnly ? organizationId : null;

  const { data: payslips = [] } = useEmployeePayslipHistory(effectiveOrgId, profile?.id || null);
  const { data: assignment } = useActiveSalaryAssignment(effectiveOrgId, profile?.id || null);
  const { data: structures = [] } = useSalaryStructures(effectiveOrgId);
  const { data: components = [] } = useSalaryComponents(effectiveOrgId);
  const { data: statutoryConfig } = useStatutoryConfigs(effectiveOrgId);
  const { data: settings } = usePayrollSettings(effectiveOrgId);

  if (profileLoading || orgLoading) {
    return <Loader label="Loading your salary records..." />;
  }

  if (!profile) {
    return null;
  }

  if (isTeamOnly) {
    return (
      <div className="mx-auto w-full max-w-4xl py-12 px-4">
        <div className="bg-white rounded-2xl border border-neutral-200 p-8 text-center space-y-2">
          <i className="fas fa-user-shield text-3xl text-neutral-400" />
          <h2 className="text-lg font-bold text-neutral-900">Team-Only HRMS Account</h2>
          <p className="text-xs text-neutral-500">
            Personal salary self-service is hidden for team-only management accounts.
          </p>
        </div>
      </div>
    );
  }

  const latestPayslip = payslips[0] || null;
  const latestMonthLabel = latestPayslip
    ? `${MONTH_SHORT[(latestPayslip.run.month || 1) - 1]} ${latestPayslip.run.year}`
    : 'No payout yet';

  const packageValue = assignment
    ? assignment.ctc_annual > 0
      ? `₹${Math.round(assignment.ctc_annual).toLocaleString('en-IN')}/yr`
      : `₹${Math.round(assignment.gross_monthly || 0).toLocaleString('en-IN')}/mo`
    : 'Not Assigned';

  return (
    <div className={embedded ? 'w-full space-y-4' : 'mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4'}>
      {embedded ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <StatCard
            minimal
            title="Latest Net Pay"
            value={latestPayslip ? `₹${Math.round(latestPayslip.net_pay || 0).toLocaleString('en-IN')}` : '—'}
            subtext={latestMonthLabel}
            color="emerald"
          />
          <StatCard
            minimal
            title="Latest Gross Earnings"
            value={latestPayslip ? `₹${Math.round(latestPayslip.gross || 0).toLocaleString('en-IN')}` : '—'}
            subtext={latestPayslip ? `${latestPayslip.paid_days} paid days` : 'Pending first run'}
            color="primary"
          />
          <StatCard
            minimal
            title="Assigned Package"
            value={packageValue}
            subtext={assignment?.structure?.name || 'Awaiting HR assignment'}
            color="info"
          />
          <StatCard
            minimal
            title="Released Payslips"
            value={payslips.length}
            subtext="Ready for preview & PDF"
            color="amber"
          />
        </div>
      ) : (
        <PageBanner
          title="My Monthly Salary & Payslips"
          subtitle={`Compensation package, attendance-adjusted monthly salary breakup & downloadable PDF payslips for ${profile.name}`}
          icon={<i className="fas fa-wallet text-[#0D9488]" />}
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard
              minimal
              title="Latest Net Pay"
              value={latestPayslip ? `₹${Math.round(latestPayslip.net_pay || 0).toLocaleString('en-IN')}` : '—'}
              subtext={latestMonthLabel}
              color="emerald"
            />
            <StatCard
              minimal
              title="Latest Gross Earnings"
              value={latestPayslip ? `₹${Math.round(latestPayslip.gross || 0).toLocaleString('en-IN')}` : '—'}
              subtext={latestPayslip ? `${latestPayslip.paid_days} paid days` : 'Pending first run'}
              color="primary"
            />
            <StatCard
              minimal
              title="Assigned Package"
              value={packageValue}
              subtext={assignment?.structure?.name || 'Awaiting HR assignment'}
              color="info"
            />
            <StatCard
              minimal
              title="Released Payslips"
              value={payslips.length}
              subtext="Ready for preview & PDF"
              color="amber"
            />
          </div>
        </PageBanner>
      )}

      {/* Switcher */}
      <div className="bg-white rounded-2xl border border-neutral-200/80 p-1.5 inline-flex items-center gap-1 shadow-2xs">
        <button
          type="button"
          onClick={() => setTab('payslips')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
            tab === 'payslips'
              ? 'bg-[#0D9488] text-white shadow-xs'
              : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
          }`}
        >
          <i className="fas fa-file-invoice-dollar" />
          <span>My Payslips & Structure</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('simulator')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
            tab === 'simulator'
              ? 'bg-[#0D9488] text-white shadow-xs'
              : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
          }`}
        >
          <i className="fas fa-calculator" />
          <span>CTC & LOP Simulator</span>
        </button>
      </div>

      {tab === 'payslips' ? (
        <EmployeePayrollView
          employee={profile}
          viewerProfile={profile}
          organizationIdOverride={effectiveOrgId}
          selfServiceOnly
        />
      ) : (
        <SalaryCalculatorTab
          structures={structures}
          components={components}
          statutoryConfig={statutoryConfig}
          settings={settings}
        />
      )}
    </div>
  );
}
