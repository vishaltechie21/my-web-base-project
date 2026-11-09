import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { usePermissions } from '@core/auth/permissions-context';
import { PayrollService } from '../../services/payrollService';
import type { EmployeePayroll } from '@hrms/types';
import Loader from '@shared/components/Loader';
import PageBanner from '@shared/components/ui/PageBanner';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';

import { StatCard } from '@hrms/dashboard/components/StatCard';
import { SalaryComponentsTab } from './payroll/components/SalaryComponentsTab';
import { SalaryCalculatorTab } from './payroll/components/SalaryCalculatorTab';
import { PayslipModal } from './payroll/components/PayslipModal';

export default function NativePayrollDashboard() {
  const { data: profile } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = (searchParams.get('tab') as 'processing' | 'components' | 'calculator') || 'processing';
  const setActiveTab = (tab: 'processing' | 'components' | 'calculator') => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (tab === 'processing') {
        next.delete('tab');
      } else {
        next.set('tab', tab);
      }
      return next;
    });
  };

  const [selectedPayslipRecord, setSelectedPayslipRecord] = useState<EmployeePayroll | null>(null);

  const initialMonth = parseInt(searchParams.get('month') || (new Date().getMonth() + 1).toString());
  const initialYear = parseInt(searchParams.get('year') || new Date().getFullYear().toString());

  const [loading, setLoading] = useState(true);
  const [records, setRecords] = useState<EmployeePayroll[]>([]);
  const [month, setMonth] = useState(initialMonth);
  const [year, setYear] = useState(initialYear);
  const [generating, setGenerating] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['records', 'payable', 'pending', 'paid']);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_payroll_metrics_order_${profile.role}`);
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder);
          const defaultOrder = ['records', 'payable', 'pending', 'paid'];
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key));
            if (hasSameKeys) {
              setCardOrder(parsed);
              return;
            }
          }
        } catch (e) {
          console.error('Error loading payroll metrics card order:', e);
        }
      }
      setCardOrder(['records', 'payable', 'pending', 'paid']);
    }
  }, [profile?.role]);

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    if (dragOverIndex !== index) {
      setDragOverIndex(index);
    }
  };

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null) return;

    const newOrder = [...cardOrder];
    const draggedKey = newOrder[draggedIndex];
    
    newOrder.splice(draggedIndex, 1);
    newOrder.splice(index, 0, draggedKey);

    setCardOrder(newOrder);
    if (profile?.role) {
      localStorage.setItem(`hrms_payroll_metrics_order_${profile.role}`, JSON.stringify(newOrder));
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  useEffect(() => {
    const nextMonth = month.toString();
    const nextYear = year.toString();
    if (searchParams.get('month') === nextMonth && searchParams.get('year') === nextYear) {
      return;
    }

    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('month', nextMonth);
      next.set('year', nextYear);
      return next;
    }, { replace: true });
  }, [month, year, searchParams, setSearchParams]);

  const months = [
    { value: 1, label: 'January' },
    { value: 2, label: 'February' },
    { value: 3, label: 'March' },
    { value: 4, label: 'April' },
    { value: 5, label: 'May' },
    { value: 6, label: 'June' },
    { value: 7, label: 'July' },
    { value: 8, label: 'August' },
    { value: 9, label: 'September' },
    { value: 10, label: 'October' },
    { value: 11, label: 'November' },
    { value: 12, label: 'December' },
  ];

  const payrollService = useMemo(() => new PayrollService(profile!), [profile]);

  const filteredRecords = useMemo(() => {
    let result = records;

    if (statusFilter === 'pending') {
      result = result.filter(r => r.status === 'generated' || r.status === 'admin_approved');
    } else if (statusFilter === 'paid') {
      result = result.filter(r => r.status === 'paid');
    }

    const query = searchTerm.trim().toLowerCase();
    if (!query) return result;

    return result.filter((record) => {
      const searchableFields = [
        record.user?.name,
        record.user?.employee_id,
        record.user?.department,
        record.user?.designation,
        record.status,
        record.month.toString(),
        record.year.toString(),
      ];

      return searchableFields.some((value) => value?.toLowerCase().includes(query));
    });
  }, [records, searchTerm, statusFilter]);

  // Pagination logic
  const totalPages = Math.ceil(filteredRecords.length / itemsPerPage);
  const paginatedRecords = filteredRecords.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, itemsPerPage]);

  const loadRecords = useCallback(async () => {
    if (!profile) return;
    setLoading(true);
    try {
      const orgId = profile.organization_id || profile.id;
      const data = await payrollService.getPayrollRecords({
        organizationId: orgId,
        month,
        year
      });
      setRecords(data);
    } catch (error) {
      console.error('Error loading records:', error);
    } finally {
      setLoading(false);
    }
  }, [profile, month, year, payrollService]);

  useEffect(() => {
    if (profile) loadRecords();
  }, [profile, loadRecords]);

  const handleGenerate = async () => {
    const orgId = profile!.organization_id || profile!.id;
    const confirm = await Swal.fire({
      title: 'Generate Payroll?',
      text: `This will calculate salary for all employees for ${months.find(m => m.value === month)?.label} ${year}. Existing drafts will be overwritten.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Generate'
    });

    if (!confirm.isConfirmed) return;

    setGenerating(true);
    try {
      await payrollService.generatePayroll({
        organization_id: orgId,
        month,
        year
      });
      await loadRecords();
      Swal.fire('Generated', 'Payroll has been generated successfully', 'success');
    } catch (error) {
      console.error('Error generating payroll:', error);
      Swal.fire('Error', 'Failed to generate payroll', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleApprove = async (recordId: string, level: 'admin' | 'org' | 'paid') => {
    try {
      await payrollService.approvePayroll(recordId, {
        level,
        approved_by: profile!.id
      });
      await loadRecords();
      Swal.fire('Approved', `Payroll record status updated to ${level} approved.`, 'success');
    } catch (error) {
      console.error('Error approving:', error);
      Swal.fire('Error', 'Failed to approve record', 'error');
    }
  };

  const isEmployeeSlipEnabled = (record: EmployeePayroll) => {
    const metadataValue = record.metadata?.['employee_slip_enabled'];
    if (typeof metadataValue === 'boolean') return metadataValue;
    if (typeof metadataValue === 'string') return metadataValue !== 'false';
    return true;
  };

  const handleToggleEmployeeSlipAccess = async (record: EmployeePayroll) => {
    const currentlyEnabled = isEmployeeSlipEnabled(record);
    const nextEnabled = !currentlyEnabled;

    const confirm = await Swal.fire({
      title: nextEnabled ? 'Enable employee slip access?' : 'Block employee slip access?',
      text: nextEnabled
        ? `Employee will be able to use salary slip actions once approval conditions are met.`
        : `Employee salary slip actions will be blocked for this payroll record.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: nextEnabled ? 'Enable' : 'Block'
    });

    if (!confirm.isConfirmed) return;

    try {
      await payrollService.updatePayroll(record.id, {
        metadata: {
          ...(record.metadata || {}),
          employee_slip_enabled: nextEnabled
        }
      });

      await loadRecords();
      await Swal.fire(
        'Updated',
        nextEnabled ? 'Employee slip access enabled.' : 'Employee slip access blocked.',
        'success'
      );
    } catch (error) {
      console.error('Error updating employee slip access:', error);
      await Swal.fire('Error', 'Failed to update employee slip access', 'error');
    }
  };

  const handleViewRecord = (record: EmployeePayroll) => {
    setSelectedPayslipRecord(record);
  };



  const getRecordTotalDays = (record: EmployeePayroll) => {
    const metadataValue = record.metadata?.['total_days'];
    if (typeof metadataValue === 'number' && Number.isFinite(metadataValue)) {
      return metadataValue;
    }
    if (typeof metadataValue === 'string') {
      const parsed = Number(metadataValue);
      if (Number.isFinite(parsed)) return parsed;
    }
    return new Date(record.year, record.month, 0).getDate();
  };

  const handleEditWorkingDays = async (record: EmployeePayroll) => {
    const defaultPresent = Number(record.present_days || 0);
    const defaultTotal = getRecordTotalDays(record);

    const { value: formValues } = await Swal.fire({
      title: `Edit Working / Total Days`,
      html: `
        <div style="text-align:left;line-height:1.6">
          <p style="margin-bottom:10px;"><strong>${record.user?.name || 'Employee'}</strong></p>
          <label style="display:block;font-size:12px;margin-bottom:4px;">Working Days (Present)</label>
          <input id="swal-present-days" type="number" min="0" step="0.5" value="${defaultPresent}" class="swal2-input" style="margin:0 0 12px 0; width:100%;" />
          <label style="display:block;font-size:12px;margin-bottom:4px;">Total Days</label>
          <input id="swal-total-days" type="number" min="0" step="1" value="${defaultTotal}" class="swal2-input" style="margin:0; width:100%;" />
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Save',
      preConfirm: () => {
        const presentInput = document.getElementById('swal-present-days') as HTMLInputElement | null;
        const totalInput = document.getElementById('swal-total-days') as HTMLInputElement | null;
        const present = Number(presentInput?.value ?? '0');
        const total = Number(totalInput?.value ?? '0');

        if (!Number.isFinite(present) || !Number.isFinite(total)) {
          Swal.showValidationMessage('Please enter valid numeric values');
          return false;
        }

        if (present < 0 || total < 0) {
          Swal.showValidationMessage('Values cannot be negative');
          return false;
        }

        if (present > total) {
          Swal.showValidationMessage('Working days cannot be greater than total days');
          return false;
        }

        return { present, total };
      }
    });

    if (!formValues) return;

    try {
      await payrollService.updatePayrollWorkingDays(record.id, {
        present_days: formValues.present,
        total_days: formValues.total,
        updated_by: profile?.id
      });
      await loadRecords();
      Swal.fire('Updated', 'Working/Total days updated successfully.', 'success');
    } catch (error) {
      console.error('Error updating working/total days:', error);
      Swal.fire('Error', 'Failed to update working/total days', 'error');
    }
  };

  const exportBankStatement = () => {
    if (records.length === 0) return;

    const data = records.map(r => ({
      'Employee Name': r.user?.name || 'N/A',
      'Employee ID': r.user?.employee_id || 'N/A',
      'Bank Account': r.user?.bank_account_number || 'N/A',
      'IFSC Code': r.user?.bank_ifsc || 'N/A',
      'Net Salary': r.net_salary,
      'Month': months.find(m => m.value === month)?.label,
      'Year': year,
      'Status': r.status
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bank Statement');
    XLSX.writeFile(wb, `Bank_Statement_${month}_${year}.xlsx`);
  };

  const isHrWithoutPayrollAccess =
    profile?.role === 'hr' &&
    !hasPermission('manage_payroll_management') &&
    !hasPermission('view_payroll');

  if (permissionsLoading) return <Loader />;

  if (isHrWithoutPayrollAccess) {
    return (
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
        <div className="rounded-lg border border-error/30 bg-error/5 p-6 text-center">
          <h2 className="text-lg font-bold text-error">Access Denied</h2>
          <p className="mt-2 text-sm text-neutral-600">
            Payroll Management is disabled for your HR account. Ask your organization admin to enable the payroll permission.
          </p>
        </div>
      </div>
    );
  }

  if (loading && records.length === 0) return <Loader />;

  return (
    <div className="mx-auto w-full max-w-7xl overflow-x-hidden p-4 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center min-w-0">
          <div className="mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
            <i className="fas fa-calculator text-white text-lg"></i>
          </div>
          <div className="min-w-0">
            <h1 className="mb-0.5 text-2xl font-bold text-neutral-800 sm:text-3xl">Payroll Management</h1>
            <p className="text-xs text-neutral-500 sm:text-sm">Manage salary components, interactive calculator, compilation, and approvals</p>
          </div>
        </div>
        
        {activeTab === 'processing' && (
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 xl:w-auto xl:justify-end">
            <div className="flex min-w-0 shrink items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 shadow-sm w-full sm:w-[220px]">
              <i className="fas fa-search text-xs text-neutral-400"></i>
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setSearchTerm(e.target.value);
                }}
                placeholder="Search..."
                className="min-w-0 w-full bg-transparent text-xs outline-none"
              />
            </div>
            <select 
              value={month} 
              onChange={(e) => setMonth(parseInt(e.target.value))}
              className="shrink-0 rounded-lg border bg-white px-2 py-1.5 text-xs font-semibold"
            >
              {months.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
            <select 
              value={year} 
              onChange={(e) => setYear(parseInt(e.target.value))}
              className="shrink-0 rounded-lg border bg-white px-2 py-1.5 text-xs font-semibold"
            >
              {[2024, 2025, 2026].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <button
              onClick={handleGenerate}
              disabled={generating}
              title="Compile salary for the selected month and year"
              aria-label="Compile Salary"
              className="shrink-0 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-md hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center gap-1.5"
            >
              {generating ? <i className="fas fa-spinner fa-spin"></i> : <i className="fas fa-bolt"></i>}
              <span>Compile Salary</span>
            </button>
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center space-x-2 border-b border-neutral-200 overflow-x-auto pb-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => setActiveTab('processing')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            activeTab === 'processing'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
          }`}
        >
          <i className="fas fa-file-invoice-dollar text-xs" />
          <span>Monthly Processing & Approvals</span>
          {records.length > 0 && (
            <span className="ml-1 px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 text-white">
              {records.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('components')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            activeTab === 'components'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
          }`}
        >
          <i className="fas fa-puzzle-piece text-xs text-amber-500" />
          <span>Salary Components (Income, Deductions, Contributions)</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('calculator')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            activeTab === 'calculator'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
          }`}
        >
          <i className="fas fa-calculator text-xs text-emerald-500" />
          <span>Salary Calculator (CTC Simulator)</span>
        </button>
      </div>

      {/* Tab 1: Monthly Processing */}
      {activeTab === 'processing' && (
        <div className="space-y-6">

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6">
        {cardOrder.map((key, index) => {
          if (key === 'records') {
            return (
              <StatCard 
                key="records"
                title="Total Records" 
                value={records.length.toString()} 
                icon="fas fa-users" 
                onClick={() => setStatusFilter(null)}
                variant="primary"
                minimal={true}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                isDragging={draggedIndex === index}
                isDragOver={dragOverIndex === index}
              />
            );
          }
          if (key === 'payable') {
            return (
              <StatCard 
                key="payable"
                title="Total Net Payable" 
                value={`₹${records.reduce((acc, r) => acc + r.net_salary, 0).toLocaleString()}`} 
                icon="fas fa-indian-rupee-sign" 
                onClick={() => setStatusFilter(null)}
                isActive={false}
                variant="info"
                minimal={true}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                isDragging={draggedIndex === index}
                isDragOver={dragOverIndex === index}
              />
            );
          }
          if (key === 'pending') {
            return (
              <StatCard 
                key="pending"
                title="Pending Approvals" 
                value={records.filter(r => r.status === 'generated' || r.status === 'admin_approved').length.toString()} 
                icon="fas fa-clock" 
                onClick={() => setStatusFilter('pending')}
                isActive={statusFilter === 'pending'}
                variant="warning"
                minimal={true}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                isDragging={draggedIndex === index}
                isDragOver={dragOverIndex === index}
              />
            );
          }
          if (key === 'paid') {
            return (
              <StatCard 
                key="paid"
                title="Paid Records" 
                value={records.filter(r => r.status === 'paid').length.toString()} 
                icon="fas fa-check-circle" 
                onClick={() => setStatusFilter('paid')}
                isActive={statusFilter === 'paid'}
                variant="success"
                minimal={true}
                draggable
                onDragStart={(e) => handleDragStart(e, index)}
                onDragOver={(e) => handleDragOver(e, index)}
                onDrop={(e) => handleDrop(e, index)}
                onDragEnd={handleDragEnd}
                isDragging={draggedIndex === index}
                isDragOver={dragOverIndex === index}
              />
            );
          }
          return null;
        })}
      </div>

      {/* Main Records Table */}
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-list-ul w-5 h-5 mr-2 text-neutral-600"></i>
            Monthly Payroll Records
          </h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="flex items-center space-x-2">
                <span className="text-sm text-neutral-600">Show:</span>
                <select
                    value={itemsPerPage}
                    onChange={(e) => setItemsPerPage(Number(e.target.value))}
                    className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
                >
                    <option value={5}>5 items</option>
                    <option value={10}>10 items</option>
                    <option value={20}>20 items</option>
                    <option value={50}>50 items</option>
                </select>
              </div>
              <button 
                onClick={exportBankStatement}
                className="self-start rounded-lg bg-neutral-800 px-3 py-2 text-sm text-white transition-colors hover:bg-neutral-700 sm:self-auto"
              >
                <i className="fas fa-file-excel mr-2"></i>
                Export Bank Statement
              </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b-2 border-neutral-200">
                <th className="text-left py-4 px-4 font-bold text-neutral-900">Employee</th>
                <th className="text-left py-4 px-4 font-bold text-neutral-900">Present/Days</th>
                <th className="text-left py-4 px-4 font-bold text-neutral-900">Gross</th>
                <th className="text-left py-4 px-4 font-bold text-neutral-900">Net Payable</th>
                <th className="text-left py-4 px-4 font-bold text-neutral-900">Status</th>
                <th className="text-right py-4 px-4 font-bold text-neutral-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRecords.map((record) => (
                <tr
                  key={record.id}
                  onClick={() => {
                    if (record.user?.id) {
                      navigate(`/hrms/attendance/today?employeeId=${record.user.id}`);
                    }
                  }}
                  className="border-b border-neutral-200 hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  <td className="py-4 px-4">
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold mr-3">
                        {record.user?.name?.charAt(0)}
                      </div>
                      <div>
                        <div className="font-semibold text-neutral-900">{record.user?.name}</div>
                        <div className="text-xs text-neutral-500">{record.user?.email}</div>
                        <div className="text-xs text-neutral-500">{record.user?.employee_id} • {record.user?.department}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-4">
                    <div className="text-sm flex items-center gap-2">
                      <span>{record.present_days} / {getRecordTotalDays(record)}</span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleEditWorkingDays(record);
                        }}
                        className="text-neutral-400 hover:text-primary transition-colors"
                        title="Edit working/total days"
                      >
                        <i className="fas fa-pen text-xs"></i>
                      </button>
                    </div>
                    <div className="text-xs text-neutral-400">OT: {record.overtime_hours} hrs</div>
                  </td>
                  <td className="py-4 px-4 font-medium text-neutral-700">₹{(record.gross_salary || 0).toLocaleString()}</td>
                  <td className="py-4 px-4 font-bold text-primary">₹{record.net_salary.toLocaleString()}</td>
                  <td className="py-4 px-4">
                    <StatusBadge status={record.status} />
                  </td>
                  <td className="py-4 px-4 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void handleToggleEmployeeSlipAccess(record);
                        }}
                        className={`px-3 py-1 text-xs rounded transition-colors ${
                          isEmployeeSlipEnabled(record)
                            ? 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300'
                            : 'bg-primary text-white hover:bg-primary/90'
                        }`}
                        title={isEmployeeSlipEnabled(record) ? 'Block employee salary slip actions' : 'Enable employee salary slip actions'}
                      >
                        {isEmployeeSlipEnabled(record) ? 'Block Slip' : 'Enable Slip'}
                      </button>
                      {record.status === 'generated' && (
                        <button 
                          onClick={(event) => {
                            event.stopPropagation();
                            handleApprove(record.id, 'admin');
                          }}
                          className="px-3 py-1 bg-warning text-white text-xs rounded hover:bg-warning/90"
                        >
                          Approve Salary
                        </button>
                      )}
                      {record.status === 'admin_approved' && (
                        <button 
                          onClick={(event) => {
                            event.stopPropagation();
                            handleApprove(record.id, 'org');
                          }}
                          className="px-3 py-1 bg-info text-white text-xs rounded hover:bg-info/90"
                        >
                          Org Approve
                        </button>
                      )}
                      {record.status === 'org_approved' && (
                        <button 
                          onClick={(event) => {
                            event.stopPropagation();
                            handleApprove(record.id, 'paid');
                          }}
                          className="px-3 py-1 bg-success text-white text-xs rounded hover:bg-success/90"
                        >
                          Mark Paid
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleViewRecord(record);
                        }}
                        className="p-2 text-neutral-400 hover:text-primary transition-colors"
                        title="View payroll details"
                      >
                        <i className="fas fa-eye"></i>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredRecords.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500">
                    No payroll records match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {totalPages > 0 && (
            <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setCurrentPage(1)}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <i className="fas fa-angle-double-left mr-1"></i>
                            First
                        </button>
                        <button
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            <i className="fas fa-angle-left mr-1"></i>
                            Previous
                        </button>
                    </div>

                    <div className="flex items-center space-x-2">
                        <span className="text-sm text-neutral-600">
                            Page {currentPage} of {totalPages}
                        </span>
                    </div>

                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages || totalPages === 0}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            Next
                            <i className="fas fa-angle-right ml-1"></i>
                        </button>
                        <button
                            onClick={() => setCurrentPage(totalPages)}
                            disabled={currentPage === totalPages || totalPages === 0}
                            className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                        >
                            Last
                            <i className="fas fa-angle-double-right ml-1"></i>
                        </button>
                    </div>
                </div>
            </div>
        )}
      </div>
        </div>
      )}

      {/* Tab 2: Salary Components */}
      {activeTab === 'components' && (
        <SalaryComponentsTab organizationId={profile?.organization_id || profile?.id || ''} />
      )}

      {/* Tab 3: Salary Calculator */}
      {activeTab === 'calculator' && (
        <SalaryCalculatorTab />
      )}

      {/* Interactive Payslip Modal */}
      <PayslipModal
        isOpen={!!selectedPayslipRecord}
        onClose={() => setSelectedPayslipRecord(null)}
        record={selectedPayslipRecord}
        organization={profile}
      />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    generated: 'bg-neutral-100 text-neutral-600',
    admin_approved: 'bg-warning/10 text-warning',
    org_approved: 'bg-info/10 text-info',
    paid: 'bg-success/10 text-success',
  };
  return <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase ${styles[status]}`}>{status.replace('_', ' ')}</span>;
}
