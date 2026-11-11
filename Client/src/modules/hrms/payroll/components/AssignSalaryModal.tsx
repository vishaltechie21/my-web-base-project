import React, { useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import type { CrmUserProfile } from '@shared/types/user';
import type {
  EmployeeSalaryAssignment,
  PayrollSettings,
  SalaryComponent,
  SalaryStructure,
} from '../types';
import type { StatutoryConfigsMap } from '../api/statutoryConfigService';
import type { PayrollUserBasic } from '../api/payrollUsersHelper';
import { useAssignSalary, useBulkAssignSalary } from '../hooks/usePayrollQueries';
import { calculateSalary } from '../engine/calculator';

interface OverrideDraft {
  component_id: string;
  mode: 'none' | 'fixed' | 'percentage';
  value: string;
}

interface AssignSalaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  viewerProfile: CrmUserProfile | null;
  isAdminApprover: boolean;
  employees: PayrollUserBasic[];
  structures: SalaryStructure[];
  components: SalaryComponent[];
  statutoryConfig?: StatutoryConfigsMap;
  settings?: PayrollSettings | null;
  initialEmployeeId?: string | null;
  editingAssignment?: EmployeeSalaryAssignment | null;
  mode?: 'single' | 'bulk';
  preselectedEmployeeIds?: string[];
}

