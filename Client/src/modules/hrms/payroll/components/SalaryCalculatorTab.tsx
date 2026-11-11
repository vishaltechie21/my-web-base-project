import { useMemo, useState } from 'react';
import { StatCard } from '@shared/components/StatCards';
import type { PayrollSettings, SalaryComponent, SalaryStructure } from '../types';
import type { StatutoryConfigsMap } from '../api/statutoryConfigService';
import { calculateSalary } from '../engine/calculator';
import { numberToWords } from '../engine/words';

interface SalaryCalculatorTabProps {
  structures?: SalaryStructure[];
  components?: SalaryComponent[];
  statutoryConfig?: StatutoryConfigsMap;
  settings?: PayrollSettings | null;
}

const FALLBACK_COMPONENTS: SalaryComponent[] = [
  {
    id: 'fb-basic',
    organization_id: '',
    code: 'BASIC',
    name: 'Basic Salary',
    type: 'income',
    calc_type: 'percentage',
    percentage_of: 'CTC',
    default_value: 40,
    formula: null,
    is_taxable: true,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: true,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 10,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-hra',
    organization_id: '',
    code: 'HRA',
    name: 'House Rent Allowance',
    type: 'income',
    calc_type: 'percentage',
    percentage_of: 'BASIC',
    default_value: 50,
    formula: null,
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 20,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-conv',
    organization_id: '',
    code: 'CONV',
    name: 'Conveyance Allowance',
    type: 'income',
    calc_type: 'fixed',
    percentage_of: null,
    default_value: 1600,
    formula: null,
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 30,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-special',
    organization_id: '',
    code: 'SPECIAL',
    name: 'Special Allowance',
    type: 'income',
    calc_type: 'formula',
    percentage_of: null,
    default_value: 0,
    formula: 'MAX(0, (CTC / 12) - (BASIC + HRA + CONV + PF_ER + ESI_ER + GRATUITY))',
    is_taxable: true,
    is_statutory: false,
    is_part_of_ctc: true,
    is_pro_rata: true,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 40,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-pf-ee',
    organization_id: '',
    code: 'PF_EE',
    name: 'Provident Fund (Employee)',
    type: 'deduction',
    calc_type: 'formula',
    default_value: 0,
    formula: 'ROUND(0.12 * MIN(BASIC, 15000), 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 100,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-esi-ee',
    organization_id: '',
    code: 'ESI_EE',
    name: 'ESI (Employee)',
    type: 'deduction',
    calc_type: 'formula',
    default_value: 0,
    formula: 'IF(GROSS <= 21000, CEIL(0.0075 * GROSS), 0)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 110,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-pt',
    organization_id: '',
    code: 'PT',
    name: 'Professional Tax',
    type: 'deduction',
    calc_type: 'slab',
    default_value: 200,
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: false,
    is_pro_rata: false,
    is_recurring: true,
    show_on_payslip: true,
    payslip_order: 120,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-pf-er',
    organization_id: '',
    code: 'PF_ER',
    name: 'Provident Fund (Employer)',
    type: 'contribution',
    calc_type: 'formula',
    default_value: 0,
    formula: 'ROUND(0.12 * MIN(BASIC, 15000), 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    is_recurring: true,
    show_on_payslip: false,
    payslip_order: 200,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-esi-er',
    organization_id: '',
    code: 'ESI_ER',
    name: 'ESI (Employer)',
    type: 'contribution',
    calc_type: 'formula',
    default_value: 0,
    formula: 'IF(GROSS <= 21000, CEIL(0.0325 * GROSS), 0)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    is_recurring: true,
    show_on_payslip: false,
    payslip_order: 210,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'fb-grat',
    organization_id: '',
    code: 'GRATUITY',
    name: 'Gratuity Accrual',
    type: 'contribution',
    calc_type: 'formula',
    default_value: 0,
    formula: 'ROUND(0.0481 * BASIC, 2)',
    is_taxable: false,
    is_statutory: true,
    is_part_of_ctc: true,
    is_pro_rata: false,
    is_recurring: true,
    show_on_payslip: false,
    payslip_order: 220,
    is_active: true,
    created_at: '',
    updated_at: '',
  },
];

