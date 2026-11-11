import { useSearchParams } from 'react-router-dom';
import PageBanner from '@shared/components/ui/PageBanner';
import PayrollAccessGate from '../components/PayrollAccessGate';
import PayrollSettingsTab, { type SettingsSection } from '../components/PayrollSettingsTab';
import { usePayrollAccess } from '../hooks/usePayrollAccess';

const VALID_SECTIONS: SettingsSection[] = ['statutory', 'general', 'templates'];

export default function PayrollSettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    profile,
    organization,
    effectiveOrgId,
    loading,
    hasPayrollAccess,
    canConfigurePayroll,
  } = usePayrollAccess();

  const rawSection = searchParams.get('section') as SettingsSection | null;
  const activeSection: SettingsSection =
    rawSection && VALID_SECTIONS.includes(rawSection) ? rawSection : 'statutory';

  const handleSectionChange = (nextSection: SettingsSection) => {
    const next = new URLSearchParams(searchParams);
    next.set('section', nextSection);
    setSearchParams(next, { replace: true });
  };

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Payroll Settings..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title="Payroll Settings"
          subtitle={`${organization?.name || 'Organization'} — Statutory Slabs (PF, ESI, PT), Pay Rules & Payslip Template`}
          icon={<i className="fas fa-cog text-[#0D9488]" />}
        />

        {!canConfigurePayroll && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-800 flex items-center gap-2">
            <i className="fas fa-eye" />
            <span>
              View-only mode: Contact your Organization Administrator to modify statutory rates, pay rules, or payslip templates.
            </span>
          </div>
        )}

        <PayrollSettingsTab
          organizationId={effectiveOrgId!}
          viewerProfile={profile}
          canConfigure={canConfigurePayroll}
          activeSection={activeSection}
          onSectionChange={handleSectionChange}
        />
      </div>
    </PayrollAccessGate>
  );
}
