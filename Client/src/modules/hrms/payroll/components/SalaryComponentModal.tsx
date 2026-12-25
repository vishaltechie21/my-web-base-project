import React, { useEffect, useMemo, useState } from 'react';
import type { ComponentCalcType, ComponentType, SalaryComponent } from '../types';
import { SalaryComponentInputSchema, validateFormulaSyntax } from '../engine/validation';
import { Button, FormField, Input, Modal, Select, Textarea } from '@shared/components/ui';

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
    <Modal
      isOpen
      onClose={onClose}
      title={isEditing ? `Edit Component (${component?.code})` : 'Create Salary Component'}
      subtitle="Configure calculation logic, pro-rata behavior, statutory caps & payslip display"
      icon="fas fa-cubes"
      size="lg"
      closeOnBackdrop={false}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
            <i className="fas fa-exclamation-circle" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label="Component Code" required>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
              placeholder="e.g. BONUS_M"
              disabled={isEditing}
              required
              className="font-mono uppercase"
            />
          </FormField>

          <FormField label="Display Name" required className="sm:col-span-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Medical Allowance"
              required
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormField label="Category">
            <Select
              value={type}
              onChange={(e) => {
                const val = e.target.value as ComponentType;
                setType(val);
                if (val === 'deduction') setIsPartOfCtc(false);
              }}
            >
              <option value="income">Income / Earning</option>
              <option value="deduction">Employee Deduction</option>
              <option value="contribution">Employer Contribution</option>
            </Select>
          </FormField>

          <FormField label="Calculation Type">
            <Select
              value={calcType}
              onChange={(e) => setCalcType(e.target.value as ComponentCalcType)}
            >
              <option value="fixed">Fixed Amount (INR)</option>
              <option value="percentage">Percentage (% of Base)</option>
              <option value="formula">Dynamic Formula</option>
              <option value="attendance_based">Attendance / LOP / OT</option>
              <option value="slab">Statutory Slab (e.g. PT)</option>
            </Select>
          </FormField>

          <FormField label="Payslip Sort Order">
            <Input
              type="number"
              min={0}
              value={payslipOrder}
              onChange={(e) => setPayslipOrder(e.target.value)}
            />
          </FormField>
        </div>

        {/* Calculation Value Controls */}
        {calcType === 'fixed' && (
          <FormField label="Default Monthly Fixed Amount (INR)">
            <Input
              type="number"
              step="0.01"
              min={0}
              value={defaultValue}
              onChange={(e) => setDefaultValue(e.target.value)}
            />
          </FormField>
        )}

        {calcType === 'percentage' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-lg bg-neutral-50 border border-neutral-200">
            <FormField label="Percentage (%)">
              <Input
                type="number"
                step="0.01"
                min={0}
                max={100}
                value={defaultValue}
                onChange={(e) => setDefaultValue(e.target.value)}
              />
            </FormField>
            <FormField label="Percentage Of Component / CTC">
              <Select value={percentageOf} onChange={(e) => setPercentageOf(e.target.value)}>
                {percentageBases.map((b) => (
                  <option key={b} value={b}>
                    {b === 'CTC' ? 'CTC (Monthly CTC = Annual CTC / 12)' : b}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
        )}

        {(calcType === 'formula' || calcType === 'attendance_based') && (
          <div className="p-3.5 rounded-lg bg-[#F4FBF9] border border-[#E2F2EE] space-y-2.5">
            {calcType === 'attendance_based' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-2">
                <FormField label="Per-Hour / Base Rate (Optional)">
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    value={defaultValue}
                    onChange={(e) => setDefaultValue(e.target.value)}
                  />
                </FormField>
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

            <Textarea
              rows={2}
              value={formula}
              onChange={(e) => setFormula(e.target.value)}
              placeholder="e.g. ROUND(0.12 * MIN(BASIC + DA, 15000), 2)"
              className="font-mono"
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
          <div className="p-3.5 rounded-lg bg-sky-50 border border-sky-200 text-xs text-sky-800">
            <i className="fas fa-info-circle mr-1.5" />
            Uses organization state-wise slabs configured in <strong>Settings & Statutory</strong> (for example, Maharashtra / Karnataka Professional Tax slabs including February adjustment).
          </div>
        )}

        {/* Floor & Ceiling Caps */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Minimum Cap (Optional)">
            <Input
              type="number"
              step="0.01"
              value={minValue}
              onChange={(e) => setMinValue(e.target.value)}
              placeholder="No minimum cap"
            />
          </FormField>
          <FormField label="Maximum Cap / Ceiling (Optional)">
            <Input
              type="number"
              step="0.01"
              value={maxValue}
              onChange={(e) => setMaxValue(e.target.value)}
              placeholder="No maximum cap"
            />
          </FormField>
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
          <Button variant="secondary" size="sm" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button size="sm" type="submit" disabled={isSaving}>
            {isSaving && <i className="fas fa-spinner fa-spin" />}
            <span>{isEditing ? 'Update Component' : 'Create Component'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}
