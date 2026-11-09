import React, { useEffect, useMemo, useState } from 'react';
import type {
  ComponentCalcType,
  PayrollSettings,
  SalaryComponent,
  SalaryStructure,
  SalaryStructureComponent,
} from '../types';
import type { StatutoryConfigsMap } from '../api/statutoryConfigService';
import { useSaveSalaryStructure } from '../hooks/usePayrollQueries';
import { calculateSalary } from '../engine/calculator';

interface StructureDraftItem {
  component_id: string;
  sort_order: number;
  override_calc_type: ComponentCalcType | null;
  override_value: number | null;
  override_formula: string | null;
}

interface SalaryStructureModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  components: SalaryComponent[];
  statutoryConfig?: StatutoryConfigsMap;
  settings?: PayrollSettings | null;
  structure?: SalaryStructure | null;
}

const formatInr = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;

export default function SalaryStructureModal({
  isOpen,
  onClose,
  organizationId,
  components,
  statutoryConfig,
  settings,
  structure,
}: SalaryStructureModalProps) {
  const isEditing = Boolean(structure?.id);
  const saveMutation = useSaveSalaryStructure();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [items, setItems] = useState<StructureDraftItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Preview Controls
  const [previewMode, setPreviewMode] = useState<'ctc' | 'gross'>('ctc');
  const [previewAmount, setPreviewAmount] = useState('600000');
  const [previewPaidDays, setPreviewPaidDays] = useState('30');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);

    if (structure) {
      setName(structure.name || '');
      setDescription(structure.description || '');
      setIsActive(structure.is_active ?? true);
      const bound = [...(structure.components || [])]
        .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0))
        .map((sc, idx) => ({
          component_id: sc.component_id,
          sort_order: idx + 1,
          override_calc_type: sc.override_calc_type || null,
          override_value: sc.override_value !== undefined ? sc.override_value : null,
          override_formula: sc.override_formula || null,
        }));
      setItems(bound);
    } else {
      setName('');
      setDescription('');
      setIsActive(true);
      const activeList = components.filter((c) => c.is_active);
      setItems(
        activeList.slice(0, 6).map((c, idx) => ({
          component_id: c.id,
          sort_order: idx + 1,
          override_calc_type: null,
          override_value: null,
          override_formula: null,
        }))
      );
    }
  }, [isOpen, structure, components]);

  const componentById = useMemo(() => {
    const map = new Map<string, SalaryComponent>();
    components.forEach((c) => map.set(c.id, c));
    return map;
  }, [components]);

  const selectedIds = useMemo(() => new Set(items.map((i) => i.component_id)), [items]);

  // Live preview using the financial calculation engine
  const liveResult = useMemo(() => {
    if (items.length === 0) return null;
    const fakeStructComps: SalaryStructureComponent[] = items.map((it, idx) => ({
      id: `preview-${idx}`,
      structure_id: structure?.id || 'preview',
      component_id: it.component_id,
      sort_order: idx + 1,
      override_calc_type: it.override_calc_type,
      override_value: it.override_value,
      override_formula: it.override_formula,
      component: componentById.get(it.component_id),
      created_at: '',
      updated_at: '',
    }));

    const amountNum = Math.max(0, Number(previewAmount || 0));
    const paidNum = Math.max(0, Math.min(30, Number(previewPaidDays || 30)));

    try {
      return calculateSalary({
        structure: {
          id: 'preview',
          organization_id: organizationId,
          name: name || 'Preview Structure',
          is_active: true,
          components: fakeStructComps,
          created_at: '',
          updated_at: '',
        },
        componentsCatalog: components,
        inputMode: previewMode,
        ctcAnnual: previewMode === 'ctc' ? amountNum : 0,
        grossMonthly: previewMode === 'gross' ? amountNum : 0,
        attendanceSummary: {
          daysInMonth: 30,
          paidDays: paidNum,
          lopDays: Math.max(0, 30 - paidNum),
          presentDays: Math.max(0, paidNum - 4),
          leaveDays: 0,
          holidays: 0,
          weeklyOffs: 4,
        },
        statutoryConfig: {
          PF: statutoryConfig?.PF || undefined,
          ESI: statutoryConfig?.ESI || undefined,
          PT: statutoryConfig?.PT || undefined,
        },
        settings: settings || undefined,
        state: 'Maharashtra',
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
      });
    } catch {
      return null;
    }
  }, [
    items,
    componentById,
    components,
    organizationId,
    structure?.id,
    name,
    previewMode,
    previewAmount,
    previewPaidDays,
    statutoryConfig,
    settings,
  ]);

  if (!isOpen) return null;

  const toggleComponent = (compId: string) => {
    setItems((prev) => {
      if (prev.some((p) => p.component_id === compId)) {
        return prev
          .filter((p) => p.component_id !== compId)
          .map((item, idx) => ({ ...item, sort_order: idx + 1 }));
      }
      return [
        ...prev,
        {
          component_id: compId,
          sort_order: prev.length + 1,
          override_calc_type: null,
          override_value: null,
          override_formula: null,
        },
      ];
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIdx, 0, moved);
      return next.map((item, idx) => ({ ...item, sort_order: idx + 1 }));
    });
  };

  const updateItemOverride = (
    compId: string,
    patch: Partial<Pick<StructureDraftItem, 'override_calc_type' | 'override_value' | 'override_formula'>>
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.component_id === compId ? { ...item, ...patch } : item))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!name.trim()) {
      setErrorMsg('Structure name is required.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Select at least one salary component for this structure.');
      return;
    }

    try {
      await saveMutation.mutateAsync({
        organizationId,
        structure: {
          id: structure?.id,
          name: name.trim(),
          description: description.trim() || null,
          is_active: isActive,
          components: items.map((it, idx) => ({
            component_id: it.component_id,
            sort_order: idx + 1,
            override_calc_type: it.override_calc_type || null,
            override_value: it.override_value,
            override_formula: it.override_formula || null,
          })),
        },
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save salary structure');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-neutral-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2F2EE] flex items-center justify-center text-[#0D9488] shadow-2xs">
              <i className="fas fa-sitemap" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900">
                {isEditing ? `Edit Structure: ${structure?.name}` : 'Create Salary Structure'}
              </h3>
              <p className="text-xs text-neutral-500">
                Bind components, customize structure-level formulas/percentages, and verify live salary breakup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg hover:bg-white cursor-pointer"
          >
            <i className="fas fa-times" />
          </button>
        </div>

        {/* Two-Pane Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Pane: Builder (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <i className="fas fa-exclamation-circle" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Structure Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Executive CTC Grade A"
                    required
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 px-3 py-2 w-full rounded-lg border border-neutral-200 bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded text-[#0D9488]"
                    />
                    <span>Active Structure</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Description / Applicability Note
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional description of who uses this pay structure"
                  className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                />
              </div>

              {/* Component Selector Chips */}
              <div className="bg-neutral-50/80 border border-neutral-200 rounded-xl p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-neutral-800">
                    Available Components ({components.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const allActive = components.filter((c) => c.is_active);
                      setItems(
                        allActive.map((c, idx) => ({
                          component_id: c.id,
                          sort_order: idx + 1,
                          override_calc_type: null,
                          override_value: null,
                          override_formula: null,
                        }))
                      );
                    }}
                    className="text-[11px] font-semibold text-[#0D9488] hover:underline cursor-pointer"
                  >
                    Select All Active
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                  {components.map((c) => {
                    const selected = selectedIds.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleComponent(c.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                          selected
                            ? 'bg-[#0D9488] text-white border-[#0D9488] shadow-2xs'
                            : 'bg-white text-neutral-700 border-neutral-200 hover:border-[#0D9488]/60'
                        }`}
                      >
                        <i className={`fas ${selected ? 'fa-check' : 'fa-plus'} text-[9px]`} />
                        <span>{c.name}</span>
                        <span className={`font-mono text-[9px] ${selected ? 'text-teal-100' : 'text-neutral-400'}`}>
                          ({c.code})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Bound Components List with Order & Overrides */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-neutral-800">
                  Bound Structure Order & Optional Overrides ({items.length})
                </div>
                {items.length === 0 && (
                  <div className="text-xs text-neutral-500 p-4 border border-dashed border-neutral-300 rounded-xl text-center">
                    Click components above to add them to this salary structure.
                  </div>
                )}

                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {items.map((it, idx) => {
                    const comp = componentById.get(it.component_id);
                    if (!comp) return null;
                    const effectiveCalc = it.override_calc_type || comp.calc_type;

                    return (
                      <div
                        key={it.component_id}
                        className="p-2.5 rounded-xl border border-neutral-200 bg-white space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-mono text-neutral-400 w-4">
                              #{idx + 1}
                            </span>
                            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-700">
                              {comp.code}
                            </span>
                            <span className="text-xs font-semibold text-neutral-900 truncate">
                              {comp.name}
                            </span>
                            <span
                              className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${
                                comp.type === 'income'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : comp.type === 'deduction'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-sky-50 text-sky-700'
                              }`}
                            >
                              {comp.type}
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => moveItem(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 text-neutral-400 hover:text-neutral-700 disabled:opacity-30 cursor-pointer"
                              title="Move Up"
                            >
                              <i className="fas fa-arrow-up text-[10px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(idx, 1)}
                              disabled={idx === items.length - 1}
                              className="p-1 text-neutral-400 hover:text-neutral-700 disabled:opacity-30 cursor-pointer"
                              title="Move Down"
                            >
                              <i className="fas fa-arrow-down text-[10px]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleComponent(comp.id)}
                              className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                              title="Remove"
                            >
                              <i className="fas fa-times text-xs" />
                            </button>
                          </div>
                        </div>

                        {/* Inline Structure Overrides */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-neutral-100">
                          <div>
                            <select
                              value={it.override_calc_type || ''}
                              onChange={(e) =>
                                updateItemOverride(it.component_id, {
                                  override_calc_type: (e.target.value || null) as ComponentCalcType | null,
                                })
                              }
                              className="w-full px-2 py-1 text-[11px] border border-neutral-200 rounded-md bg-neutral-50"
                            >
                              <option value="">Default ({comp.calc_type})</option>
                              <option value="fixed">Override: Fixed</option>
                              <option value="percentage">Override: %</option>
                              <option value="formula">Override: Formula</option>
                            </select>
                          </div>

                          {(effectiveCalc === 'fixed' || effectiveCalc === 'percentage') && (
                            <div>
                              <input
                                type="number"
                                step="0.01"
                                value={it.override_value ?? ''}
                                onChange={(e) =>
                                  updateItemOverride(it.component_id, {
                                    override_value: e.target.value === '' ? null : Number(e.target.value),
                                  })
                                }
                                placeholder={`Default: ${comp.default_value}${effectiveCalc === 'percentage' ? '%' : ''}`}
                                className="w-full px-2 py-1 text-[11px] border border-neutral-200 rounded-md"
                              />
                            </div>
                          )}

                          {effectiveCalc === 'formula' && (
                            <div className="sm:col-span-2">
                              <input
                                type="text"
                                value={it.override_formula || ''}
                                onChange={(e) =>
                                  updateItemOverride(it.component_id, {
                                    override_formula: e.target.value || null,
                                  })
                                }
                                placeholder={`Default: ${comp.formula || 'Enter formula'}`}
                                className="w-full px-2 py-1 text-[11px] font-mono border border-neutral-200 rounded-md"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Pane: Live Calculator Preview (5 cols) */}
            <div className="lg:col-span-5 bg-[#F4FBF9] border border-[#E2F2EE] rounded-2xl p-4 flex flex-col space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0D9488]">
                  <i className="fas fa-bolt mr-1.5" />
                  Live Engine Preview
                </h4>
                <div className="inline-flex rounded-lg bg-white border border-[#E2F2EE] p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('ctc');
                      setPreviewAmount('600000');
                    }}
                    className={`px-2 py-0.5 rounded-md cursor-pointer ${
                      previewMode === 'ctc' ? 'bg-[#0D9488] text-white' : 'text-neutral-600'
                    }`}
                  >
                    Annual CTC
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewMode('gross');
                      setPreviewAmount('45000');
                    }}
                    className={`px-2 py-0.5 rounded-md cursor-pointer ${
                      previewMode === 'gross' ? 'bg-[#0D9488] text-white' : 'text-neutral-600'
                    }`}
                  >
                    Monthly Gross
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">
                    {previewMode === 'ctc' ? 'Annual CTC (INR)' : 'Monthly Gross (INR)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1000"
                    value={previewAmount}
                    onChange={(e) => setPreviewAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-bold border border-[#E2F2EE] rounded-lg bg-white focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">
                    Test Paid Days / 30
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step="0.5"
                    value={previewPaidDays}
                    onChange={(e) => setPreviewPaidDays(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm font-bold border border-[#E2F2EE] rounded-lg bg-white focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              {previewMode === 'ctc' && (
                <div className="flex flex-wrap gap-1">
                  {[
                    { label: '₹3.6L', val: '360000' },
                    { label: '₹6L', val: '600000' },
                    { label: '₹12L', val: '1200000' },
                    { label: '₹18L', val: '1800000' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setPreviewAmount(preset.val)}
                      className="px-2 py-0.5 text-[10px] font-semibold bg-white border border-[#E2F2EE] hover:border-[#0D9488] rounded-md text-neutral-700 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              )}

              {liveResult ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-neutral-400">Earned Gross</div>
                      <div className="text-base font-extrabold text-neutral-900">
                        {formatInr(liveResult.gross)}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-emerald-600">Net Take-Home</div>
                      <div className="text-base font-extrabold text-emerald-700">
                        {formatInr(liveResult.netPay)}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-rose-500">Deductions</div>
                      <div className="text-sm font-bold text-rose-600">
                        -{formatInr(liveResult.totalDeductions)}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-sky-600">Employer Share</div>
                      <div className="text-sm font-bold text-sky-700">
                        +{formatInr(liveResult.totalContributions)}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-[#E2F2EE] flex-1 overflow-y-auto max-h-60 divide-y divide-neutral-100">
                    {liveResult.lines.map((line) => (
                      <div
                        key={line.componentCode}
                        className="px-3 py-1.5 flex items-center justify-between text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-medium text-neutral-800">{line.componentName}</span>
                          <span className="ml-1.5 text-[10px] font-mono text-neutral-400">
                            ({line.componentCode})
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold shrink-0 ${
                            line.type === 'income'
                              ? 'text-emerald-700'
                              : line.type === 'deduction'
                              ? 'text-rose-600'
                              : 'text-sky-700'
                          }`}
                        >
                          {line.type === 'deduction' ? '-' : ''}₹
                          {line.amount.toLocaleString('en-IN', {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="text-[11px] text-neutral-600 flex items-center justify-between pt-1">
                    <span>Effective Monthly CTC Cost:</span>
                    <strong className="text-neutral-900">{formatInr(liveResult.ctcMonthly)} / mo</strong>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-neutral-500 py-8">
                  Select components on the left to preview calculations.
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveMutation.isPending}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7F74] rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saveMutation.isPending && <i className="fas fa-spinner fa-spin" />}
              <span>{isEditing ? 'Update Structure' : 'Create Structure'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
