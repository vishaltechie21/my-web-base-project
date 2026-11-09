import React, { useState, useEffect } from 'react';
import type { EmployeePayroll } from '../../types/hrms';
import type { CrmUserProfile } from '@shared/types/user';
import { PayrollService } from '../../services/payrollService';
import { generatePayslipPDF } from '../../utils/payslipGenerator';
import { PayslipModal } from './payroll/components/PayslipModal';
import { SalaryCalculatorTab } from './payroll/components/SalaryCalculatorTab';
import Loader from '@shared/components/Loader';
import Swal from 'sweetalert2';

interface EmployeePayrollViewProps {
  employee: CrmUserProfile;
  viewerProfile: CrmUserProfile | null;
}

export default function EmployeePayrollView({ employee, viewerProfile }: EmployeePayrollViewProps) {
  const [loading, setLoading] = useState(true);
  const [payrollRecords, setPayrollRecords] = useState<EmployeePayroll[]>([]);
  const [selectedSlip, setSelectedSlip] = useState<EmployeePayroll | null>(null);
  const [activeTab, setActiveTab] = useState<'slips' | 'calculator'>('slips');

  const payrollService = React.useMemo(() => new PayrollService(viewerProfile!), [viewerProfile]);

  const getMetadataNumber = React.useCallback((record: EmployeePayroll, key: string, fallback = 0) => {
    const value = record.metadata?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string') {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
    return fallback;
  }, []);

  const isEmployeeSlipEnabled = React.useCallback((record: EmployeePayroll) => {
    const value = record.metadata?.['employee_slip_enabled'];
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') return value !== 'false';
    return true;
  }, []);

  const loadPayrollData = React.useCallback(async () => {
    if (!viewerProfile) return;
    setLoading(true);
    try {
      // Load Payroll Records
      const orgId = viewerProfile.organization_id || viewerProfile.id;
      const records = await payrollService.getPayrollRecords({
        organizationId: orgId,
        userId: employee.id
      });
      
      const grouped = (records || []).reduce((acc: Record<string, EmployeePayroll>, record: EmployeePayroll) => {
        const key = `${record.year}-${record.month}`;
        const currentTime = new Date(record.updated_at || record.generated_at || record.created_at).getTime();
        const existingTime = acc[key]
          ? new Date(acc[key].updated_at || acc[key].generated_at || acc[key].created_at).getTime()
          : -1;

        if (!acc[key] || currentTime >= existingTime) {
          acc[key] = record;
        }
        return acc;
      }, {});

      const uniqueRecords = (Object.values(grouped) as EmployeePayroll[]).sort((a: EmployeePayroll, b: EmployeePayroll) => {
        if (a.year !== b.year) return b.year - a.year;
        return b.month - a.month;
      });

      // Employees should only see slips after both approval steps are completed.
      if (viewerProfile.role === 'agent') {
        setPayrollRecords(
          uniqueRecords.filter(
            (r: EmployeePayroll) =>
              (r.status === 'org_approved' || r.status === 'paid') && isEmployeeSlipEnabled(r)
          )
        );
      } else {
        setPayrollRecords(uniqueRecords as EmployeePayroll[]);
      }
    } catch (error) {
      console.error('Error loading payroll data:', error);
    } finally {
      setLoading(false);
    }
  }, [employee.id, viewerProfile, payrollService, isEmployeeSlipEnabled]);

  const handleDownloadSlip = async (record: EmployeePayroll) => {
    try {
      const monthLabel = new Date(0, record.month - 1).toLocaleString('default', { month: 'long' });
      const mergedEmployee: CrmUserProfile = { ...employee, ...(record.user || {}) };
      
      const doc = await generatePayslipPDF({
        employee: mergedEmployee,
        month: monthLabel,
        year: record.year,
        workingDays: record.present_days,
        totalDays: getMetadataNumber(record, 'total_days', 30),
        leaveDays: record.paid_leaves,
        baseSalary: record.base_pay,
        generatedSalary: record.net_salary,
        pfAmount: getMetadataNumber(record, 'pf_amount', 0),
        esiAmount: getMetadataNumber(record, 'esi_amount', 0)
      });
      
      doc.save(`Payslip_${employee.name?.replace(/\s+/g, '_')}_${monthLabel}_${record.year}.pdf`);
      Swal.fire('Success', 'Salary slip downloaded successfully', 'success');
    } catch (error) {
      console.error('Error generating payslip:', error);
      Swal.fire('Error', 'Failed to generate salary slip', 'error');
    }
  };

  const handleViewSlip = (record: EmployeePayroll) => {
    setSelectedSlip(record);
  };

  useEffect(() => {
    loadPayrollData();
  }, [loadPayrollData]);

  if (loading) return <Loader />;

  return (
    <div className="space-y-6">
      {/* Tab Switcher */}
      <div className="flex items-center space-x-2 border-b border-neutral-200 pb-1 text-xs font-bold">
        <button
          type="button"
          onClick={() => setActiveTab('slips')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
            activeTab === 'slips'
              ? 'bg-neutral-900 text-white shadow-sm'
              : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100'
          }`}
        >
          <i className="fas fa-file-invoice text-xs" />
          <span>Monthly Salary Slips ({payrollRecords.length})</span>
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
          <span>Salary Calculator (CTC to In-Hand)</span>
        </button>
      </div>

      {activeTab === 'slips' && (
        <div className="bg-background-secondary rounded-xl shadow-sm border border-neutral-200/80 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-neutral-900 flex items-center">
              <i className="fas fa-history w-5 h-5 mr-2 text-neutral-500"></i>
              Published Monthly Payslips
            </h2>
            <button
              type="button"
              onClick={() => setActiveTab('calculator')}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              <i className="fas fa-calculator text-xs" />
              <span>Simulate In-Hand Salary</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/50 text-neutral-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Month/Year</th>
                  <th className="py-3 px-4">Present Days</th>
                  <th className="py-3 px-4">Gross Salary</th>
                  <th className="py-3 px-4">Net Payable</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="text-right py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {payrollRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-neutral-400">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <i className="fas fa-receipt text-3xl text-neutral-300" />
                        <p className="text-sm font-semibold text-neutral-700">No payroll records published yet</p>
                        <p className="text-xs text-neutral-500 max-w-md">
                          Your monthly payslips will appear here once the organization compiles and approves salary for the period.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('calculator')}
                          className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-xl shadow-sm transition-all flex items-center gap-2"
                        >
                          <i className="fas fa-calculator" />
                          <span>Estimate Take-Home in Salary Calculator</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  payrollRecords.map((record) => (
                    <tr key={record.id} className="hover:bg-neutral-50/70 transition-colors">
                      <td className="py-3 px-4">
                        <span className="font-semibold text-neutral-900">
                          {new Date(0, record.month - 1).toLocaleString('default', { month: 'long' })} {record.year}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-neutral-700">{record.present_days} Days</td>
                      <td className="py-3 px-4 text-neutral-700">₹{(record.gross_salary || record.base_pay || 0).toLocaleString()}</td>
                      <td className="py-3 px-4 font-bold text-emerald-600">₹{record.net_salary.toLocaleString()}</td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          record.status === 'paid' ? 'bg-emerald-100 text-emerald-800' :
                          record.status === 'org_approved' ? 'bg-blue-100 text-blue-800' :
                          record.status === 'admin_approved' ? 'bg-amber-100 text-amber-800' :
                          'bg-neutral-100 text-neutral-600'
                        }`}>
                          {record.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1">
                          <button
                            type="button"
                            className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors flex items-center gap-1"
                            title="View Interactive Payslip"
                            onClick={() => handleViewSlip(record)}
                          >
                            <i className="fas fa-eye text-xs"></i>
                            <span className="hidden sm:inline">View Slip</span>
                          </button>
                          <button
                            type="button"
                            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 transition-colors"
                            title="Download PDF"
                            onClick={() => void handleDownloadSlip(record)}
                          >
                            <i className="fas fa-download text-xs"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'calculator' && (
        <SalaryCalculatorTab />
      )}

      {/* Payslip Modal */}
      <PayslipModal
        isOpen={!!selectedSlip}
        onClose={() => setSelectedSlip(null)}
        record={selectedSlip}
        employee={employee}
        organization={viewerProfile}
      />
    </div>
  );
}
