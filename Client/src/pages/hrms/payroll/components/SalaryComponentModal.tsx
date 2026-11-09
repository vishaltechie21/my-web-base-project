import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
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
  const [defaultValueInput, setDefaultValueInput] = useState<string>('0');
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
      setDefaultValueInput(
        initialData.default_value !== undefined && initialData.default_value !== null
          ? String(initialData.default_value)
          : '0'
      );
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
      setDefaultValueInput('0');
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

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      setError('Component Code and Name are required.');
      return;
    }

    const parsedValue = defaultValueInput.trim() === '' ? 0 : Number(defaultValueInput);
    if (!Number.isFinite(parsedValue) || parsedValue < 0) {
      setError('Please enter a valid non-negative number.');
      return;
    }
    if (calcType === 'percentage' && parsedValue > 100) {
      setError('Percentage value must be between 0 and 100.');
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
        default_value: parsedValue,
        formula: calcType === 'formula' ? formula.trim() : null,
        is_taxable: isTaxable,
        is_statutory: isStatutory,
        is_part_of_ctc: isPartOfCtc,
        is_pro_rata: isProRata,
        is_recurring: initialData?.is_recurring ?? true,
        show_on_payslip: showOnPayslip,
        payslip_order: initialData?.payslip_order ?? 0,
        min_value: initialData?.min_value ?? null,
        max_value: initialData?.max_value ?? null,
        effective_from: initialData?.effective_from ?? null,
        effective_to: initialData?.effective_to ?? null,
        is_active: isActive,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save salary component.');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fadeIn"
      onClick={() => {
        if (!loading) onClose();
      }}
    >
      <div
        className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-[#E2F2EE] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Heading Section */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-[#F4FBF9] border-b border-[#E2F2EE] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-xl bg-white border border-[#E2F2EE] shadow-2xs flex items-center justify-center shrink-0 ${
              type === 'income' ? 'text-emerald-600' :
              type === 'deduction' ? 'text-rose-600' : 'text-indigo-600'
            }`}>
              <i className={`fas ${
                type === 'income' ? 'fa-arrow-trend-up' :
                type === 'deduction' ? 'fa-arrow-trend-down' : 'fa-building-columns'
              } text-base`} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold tracking-tight text-neutral-900 truncate">
                {initialData ? 'Edit Salary Component' : 'Add New Salary Component'}
              </h2>
              <p className="text-xs text-neutral-500 truncate">
                Define earnings, deductions, or employer contributions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg bg-white border border-neutral-200/80 flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <i className="fas fa-times text-xs" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-5 space-y-3.5 flex-1 bg-neutral-50/50 sidebar-scrollbar">
          {error && (
            <div className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2">
              <i className="fas fa-circle-exclamation shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Card 1: Category & Identity */}
          <div className="bg-white rounded-xl border border-neutral-200/80 p-4 shadow-2xs space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold text-neutral-600 uppercase tracking-wider mb-2">
                Component Category *
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setType('income')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    type === 'income'
                      ? 'border-emerald-500 bg-emerald-50/80 text-emerald-700 shadow-2xs'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  <i className="fas fa-coins text-emerald-600" />
                  <span>Earning / Income</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('deduction')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    type === 'deduction'
                      ? 'border-rose-500 bg-rose-50/80 text-rose-700 shadow-2xs'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  <i className="fas fa-minus-circle text-rose-600" />
                  <span>Deduction</span>
                </button>
                <button
                  type="button"
                  onClick={() => setType('contribution')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    type === 'contribution'
                      ? 'border-indigo-500 bg-indigo-50/80 text-indigo-700 shadow-2xs'
                      : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  <i className="fas fa-shield-heart text-indigo-600" />
                  <span>Contribution (Org)</span>
                </button>
              </div>
            </div>

            {/* Name & Code */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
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
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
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
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none uppercase font-mono transition-all"
                />
              </div>
            </div>
          </div>

          {/* Card 2: Calculation Method */}
          <div className="bg-white rounded-xl border border-neutral-200/80 p-4 shadow-2xs space-y-3">
            <div className="text-[11px] font-bold text-neutral-600 uppercase tracking-wider">
              Calculation Configuration
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Calculation Type
                </label>
                <select
                  value={calcType}
                  onChange={(e) => setCalcType(e.target.value as ComponentCalcType)}
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white transition-all cursor-pointer"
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
                    className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none bg-white transition-all cursor-pointer"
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
                    value={defaultValueInput}
                    onChange={(e) => setDefaultValueInput(e.target.value)}
                    className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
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
                  className="w-full text-xs px-3 py-2 border border-neutral-300 rounded-xl focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none font-mono transition-all"
                />
                <span className="text-[10px] text-neutral-400 mt-1 block">
                  Variables: BASIC, GROSS, CTC, DAYS_PRESENT, TOTAL_DAYS
                </span>
              </div>
            )}
          </div>

          {/* Card 3: Properties / Flags */}
          <div className="bg-white rounded-xl border border-neutral-200/80 p-4 shadow-2xs">
            <label className="block text-[11px] font-bold text-neutral-600 uppercase tracking-wider mb-2.5">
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
                <span className="font-semibold text-emerald-600">Active</span>
              </label>
            </div>
          </div>

          {/* Footer buttons */}
          <div className="pt-2 flex items-center justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-neutral-600 bg-white border border-neutral-200 hover:bg-neutral-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-md shadow-primary/20 transition-all flex items-center space-x-2 disabled:opacity-50 cursor-pointer"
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

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

