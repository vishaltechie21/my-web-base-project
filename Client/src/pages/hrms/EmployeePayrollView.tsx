import React, { useState, useEffect } from 'react';
import type { EmployeePayroll } from '../../types/hrms';
import type { CrmUserProfile } from '../../types/user';
import { PayrollService } from '../../services/payrollService';
import { generatePayslipPDF } from '../../utils/payslipGenerator';
import Loader from '../../components/Loader';
import Swal from 'sweetalert2';

interface EmployeePayrollViewProps {
  employee: CrmUserProfile;
  viewerProfile: CrmUserProfile | null;
}

export default function EmployeePayrollView({ employee, viewerProfile }: EmployeePayrollViewProps) {
  const [loading, setLoading] = useState(true);
  const [payrollRecords, setPayrollRecords] = useState<EmployeePayroll[]>([]);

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

  const handleViewSlip = async (record: EmployeePayroll) => {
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
      
      const blob = doc.output('bloburl');
      window.open(blob, '_blank');
    } catch (error) {
      console.error('Error viewing payslip:', error);
      Swal.fire('Error', 'Failed to view salary slip', 'error');
    }
  };

  useEffect(() => {
    loadPayrollData();
  }, [loadPayrollData]);

  if (loading) return <Loader />;

  return (
    <div className="space-y-6">
      <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
          <i className="fas fa-history w-5 h-5 mr-2 text-neutral-600"></i>
          Monthly Salary Slips
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Month/Year</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Present Days</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Gross Salary</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Net Payable</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                <th className="text-right py-3 px-4 font-semibold text-neutral-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payrollRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-neutral-500 italic">
                    No payroll records found for this employee.
                  </td>
                </tr>
              ) : (
                payrollRecords.map((record) => (
                  <tr key={record.id} className="border-b border-neutral-200 hover:bg-neutral-50 transition-colors">
                    <td className="py-3 px-4">
                      <span className="font-medium text-neutral-900">
                        {new Date(0, record.month - 1).toLocaleString('default', { month: 'long' })} {record.year}
                      </span>
                    </td>
                    <td className="py-3 px-4">{record.present_days} Days</td>
                    <td className="py-3 px-4">₹{record.gross_salary.toLocaleString()}</td>
                    <td className="py-3 px-4 font-bold text-primary">₹{record.net_salary.toLocaleString()}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        record.status === 'paid' ? 'bg-success/10 text-success' :
                        record.status === 'org_approved' ? 'bg-info/10 text-info' :
                        record.status === 'admin_approved' ? 'bg-warning/10 text-warning' :
                        'bg-neutral-100 text-neutral-600'
                      }`}>
                        {record.status.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        className="rounded-lg p-2 text-primary transition-colors hover:bg-primary/5"
                        title="View Salary Slip"
                        onClick={() => {
                          void handleViewSlip(record);
                        }}
                      >
                        <i className="fas fa-eye"></i>
                      </button>
                      <button
                        className="ml-2 rounded-lg p-2 text-success transition-colors hover:bg-success/5"
                        title="Download PDF"
                        onClick={() => {
                          void handleDownloadSlip(record);
                        }}
                      >
                        <i className="fas fa-download"></i>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