const FALLBACK_STRUCTURE: SalaryStructure = {
  id: 'fallback-standard',
  organization_id: '',
  name: 'Standard Indian CTC (Built-in Reference)',
  is_active: true,
  components: FALLBACK_COMPONENTS.map((c, idx) => ({
    id: `fb-sc-${idx}`,
    structure_id: 'fallback-standard',
    component_id: c.id,
    sort_order: idx + 1,
    component: c,
    created_at: '',
    updated_at: '',
  })),
  created_at: '',
  updated_at: '',
};

export default function SalaryCalculatorTab({
  structures = [],
  components = [],
  statutoryConfig,
  settings,
}: SalaryCalculatorTabProps) {
  const activeStructures = useMemo(
    () => structures.filter((s) => s.is_active && (s.components?.length || 0) > 0),
    [structures]
  );

  const [selectedStructId, setSelectedStructId] = useState<string>('');
  const [inputMode, setInputMode] = useState<'ctc' | 'gross'>('ctc');
  const [amount, setAmount] = useState('600000');
  const [daysInMonth, setDaysInMonth] = useState('30');
  const [presentDays, setPresentDays] = useState('22');
  const [paidLeaves, setPaidLeaves] = useState('2');
  const [holidays, setHolidays] = useState('2');
  const [weeklyOffs, setWeeklyOffs] = useState('4');
  const [lopDays, setLopDays] = useState('0');
  const [overtimeHours, setOvertimeHours] = useState('0');
  const [state, setState] = useState('Maharashtra');
  const [month, setMonth] = useState(new Date().getMonth() + 1);

  const effectiveStructure = useMemo(() => {
    if (activeStructures.length === 0) return FALLBACK_STRUCTURE;
    return activeStructures.find((s) => s.id === selectedStructId) || activeStructures[0];
  }, [activeStructures, selectedStructId]);

  const effectiveCatalog = useMemo(
    () => (components.length > 0 ? components : FALLBACK_COMPONENTS),
    [components]
  );

  const totalCalendar = Math.max(1, Number(daysInMonth || 30));
  const computedPaidDays = Math.max(
    0,
    Math.min(
      totalCalendar,
      Number(presentDays || 0) + Number(paidLeaves || 0) + Number(holidays || 0) + Number(weeklyOffs || 0)
    )
  );
  const effectiveLop = Math.max(Number(lopDays || 0), totalCalendar - computedPaidDays);

  const result = useMemo(() => {
    const val = Math.max(0, Number(amount || 0));
    return calculateSalary({
      structure: effectiveStructure,
      componentsCatalog: effectiveCatalog,
      inputMode,
      ctcAnnual: inputMode === 'ctc' ? val : 0,
      grossMonthly: inputMode === 'gross' ? val : 0,
      attendanceSummary: {
        daysInMonth: totalCalendar,
        paidDays: Math.max(0, totalCalendar - effectiveLop),
        lopDays: effectiveLop,
        presentDays: Number(presentDays || 0),
        leaveDays: Number(paidLeaves || 0),
        holidays: Number(holidays || 0),
        weeklyOffs: Number(weeklyOffs || 0),
        overtimeHours: Number(overtimeHours || 0),
      },
      statutoryConfig: {
        PF: statutoryConfig?.PF || undefined,
        ESI: statutoryConfig?.ESI || undefined,
        PT: statutoryConfig?.PT || undefined,
      },
      settings: settings || undefined,
      state,
      month,
    });
  }, [
    effectiveStructure,
    effectiveCatalog,
    inputMode,
    amount,
    totalCalendar,
    effectiveLop,
    presentDays,
    paidLeaves,
    holidays,
    weeklyOffs,
    overtimeHours,
    statutoryConfig,
    settings,
    state,
    month,
  ]);

  const earnings = result.lines.filter((l) => l.type === 'income');
  const deductions = result.lines.filter((l) => l.type === 'deduction');
  const contributions = result.lines.filter((l) => l.type === 'contribution');

  return (
    <div className="space-y-4">
      {/* KPI Output Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <StatCard
          minimal
          title="Earned Monthly Gross"
          value={`₹${Math.round(result.gross).toLocaleString('en-IN')}`}
          color="primary"
        />
        <StatCard
          minimal
          title="Employee Deductions"
          value={`₹${Math.round(result.totalDeductions).toLocaleString('en-IN')}`}
          color="rose"
        />
        <StatCard
          minimal
          title="Net Take-Home Pay"
          value={`₹${Math.round(result.netPay).toLocaleString('en-IN')}`}
          color="emerald"
        />
        <StatCard
          minimal
          title="Employer CTC Cost"
          value={`₹${Math.round(result.ctcMonthly).toLocaleString('en-IN')}/mo`}
          color="info"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Controls Panel */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-neutral-900">Salary & Attendance Inputs</h4>
            {activeStructures.length === 0 && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                Reference Formula
              </span>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Salary Structure</label>
            <select
              value={effectiveStructure.id}
              onChange={(e) => setSelectedStructId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg bg-white"
            >
              {activeStructures.length > 0 ? (
                activeStructures.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))
              ) : (
                <option value={FALLBACK_STRUCTURE.id}>{FALLBACK_STRUCTURE.name}</option>
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Basis</label>
              <div className="grid grid-cols-2 bg-neutral-100 p-1 rounded-lg text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('ctc');
                    if (Number(amount) < 120000) setAmount('600000');
                  }}
                  className={`py-1 rounded-md cursor-pointer ${
                    inputMode === 'ctc' ? 'bg-white text-[#0D9488] shadow-2xs' : 'text-neutral-600'
                  }`}
                >
                  Annual CTC
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('gross');
                    if (Number(amount) >= 150000) setAmount(String(Math.round(Number(amount) / 12)));
                  }}
                  className={`py-1 rounded-md cursor-pointer ${
                    inputMode === 'gross' ? 'bg-white text-[#0D9488] shadow-2xs' : 'text-neutral-600'
                  }`}
                >
                  Monthly Gross
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {inputMode === 'ctc' ? 'Annual CTC (₹)' : 'Monthly Gross (₹)'}
              </label>
              <input
                type="number"
                min={0}
                step="1000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-bold border border-neutral-200 rounded-lg"
              />
            </div>
          </div>

          {inputMode === 'ctc' && (
            <div className="flex flex-wrap gap-1.5">
              {[360000, 600000, 900000, 1200000, 1800000].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setAmount(String(v))}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-[#F4FBF9] hover:border-[#0D9488] border border-[#E2F2EE] rounded-lg text-[#0D9488] cursor-pointer"
                >
                  ₹{(v / 100000).toFixed(1).replace(/\.0$/, '')} LPA
                </button>
              ))}
            </div>
          )}

          {/* Attendance, Leaves, Holidays Simulator */}
          <div className="pt-2 border-t border-neutral-100 space-y-2.5">
            <div className="text-xs font-bold text-neutral-800">
              Attendance, Leave & Holiday Breakdown ({result.paidDays}/{totalCalendar} Paid Days)
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Calendar Days</label>
                <input
                  type="number"
                  min={28}
                  max={31}
                  value={daysInMonth}
                  onChange={(e) => setDaysInMonth(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Present Days</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  step="0.5"
                  value={presentDays}
                  onChange={(e) => setPresentDays(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Paid Leaves</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  step="0.5"
                  value={paidLeaves}
                  onChange={(e) => setPaidLeaves(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Holidays</label>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={holidays}
                  onChange={(e) => setHolidays(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Weekly Offs</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={weeklyOffs}
                  onChange={(e) => setWeeklyOffs(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-rose-600 mb-0.5">Explicit LOP</label>
                <input
                  type="number"
                  min={0}
                  max={31}
                  step="0.5"
                  value={lopDays}
                  onChange={(e) => setLopDays(e.target.value)}
                  className="w-full px-2 py-1.5 border border-rose-200 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">OT Hours</label>
                <input
                  type="number"
                  min={0}
                  value={overtimeHours}
                  onChange={(e) => setOvertimeHours(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">PT State</label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg bg-white"
                >
                  <option value="Maharashtra">Maharashtra</option>
                  <option value="Karnataka">Karnataka</option>
                  <option value="Default">Default / Other</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-neutral-500 mb-0.5">Pay Month</label>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="w-full px-2 py-1.5 border border-neutral-200 rounded-lg bg-white"
                >
                  {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map(
                    (m, i) => (
                      <option key={m} value={i + 1}>
                        {m} {i === 1 ? '(PT Adj)' : ''}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Itemized Output Ledger */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-neutral-200/80 p-4 space-y-3 shadow-2xs">
          <div className="bg-[#F4FBF9] border border-[#E2F2EE] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold uppercase text-[#0D9488]">Net Payable Summary</div>
              <div className="text-xs text-neutral-600 mt-0.5">{numberToWords(result.netPay)}</div>
            </div>
            <div className="text-right">
              <div className="text-xl font-extrabold text-neutral-900">
                ₹{result.netPay.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </div>
              {result.proRataReductionAmount > 0 && (
                <div className="text-[10px] text-amber-700 font-semibold">
                  LOP Pro-rata reduction: -₹{result.proRataReductionAmount.toLocaleString('en-IN')}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {/* Earnings */}
            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-3 py-2 bg-emerald-50/70 border-b border-emerald-100 font-bold text-emerald-800 flex justify-between">
                <span>Earnings</span>
                <span>₹{result.gross.toLocaleString('en-IN')}</span>
              </div>
              <div className="divide-y divide-neutral-100">
                {earnings.map((l) => (
                  <div key={l.componentCode} className="px-3 py-2 flex items-center justify-between">
                    <div>
                      <div className="font-medium text-neutral-800">{l.componentName}</div>
                      {l.trace.notes && <div className="text-[10px] text-neutral-400">{l.trace.notes}</div>}
                    </div>
                    <span className="font-mono font-semibold text-neutral-900">
                      ₹{l.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Deductions + Employer */}
            <div className="space-y-3">
              <div className="border border-neutral-200 rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-rose-50/70 border-b border-rose-100 font-bold text-rose-800 flex justify-between">
                  <span>Employee Deductions</span>
                  <span>-₹{result.totalDeductions.toLocaleString('en-IN')}</span>
                </div>
                <div className="divide-y divide-neutral-100">
                  {deductions.map((l) => (
                    <div key={l.componentCode} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <div className="font-medium text-neutral-800">{l.componentName}</div>
                        {l.trace.notes && <div className="text-[10px] text-neutral-400">{l.trace.notes}</div>}
                      </div>
                      <span className="font-mono font-semibold text-rose-700">
                        ₹{l.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {contributions.length > 0 && (
                <div className="border border-neutral-200 rounded-xl overflow-hidden">
                  <div className="px-3 py-2 bg-sky-50/70 border-b border-sky-100 font-bold text-sky-800 flex justify-between">
                    <span>Employer Contributions (CTC)</span>
                    <span>₹{result.totalContributions.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="divide-y divide-neutral-100">
                    {contributions.map((l) => (
                      <div key={l.componentCode} className="px-3 py-1.5 flex items-center justify-between">
                        <span className="font-medium text-neutral-700">{l.componentName}</span>
                        <span className="font-mono font-semibold text-sky-700">
                          ₹{l.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
