import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import PayrollAccessGate from '../components/PayrollAccessGate';
import SalaryComponentsTab from '../components/SalaryComponentsTab';
import SalaryStructuresTab from '../components/SalaryStructuresTab';
import SalaryCalculatorTab from '../components/SalaryCalculatorTab';
import { usePayrollAccess } from '../hooks/usePayrollAccess';
import {
  useEmployeeAssignments,
  usePayrollSettings,
  useSalaryComponents,
  useSalaryStructures,
  useStatutoryConfigs,
} from '../hooks/usePayrollQueries';

type SetupTabKey = 'components' | 'structures';

export default function SalarySetupPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    organization,
    effectiveOrgId,
    loading,
    hasPayrollAccess,
    canConfigurePayroll,
  } = usePayrollAccess();

  const tabParam = searchParams.get('tab');
  const activeTab: SetupTabKey = tabParam === 'structures' ? 'structures' : 'components';
  const [simulatorOpen, setSimulatorOpen] = useState(
    () => searchParams.get('simulator') === 'open'
  );

  const { data: components = [] } = useSalaryComponents(effectiveOrgId);
  const { data: structures = [] } = useSalaryStructures(effectiveOrgId);
  const { data: assignments = [] } = useEmployeeAssignments(effectiveOrgId);
  const { data: statutoryConfig } = useStatutoryConfigs(effectiveOrgId);
  const { data: settings } = usePayrollSettings(effectiveOrgId);

  const setTab = (nextTab: SetupTabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const stats = useMemo(() => {
    const statutoryCount = components.filter((c) => c.is_statutory).length;
    const activeStructures = structures.filter((s) => s.is_active).length;
    const assignedStaffCount = new Set(
      assignments.filter((a) => a.approval_status === 'approved').map((a) => a.employee_id)
    ).size;
    return {
      totalComponents: components.length,
      statutoryCount,
      activeStructures,
      totalStructures: structures.length,
      assignedStaffCount,
    };
  }, [components, structures, assignments]);

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Salary Setup..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title="Salary Setup"
          subtitle={`${organization?.name || 'Organization'} — Configure Salary Components & CTC / Gross Structures`}
          icon={<i className="fas fa-layer-group text-[#0D9488]" />}
          actions={
            <button
              type="button"
              onClick={() => setSimulatorOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-[#F4FBF9] border border-[#E2F2EE] text-[#0D9488] text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
            >
              <i className="fas fa-calculator" />
              <span>Open CTC Simulator</span>
            </button>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard
              minimal
              title="Salary Components"
              value={stats.totalComponents}
              subtext="Earnings, deductions & contributions"
              color="primary"
              onClick={() => setTab('components')}
            />
            <StatCard
              minimal
              title="Statutory Rules Linked"
              value={stats.statutoryCount}
              subtext="PF, ESI & PT components"
              color="info"
              onClick={() => setTab('components')}
            />
            <StatCard
              minimal
              title="Salary Structures"
              value={`${stats.activeStructures} / ${stats.totalStructures}`}
              subtext="Active / total templates"
              color="emerald"
              onClick={() => setTab('structures')}
            />
            <StatCard
              minimal
              title="Employees Mapped"
              value={stats.assignedStaffCount}
              subtext="With approved structures"
              color="amber"
            />
          </div>
        </PageBanner>

        {/* Strictly 2 Tabs: Components + Structures */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-1.5 inline-flex items-center gap-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab('components')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'components'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
            }`}
          >
            <i className="fas fa-cubes text-[11px]" />
            <span>Components ({stats.totalComponents})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('structures')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'structures'
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-neutral-600 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
            }`}
          >
            <i className="fas fa-layer-group text-[11px]" />
            <span>Structures ({stats.totalStructures})</span>
          </button>
        </div>

        {activeTab === 'components' ? (
          <SalaryComponentsTab
            organizationId={effectiveOrgId!}
            canConfigure={canConfigurePayroll}
          />
        ) : (
          <SalaryStructuresTab
            organizationId={effectiveOrgId!}
            canConfigure={canConfigurePayroll}
            statutoryConfig={statutoryConfig}
            settings={settings}
          />
        )}

        {/* Quick CTC Simulator Drawer/Modal for Testing Structures */}
        {simulatorOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
              <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <i className="fas fa-calculator text-[#0D9488]" />
                  <div>
                    <h3 className="text-sm font-bold text-neutral-900">CTC &amp; Structure Simulator</h3>
                    <p className="text-[11px] text-neutral-500">
                      Preview exact monthly salary breakup across structures, days, and LOP scenarios
                    </p>
                  </div>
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
