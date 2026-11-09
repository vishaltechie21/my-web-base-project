import React, { useEffect, useMemo, useState } from 'react';
import type { ComponentCalcType, ComponentType, SalaryComponent } from '../types';
import { SalaryComponentInputSchema, validateFormulaSyntax } from '../engine/validation';

interface SalaryComponentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (component: Partial<SalaryComponent>) => Promise<void>;
  component?: SalaryComponent | null;
  existingComponents?: SalaryComponent[];
  isSaving?: boolean;
}

const FORMULA_VARIABLES = [
  'CTC',
  'CTC_MONTHLY',
  'BASIC',
  'HRA',
  'DA',
  'CONV',
  'GROSS',
  'PAID_DAYS',
  'DAYS_IN_MONTH',
  'DAYS_BASIS',
  'LOP_DAYS',
  'OT_HOURS',
];

const FORMULA_FUNCTIONS = [
  { label: 'MIN(a, b)', insert: 'MIN(, )' },
  { label: 'MAX(a, b)', insert: 'MAX(, )' },
  { label: 'ROUND(x, 2)', insert: 'ROUND(, 2)' },
  { label: 'CEIL(x)', insert: 'CEIL()' },
  { label: 'FLOOR(x)', insert: 'FLOOR()' },
  { label: 'IF(cond, a, b)', insert: 'IF(, , )' },
];