export default function AssignSalaryModal({
  isOpen,
  onClose,
  organizationId,
  viewerProfile,
  isAdminApprover,
  employees,
  structures,
  components,
  statutoryConfig,
  settings,
  initialEmployeeId,
  editingAssignment,
  mode = 'single',
  preselectedEmployeeIds = [],
}: AssignSalaryModalProps) {
  const assignMutation = useAssignSalary();
  const bulkMutation = useBulkAssignSalary();

  const [assignMode, setAssignMode] = useState<'single' | 'bulk'>(mode);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [structureId, setStructureId] = useState('');
  const [inputMode, setInputMode] = useState<'ctc' | 'gross'>('ctc');
  const [amount, setAmount] = useState('600000');
  const [effectiveFrom, setEffectiveFrom] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [effectiveTo, setEffectiveTo] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [autoApprove, setAutoApprove] = useState(isAdminApprover);
  const [showOverrides, setShowOverrides] = useState(false);
  const [overridesMap, setOverridesMap] = useState<Record<string, OverrideDraft>>({});
  const [empSearch, setEmpSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeStructures = useMemo(
    () => structures.filter((s) => s.is_active),
    [structures]
  );

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setAssignMode(editingAssignment ? 'single' : mode);
    setAutoApprove(isAdminApprover);
    setEmpSearch('');

    const defaultStructId =
      editingAssignment?.structure_id ||
      activeStructures[0]?.id ||
      structures[0]?.id ||
      '';
    setStructureId(defaultStructId);

    if (editingAssignment) {
      setSelectedEmpId(editingAssignment.employee_id);
      const isGross =
        (!editingAssignment.ctc_annual || editingAssignment.ctc_annual === 0) &&
        Boolean(editingAssignment.gross_monthly && editingAssignment.gross_monthly > 0);
      setInputMode(isGross ? 'gross' : 'ctc');
      setAmount(
        String(isGross ? editingAssignment.gross_monthly || 0 : editingAssignment.ctc_annual || 0)
      );
      setEffectiveFrom(editingAssignment.effective_from.slice(0, 10));
      setEffectiveTo(editingAssignment.effective_to ? editingAssignment.effective_to.slice(0, 10) : '');
      setRevisionReason(editingAssignment.revision_reason || '');

      const ovMap: Record<string, OverrideDraft> = {};
      (editingAssignment.overrides || []).forEach((ov) => {
        if (ov.fixed_value !== null && ov.fixed_value !== undefined) {
          ovMap[ov.component_id] = {
            component_id: ov.component_id,
            mode: 'fixed',
            value: String(ov.fixed_value),
          };
        } else if (ov.percentage !== null && ov.percentage !== undefined) {
          ovMap[ov.component_id] = {
            component_id: ov.component_id,
            mode: 'percentage',
            value: String(ov.percentage),
          };
        }
      });
      setOverridesMap(ovMap);
      setShowOverrides(Object.keys(ovMap).length > 0);
    } else {
      setSelectedEmpId(initialEmployeeId || employees[0]?.id || '');
      setSelectedBulkIds(preselectedEmployeeIds);
      setInputMode('ctc');
      setAmount('600000');
      const now = new Date();
      setEffectiveFrom(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`);
      setEffectiveTo('');
      setRevisionReason('');
      setOverridesMap({});
      setShowOverrides(false);
    }
  }, [
    isOpen,
    editingAssignment,
    initialEmployeeId,
    mode,
    preselectedEmployeeIds,
    isAdminApprover,
    activeStructures,
    structures,
    employees,
  ]);

  const selectedStructure = useMemo(
    () => structures.find((s) => s.id === structureId) || null,
    [structures, structureId]
  );

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmpId) || null,
    [employees, selectedEmpId]
  );

  const parsedOverrides = useMemo(() => {
    return Object.values(overridesMap)
      .filter((o) => o.mode !== 'none' && o.value !== '' && !Number.isNaN(Number(o.value)))
      .map((o, idx) => ({
        id: `ov-${idx}`,
        assignment_id: editingAssignment?.id || 'draft',
        component_id: o.component_id,
        fixed_value: o.mode === 'fixed' ? Number(o.value) : null,
        percentage: o.mode === 'percentage' ? Number(o.value) : null,
        created_at: '',
        updated_at: '',
      }));
  }, [overridesMap, editingAssignment?.id]);

  const liveBreakup = useMemo(() => {
    if (!selectedStructure) return null;
    const numericAmount = Math.max(0, Number(amount || 0));
    if (numericAmount <= 0) return null;

    try {
      return calculateSalary({
        structure: selectedStructure,
        componentsCatalog: components,
        employeeOverrides: assignMode === 'single' ? parsedOverrides : [],
        inputMode,
        ctcAnnual: inputMode === 'ctc' ? numericAmount : 0,
        grossMonthly: inputMode === 'gross' ? numericAmount : 0,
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
        state: selectedEmployee?.state || 'Maharashtra',
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear(),
      });
    } catch {
      return null;
    }
  }, [
    selectedStructure,
    components,
    assignMode,
    parsedOverrides,
    inputMode,
    amount,
    statutoryConfig,
    settings,
    selectedEmployee?.state,
  ]);

  const filteredBulkEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.name.toLowerCase().includes(q) ||
        (e.employee_id || '').toLowerCase().includes(q) ||
        (e.department || '').toLowerCase().includes(q)
    );
  }, [employees, empSearch]);

  if (!isOpen) return null;

  const isSubmitting = assignMutation.isPending || bulkMutation.isPending;

  const toggleBulkEmployee = (empId: string) => {
    setSelectedBulkIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const numVal = Number(amount || 0);
    if (!structureId) {
      setErrorMsg('Please select a salary structure.');
      return;
    }
    if (!numVal || numVal <= 0) {
      setErrorMsg(`Please enter a positive ${inputMode === 'ctc' ? 'Annual CTC' : 'Monthly Gross'}.`);
      return;
    }
    if (!effectiveFrom) {
      setErrorMsg('Effective From date is required.');
      return;
    }

    const ctcAnnualVal = inputMode === 'ctc' ? numVal : 0;
    const grossMonthlyVal =
      inputMode === 'gross'
        ? numVal
        : liveBreakup
        ? Math.round(liveBreakup.fullMonthGross * 100) / 100
        : null;

    try {
      if (assignMode === 'bulk') {
        if (selectedBulkIds.length === 0) {
          setErrorMsg('Select at least one employee for bulk assignment.');
          return;
        }
        const payloads = selectedBulkIds.map((empId) => ({
          employee_id: empId,
          structure_id: structureId,
          ctc_annual: ctcAnnualVal,
          gross_monthly: grossMonthlyVal,
          effective_from: effectiveFrom,
          effective_to: effectiveTo || null,
          revision_reason: revisionReason.trim() || 'Bulk Salary Assignment',
          created_by: viewerProfile?.id || null,
          actorName: viewerProfile?.name || 'HR',
          autoApprove: isAdminApprover ? autoApprove : false,
        }));

        const res = await bulkMutation.mutateAsync({ organizationId, assignments: payloads });
        if (res.errors.length > 0 && res.successCount === 0) {
          setErrorMsg(res.errors[0].error);
          return;
        }
        await Swal.fire({
          icon: res.errors.length > 0 ? 'warning' : 'success',
          title: `Assigned to ${res.successCount} Employees`,
          text:
            res.errors.length > 0
              ? `${res.errors.length} failed (overlapping effective dates).`
              : isAdminApprover && autoApprove
              ? 'All assignments saved and approved for payroll.'
              : 'Assignments submitted for Admin approval.',
          timer: 2200,
          showConfirmButton: res.errors.length > 0,
        });
        onClose();
        return;
      }

      if (!selectedEmpId) {
        setErrorMsg('Please select an employee.');
        return;
      }

      await assignMutation.mutateAsync({
        organizationId,
        payload: {
          id: editingAssignment?.id,
          employee_id: selectedEmpId,
          structure_id: structureId,
          ctc_annual: ctcAnnualVal,
          gross_monthly: grossMonthlyVal,
          effective_from: effectiveFrom,
          effective_to: effectiveTo || null,
          revision_reason: revisionReason.trim() || (editingAssignment ? 'Salary Revision' : 'Salary Structure Assignment'),
          created_by: viewerProfile?.id || null,
          actorName: viewerProfile?.name || 'HR',
          autoApprove: isAdminApprover ? autoApprove : false,
          overrides: parsedOverrides.map((o) => ({
            component_id: o.component_id,
            fixed_value: o.fixed_value,
            percentage: o.percentage,
          })),
        },
      });

      await Swal.fire({
        icon: 'success',
        title: editingAssignment ? 'Salary Assignment Updated' : 'Salary Assigned',
        text:
          isAdminApprover && autoApprove
            ? 'Assignment is Approved & Ready for monthly payroll processing.'
            : 'Submitted to Administrator approval queue.',
        timer: 1800,
        showConfirmButton: false,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save salary assignment');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-neutral-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#E2F2EE] flex items-center justify-center text-[#0D9488] shadow-2xs">
              <i className="fas fa-user-check" />
            </div>
            <div>
              <h3 className="text-base font-bold text-neutral-900">
                {editingAssignment
                  ? `Edit Assignment — ${editingAssignment.employee?.name || 'Employee'}`
                  : assignMode === 'bulk'
                  ? 'Bulk Assign Salary Structure'
                  : 'Assign / Revise Employee Salary'}
              </h3>
              <p className="text-xs text-neutral-500">
                Choose salary structure, set Annual CTC or Monthly Gross, review calculated breakup & Admin approval status
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!editingAssignment && (
              <div className="inline-flex rounded-lg bg-white border border-[#E2F2EE] p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAssignMode('single')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    assignMode === 'single' ? 'bg-[#0D9488] text-white' : 'text-neutral-600'
                  }`}
                >
                  Single
                </button>
                <button
                  type="button"
                  onClick={() => setAssignMode('bulk')}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    assignMode === 'bulk' ? 'bg-[#0D9488] text-white' : 'text-neutral-600'
                  }`}
                >
                  Bulk ({selectedBulkIds.length})
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="text-neutral-400 hover:text-neutral-700 p-1.5 rounded-lg hover:bg-white cursor-pointer"
            >
              <i className="fas fa-times" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column: Inputs (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-center gap-2">
                  <i className="fas fa-exclamation-circle" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Employee Selector (Single vs Bulk) */}
              {assignMode === 'single' ? (
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Employee <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    disabled={Boolean(editingAssignment)}
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white disabled:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  >
                    <option value="">-- Select Employee --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} {emp.employee_id ? `(${emp.employee_id})` : ''}
                        {emp.department ? ` — ${emp.department}` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="border border-neutral-200 rounded-xl p-3 bg-neutral-50/70 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-neutral-800">
                      Select Employees ({selectedBulkIds.length} selected)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedBulkIds(filteredBulkEmployees.map((e) => e.id))}
                        className="text-[11px] font-semibold text-[#0D9488] hover:underline cursor-pointer"
                      >
                        Select Shown
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBulkIds([])}
                        className="text-[11px] font-semibold text-neutral-500 hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="Filter employees by name, code or department..."
                    className="w-full px-2.5 py-1.5 text-xs border border-neutral-200 rounded-lg bg-white"
                  />
                  <div className="max-h-36 overflow-y-auto divide-y divide-neutral-100 bg-white rounded-lg border border-neutral-200">
                    {filteredBulkEmployees.map((emp) => {
                      const checked = selectedBulkIds.includes(emp.id);
                      return (
                        <label
                          key={emp.id}
                          className="flex items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-[#F4FBF9] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBulkEmployee(emp.id)}
                            className="rounded text-[#0D9488]"
                          />
                          <span className="font-semibold text-neutral-800">{emp.name}</span>
                          {emp.employee_id && (
                            <span className="text-[10px] font-mono text-neutral-500">
                              {emp.employee_id}
                            </span>
                          )}
                          {emp.department && (
                            <span className="text-[10px] text-neutral-400 ml-auto">
                              {emp.department}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Salary Structure + Input Mode */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Salary Structure <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={structureId}
                    onChange={(e) => setStructureId(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  >
                    <option value="">-- Select Structure --</option>
                    {structures.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {!s.is_active ? '(Inactive)' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Compensation Basis
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 bg-neutral-100 p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('ctc');
                        if (Number(amount) < 100000) setAmount('600000');
                      }}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        inputMode === 'ctc'
                          ? 'bg-white text-[#0D9488] shadow-2xs'
                          : 'text-neutral-600'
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
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        inputMode === 'gross'
                          ? 'bg-white text-[#0D9488] shadow-2xs'
                          : 'text-neutral-600'
                      }`}
                    >
                      Monthly Gross
                    </button>
                  </div>
                </div>
              </div>

              {/* Amount & Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    {inputMode === 'ctc' ? 'Annual CTC (INR)' : 'Monthly Gross (INR)'}{' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="100"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-bold border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Effective From <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Effective To (Optional)
                  </label>
                  <input
                    type="date"
                    value={effectiveTo}
                    onChange={(e) => setEffectiveTo(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Assignment / Revision Reason
                </label>
                <input
                  type="text"
                  value={revisionReason}
                  onChange={(e) => setRevisionReason(e.target.value)}
                  placeholder="e.g. Initial Joining Offer, Annual Appraisal FY 26-27, Confirmation"
                  className="w-full px-3 py-2 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488]"
                />
              </div>

              {/* Per-component Employee Overrides (Single Mode) */}
              {assignMode === 'single' && selectedStructure && (
                <div className="border border-neutral-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowOverrides(!showOverrides)}
                    className="w-full px-3.5 py-2.5 bg-neutral-50 hover:bg-neutral-100 flex items-center justify-between text-xs font-bold text-neutral-700 cursor-pointer"
                  >
                    <span>
                      <i className="fas fa-sliders-h mr-1.5 text-[#0D9488]" />
                      Employee-Specific Component Overrides ({parsedOverrides.length} active)
                    </span>
                    <i className={`fas fa-chevron-${showOverrides ? 'up' : 'down'} text-neutral-400`} />
                  </button>

                  {showOverrides && (
                    <div className="p-3 space-y-2 max-h-48 overflow-y-auto bg-white">
                      {(selectedStructure.components || []).map((sc) => {
                        const c = sc.component || components.find((item) => item.id === sc.component_id);
                        if (!c) return null;
                        const draft = overridesMap[c.id] || {
                          component_id: c.id,
                          mode: 'none',
                          value: '',
                        };
                        return (
                          <div key={c.id} className="grid grid-cols-12 gap-2 items-center text-xs">
                            <div className="col-span-5 truncate">
                              <span className="font-semibold text-neutral-800">{c.name}</span>
                              <span className="ml-1 text-[10px] font-mono text-neutral-400">
                                ({c.code})
                              </span>
                            </div>
                            <div className="col-span-4">
                              <select
                                value={draft.mode}
                                onChange={(e) =>
                                  setOverridesMap((prev) => ({
                                    ...prev,
                                    [c.id]: {
                                      component_id: c.id,
                                      mode: e.target.value as 'none' | 'fixed' | 'percentage',
                                      value: e.target.value === 'none' ? '' : draft.value,
                                    },
                                  }))
                                }
                                className="w-full px-2 py-1 text-[11px] border border-neutral-200 rounded-md"
                              >
                                <option value="none">Structure Default</option>
                                <option value="fixed">Fixed ₹ / mo</option>
                                <option value="percentage">% Override</option>
                              </select>
                            </div>
                            <div className="col-span-3">
                              {draft.mode !== 'none' && (
                                <input
                                  type="number"
                                  step="0.01"
                                  value={draft.value}
                                  onChange={(e) =>
                                    setOverridesMap((prev) => ({
                                      ...prev,
                                      [c.id]: {
                                        ...draft,
                                        value: e.target.value,
                                      },
                                    }))
                                  }
                                  placeholder={draft.mode === 'fixed' ? '₹ amt' : '%'}
                                  className="w-full px-2 py-1 text-[11px] border border-neutral-200 rounded-md"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Admin Approval Banner / Control */}
              {isAdminApprover ? (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#F4FBF9] border border-[#E2F2EE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="mt-0.5 rounded text-[#0D9488] focus:ring-[#0D9488]"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-neutral-900">
                      Approve Salary Assignment Immediately (Admin Privilege)
                    </div>
                    <div className="text-neutral-500 mt-0.5">
                      Uncheck if you want this revision queued as <strong>Pending Admin Approval</strong> before final payroll processing.
                    </div>
                  </div>
                </label>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                  <i className="fas fa-shield-alt mt-0.5" />
                  <span>
                    Saved assignments enter <strong>Pending Admin Approval</strong>. Payroll locking requires an Administrator to approve assigned salary structures.
                  </span>
                </div>
              )}
            </div>

            {/* Right Column: Live Monthly Breakup Preview (5 cols) */}
            <div className="lg:col-span-5 bg-[#F4FBF9] border border-[#E2F2EE] rounded-2xl p-4 flex flex-col space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0D9488]">
                  <i className="fas fa-receipt mr-1.5" />
                  Computed Salary Breakup
                </h4>
                {selectedEmployee?.state && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E2F2EE] text-neutral-600">
                    State: {selectedEmployee.state}
                  </span>
                )}
              </div>

              {liveBreakup ? (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-neutral-400">
                        Monthly Gross
                      </div>
                      <div className="text-base font-extrabold text-neutral-900">
                        ₹{Math.round(liveBreakup.gross).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-emerald-600">
                        Est. Net In-Hand
                      </div>
                      <div className="text-base font-extrabold text-emerald-700">
                        ₹{Math.round(liveBreakup.netPay).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-rose-500">
                        EE Deductions
                      </div>
                      <div className="text-sm font-bold text-rose-600">
                        -₹{Math.round(liveBreakup.totalDeductions).toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="bg-white rounded-xl p-2.5 border border-[#E2F2EE]">
                      <div className="text-[10px] font-bold uppercase text-sky-600">
                        Annualized CTC
                      </div>
                      <div className="text-sm font-bold text-sky-700">
                        ₹{Math.round(liveBreakup.ctcAnnual).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-[#E2F2EE] flex-1 overflow-y-auto max-h-72 divide-y divide-neutral-100">
                    {liveBreakup.lines.map((line) => (
                      <div
                        key={line.componentCode}
                        className="px-3 py-1.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-medium text-neutral-800">{line.componentName}</span>
                          <span className="ml-1.5 text-[10px] uppercase font-bold text-neutral-400">
                            {line.type}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold ${
                            line.type === 'income'
                              ? 'text-emerald-700'
                              : line.type === 'deduction'
                              ? 'text-rose-600'
                              : 'text-sky-700'
                          }`}
                        >
                          {line.type === 'deduction' ? '-' : ''}₹
                          {line.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-neutral-500 text-center p-6">
                  Select a structure and enter compensation amount to preview exact component breakup.
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 bg-neutral-50 border-t border-neutral-200 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-neutral-700 bg-white border border-neutral-200 hover:bg-neutral-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0D9488] hover:bg-[#0B7F74] rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting && <i className="fas fa-spinner fa-spin" />}
              <span>
                {editingAssignment
                  ? 'Save Salary Changes'
                  : assignMode === 'bulk'
                  ? `Assign to ${selectedBulkIds.length} Employees`
                  : 'Save Salary Assignment'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
