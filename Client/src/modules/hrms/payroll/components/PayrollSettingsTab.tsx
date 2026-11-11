import React, { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import type { CrmUserProfile } from '@shared/types/user';
import type {
  DaysBasis,
  ESIConfig,
  PayCycle,
  PayslipTemplate,
  PayslipTemplateLayout,
  PFConfig,
  PTConfig,
  RoundingRule,
} from '../types';
import {
  useCreatePayslipTemplate,
  useDeletePayslipTemplate,
  usePayrollSettings,
  usePayslipTemplates,
  useSaveStatutoryConfig,
  useStatutoryConfigs,
  useUpdatePayrollSettings,
  useUpdatePayslipTemplate,
} from '../hooks/usePayrollQueries';

export type SettingsSection = 'statutory' | 'general' | 'templates';

interface PayrollSettingsTabProps {
  organizationId: string;
  viewerProfile: CrmUserProfile | null;
  canConfigure: boolean;
  activeSection?: SettingsSection;
  onSectionChange?: (section: SettingsSection) => void;
}

const DEFAULT_LAYOUT: PayslipTemplateLayout = {
  header: { showLogo: true, companyName: true, showAddress: true, primaryColor: '#0D9488' },
  employeeDetails: {
    showPan: true,
    showUan: true,
    showEsi: true,
    showBank: true,
    showDoj: true,
    showDepartment: true,
    showDesignation: true,
  },
  attendance: {
    showPresent: true,
    showLop: true,
    showHolidays: true,
    showWeeklyOffs: true,
    showTotalDays: true,
  },
  earnings: { title: 'Earnings', showArrears: true },
  deductions: { title: 'Deductions' },
  contributions: { title: 'Employer Statutory Contributions', show: true },
  netPay: { showInWords: true, currencySymbol: 'INR ' },
  footer: {
    note: 'This is a computer-generated electronic payslip and does not require a physical signature.',
    showSignatory: false,
    signatoryLabel: 'Authorized Signatory',
  },
};

export default function PayrollSettingsTab({
  organizationId,
  viewerProfile,
  canConfigure,
  activeSection,
  onSectionChange,
}: PayrollSettingsTabProps) {
  const [internalSection, setInternalSection] = useState<SettingsSection>('statutory');
  const section = activeSection ?? internalSection;
  const setSection = (next: SettingsSection) => {
    setInternalSection(next);
    onSectionChange?.(next);
  };

  const { data: settings } = usePayrollSettings(organizationId);
  const { data: statutory } = useStatutoryConfigs(organizationId);
  const { data: templates = [] } = usePayslipTemplates(organizationId);

  const updateSettingsMut = useUpdatePayrollSettings();
  const saveStatutoryMut = useSaveStatutoryConfig();
  const createTplMut = useCreatePayslipTemplate();
  const updateTplMut = useUpdatePayslipTemplate();
  const deleteTplMut = useDeletePayslipTemplate();

  // General Settings State
  const [fyStart, setFyStart] = useState('4');
  const [payCycle, setPayCycle] = useState<PayCycle>('monthly');
  const [daysBasis, setDaysBasis] = useState<DaysBasis>('calendar');
  const [roundingRule, setRoundingRule] = useState<RoundingRule>('round_half_up');
  const [roundNetWhole, setRoundNetWhole] = useState(true);
  const [payDay, setPayDay] = useState('1');
  const [lopFromAttendance, setLopFromAttendance] = useState(true);
  const [includeWoAsPaid, setIncludeWoAsPaid] = useState(true);
  const [currency, setCurrency] = useState('INR');

  // Statutory State
  const [pfConfig, setPfConfig] = useState<PFConfig>({
    ee_rate_percent: 12,
    er_rate_percent: 12,
    wage_ceiling: 15000,
    eps_rate_percent: 8.33,
    epf_diff_rate_percent: 3.67,
    edli_rate_percent: 0.5,
    admin_rate_percent: 0.5,
    allow_actual_wage: false,
  });
  const [esiConfig, setEsiConfig] = useState<ESIConfig>({
    ee_rate_percent: 0.75,
    er_rate_percent: 3.25,
    wage_ceiling: 21000,
    round_rule: 'round_up_to_next_rupee',
  });
  const [ptJson, setPtJson] = useState('');

  // Template Editor State
  const [editingTpl, setEditingTpl] = useState<PayslipTemplate | null>(null);
  const [tplName, setTplName] = useState('');
  const [tplLayout, setTplLayout] = useState<PayslipTemplateLayout>(DEFAULT_LAYOUT);
  const [tplDefault, setTplDefault] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setFyStart(String(settings.financial_year_start_month || 4));
    setPayCycle(settings.pay_cycle || 'monthly');
    setDaysBasis(settings.days_basis || 'calendar');
    setRoundingRule(settings.rounding_rule || 'round_half_up');
    setRoundNetWhole(settings.round_net_to_whole_rupee ?? true);
    setPayDay(String(settings.pay_day || 1));
    setLopFromAttendance(settings.lop_from_attendance ?? true);
    setIncludeWoAsPaid(settings.include_weekly_off_as_paid ?? true);
    setCurrency(settings.currency || 'INR');
  }, [settings]);

  useEffect(() => {
    if (statutory?.PF?.config) setPfConfig(statutory.PF.config);
    if (statutory?.ESI?.config) setEsiConfig(statutory.ESI.config);
    if (statutory?.PT?.config) {
      setPtJson(JSON.stringify(statutory.PT.config, null, 2));
    } else {
      setPtJson(
        JSON.stringify(
          {
            states: {
              Maharashtra: {
                male_slabs: [
                  { min_gross: 0, max_gross: 7500, tax: 0 },
                  { min_gross: 7501, max_gross: 10000, tax: 175 },
                  { min_gross: 10001, max_gross: null, tax: 200, february_tax: 300 },
                ],
                female_slabs: [
                  { min_gross: 0, max_gross: 25000, tax: 0 },
                  { min_gross: 25001, max_gross: null, tax: 200, february_tax: 300 },
                ],
              },
              Karnataka: {
                slabs: [
                  { min_gross: 0, max_gross: 14999, tax: 0 },
                  { min_gross: 15000, max_gross: null, tax: 200 },
                ],
              },
            },
          } satisfies PTConfig,
          null,
          2
        )
      );
    }
  }, [statutory]);

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettingsMut.mutateAsync({
        organizationId,
        userId: viewerProfile?.id || null,
        updates: {
          financial_year_start_month: Number(fyStart) || 4,
          pay_cycle: payCycle,
          days_basis: daysBasis,
          rounding_rule: roundingRule,
          round_net_to_whole_rupee: roundNetWhole,
          pay_day: Math.min(31, Math.max(1, Number(payDay) || 1)),
          lop_from_attendance: lopFromAttendance,
          include_weekly_off_as_paid: includeWoAsPaid,
          currency: currency.trim() || 'INR',
        },
      });
      await Swal.fire({
        icon: 'success',
        title: 'Payroll Rules Saved',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Save failed', 'error');
    }
  };

  const handleSaveStatutory = async (type: 'PF' | 'ESI' | 'PT') => {
    try {
      let configObj: Record<string, unknown> = {};
      if (type === 'PF') configObj = pfConfig as unknown as Record<string, unknown>;
      if (type === 'ESI') configObj = esiConfig as unknown as Record<string, unknown>;
      if (type === 'PT') configObj = JSON.parse(ptJson) as Record<string, unknown>;

      await saveStatutoryMut.mutateAsync({
        organizationId,
        type,
        config: configObj,
        userId: viewerProfile?.id || null,
      });
      await Swal.fire({
        icon: 'success',
        title: `${type} Compliance Rules Updated`,
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire(
        'Validation Error',
        err instanceof Error ? err.message : 'Invalid statutory config or JSON syntax',
        'error'
      );
    }
  };

  const startEditTemplate = (tpl?: PayslipTemplate) => {
    if (tpl) {
      setEditingTpl(tpl);
      setTplName(tpl.name);
      setTplDefault(tpl.is_default);
      setTplLayout({
        ...DEFAULT_LAYOUT,
        ...tpl.layout,
        header: { ...DEFAULT_LAYOUT.header, ...(tpl.layout?.header || {}) },
        employeeDetails: { ...DEFAULT_LAYOUT.employeeDetails, ...(tpl.layout?.employeeDetails || {}) },
        attendance: { ...DEFAULT_LAYOUT.attendance, ...(tpl.layout?.attendance || {}) },
        contributions: { ...DEFAULT_LAYOUT.contributions, ...(tpl.layout?.contributions || {}) },
        netPay: { ...DEFAULT_LAYOUT.netPay, ...(tpl.layout?.netPay || {}) },
        footer: { ...DEFAULT_LAYOUT.footer, ...(tpl.layout?.footer || {}) },
      });
    } else {
      setEditingTpl(null);
      setTplName('Custom Payslip Layout');
      setTplDefault(templates.length === 0);
      setTplLayout(DEFAULT_LAYOUT);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTpl) {
        await updateTplMut.mutateAsync({
          id: editingTpl.id,
          organizationId,
          updates: { name: tplName.trim(), layout: tplLayout, is_default: tplDefault },
        });
      } else {
        await createTplMut.mutateAsync({
          organizationId,
          template: { name: tplName.trim(), layout: tplLayout, is_default: tplDefault },
        });
      }
      setEditingTpl(null);
      setTplName('');
      await Swal.fire({
        icon: 'success',
        title: 'Payslip Template Saved',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to save template', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="bg-white rounded-2xl border border-neutral-200/80 p-1.5 inline-flex flex-wrap gap-1 shadow-2xs">
        {[
          { id: 'statutory', label: 'Statutory (PF, ESI, PT)', icon: 'fas fa-landmark' },
          { id: 'general', label: 'Pay Rules', icon: 'fas fa-cogs' },
          { id: 'templates', label: 'Payslip Template', icon: 'fas fa-file-invoice' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id as SettingsSection)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              section === item.id
                ? 'bg-[#0D9488] text-white shadow-xs'
                : 'text-neutral-700 hover:bg-[#F4FBF9] hover:text-[#0D9488]'
            }`}
          >
            <i className={item.icon} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: GENERAL SETTINGS */}
      {section === 'general' && (
        <form
          onSubmit={handleSaveGeneral}
          className="bg-white rounded-2xl border border-neutral-200/80 p-5 space-y-4 shadow-2xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Pay Cycle</label>
              <select
                value={payCycle}
                onChange={(e) => setPayCycle(e.target.value as PayCycle)}
                disabled={!canConfigure}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white"
              >
                <option value="monthly">Monthly</option>
                <option value="bi_weekly">Bi-Weekly</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">
                Paid Days / Pro-Rata Basis
              </label>
              <select
                value={daysBasis}
                onChange={(e) => setDaysBasis(e.target.value as DaysBasis)}
                disabled={!canConfigure}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white"
              >
                <option value="calendar">Actual Calendar Days (28/29/30/31)</option>
                <option value="fixed_30">Fixed 30 Days Basis</option>
                <option value="working_days">Exclude Weekends & Holidays Basis</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Rounding Rule</label>
              <select
                value={roundingRule}
                onChange={(e) => setRoundingRule(e.target.value as RoundingRule)}
                disabled={!canConfigure}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white"
              >
                <option value="round_half_up">Standard Half-Up (2 decimals)</option>
                <option value="round_up">Always Round Up (2 decimals)</option>
                <option value="round_down">Always Round Down (2 decimals)</option>
                <option value="nearest_whole_rupee">Nearest Whole Rupee</option>
                <option value="none">No Intermediate Rounding</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">
                Financial Year Start Month
              </label>
              <select
                value={fyStart}
                onChange={(e) => setFyStart(e.target.value)}
                disabled={!canConfigure}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white"
              >
                <option value="4">April (India FY)</option>
                <option value="1">January (Calendar FY)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Default Pay Day of Month</label>
              <input
                type="number"
                min={1}
                max={31}
                value={payDay}
                onChange={(e) => setPayDay(e.target.value)}
                disabled={!canConfigure}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-neutral-700 mb-1">Currency Code</label>
              <input
                type="text"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                disabled={!canConfigure}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            {[
              {
                label: 'Round Net Payable to Whole Rupee',
                desc: 'Clean integer bank payout figure',
                checked: roundNetWhole,
                set: setRoundNetWhole,
              },
              {
                label: 'Auto-Compute LOP from Attendance & Leaves',
                desc: 'Counts absent, unpaid leave & missing logs',
                checked: lopFromAttendance,
                set: setLopFromAttendance,
              },
              {
                label: 'Count Weekly Offs as Paid Days',
                desc: 'Saturdays/Sundays/plan offs remain paid',
                checked: includeWoAsPaid,
                set: setIncludeWoAsPaid,
              },
            ].map((opt) => (
              <label
                key={opt.label}
                className="flex items-start gap-2.5 p-3 rounded-xl border border-neutral-200 bg-[#F4FBF9]/60 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={opt.checked}
                  disabled={!canConfigure}
                  onChange={(e) => opt.set(e.target.checked)}
                  className="mt-0.5 rounded text-[#0D9488]"
                />
                <div>
                  <div className="font-bold text-neutral-900">{opt.label}</div>
                  <div className="text-[11px] text-neutral-500">{opt.desc}</div>
                </div>
              </label>
            ))}
          </div>

          {canConfigure && (
            <div className="flex justify-end pt-2 border-t border-neutral-100">
              <button
                type="submit"
                disabled={updateSettingsMut.isPending}
                className="px-4 py-2 rounded-xl bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold cursor-pointer"
              >
                {updateSettingsMut.isPending ? 'Saving...' : 'Save Payroll Rules'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* SECTION 2: STATUTORY */}
      {section === 'statutory' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* PF Card */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-neutral-900">Provident Fund (EPFO)</h4>
              {canConfigure && (
                <button
                  type="button"
                  onClick={() => handleSaveStatutory('PF')}
                  disabled={saveStatutoryMut.isPending}
                  className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                >
                  Save PF Revision
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">Employee Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={pfConfig.ee_rate_percent}
                  onChange={(e) => setPfConfig({ ...pfConfig, ee_rate_percent: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">Employer Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={pfConfig.er_rate_percent}
                  onChange={(e) => setPfConfig({ ...pfConfig, er_rate_percent: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">Statutory Wage Ceiling (₹)</label>
                <input
                  type="number"
                  value={pfConfig.wage_ceiling}
                  onChange={(e) => setPfConfig({ ...pfConfig, wage_ceiling: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">EPS Share (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={pfConfig.eps_rate_percent}
                  onChange={(e) => setPfConfig({ ...pfConfig, eps_rate_percent: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* ESI Card */}
          <div className="bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-neutral-900">ESIC Compliance</h4>
              {canConfigure && (
                <button
                  type="button"
                  onClick={() => handleSaveStatutory('ESI')}
                  disabled={saveStatutoryMut.isPending}
                  className="px-3 py-1 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                >
                  Save ESI Revision
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">EE Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={esiConfig.ee_rate_percent}
                  onChange={(e) => setEsiConfig({ ...esiConfig, ee_rate_percent: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">ER Rate (%)</label>
                <input
                  type="number"
                  step="0.01"
                  value={esiConfig.er_rate_percent}
                  onChange={(e) => setEsiConfig({ ...esiConfig, er_rate_percent: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-neutral-600 mb-0.5">Gross Ceiling (₹)</label>
                <input
                  type="number"
                  value={esiConfig.wage_ceiling}
                  onChange={(e) => setEsiConfig({ ...esiConfig, wage_ceiling: Number(e.target.value) })}
                  className="w-full px-2.5 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* PT State Slabs Card */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-neutral-900">
                  State-Wise Professional Tax (PT) Slabs (JSON)
                </h4>
                <p className="text-[11px] text-neutral-500">
                  Checked automatically against each employee&apos;s State profile field and February PT override.
                </p>
              </div>
              {canConfigure && (
                <button
                  type="button"
                  onClick={() => handleSaveStatutory('PT')}
                  disabled={saveStatutoryMut.isPending}
                  className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                >
                  Save PT Slabs
                </button>
              )}
            </div>
            <textarea
              rows={9}
              value={ptJson}
              onChange={(e) => setPtJson(e.target.value)}
              disabled={!canConfigure}
              className="w-full px-3 py-2 font-mono text-[11px] border border-neutral-200 rounded-xl bg-neutral-50"
            />
          </div>
        </div>
      )}

      {/* SECTION 3: PAYSLIP TEMPLATES */}
      {section === 'templates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-neutral-900">Payslip Templates</h4>
              {canConfigure && (
                <button
                  type="button"
                  onClick={() => startEditTemplate()}
                  className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white font-semibold cursor-pointer"
                >
                  + New Template
                </button>
              )}
            </div>

            <div className="space-y-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    editingTpl?.id === tpl.id
                      ? 'border-[#0D9488] bg-[#F4FBF9]'
                      : 'border-neutral-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="font-bold text-neutral-900 flex items-center gap-1.5">
                      <span>{tpl.name}</span>
                      {tpl.is_default && (
                        <span className="px-1.5 py-0.5 text-[9px] rounded-full bg-emerald-100 text-emerald-700 font-bold uppercase">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      Accent {tpl.layout?.header?.primaryColor || '#0D9488'}
                    </div>
                  </div>
                  {canConfigure && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEditTemplate(tpl)}
                        className="px-2 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-semibold cursor-pointer"
                      >
                        Customize
                      </button>
                      {!tpl.is_default && (
                        <button
                          type="button"
                          onClick={() => deleteTplMut.mutate({ id: tpl.id, organizationId })}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 cursor-pointer"
                        >
                          <i className="fas fa-trash-alt" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200/80 p-4 shadow-2xs">
            {tplName ? (
              <form onSubmit={handleSaveTemplate} className="space-y-3">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
                  <h4 className="text-sm font-bold text-neutral-900">
                    {editingTpl ? `Customize "${editingTpl.name}"` : 'Create Payslip Template'}
                  </h4>
                  <button
                    type="button"
                    onClick={() => setTplName('')}
                    className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
                  >
                    <i className="fas fa-times" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-neutral-700 mb-1">Template Name</label>
                    <input
                      type="text"
                      required
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-neutral-700 mb-1">Brand Accent Color</label>
                    <input
                      type="color"
                      value={tplLayout.header?.primaryColor || '#0D9488'}
                      onChange={(e) =>
                        setTplLayout({
                          ...tplLayout,
                          header: { ...tplLayout.header, primaryColor: e.target.value },
                        })
                      }
                      className="w-full h-8 p-0.5 border border-neutral-200 rounded-lg cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    {
                      label: 'Show Company Logo',
                      checked: tplLayout.header?.showLogo !== false,
                      onChange: (v: boolean) =>
                        setTplLayout({ ...tplLayout, header: { ...tplLayout.header, showLogo: v } }),
                    },
                    {
                      label: 'Show PAN Number',
                      checked: tplLayout.employeeDetails?.showPan !== false,
                      onChange: (v: boolean) =>
                        setTplLayout({
                          ...tplLayout,
                          employeeDetails: { ...tplLayout.employeeDetails, showPan: v },
                        }),
                    },
                    {
                      label: 'Show UAN / ESI',
                      checked: tplLayout.employeeDetails?.showUan !== false,
                      onChange: (v: boolean) =>
                        setTplLayout({
                          ...tplLayout,
                          employeeDetails: { ...tplLayout.employeeDetails, showUan: v, showEsi: v },
                        }),
                    },
                    {
                      label: 'Show Bank Details',
                      checked: tplLayout.employeeDetails?.showBank !== false,
                      onChange: (v: boolean) =>
                        setTplLayout({
                          ...tplLayout,
                          employeeDetails: { ...tplLayout.employeeDetails, showBank: v },
                        }),
                    },
                    {
                      label: 'Show Employer Contributions',
                      checked: tplLayout.contributions?.show !== false,
                      onChange: (v: boolean) =>
                        setTplLayout({
                          ...tplLayout,
                          contributions: { ...tplLayout.contributions, show: v },
                        }),
                    },
                    {
                      label: 'Show Net Pay in Words',
                      checked: tplLayout.netPay?.showInWords !== false,
                      onChange: (v: boolean) =>
                        setTplLayout({
                          ...tplLayout,
                          netPay: { ...tplLayout.netPay, showInWords: v },
                        }),
                    },
                    {
                      label: 'Show Signatory Block',
                      checked: Boolean(tplLayout.footer?.showSignatory),
                      onChange: (v: boolean) =>
                        setTplLayout({
                          ...tplLayout,
                          footer: { ...tplLayout.footer, showSignatory: v },
                        }),
                    },
                    {
                      label: 'Set as Default Template',
                      checked: tplDefault,
                      onChange: setTplDefault,
                    },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="flex items-center gap-2 p-2 rounded-lg border border-neutral-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={item.checked}
                        onChange={(e) => item.onChange(e.target.checked)}
                        className="rounded text-[#0D9488]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">Footer Note</label>
                  <input
                    type="text"
                    value={tplLayout.footer?.note || ''}
                    onChange={(e) =>
                      setTplLayout({
                        ...tplLayout,
                        footer: { ...tplLayout.footer, note: e.target.value },
                      })
                    }
                    className="w-full px-3 py-1.5 border border-neutral-200 rounded-lg"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#0D9488] text-white font-semibold cursor-pointer"
                  >
                    Save Template
                  </button>
                </div>
              </form>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-neutral-500 py-12">
                <i className="fas fa-file-invoice text-2xl text-[#0D9488] mb-2" />
                <p>Select a payslip template on the left to customize branding & visible sections.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
