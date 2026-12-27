import { useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  useCloneSalaryStructure,
  useDeleteSalaryStructure,
  useEmployeeAssignments,
  useSalaryComponents,
  useSalaryStructures,
  useSeedDefaultComponents,
} from '../hooks/usePayrollQueries';
import type { PayrollSettings, SalaryStructure } from '../types';
import type { StatutoryConfigsMap } from '../api/statutoryConfigService';
import { calculateSalary } from '../engine/calculator';
import SalaryStructureModal from './SalaryStructureModal';

interface SalaryStructuresTabProps {
  organizationId: string;
  canConfigure: boolean;
  statutoryConfig?: StatutoryConfigsMap;
  settings?: PayrollSettings | null;
}

export default function SalaryStructuresTab({
  organizationId,
  canConfigure,
  statutoryConfig,
  settings,
}: SalaryStructuresTabProps) {
  const { data: structures = [], isLoading } = useSalaryStructures(organizationId);
  const { data: components = [] } = useSalaryComponents(organizationId);
  const { data: assignments = [] } = useEmployeeAssignments(organizationId);

  const cloneMutation = useCloneSalaryStructure();
  const deleteMutation = useDeleteSalaryStructure();
  const seedMutation = useSeedDefaultComponents();

  const [sampleCtc, setSampleCtc] = useState(600000);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingStructure, setEditingStructure] = useState<SalaryStructure | null>(null);

  const assignedCounts = useMemo(() => {
    const counts = new Map<string, number>();
    const activeEmpStruct = new Set<string>();
    assignments.forEach((a) => {
      if (a.approval_status === 'rejected') return;
      const key = `${a.employee_id}:${a.structure_id}`;
      if (!activeEmpStruct.has(key)) {
        activeEmpStruct.add(key);
        counts.set(a.structure_id, (counts.get(a.structure_id) || 0) + 1);
      }
    });
    return counts;
  }, [assignments]);

  const handleClone = async (struct: SalaryStructure) => {
    const { value: newName, isDismissed } = await Swal.fire({
      title: 'Clone Salary Structure',
      input: 'text',
      inputLabel: 'New Structure Name',
      inputValue: `${struct.name} (Copy)`,
      showCancelButton: true,
      confirmButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Clone Structure',
    });

    if (isDismissed || !newName?.trim()) return;

    try {
      await cloneMutation.mutateAsync({
        organizationId,
        sourceStructureId: struct.id,
        newName: newName.trim(),
      });
      await Swal.fire({
        icon: 'success',
        title: 'Structure Cloned',
        timer: 1400,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to clone', 'error');
    }
  };

  const handleDelete = async (struct: SalaryStructure) => {
    const count = assignedCounts.get(struct.id) || 0;
    const res = await Swal.fire({
      title: `Delete "${struct.name}"?`,
      text:
        count > 0
          ? `${count} employees are referencing this structure. Delete only if no longer needed.`
          : 'This will remove the salary structure definition.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Delete',
    });

    if (!res.isConfirmed) return;

    try {
      await deleteMutation.mutateAsync({ organizationId, structureId: struct.id });
    } catch (err: unknown) {
      await Swal.fire('Cannot Delete', err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-bold text-neutral-700">Quick Card Preview CTC:</span>
          {[360000, 600000, 1200000, 1800000].map((ctc) => (
            <button
              key={ctc}
              type="button"
              onClick={() => setSampleCtc(ctc)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                sampleCtc === ctc
                  ? 'bg-primary text-white border-primary'
                  : 'bg-primary-50 text-neutral-700 border-primary-100 hover:border-primary'
              }`}
            >
              ₹{(ctc / 100000).toFixed(1).replace(/\.0$/, '')} LPA
            </button>
          ))}
        </div>

        {canConfigure && (
          <button
            type="button"
            onClick={() => {
              setEditingStructure(null);
              setModalOpen(true);
            }}
            disabled={components.length === 0}
            className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-50"
          >
            <i className="fas fa-plus" />
            <span>New Salary Structure</span>
          </button>
        )}
      </div>

      {/* Empty State */}
      {!isLoading && structures.length === 0 && (
        <div className="bg-primary-50 border border-primary-100 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white border border-primary-100 text-primary flex items-center justify-center mx-auto mb-3 shadow-xs">
            <i className="fas fa-sitemap text-xl" />
          </div>
          <h4 className="text-base font-bold text-neutral-900">No Salary Structures Created Yet</h4>
          <p className="text-xs text-neutral-600 max-w-md mx-auto mt-1 mb-4">
            A Salary Structure combines Income, Deduction, and Employer Contribution components into a reusable CTC template for assigning to employees.
          </p>
          {canConfigure && (
            <div className="flex items-center justify-center gap-2 flex-wrap">
              {components.length === 0 && (
                <button
                  type="button"
                  onClick={() => seedMutation.mutate(organizationId)}
                  disabled={seedMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-magic" />
                  <span>Seed Standard Indian Structure & Components</span>
                </button>
              )}
              {components.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingStructure(null);
                    setModalOpen(true);
                  }}
                  className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <i className="fas fa-plus" />
                  <span>Build First Salary Structure</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Structures Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {structures.map((struct) => {
          const bound = struct.components || [];
          const empCount = assignedCounts.get(struct.id) || 0;

          let preview = null;
          try {
            if (bound.length > 0) {
              preview = calculateSalary({
                structure: struct,
                componentsCatalog: components,
                inputMode: 'ctc',
                ctcAnnual: sampleCtc,
                attendanceSummary: {
                  daysInMonth: 30,
                  paidDays: 30,
                  lopDays: 0,
                  presentDays: 26,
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
              });
            }
          } catch {
            preview = null;
          }

          return (
            <div
              key={struct.id}
              className="bg-white rounded-2xl border border-neutral-200/80 shadow-2xs p-4 flex flex-col justify-between space-y-3 hover:border-primary/40 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-neutral-900">{struct.name}</h4>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${
                          struct.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        {struct.is_active ? 'Active' : 'Inactive'}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-primary-50 text-primary border border-primary-100">
                        {empCount} {empCount === 1 ? 'Employee' : 'Employees'}
                      </span>
                    </div>
                    {struct.description && (
                      <p className="text-xs text-neutral-500 mt-1">{struct.description}</p>
                    )}
                  </div>

                  {canConfigure && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStructure(struct);
                          setModalOpen(true);
                        }}
                        title="Edit Structure & Preview"
                        className="p-1.5 text-neutral-500 hover:text-primary hover:bg-primary-50 rounded-lg cursor-pointer"
                      >
                        <i className="fas fa-edit text-xs" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClone(struct)}
                        title="Clone Structure"
                        className="p-1.5 text-neutral-500 hover:text-sky-600 hover:bg-sky-50 rounded-lg cursor-pointer"
                      >
                        <i className="fas fa-copy text-xs" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(struct)}
                        title="Delete Structure"
                        className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                      >
                        <i className="fas fa-trash-alt text-xs" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Calculation Mini-Summary at Sample CTC */}
                {preview && (
                  <div className="grid grid-cols-4 gap-2 bg-primary-50 border border-primary-100 rounded-xl p-2.5 text-center">
                    <div>
                      <div className="text-[9px] font-bold uppercase text-neutral-500">Monthly Gross</div>
                      <div className="text-xs font-extrabold text-neutral-900">
                        ₹{Math.round(preview.gross).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase text-rose-500">Deductions</div>
                      <div className="text-xs font-extrabold text-rose-600">
                        -₹{Math.round(preview.totalDeductions).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase text-sky-600">ER Contrib.</div>
                      <div className="text-xs font-extrabold text-sky-700">
                        +₹{Math.round(preview.totalContributions).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] font-bold uppercase text-emerald-600">Est. In-Hand</div>
                      <div className="text-xs font-extrabold text-emerald-700">
                        ₹{Math.round(preview.netPay).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                )}

                {/* Bound Component Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {bound.map((sc) => {
                    const c = sc.component || components.find((item) => item.id === sc.component_id);
                    if (!c) return null;
                    const colorCls =
                      c.type === 'income'
                        ? 'bg-emerald-50/80 text-emerald-800 border-emerald-200/70'
                        : c.type === 'deduction'
                        ? 'bg-rose-50/80 text-rose-800 border-rose-200/70'
                        : 'bg-sky-50/80 text-sky-800 border-sky-200/70';

                    const hasOverride =
                      sc.override_calc_type ||
                      (sc.override_value !== null && sc.override_value !== undefined) ||
                      sc.override_formula;

                    return (
                      <span
                        key={sc.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border ${colorCls}`}
                      >
                        <span>{c.name}</span>
                        {hasOverride && (
                          <i className="fas fa-sliders-h text-[9px] opacity-70" title="Custom Structure Override" />
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px] text-neutral-500">
                <span>{bound.length} components mapped</span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingStructure(struct);
                    setModalOpen(true);
                  }}
                  className="text-primary font-semibold hover:underline cursor-pointer"
                >
                  {canConfigure ? 'Configure & Test Formula →' : 'View Breakup Simulator →'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <SalaryStructureModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingStructure(null);
        }}
        organizationId={organizationId}
        components={components}
        statutoryConfig={statutoryConfig}
        settings={settings}
        structure={editingStructure}
      />
    </div>
  );
}
