import React, { useRef } from 'react';
import type { EmployeePayroll } from '../../../../types/hrms';
import type { CrmUserProfile } from '../../../../types/user';
import { generatePayslipPDF } from '../../../../utils/payslipGenerator';
import Swal from 'sweetalert2';

interface PayslipModalProps {
  isOpen: boolean;
  onClose: () => void;
  record: EmployeePayroll | null;
  employee?: CrmUserProfile | null;
  organization?: CrmUserProfile | null;
}

function numberToWords(num: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = Math.floor(Math.max(0, num));
  if (n === 0) return 'Zero Rupees Only';

  function inWords(val: number): string {
    if (val < 20) return a[val];
    if (val < 100) return b[Math.floor(val / 10)] + (val % 10 !== 0 ? ' ' + a[val % 10] : '');
    if (val < 1000) return a[Math.floor(val / 100)] + ' Hundred' + (val % 100 !== 0 ? ' ' + inWords(val % 100) : '');
    if (val < 100000) return inWords(Math.floor(val / 1000)) + ' Thousand' + (val % 1000 !== 0 ? ' ' + inWords(val % 1000) : '');
    if (val < 10000000) return inWords(Math.floor(val / 100000)) + ' Lakh' + (val % 100000 !== 0 ? ' ' + inWords(val % 100000) : '');
    return inWords(Math.floor(val / 10000000)) + ' Crore' + (val % 10000000 !== 0 ? ' ' + inWords(val % 10000000) : '');
  }

  return inWords(n) + ' Rupees Only';
}

