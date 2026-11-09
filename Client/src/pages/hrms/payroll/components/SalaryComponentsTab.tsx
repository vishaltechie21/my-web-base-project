import React, { useState, useMemo } from 'react';
import type { SalaryComponent, ComponentType } from '../../../../types/payroll';
import {
  useSalaryComponents,
  useSaveSalaryComponent,
  useDeleteSalaryComponent,
  useSeedDefaultComponents
} from '../../../../hooks/payroll/usePayrollQueries';
import { SalaryComponentModal } from './SalaryComponentModal';
import { StatCard } from '@shared/components/StatCards';
import Loader from '@shared/components/Loader';
import Swal from 'sweetalert2';

interface SalaryComponentsTabProps {
  organizationId: string;
}

export const SalaryComponentsTab: React.FC<SalaryComponentsTabProps> = ({ organizationId }) => {
  const { data: components = [], isLoading, refetch } = useSalaryComponents(organizationId);
  const saveMutation = useSaveSalaryComponent();
  const deleteMutation = useDeleteSalaryComponent();
  const seedMutation = useSeedDefaultComponents();

  const [activeTab, setActiveTab] = useState<'all' | ComponentType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingComponent, setEditingComponent] = useState<SalaryComponent | null>(null);

  // Grouped counts
  const counts = useMemo(() => {
    return {
      all: components.length,
      income: components.filter((c) => c.type === 'income').length,
      deduction: components.filter((c) => c.type === 'deduction').length,
      contribution: components.filter((c) => c.type === 'contribution').length,
    };
  }, [components]);

  // Filtered components
  const filteredComponents = useMemo(() => {
    return components.filter((c) => {
      const matchesType = activeTab === 'all' || c.type === activeTab;
      const matchesSearch =
        searchTerm === '' ||
        c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.code.toLowerCase().includes(searchTerm.toLowerCase());
      return matchesType && matchesSearch;
    });
  }, [components, activeTab, searchTerm]);

  const handleCreateNew = () => {
    setEditingComponent(null);
    setIsModalOpen(true);
  };

  const handleEdit = (comp: SalaryComponent) => {
    setEditingComponent(comp);
    setIsModalOpen(true);
  };

  const handleDelete = async (comp: SalaryComponent) => {
    const confirm = await Swal.fire({
      title: `Delete ${comp.name}?`,
      text: 'This component will be removed from your organization salary components list.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Yes, delete',
      cancelButtonText: 'Cancel',
    });

    if (confirm.isConfirmed) {
      try {
        await deleteMutation.mutateAsync({ organizationId, componentId: comp.id });
        Swal.fire('Deleted!', `${comp.name} has been deleted.`, 'success');
      } catch (err: any) {
        Swal.fire('Error', err?.message || 'Failed to delete component', 'error');
      }
    }
  };

  const handleToggleActive = async (comp: SalaryComponent) => {
    try {
      await saveMutation.mutateAsync({
        organizationId,
        component: {
          ...comp,
          is_active: !comp.is_active,
        },
      });
    } catch (err: any) {
      Swal.fire('Error', err?.message || 'Failed to update component status', 'error');
    }
  };

  const handleSeedDefaults = async () => {
    const confirm = await Swal.fire({
      title: 'Seed Standard Components?',
      text: 'This will add default Indian payroll components (Basic, HRA, PF, ESI, Professional Tax, Gratuity, etc.) to your organization.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Seed Defaults',
    });

    if (confirm.isConfirmed) {
      try {
        await seedMutation.mutateAsync(organizationId);
        // Fallback default components if database RPC was not found
        const defaultList: Partial<SalaryComponent>[] = [
          { code: 'BASIC', name: 'Basic Salary', type: 'income', calc_type: 'percentage', percentage_of: 'CTC', default_value: 50, is_taxable: true, is_statutory: true, is_part_of_ctc: true, is_pro_rata: true, show_on_payslip: true, is_active: true },
          { code: 'HRA', name: 'House Rent Allowance', type: 'income', calc_type: 'percentage', percentage_of: 'BASIC', default_value: 40, is_taxable: true, is_statutory: false, is_part_of_ctc: true, is_pro_rata: true, show_on_payslip: true, is_active: true },
          { code: 'SPECIAL_ALLOW', name: 'Special Allowance', type: 'income', calc_type: 'percentage', percentage_of: 'CTC', default_value: 20, is_taxable: true, is_statutory: false, is_part_of_ctc: true, is_pro_rata: true, show_on_payslip: true, is_active: true },
          { code: 'CONVEYANCE', name: 'Conveyance Allowance', type: 'income', calc_type: 'fixed', default_value: 1600, is_taxable: true, is_statutory: false, is_part_of_ctc: true, is_pro_rata: true, show_on_payslip: true, is_active: true },
          { code: 'MEDICAL', name: 'Medical Allowance', type: 'income', calc_type: 'fixed', default_value: 1250, is_taxable: true, is_statutory: false, is_part_of_ctc: true, is_pro_rata: true, show_on_payslip: true, is_active: true },
          { code: 'PF_EE', name: 'Provident Fund (Employee)', type: 'deduction', calc_type: 'percentage', percentage_of: 'BASIC', default_value: 12, is_taxable: false, is_statutory: true, is_part_of_ctc: true, is_pro_rata: false, show_on_payslip: true, is_active: true },
          { code: 'ESI_EE', name: 'Employee State Insurance (ESI)', type: 'deduction', calc_type: 'percentage', percentage_of: 'GROSS', default_value: 0.75, is_taxable: false, is_statutory: true, is_part_of_ctc: true, is_pro_rata: false, show_on_payslip: true, is_active: true },
          { code: 'PROF_TAX', name: 'Professional Tax (PT)', type: 'deduction', calc_type: 'fixed', default_value: 200, is_taxable: false, is_statutory: true, is_part_of_ctc: false, is_pro_rata: false, show_on_payslip: true, is_active: true },
          { code: 'TDS', name: 'Tax Deducted at Source (TDS)', type: 'deduction', calc_type: 'fixed', default_value: 0, is_taxable: false, is_statutory: true, is_part_of_ctc: false, is_pro_rata: false, show_on_payslip: true, is_active: true },
          { code: 'PF_ER', name: 'Provident Fund (Employer)', type: 'contribution', calc_type: 'percentage', percentage_of: 'BASIC', default_value: 12, is_taxable: false, is_statutory: true, is_part_of_ctc: true, is_pro_rata: false, show_on_payslip: true, is_active: true },
          { code: 'ESI_ER', name: 'ESI (Employer)', type: 'contribution', calc_type: 'percentage', percentage_of: 'GROSS', default_value: 3.25, is_taxable: false, is_statutory: true, is_part_of_ctc: true, is_pro_rata: false, show_on_payslip: true, is_active: true },
          { code: 'GRATUITY', name: 'Gratuity', type: 'contribution', calc_type: 'percentage', percentage_of: 'BASIC', default_value: 4.81, is_taxable: false, is_statutory: true, is_part_of_ctc: true, is_pro_rata: false, show_on_payslip: true, is_active: true },
        ];

        for (const item of defaultList) {
          const exists = components.some((c) => c.code === item.code);
          if (!exists) {
            try {
              await saveMutation.mutateAsync({ organizationId, component: item });
            } catch {
              // Ignore single duplicate errors
            }
          }
        }
        await refetch();
        Swal.fire('Success', 'Default salary components seeded successfully!', 'success');
      } catch (err: any) {
        Swal.fire('Error', err?.message || 'Failed to seed components', 'error');
      }
    }
  };

  if (isLoading) return <Loader />;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Top Banner & Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <div
          onClick={() => setActiveTab('all')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'all'
              ? 'border-primary bg-primary/5 shadow-sm'
              : 'border-neutral-200/80 bg-white hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500 uppercase tracking-wider">
              Total Components
            </span>
            <span className="w-7 h-7 rounded-lg bg-neutral-100 flex items-center justify-center text-neutral-600 text-xs">
              <i className="fas fa-layer-group" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-neutral-900">{counts.all}</div>
          <div className="mt-1 flex items-center gap-1 text-[11px] text-neutral-400">
            <span>Configured in structure</span>
          </div>
        </div>

        <div
          onClick={() => setActiveTab('income')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'income'
              ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
              : 'border-neutral-200/80 bg-white hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">
              Income / Earnings
            </span>
            <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs">
              <i className="fas fa-coins" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">{counts.income}</div>
          <div className="mt-1 text-[11px] text-emerald-600/70">Basic, HRA, Allowances</div>
        </div>

        <div
          onClick={() => setActiveTab('deduction')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'deduction'
              ? 'border-rose-500 bg-rose-50/50 shadow-sm'
              : 'border-neutral-200/80 bg-white hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-600 uppercase tracking-wider">
              Deductions
            </span>
            <span className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center text-xs">
              <i className="fas fa-minus-circle" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-700">{counts.deduction}</div>
          <div className="mt-1 text-[11px] text-rose-600/70">PF, ESI, PT, TDS</div>
        </div>

        <div
          onClick={() => setActiveTab('contribution')}
          className={`p-4 rounded-xl border transition-all cursor-pointer ${
            activeTab === 'contribution'
              ? 'border-indigo-500 bg-indigo-50/50 shadow-sm'
              : 'border-neutral-200/80 bg-white hover:border-neutral-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-600 uppercase tracking-wider">
              Contributions (Org)
            </span>
            <span className="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs">
              <i className="fas fa-shield-heart" />
            </span>
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-700">{counts.contribution}</div>
          <div className="mt-1 text-[11px] text-indigo-600/70">PF Employer, Gratuity</div>
        </div>
      </div>

      {/* Controls & Filter Toolbar */}
      <div className="bg-white rounded-xl border border-neutral-200/80 p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search & Category Pills */}
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-full sm:w-60">
            <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search components..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all"
            />
          </div>

          <div className="flex items-center space-x-1 border-l border-neutral-200 pl-2">
            {(['all', 'income', 'deduction', 'contribution'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1 text-xs font-semibold rounded-lg transition-all capitalize ${
                  activeTab === tab
                    ? 'bg-neutral-900 text-white shadow-sm'
                    : 'text-neutral-600 hover:bg-neutral-100'
                }`}
              >
                {tab === 'all' ? 'All' : tab} ({counts[tab]})
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2 shrink-0">
          {components.length === 0 && (
            <button
              type="button"
              onClick={handleSeedDefaults}
              className="px-3 py-1.5 text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <i className="fas fa-wand-magic-sparkles text-xs" />
              <span>Seed Standard Defaults</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCreateNew}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-lg shadow-sm transition-all flex items-center gap-1.5"
          >
            <i className="fas fa-plus text-xs" />
            <span>Add Component</span>
          </button>
        </div>
      </div>

      {/* Components Table View */}
      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50/60 text-[11px] font-bold text-neutral-600 uppercase tracking-wider">
                <th className="py-3 px-4">Component Code & Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Calculation Method</th>
                <th className="py-3 px-4">Rate / Value</th>
                <th className="py-3 px-4">Attributes</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {filteredComponents.map((comp) => {
                const isIncome = comp.type === 'income';
                const isDeduction = comp.type === 'deduction';
                return (
                  <tr key={comp.id} className="hover:bg-neutral-50/60 transition-colors">
                    {/* Code & Name */}
                    <td className="py-3 px-4">
                      <div className="flex items-center space-x-2.5">
                        <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-neutral-100 text-neutral-800 border border-neutral-200/60">
                          {comp.code}
                        </span>
                        <div>
                          <div className="font-semibold text-neutral-900">{comp.name}</div>
                          {comp.formula && (
                            <div className="font-mono text-[10px] text-neutral-400 truncate max-w-[160px]">
                              {comp.formula}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Category Pill */}
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          isIncome
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                            : isDeduction
                            ? 'bg-rose-50 text-rose-700 border border-rose-200/60'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200/60'
                        }`}
                      >
                        <i
                          className={`fas ${
                            isIncome
                              ? 'fa-arrow-up text-[9px]'
                              : isDeduction
                              ? 'fa-arrow-down text-[9px]'
                              : 'fa-shield-halved text-[9px]'
                          }`}
                        />
                        <span className="capitalize">{comp.type}</span>
                      </span>
                    </td>

                    {/* Calculation Method */}
                    <td className="py-3 px-4 text-neutral-700">
                      <div className="font-medium">
                        {comp.calc_type === 'percentage'
                          ? `% of ${comp.percentage_of || 'Basic'}`
                          : comp.calc_type === 'fixed'
                          ? 'Fixed Flat Rate'
                          : comp.calc_type === 'attendance_based'
                          ? 'Attendance Pro-Rata'
                          : 'Custom Formula'}
                      </div>
                    </td>

                    {/* Value */}
                    <td className="py-3 px-4 font-semibold text-neutral-900">
                      {comp.calc_type === 'percentage'
                        ? `${comp.default_value}%`
                        : `₹${Number(comp.default_value || 0).toLocaleString()}`}
                    </td>

                    {/* Attributes */}
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        {comp.is_taxable && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-medium">
                            Taxable
                          </span>
                        )}
                        {comp.is_statutory && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/60 font-semibold">
                            Statutory
                          </span>
                        )}
                        {comp.is_part_of_ctc && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">
                            CTC
                          </span>
                        )}
                        {comp.show_on_payslip && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                            Payslip
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Status Toggle */}
                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(comp)}
                        className={`text-xs px-2.5 py-1 rounded-full font-semibold transition-colors ${
                          comp.is_active
                            ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                            : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'
                        }`}
                      >
                        {comp.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(comp)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-primary hover:bg-neutral-100 transition-colors"
                          title="Edit Component"
                        >
                          <i className="fas fa-edit text-xs" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(comp)}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete Component"
                        >
                          <i className="fas fa-trash-alt text-xs" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredComponents.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <i className="fas fa-folder-open text-3xl text-neutral-300" />
                      <p className="text-sm font-semibold text-neutral-600">No salary components found</p>
                      <p className="text-xs text-neutral-400">
                        {searchTerm ? 'Try adjusting your search criteria.' : 'Click "Add Component" or "Seed Standard Defaults" to get started.'}
                      </p>
                      {components.length === 0 && (
                        <button
                          type="button"
                          onClick={handleSeedDefaults}
                          className="mt-2 px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-md transition-all flex items-center gap-2"
                        >
                          <i className="fas fa-wand-magic-sparkles" />
                          <span>Seed Indian Standard Defaults</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal */}
      <SalaryComponentModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialData={editingComponent}
        onSave={async (comp) => {
          await saveMutation.mutateAsync({
            organizationId,
            component: comp,
          });
          await refetch();
          Swal.fire({
            icon: 'success',
            title: editingComponent ? 'Component Updated' : 'Component Created',
            timer: 1500,
            showConfirmButton: false,
          });
        }}
      />
    </div>
  );
};

