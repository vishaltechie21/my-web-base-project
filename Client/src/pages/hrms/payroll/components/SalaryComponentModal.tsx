import React, { useState, useEffect } from 'react';
import type { SalaryComponent, ComponentType, ComponentCalcType } from '../../../../types/payroll';

interface SalaryComponentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (component: Partial<SalaryComponent>) => Promise<void>;
  initialData?: SalaryComponent | null;
}

export const SalaryComponentModal: React.FC<SalaryComponentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
}) => {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<ComponentType>('income');
  const [calcType, setCalcType] = useState<ComponentCalcType>('percentage');
  const [percentageOf, setPercentageOf] = useState<string>('BASIC');
  const [defaultValue, setDefaultValue] = useState<number>(0);
  const [formula, setFormula] = useState('');
  const [isTaxable, setIsTaxable] = useState(true);
  const [isStatutory, setIsStatutory] = useState(false);
  const [isPartOfCtc, setIsPartOfCtc] = useState(true);
  const [isProRata, setIsProRata] = useState(true);
  const [showOnPayslip, setShowOnPayslip] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) {
      setCode(initialData.code || '');
      setName(initialData.name || '');
      setType(initialData.type || 'income');
      setCalcType(initialData.calc_type || 'percentage');
      setPercentageOf(initialData.percentage_of || 'BASIC');
      setDefaultValue(Number(initialData.default_value || 0));
      setFormula(initialData.formula || '');
      setIsTaxable(initialData.is_taxable ?? true);
      setIsStatutory(initialData.is_statutory ?? false);
      setIsPartOfCtc(initialData.is_part_of_ctc ?? true);
      setIsProRata(initialData.is_pro_rata ?? true);
      setShowOnPayslip(initialData.show_on_payslip ?? true);
      setIsActive(initialData.is_active ?? true);
    } else {
      setCode('');
      setName('');
      setType('income');
      setCalcType('percentage');
      setPercentageOf('BASIC');
      setDefaultValue(0);
      setFormula('');
      setIsTaxable(true);
      setIsStatutory(false);
      setIsPartOfCtc(true);
      setIsProRata(true);
      setShowOnPayslip(true);
      setIsActive(true);
    }
    setError(null);
  }, [initialData, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      setError('Component Code and Name are required.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await onSave({
        id: initialData?.id,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        type,
        calc_type: calcType,
        percentage_of: calcType === 'percentage' ? percentageOf : null,
        default_value: Number(defaultValue),
        formula: calcType === 'formula' ? formula.trim() : null,
        is_taxable: isTaxable,
        is_statutory: isStatutory,
        is_part_of_ctc: isPartOfCtc,
        is_pro_rata: isProRata,
        show_on_payslip: showOnPayslip,
        is_active: isActive,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save salary component.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-neutral-100 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 bg-neutral-50/70">
          <div className="flex items-center space-x-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${
              type === 'income' ? 'bg-emerald-100 text-emerald-600' :
              type === 'deduction' ? 'bg-rose-100 text-rose-600' : 'bg-indigo-100 text-indigo-600'
            }`}>
              <i className={`fas ${
                type === 'income' ? 'fa-arrow-trend-up' :
                type === 'deduction' ? 'fa-arrow-trend-down' : 'fa-building-columns'
              } text-sm`} />
            </div>
            <div>
              <h2 className="text-base font-bold text-neutral-900">
                {initialData ? 'Edit Salary Component' : 'Add New Salary Component'}
              </h2>
              <p className="text-xs text-neutral-500">
                Define earnings, deductions, or employer contributions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
          >
            <i className="fas fa-times" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 flex-1 sidebar-scrollbar">
          {error && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
              <i className="fas fa-circle-exclamation shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Component Category */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-2">
              Component Category *
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setType('income')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                  type === 'income'
                    ? 'border-emerald-500 bg-emerald-50/80 text-emerald-700 shadow-sm'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <i className="fas fa-coins text-emerald-600" />
                <span>Earning / Income</span>
              </button>
              <button
                type="button"
                onClick={() => setType('deduction')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                  type === 'deduction'
                    ? 'border-rose-500 bg-rose-50/80 text-rose-700 shadow-sm'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <i className="fas fa-minus-circle text-rose-600" />
                <span>Deduction</span>
              </button>
              <button
                type="button"
                onClick={() => setType('contribution')}
                className={`py-2 px-3 text-xs font-semibold rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                  type === 'contribution'
                    ? 'border-indigo-500 bg-indigo-50/80 text-indigo-700 shadow-sm'
                    : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                <i className="fas fa-shield-heart text-indigo-600" />
                <span>Contribution (Org)</span>
              </button>
            </div>
          </div>

          {/* Name & Code */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Component Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!initialData && !code) {
                    setCode(e.target.value.replace(/\s+/g, '_').toUpperCase());
                  }
                }}
                placeholder="e.g. Basic Salary"
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Component Code *
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="e.g. BASIC"
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none uppercase font-mono transition-all"
              />
            </div>
          </div>

          {/* Calculation Method */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Calculation Type
              </label>
              <select
                value={calcType}
                onChange={(e) => setCalcType(e.target.value as ComponentCalcType)}
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none bg-white transition-all cursor-pointer"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Flat Amount (₹)</option>
                <option value="attendance_based">Attendance Pro-Rata (Per Day)</option>
                <option value="formula">Custom Formula</option>
              </select>
            </div>

            {calcType === 'percentage' && (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Percentage Of Base
                </label>
                <select
                  value={percentageOf}
                  onChange={(e) => setPercentageOf(e.target.value)}
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none bg-white transition-all cursor-pointer"
                >
                  <option value="BASIC">% of Basic Salary</option>
                  <option value="GROSS">% of Gross Salary</option>
                  <option value="CTC">% of Annual CTC</option>
                </select>
              </div>
            )}

            {calcType !== 'formula' && (
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {calcType === 'percentage' ? 'Percentage Rate (%)' : 'Default Value (₹)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={defaultValue}
                  onChange={(e) => setDefaultValue(parseFloat(e.target.value) || 0)}
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                />
              </div>
            )}
          </div>

          {calcType === 'formula' && (
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Formula Expression
              </label>
              <input
                type="text"
                value={formula}
                onChange={(e) => setFormula(e.target.value)}
                placeholder="e.g. (BASIC * 0.12) + 200"
                className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary outline-none font-mono transition-all"
              />
              <span className="text-[10px] text-neutral-400 mt-1 block">
                Variables: BASIC, GROSS, CTC, DAYS_PRESENT, TOTAL_DAYS
              </span>
            </div>
          )}

          {/* Properties / Flags */}
          <div className="pt-2 border-t border-neutral-100">
            <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-2">
              Tax & Ledger Attributes
            </label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <label className="flex items-center space-x-2 p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isTaxable}
                  onChange={(e) => setIsTaxable(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-neutral-700">Taxable Component</span>
              </label>
              <label className="flex items-center space-x-2 p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isStatutory}
                  onChange={(e) => setIsStatutory(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-neutral-700">Statutory (PF/ESI/PT)</span>
              </label>
              <label className="flex items-center space-x-2 p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPartOfCtc}
                  onChange={(e) => setIsPartOfCtc(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-neutral-700">Included in CTC</span>
              </label>
              <label className="flex items-center space-x-2 p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isProRata}
                  onChange={(e) => setIsProRata(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-neutral-700">Pro-Rata Attendance</span>
              </label>
              <label className="flex items-center space-x-2 p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnPayslip}
                  onChange={(e) => setShowOnPayslip(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-neutral-700">Show on Payslip</span>
              </label>
              <label className="flex items-center space-x-2 p-2 rounded-xl border border-neutral-100 hover:bg-neutral-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded text-primary focus:ring-primary h-4 w-4"
                />
                <span className="text-neutral-700 font-semibold text-emerald-600">Active</span>
              </label>
            </div>
          </div>

          {/* Footer buttons */}
          <div className="pt-4 border-t border-neutral-100 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-neutral-600 bg-neutral-100 hover:bg-neutral-200 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-md shadow-primary/20 transition-all flex items-center space-x-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <i className="fas fa-spinner fa-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <i className="fas fa-check" />
                  <span>{initialData ? 'Update Component' : 'Create Component'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