export const PayslipModal: React.FC<PayslipModalProps> = ({
  isOpen,
  onClose,
  record,
  employee,
  organization,
}) => {
  const printRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !record) return null;

  const targetUser: CrmUserProfile = {
    ...(record.user || {}),
    ...(employee || {}),
  } as CrmUserProfile;

  const monthName = new Date(record.year, record.month - 1, 1).toLocaleString('default', {
    month: 'long',
  });

  const getMetadataNumber = (key: string, fallback = 0) => {
    const val = record.metadata?.[key];
    if (typeof val === 'number') return val;
    if (typeof val === 'string') {
      const parsed = parseFloat(val);
      if (!Number.isNaN(parsed)) return parsed;
    }
    return fallback;
  };

  const totalDays = getMetadataNumber('total_days', 30);
  const paidDays = record.present_days + (record.paid_leaves || 0);
  const lopDays = Math.max(0, totalDays - paidDays);

  // Components breakdown calculation
  const grossPay = record.gross_salary || record.base_pay;
  const basic = Math.round(grossPay * 0.5);
  const hra = Math.round(grossPay * 0.25);
  const conveyance = 1600;
  const medical = 1250;
  const overtimePay = record.overtime_pay || 0;
  const specialAllowance = Math.max(0, grossPay - (basic + hra + conveyance + medical));

  // Deductions
  const pfAmount = getMetadataNumber('pf_amount', record.statutory_deductions_total ? record.statutory_deductions_total * 0.75 : 0);
  const esiAmount = getMetadataNumber('esi_amount', 0);
  const professionalTax = 200;
  const lopDeduction = record.absent_deduction || Math.max(0, grossPay - record.net_salary - (pfAmount + esiAmount + professionalTax));
  const totalDeductions = Math.round(pfAmount + esiAmount + professionalTax + lopDeduction);
  const netPay = record.net_salary || Math.max(0, grossPay - totalDeductions);
  const netInWords = numberToWords(netPay);

  const orgName = organization?.name || (targetUser as any)?.organization_name || 'Organization Payroll';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    try {
      const doc = await generatePayslipPDF({
        employee: targetUser,
        month: monthName,
        year: record.year,
        workingDays: record.present_days,
        totalDays,
        leaveDays: record.paid_leaves || 0,
        baseSalary: grossPay,
        generatedSalary: netPay,
        pfAmount,
        esiAmount,
        overtimePay,
      });

      const fileName = `Payslip_${(targetUser.name || 'Employee').replace(/\s+/g, '_')}_${monthName}_${record.year}.pdf`;
      doc.save(fileName);
      Swal.fire('Downloaded', 'Payslip PDF has been downloaded.', 'success');
    } catch (err: any) {
      console.error('Error downloading payslip PDF:', err);
      Swal.fire('Error', err?.message || 'Failed to download payslip PDF', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-auto max-h-[95vh] flex flex-col">
        {/* Modal Toolbar (hidden during print) */}
        <div className="flex items-center justify-between px-6 py-3.5 border-b border-neutral-200 bg-neutral-50/80 shrink-0 print:hidden">
          <div className="flex items-center space-x-2">
            <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center text-sm">
              <i className="fas fa-receipt" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-neutral-900">
                Payslip Preview: {monthName} {record.year}
              </h2>
              <p className="text-[11px] text-neutral-500">
                {targetUser.name} ({targetUser.employee_id || 'ID N/A'})
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              title="Print Payslip"
            >
              <i className="fas fa-print text-xs" />
              <span className="hidden sm:inline">Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
              title="Download PDF"
            >
              <i className="fas fa-download text-xs" />
              <span className="hidden sm:inline">Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
            >
              <i className="fas fa-times text-sm" />
            </button>
          </div>
        </div>

        {/* Printable Payslip Document Container */}
        <div className="overflow-y-auto p-6 sm:p-8 flex-1 sidebar-scrollbar" ref={printRef}>
          <div className="max-w-2xl mx-auto border border-neutral-300 rounded-xl p-6 sm:p-8 space-y-6 text-neutral-800 bg-white shadow-sm print:border-none print:shadow-none print:p-0">
            {/* Payslip Header */}
            <div className="text-center pb-4 border-b border-neutral-200">
              <h1 className="text-xl font-bold tracking-tight text-neutral-900 uppercase">
                {orgName}
              </h1>
              <p className="text-xs text-neutral-500 mt-0.5">
                Corporate Office • Human Resources & Payroll Division
              </p>
              <div className="inline-block mt-3 px-4 py-1 rounded-full bg-neutral-100 border border-neutral-200/80 text-xs font-bold uppercase tracking-wider text-neutral-800">
                Payslip for {monthName} {record.year}
              </div>
            </div>

            {/* Employee Information Grid */}
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs border border-neutral-200 rounded-lg p-3 bg-neutral-50/40">
              <div className="flex justify-between border-b border-neutral-100 pb-1">
                <span className="text-neutral-500">Employee Name:</span>
                <span className="font-bold text-neutral-900">{targetUser.name || 'N/A'}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-100 pb-1">
                <span className="text-neutral-500">Employee Code:</span>
                <span className="font-bold text-neutral-900 font-mono">{targetUser.employee_id || 'N/A'}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-100 pb-1">
                <span className="text-neutral-500">Department:</span>
                <span className="font-semibold text-neutral-800">{targetUser.department || 'General'}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-100 pb-1">
                <span className="text-neutral-500">Designation:</span>
                <span className="font-semibold text-neutral-800">{targetUser.designation || 'Staff'}</span>
              </div>
              <div className="flex justify-between border-b border-neutral-100 pb-1">
                <span className="text-neutral-500">PAN Number:</span>
                <span className="font-mono font-semibold text-neutral-800">
                  {(targetUser as any).pan_number || 'N/A'}
                </span>
              </div>
              <div className="flex justify-between border-b border-neutral-100 pb-1">
                <span className="text-neutral-500">Bank Account:</span>
                <span className="font-mono font-semibold text-neutral-800">
                  {(targetUser as any).bank_account_number || '••••••••'}
                </span>
              </div>
            </div>

            {/* Attendance Days Summary */}
            <div className="grid grid-cols-4 gap-2 text-center text-xs border border-neutral-200 rounded-lg p-2.5 bg-neutral-50/60">
              <div className="border-r border-neutral-200">
                <span className="text-[10px] text-neutral-500 uppercase font-semibold block">Total Days</span>
                <span className="text-sm font-bold text-neutral-800">{totalDays}</span>
              </div>
              <div className="border-r border-neutral-200">
                <span className="text-[10px] text-emerald-600 uppercase font-semibold block">Present Days</span>
                <span className="text-sm font-bold text-emerald-700">{record.present_days}</span>
              </div>
              <div className="border-r border-neutral-200">
                <span className="text-[10px] text-blue-600 uppercase font-semibold block">Paid Leaves</span>
                <span className="text-sm font-bold text-blue-700">{record.paid_leaves || 0}</span>
              </div>
              <div>
                <span className="text-[10px] text-rose-600 uppercase font-semibold block">LOP / Unpaid</span>
                <span className="text-sm font-bold text-rose-700">{lopDays}</span>
              </div>
            </div>

            {/* Earnings & Deductions Tabular Breakdown */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Earnings Column */}
              <div className="border border-emerald-200 rounded-lg overflow-hidden">
                <div className="bg-emerald-50 px-3 py-2 border-b border-emerald-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                    Earnings
                  </span>
                  <span className="text-xs font-bold text-emerald-900">Amount (₹)</span>
                </div>
                <div className="p-3 text-xs divide-y divide-neutral-100 space-y-1.5">
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">Basic Salary</span>
                    <span className="font-semibold text-neutral-900">₹{basic.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">House Rent Allowance (HRA)</span>
                    <span className="font-semibold text-neutral-900">₹{hra.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">Conveyance Allowance</span>
                    <span className="font-semibold text-neutral-900">₹{conveyance.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">Medical Allowance</span>
                    <span className="font-semibold text-neutral-900">₹{medical.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">Special Allowance</span>
                    <span className="font-semibold text-neutral-900">₹{specialAllowance.toLocaleString()}</span>
                  </div>
                  {overtimePay > 0 && (
                    <div className="flex justify-between pt-1 text-emerald-700">
                      <span>Overtime Pay ({record.overtime_hours} hrs)</span>
                      <span className="font-semibold">₹{overtimePay.toLocaleString()}</span>
                    </div>
                  )}
                </div>
                <div className="bg-emerald-50/50 px-3 py-2 border-t border-emerald-200 flex justify-between items-center text-xs font-bold text-emerald-950">
                  <span>Total Gross Earnings</span>
                  <span>₹{grossPay.toLocaleString()}</span>
                </div>
              </div>

              {/* Deductions Column */}
              <div className="border border-rose-200 rounded-lg overflow-hidden">
                <div className="bg-rose-50 px-3 py-2 border-b border-rose-200 flex justify-between items-center">
                  <span className="text-xs font-bold text-rose-900 uppercase tracking-wider">
                    Deductions
                  </span>
                  <span className="text-xs font-bold text-rose-900">Amount (₹)</span>
                </div>
                <div className="p-3 text-xs divide-y divide-neutral-100 space-y-1.5">
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">Provident Fund (EPF 12%)</span>
                    <span className="font-semibold text-neutral-900">₹{Math.round(pfAmount).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">ESIC / Health Insurance</span>
                    <span className="font-semibold text-neutral-900">₹{Math.round(esiAmount).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">Professional Tax (PT)</span>
                    <span className="font-semibold text-neutral-900">₹{professionalTax.toLocaleString()}</span>
                  </div>
                  {lopDeduction > 0 && (
                    <div className="flex justify-between pt-1 text-rose-600">
                      <span>Unpaid Leave / LWP Deduction</span>
                      <span className="font-semibold">₹{Math.round(lopDeduction).toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1">
                    <span className="text-neutral-600">TDS / Income Tax</span>
                    <span className="font-semibold text-neutral-900">₹0</span>
                  </div>
                </div>
                <div className="bg-rose-50/50 px-3 py-2 border-t border-rose-200 flex justify-between items-center text-xs font-bold text-rose-950">
                  <span>Total Deductions</span>
                  <span>₹{totalDeductions.toLocaleString()}</span>
                </div>
              </div>
            </div>

            {/* Net Salary Highlight Box */}
            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 border border-emerald-300 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-emerald-800 tracking-wider block">
                  Net Payable Take-Home Amount
                </span>
                <span className="text-2xl font-black text-emerald-700">
                  ₹{netPay.toLocaleString()}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-neutral-500 font-medium block">Amount in Words</span>
                <span className="text-xs font-bold text-neutral-800 italic block">
                  {netInWords}
                </span>
              </div>
            </div>

            {/* Note & Disclaimers */}
            <div className="pt-4 border-t border-neutral-200 text-center text-[10px] text-neutral-400">
              <p>Note: This is a system-generated electronic payslip and does not require an ink signature.</p>
              <p className="mt-0.5">Payment Status: <span className="font-bold uppercase text-neutral-700">{record.status.replace(/_/g, ' ')}</span></p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