export default function SalaryComponentModal({
  isOpen,
  onClose,
  onSave,
  component,
  existingComponents = [],
  isSaving = false,
}: SalaryComponentModalProps) {
  const isEditing = Boolean(component?.id);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<ComponentType>('income');
  const [calcType, setCalcType] = useState<ComponentCalcType>('fixed');
  const [percentageOf, setPercentageOf] = useState('BASIC');
  const [defaultValue, setDefaultValue] = useState('0');
  const [formula, setFormula] = useState('');
  const [payslipOrder, setPayslipOrder] = useState('50');
  const [minValue, setMinValue] = useState('');
  const [maxValue, setMaxValue] = useState('');
  const [isTaxable, setIsTaxable] = useState(true);
  const [isStatutory, setIsStatutory] = useState(false);
  const [isPartOfCtc, setIsPartOfCtc] = useState(true);
  const [isProRata, setIsProRata] = useState(true);
  const [isRecurring, setIsRecurring] = useState(true);
  const [showOnPayslip, setShowOnPayslip] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);

    if (component) {
      setCode(component.code || '');
      setName(component.name || '');
      setType(component.type || 'income');
      setCalcType(component.calc_type || 'fixed');
      setPercentageOf(component.percentage_of || 'BASIC');
      setDefaultValue(String(component.default_value ?? 0));
      setFormula(component.formula || '');
      setPayslipOrder(String(component.payslip_order ?? 50));
      setMinValue(component.min_value !== null && component.min_value !== undefined ? String(component.min_value) : '');
      setMaxValue(component.max_value !== null && component.max_value !== undefined ? String(component.max_value) : '');
      setIsTaxable(component.is_taxable ?? true);
      setIsStatutory(component.is_statutory ?? false);
      setIsPartOfCtc(component.is_part_of_ctc ?? true);
      setIsProRata(component.is_pro_rata ?? true);
      setIsRecurring(component.is_recurring ?? true);
      setShowOnPayslip(component.show_on_payslip ?? true);
      setIsActive(component.is_active ?? true);
    } else {
      setCode('');
      setName('');
      setType('income');
      setCalcType('fixed');
      setPercentageOf('BASIC');
      setDefaultValue('0');
      setFormula('');
      setPayslipOrder('60');
      setMinValue('');
      setMaxValue('');
      setIsTaxable(true);
      setIsStatutory(false);
      setIsPartOfCtc(true);
      setIsProRata(true);
      setIsRecurring(true);
      setShowOnPayslip(true);
      setIsActive(true);
    }
  }, [component, isOpen]);

  const formulaIsValid = useMemo(() => {
    if (calcType !== 'formula' && !formula.trim()) return true;
    return validateFormulaSyntax(formula);
  }, [calcType, formula]);

  const percentageBases = useMemo(() => {
    const baseSet = new Set<string>(['CTC', 'GROSS', 'BASIC', 'DA']);
    existingComponents.forEach((c) => {
      if (c.code && c.code !== code.toUpperCase()) {
        baseSet.add(c.code.toUpperCase());
      }
    });
    return Array.from(baseSet);
  }, [existingComponents, code]);

  if (!isOpen) return null;

  const appendFormulaToken = (token: string) => {
    setFormula((prev) => (prev ? `${prev}${prev.endsWith(' ') || prev.endsWith('(') ? '' : ' '}${token}` : token));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (calcType === 'formula' && !formula.trim()) {
      setErrorMsg('Please enter a calculation formula.');
      return;
    }

    const payload: Partial<SalaryComponent> = {
      id: component?.id,
      code: code.trim().toUpperCase(),
      name: name.trim(),
      type,
      calc_type: calcType,
      percentage_of: calcType === 'percentage' ? percentageOf || 'BASIC' : null,
      default_value: calcType === 'fixed' || calcType === 'percentage' || calcType === 'attendance_based' ? Number(defaultValue || 0) : Number(defaultValue || 0),
      formula: calcType === 'formula' || (calcType === 'attendance_based' && formula.trim()) ? formula.trim() : null,
      payslip_order: Math.max(0, parseInt(payslipOrder || '50', 10) || 0),
      min_value: minValue.trim() !== '' ? Number(minValue) : null,
      max_value: maxValue.trim() !== '' ? Number(maxValue) : null,
      is_taxable: isTaxable,
      is_statutory: isStatutory,
      is_part_of_ctc: type === 'deduction' ? false : isPartOfCtc,
      is_pro_rata: isProRata,
      is_recurring: isRecurring,
      show_on_payslip: showOnPayslip,
      is_active: isActive,
    };

    const validation = SalaryComponentInputSchema.safeParse({
      ...payload,
      organization_id: '00000000-0000-0000-0000-000000000000',
    });

    if (!validation.success) {
      setErrorMsg(validation.error.errors[0]?.message || 'Invalid component fields');
      return;
    }

    try {
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save component');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2F2EE] flex items-center justify-center text-[#0D9488] shadow-2xs">
              <i className="fas fa-cubes" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900">
                {isEditing ? `Edit Component (${component?.code})` : 'Create Salary Component'}
              </h3>
              <p className="text-xs text-neutral-500">
                Configure calculation logic, pro-rata behavior, statutory caps & payslip display
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg hover:bg-white transition-colors cursor-pointer"
          >
            <i className="fas fa-times" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
              <i className="fas fa-exclamation-circle" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Component Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                placeholder="e.g. BONUS_M"
                disabled={isEditing}
                required
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] disabled:bg-neutral-50 font-mono uppercase"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Display Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Medical Allowance"
                required
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Category</label>
              <select
                value={type}
                onChange={(e) => {
                  const val = e.target.value as ComponentType;
                  setType(val);
                  if (val === 'deduction') setIsPartOfCtc(false);
                }}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              >
                <option value="income">Income / Earning</option>
                <option value="deduction">Employee Deduction</option>
                <option value="contribution">Employer Contribution</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Calculation Type</label>
              <select
                value={calcType}
                onChange={(e) => setCalcType(e.target.value as ComponentCalcType)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              >
                <option value="fixed">Fixed Amount (INR)</option>
                <option value="percentage">Percentage (% of Base)</option>
                <option value="formula">Dynamic Formula</option>
                <option value="attendance_based">Attendance / LOP / OT</option>
                <option value="slab">Statutory Slab (e.g. PT)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Payslip Sort Order</label>
              <input
                type="number"
                min={0}
                value={payslipOrder}
                onChange={(e) => setPayslipOrder(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              />
            </div>
          </div>

          {/* Calculation Value Controls */}
          {calcType === 'fixed' && (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Default Monthly Fixed Amount (INR)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={defaultValue}
                onChange={(e) => setDefaultValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              />
            </div>
          )}

          {calcType === 'percentage' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Percentage (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={defaultValue}
                  onChange={(e) => setDefaultValue(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Percentage Of Component / CTC
                </label>
                <select
                  value={percentageOf}
                  onChange={(e) => setPercentageOf(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                >
                  {percentageBases.map((b) => (
                    <option key={b} value={b}>
                      {b === 'CTC' ? 'CTC (Monthly CTC = Annual CTC / 12)' : b}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {(calcType === 'formula' || calcType === 'attendance_based') && (
            <div className="p-3.5 rounded-xl bg-[#F4FBF9] border border-[#E2F2EE] space-y-2.5">
              {calcType === 'attendance_based' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Per-Hour / Base Rate (Optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={defaultValue}
                      onChange={(e) => setDefaultValue(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-neutral-200 rounded-lg bg-white"
                    />
                  </div>
                  <div className="text-[11px] text-neutral-600 flex items-center">
                    For <strong>LOP deductions</strong>, the engine automatically respects pro-rated earnings without double-deducting. For Overtime earnings, set a rate or custom formula below.
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-neutral-800">
                  Formula Expression {calcType === 'attendance_based' && '(Optional)'}
                </label>
                {formula.trim() && (
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      formulaIsValid ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {formulaIsValid ? 'Syntax Valid' : 'Syntax Error'}
                  </span>
                )}
              </div>

              <textarea
                rows={2}
                value={formula}
                onChange={(e) => setFormula(e.target.value)}
                placeholder="e.g. ROUND(0.12 * MIN(BASIC + DA, 15000), 2)"
                className="w-full px-3 py-2 text-xs font-mono border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              />

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Insert Variable
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FORMULA_VARIABLES.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => appendFormulaToken(v)}
                      className="px-2 py-0.5 text-[11px] font-mono bg-white border border-neutral-200 hover:border-[#0D9488] hover:text-[#0D9488] rounded-md transition-colors cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 mb-1">
                  Whitelisted Functions
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FORMULA_FUNCTIONS.map((f) => (
                    <button
                      key={f.label}
                      type="button"
                      onClick={() => appendFormulaToken(f.insert)}
                      className="px-2 py-0.5 text-[11px] font-mono bg-white border border-neutral-200 hover:border-[#0D9488] hover:text-[#0D9488] rounded-md transition-colors cursor-pointer"
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {calcType === 'slab' && (
            <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-800">
              <i className="fas fa-info-circle mr-1.5" />
              Uses organization state-wise slabs configured in <strong>Settings & Statutory</strong> (for example, Maharashtra / Karnataka Professional Tax slabs including February adjustment).
            </div>
          )}

          {/* Floor & Ceiling Caps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Minimum Cap (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                value={minValue}
                onChange={(e) => setMinValue(e.target.value)}
                placeholder="No minimum cap"
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Maximum Cap / Ceiling (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                value={maxValue}
                onChange={(e) => setMaxValue(e.target.value)}
                placeholder="No maximum cap"
                className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
              />
            </div>
          </div>

          {/* Behavioral Flags */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
            {[
              { label: 'Part of CTC', checked: isPartOfCtc, set: setIsPartOfCtc, disabled: type === 'deduction' },
              { label: 'Pro-Rata by Paid Days', checked: isProRata, set: setIsProRata },
              { label: 'Taxable Income', checked: isTaxable, set: setIsTaxable },
              { label: 'Statutory Compliance', checked: isStatutory, set: setIsStatutory },
              { label: 'Recurring Monthly', checked: isRecurring, set: setIsRecurring },
              { label: 'Show on Payslip', checked: showOnPayslip, set: setShowOnPayslip },
              { label: 'Active Component', checked: isActive, set: setIsActive },
            ].map((flag) => (
              <label
                key={flag.label}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                  flag.checked
                    ? 'bg-[#F4FBF9] border-[#0D9488]/40 text-neutral-900'
                    : 'bg-white border-neutral-200 text-neutral-500'
                } ${flag.disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={flag.checked}
                  disabled={flag.disabled}
                  onChange={(e) => flag.set(e.target.checked)}
                  className="rounded text-[#0D9488] focus:ring-[#0D9488]"
                />
                <span>{flag.label}</span>
              </label>
            ))}
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-neutral-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-50 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7F74] rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSaving && <i className="fas fa-spinner fa-spin" />}
              <span>{isEditing ? 'Update Component' : 'Create Component'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
