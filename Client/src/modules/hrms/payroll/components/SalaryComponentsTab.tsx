import { useMemo, useState } from 'react';
import { TableHeader } from '@shared/components/ui/TableHeader';
import Swal from 'sweetalert2';
import { StatCard } from '@shared/components/StatCards';
import {
  useDeleteSalaryComponent,
  useSalaryComponents,
  useSaveSalaryComponent,
  useSeedDefaultComponents,
} from '../hooks/usePayrollQueries';
import type { ComponentType, SalaryComponent } from '../types';
import SalaryComponentModal from './SalaryComponentModal';

interface SalaryComponentsTabProps {
  organizationId: string;
  canConfigure: boolean;
}

export default function SalaryComponentsTab({
  organizationId,
  canConfigure,
}: SalaryComponentsTabProps) {
  const { data: components = [], isLoading } = useSalaryComponents(organizationId);
  const saveMutation = useSaveSalaryComponent();
  const deleteMutation = useDeleteSalaryComponent();
  const seedMutation = useSeedDefaultComponents();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ComponentType | 'statutory'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingComponent, setEditingComponent] = useState<SalaryComponent | null>(null);

  const stats = useMemo(() => {
    const income = components.filter((c) => c.type === 'income').length;
    const deduction = components.filter((c) => c.type === 'deduction').length;
    const contribution = components.filter((c) => c.type === 'contribution').length;
    const statutory = components.filter((c) => c.is_statutory).length;
    return { total: components.length, income, deduction, contribution, statutory };
  }, [components]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return components.filter((c) => {
      if (typeFilter === 'statutory' && !c.is_statutory) return false;
      if (typeFilter !== 'all' && typeFilter !== 'statutory' && c.type !== typeFilter) return false;
      if (q) {
        return (
          c.name.toLowerCase().includes(q) ||
          c.code.toLowerCase().includes(q) ||
          (c.formula || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [components, search, typeFilter]);

  const handleSeedDefaults = async () => {
    try {
      await seedMutation.mutateAsync(organizationId);
      await Swal.fire({
        icon: 'success',
        title: 'Standard Payroll Defaults Loaded',
        text: '16 Indian salary components, Standard CTC structure, PF/ESI/PT slabs, and Payslip template are ready.',
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to seed defaults', 'error');
    }
  };

  const handleToggleActive = async (comp: SalaryComponent) => {
    if (!canConfigure) return;
    try {
      await saveMutation.mutateAsync({
        organizationId,
        component: { ...comp, is_active: !comp.is_active },
      });
    } catch (err: unknown) {
      await Swal.fire('Error', err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleDelete = async (comp: SalaryComponent) => {
    const res = await Swal.fire({
      title: `Delete ${comp.name}?`,
      text: `Code: ${comp.code}. If it is used in existing salary structures, deletion may fail.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#E11D48',
      confirmButtonText: 'Delete Component',
    });

    if (!res.isConfirmed) return;

    try {
      await deleteMutation.mutateAsync({ organizationId, componentId: comp.id });
    } catch (err: unknown) {
      await Swal.fire('Cannot Delete', err instanceof Error ? err.message : 'Failed to delete component', 'error');
    }
  };

  const getRuleSummary = (c: SalaryComponent) => {
    if (c.calc_type === 'fixed') return `Fixed ₹${Number(c.default_value || 0).toLocaleString('en-IN')}`;
    if (c.calc_type === 'percentage') return `${c.default_value}% of ${c.percentage_of || 'BASIC'}`;
    if (c.calc_type === 'formula') return c.formula || 'Formula';
    if (c.calc_type === 'slab') return 'State Slab Table (PT)';
    if (c.calc_type === 'attendance_based') {
      return c.formula ? c.formula : 'Attendance / LOP Pro-rata';
    }
    return '-';
  };

  return (
    <div className="space-y-4">
      {/* KPI Filter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        <StatCard
          minimal
          title="All Components"
          value={stats.total}
          color="primary"
          onClick={() => setTypeFilter('all')}
          isActive={typeFilter === 'all'}
        />
        <StatCard
          minimal
          title="Income / Earnings"
          value={stats.income}
          color="emerald"
          onClick={() => setTypeFilter('income')}
          isActive={typeFilter === 'income'}
        />
        <StatCard
          minimal
          title="Deductions"
          value={stats.deduction}
          color="rose"
          onClick={() => setTypeFilter('deduction')}
          isActive={typeFilter === 'deduction'}
        />
        <StatCard
          minimal
          title="Employer Contrib."
          value={stats.contribution}
          color="info"
          onClick={() => setTypeFilter('contribution')}
          isActive={typeFilter === 'contribution'}
        />
        <StatCard
          minimal
          title="Statutory"
          value={stats.statutory}
          color="amber"
          onClick={() => setTypeFilter('statutory')}
          isActive={typeFilter === 'statutory'}
        />
      </div>

      {/* Action Toolbar */}
      <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, name or formula..."
            className="w-full pl-8 pr-3 py-1.5 text-xs sm:text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
          />
        </div>

        {canConfigure && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={seedMutation.isPending}
              className="px-3 py-1.5 rounded-lg border border-primary-100 bg-primary-50 text-primary-700 hover:bg-primary-100 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <i className={`fas ${seedMutation.isPending ? 'fa-spinner fa-spin' : 'fa-magic'}`} />
              <span>Seed Standard Indian Defaults</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingComponent(null);
                setModalOpen(true);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <i className="fas fa-plus" />
              <span>New Component</span>
            </button>
          </div>
        )}
      </div>

      {/* Empty Seed Callout */}
      {!isLoading && components.length === 0 && (
        <div className="bg-primary-50 border border-primary-100 rounded-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white border border-primary-100 text-primary flex items-center justify-center mx-auto mb-3 shadow-xs">
            <i className="fas fa-layer-group text-xl" />
          </div>
          <h4 className="text-base font-bold text-neutral-900">No Salary Components Configured Yet</h4>
          <p className="text-xs text-neutral-600 max-w-md mx-auto mt-1 mb-4">
            Bootstrap your payroll immediately with standard Indian components (Basic 40%, HRA 50%, DA, Conveyance, balancing Special Allowance, PF, ESI, PT, Gratuity & Advance recovery).
          </p>
          {canConfigure && (
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={seedMutation.isPending}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <i className={`fas ${seedMutation.isPending ? 'fa-spinner fa-spin' : 'fa-bolt'}`} />
              <span>Load Standard Indian Defaults Now</span>
            </button>
          )}
        </div>
      )}

      {/* Components Table */}
      {filtered.length > 0 && (
        <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
          <TableHeader title="Salary components" subtitle={`${filtered.length} component${filtered.length !== 1 ? 's' : ''}`} />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                  <th className="py-2.5 px-3.5">Code & Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Calculation Rule</th>
                  <th className="py-2.5 px-3">Behavior Flags</th>
                  <th className="py-2.5 px-3 text-center">Order</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  {canConfigure && <th className="py-2.5 px-3.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-xs">
                {filtered.map((comp) => (
                  <tr key={comp.id} className="hover:bg-neutral-50/70 transition-colors">
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-neutral-100 text-neutral-800 border border-neutral-200">
                          {comp.code}
                        </span>
                        <span className="font-semibold text-neutral-900">{comp.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          comp.type === 'income'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : comp.type === 'deduction'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-sky-50 text-sky-700 border border-sky-200'
                        }`}
                      >
                        {comp.type}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 max-w-xs">
                      <div className="font-mono text-[11px] text-neutral-700 truncate" title={getRuleSummary(comp)}>
                        {getRuleSummary(comp)}
                      </div>
                      {(comp.min_value !== null && comp.min_value !== undefined) ||
                      (comp.max_value !== null && comp.max_value !== undefined) ? (
                        <div className="text-[10px] text-neutral-400">
                          Caps: {comp.min_value ?? '—'} to {comp.max_value ?? '—'}
                        </div>
                      ) : null}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1">
                        {comp.is_part_of_ctc && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-primary-50 text-primary-700 font-medium">
                            CTC
                          </span>
                        )}
                        {comp.is_pro_rata && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-50 text-amber-700 font-medium">
                            Pro-Rata
                          </span>
                        )}
                        {comp.is_statutory && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-indigo-50 text-indigo-700 font-medium">
                            Statutory
                          </span>
                        )}
                        {comp.is_taxable && (
                          <span className="px-1.5 py-0.5 text-[10px] rounded bg-neutral-100 text-neutral-600 font-medium">
                            Taxable
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center text-neutral-500 font-mono">
                      {comp.payslip_order}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        disabled={!canConfigure || saveMutation.isPending}
                        onClick={() => handleToggleActive(comp)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                          comp.is_active
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-neutral-200 text-neutral-600'
                        } ${canConfigure ? 'cursor-pointer hover:opacity-80' : ''}`}
                      >
                        {comp.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>
                    {canConfigure && (
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingComponent(comp);
                              setModalOpen(true);
                            }}
                            title="Edit Component"
                            className="p-1.5 text-neutral-500 hover:text-primary hover:bg-primary-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <i className="fas fa-edit" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(comp)}
                            title="Delete Component"
                            className="p-1.5 text-neutral-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                          >
                            <i className="fas fa-trash-alt" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <SalaryComponentModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingComponent(null);
        }}
        onSave={async (payload) => {
          await saveMutation.mutateAsync({ organizationId, component: payload });
        }}
        component={editingComponent}
        existingComponents={components}
        isSaving={saveMutation.isPending}
      />
    </div>
  );
}
