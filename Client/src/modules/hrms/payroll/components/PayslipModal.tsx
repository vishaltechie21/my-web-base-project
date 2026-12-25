import { useState } from 'react';
import Swal from 'sweetalert2';
import { usePayslipDetail } from '../hooks/usePayrollQueries';
import { PayslipService } from '../api/payslipService';
import { generateDynamicPayslipPDF } from '../utils/payslipPdfGenerator';
import { numberToWords } from '../engine/words';

interface PayslipModalProps {
  runEmployeeId: string | null;
  isOpen: boolean;
  onClose: () => void;
  allowTrace?: boolean;
}

const fmt = (n: number) =>
  Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function PayslipModal({
  runEmployeeId,
  isOpen,
  onClose,
  allowTrace = true,
}: PayslipModalProps) {
  const { data: detail, isLoading, error } = usePayslipDetail(isOpen ? runEmployeeId : null);
  const [downloading, setDownloading] = useState(false);
  const [showTrace, setShowTrace] = useState(false);

  if (!isOpen || !runEmployeeId) return null;

  const handleDownloadPdf = async () => {
    if (!detail) return;
    setDownloading(true);
    try {
      const doc = await generateDynamicPayslipPDF(detail);
      const monthName = new Date(detail.year, detail.month - 1, 1).toLocaleString('default', {
        month: 'short',
      });
      const safeName = (detail.runEmployee.employee?.name || 'Employee').replace(/[^a-zA-Z0-9]+/g, '_');
      const fileName = `Payslip_${safeName}_${monthName}_${detail.year}.pdf`;
      doc.save(fileName);
      await PayslipService.recordPayslipGeneration(
        detail.runEmployee.id,
        detail.template?.id || null,
        fileName
      );
    } catch (err: unknown) {
      await Swal.fire('PDF Error', err instanceof Error ? err.message : 'Failed to generate PDF', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const emp = detail?.runEmployee.employee;
  const re = detail?.runEmployee;
  const layout = detail?.template?.layout || {};
  const accentColor = layout.header?.primaryColor || '#0D9488';

  const lines = re?.lines || [];
  const earnings = lines.filter((l) => (l.type as string) === 'income' || (l.type as string) === 'earning');
  const deductions = lines.filter((l) => l.type === 'deduction');
  const contributions = lines.filter((l) => l.type === 'contribution');

  const monthLabel = detail
    ? new Date(detail.year, detail.month - 1, 1).toLocaleString('default', {
        month: 'long',
        year: 'numeric',
      })
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-neutral-900/60 backdrop-blur-xs print:bg-white print:p-0">
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden print:max-h-none print:shadow-none print:border-0">
        {/* Top Action Bar (hidden when printing) */}
        <div className="bg-[#F4FBF9] border-b border-[#E2F2EE] px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white border border-[#E2F2EE] flex items-center justify-center text-[#0D9488]">
              <i className="fas fa-file-invoice-dollar" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-neutral-900">
                Payslip Preview {monthLabel ? `— ${monthLabel}` : ''}
              </h3>
              <p className="text-[11px] text-neutral-500">
                {emp?.name || 'Employee'} {detail?.payslipRecord ? `• Download Rev v${detail.payslipRecord.version}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {allowTrace && (
              <button
                type="button"
                onClick={() => setShowTrace(!showTrace)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                  showTrace
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <i className="fas fa-microscope mr-1.5" />
                Audit Trace
              </button>
            )}
            <button
              type="button"
              onClick={handlePrint}
              disabled={!detail}
              className="px-3 py-1.5 rounded-lg bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <i className="fas fa-print mr-1.5" />
              Print
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={!detail || downloading}
              className="px-3.5 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0B7F74] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
            >
              <i className={`fas ${downloading ? 'fa-spinner fa-spin' : 'fa-file-pdf'}`} />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded-lg cursor-pointer"
            >
              <i className="fas fa-times" />
            </button>
          </div>
        </div>

        {/* Printable Document Canvas */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-neutral-100/70 print:bg-white print:p-0">
          {isLoading ? (
            <div className="bg-white rounded-xl p-12 text-center text-xs text-neutral-500">
              <i className="fas fa-spinner fa-spin mr-2 text-[#0D9488]" />
              Loading formatted payslip...
            </div>
          ) : error || !detail || !re ? (
            <div className="bg-white rounded-xl p-8 text-center text-xs text-rose-600">
              {error instanceof Error ? error.message : 'Unable to load payslip details.'}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-neutral-200 shadow-sm p-5 sm:p-7 space-y-5 print:border-0 print:shadow-none">
              {/* Company Header */}
              <div
                className="pb-4 border-b-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ borderColor: accentColor }}
              >
                <div className="flex items-center gap-3">
                  {layout.header?.showLogo !== false && (
                    <img
                      src="/icons/v-logo-512.png"
                      alt="Logo"
                      className="w-11 h-11 object-contain rounded-lg border border-neutral-100"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  )}
                  <div>
                    <h2 className="text-lg font-extrabold text-neutral-900">
                      {layout.header?.companyName !== false
                        ? detail.organizationName
                        : 'Salary Payslip'}
                    </h2>
                    {layout.header?.showAddress !== false && (
                      <p className="text-xs text-neutral-500">{detail.organizationAddress}</p>
                    )}
                  </div>
                </div>
                <div className="sm:text-right">
                  <div
                    className="text-xs font-extrabold uppercase tracking-wider"
                    style={{ color: accentColor }}
                  >
                    Payslip For {monthLabel}
                  </div>
                  {detail.run?.status && (
                    <div className="text-[11px] text-neutral-500 uppercase mt-0.5">
                      Run Status: <strong>{detail.run.status.replace(/_/g, ' ')}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Employee Details Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#F4FBF9] border border-[#E2F2EE] rounded-xl p-3.5 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase text-neutral-400">Employee Name</div>
                  <div className="font-bold text-neutral-900">{emp?.name || 'N/A'}</div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-neutral-400">Employee ID</div>
                  <div className="font-mono font-semibold text-neutral-800">
                    {emp?.employee_id || re.employee_id.slice(0, 8)}
                  </div>
                </div>
                {layout.employeeDetails?.showDepartment !== false && (
                  <div>
                    <div className="text-[10px] font-bold uppercase text-neutral-400">Department</div>
                    <div className="font-semibold text-neutral-800">{emp?.department || '—'}</div>
                  </div>
                )}
                {layout.employeeDetails?.showDesignation !== false && (
                  <div>
                    <div className="text-[10px] font-bold uppercase text-neutral-400">Designation</div>
                    <div className="font-semibold text-neutral-800">{emp?.designation || '—'}</div>
                  </div>
                )}
                {layout.employeeDetails?.showDoj !== false && (
                  <div>
                    <div className="text-[10px] font-bold uppercase text-neutral-400">Joining Date</div>
                    <div className="font-mono text-neutral-700">
                      {emp?.date_of_joining ? String(emp.date_of_joining).slice(0, 10) : '—'}
                    </div>
                  </div>
                )}
                {layout.employeeDetails?.showPan !== false && (
                  <div>
                    <div className="text-[10px] font-bold uppercase text-neutral-400">PAN</div>
                    <div className="font-mono text-neutral-700">{emp?.pan_number || '—'}</div>
                  </div>
                )}
                {layout.employeeDetails?.showUan !== false && (
                  <div>
                    <div className="text-[10px] font-bold uppercase text-neutral-400">UAN</div>
                    <div className="font-mono text-neutral-700">{emp?.uan_number || '—'}</div>
                  </div>
                )}
                {layout.employeeDetails?.showBank !== false && (
                  <div>
                    <div className="text-[10px] font-bold uppercase text-neutral-400">Bank Account</div>
                    <div className="font-mono text-neutral-700 truncate">
                      {emp?.bank_account_number || '—'}
                    </div>
                  </div>
                )}
              </div>

              {/* Attendance, Leave & Holiday Strip */}
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 text-center text-xs">
                {[
                  { label: 'Calendar', val: re.days_in_month },
                  { label: 'Present', val: re.present_days },
                  { label: 'Paid Days', val: re.paid_days, highlight: true },
                  { label: 'LOP Days', val: re.lop_days },
                  { label: 'Leaves', val: re.leave_days },
                  { label: 'Holidays', val: re.holidays },
                  { label: 'Weekly Offs', val: re.weekly_offs },
                  { label: 'OT Hrs', val: re.overtime_hours },
                ].map((cell) => (
                  <div
                    key={cell.label}
                    className={`p-2 rounded-lg border ${
                      cell.highlight
                        ? 'bg-[#F4FBF9] border-[#0D9488]/40 text-[#0D9488]'
                        : 'bg-neutral-50 border-neutral-200 text-neutral-700'
                    }`}
                  >
                    <div className="text-[9px] font-bold uppercase text-neutral-400">{cell.label}</div>
                    <div className="text-sm font-extrabold">{cell.val}</div>
                  </div>
                ))}
              </div>

              {/* Dynamic Earnings & Deductions Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div
                      className="px-3.5 py-2 font-bold text-white flex justify-between"
                      style={{ backgroundColor: accentColor }}
                    >
                      <span>{layout.earnings?.title || 'Earnings'}</span>
                      <span>Amount (INR)</span>
                    </div>
                    <div className="divide-y divide-neutral-100">
                      {earnings.map((e) => (
                        <div key={e.id} className="px-3.5 py-2 flex items-center justify-between">
                          <span className="text-neutral-800 font-medium">{e.component_name}</span>
                          <span className="font-mono font-semibold text-neutral-900">
                            {fmt(e.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="px-3.5 py-2 bg-neutral-50 border-t border-neutral-200 flex justify-between font-bold text-neutral-900">
                    <span>Total Gross Earnings</span>
                    <span className="font-mono">₹{fmt(re.gross)}</span>
                  </div>
                </div>

                <div className="border border-neutral-200 rounded-xl overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="px-3.5 py-2 font-bold bg-neutral-800 text-white flex justify-between">
                      <span>{layout.deductions?.title || 'Deductions'}</span>
                      <span>Amount (INR)</span>
                    </div>
                    <div className="divide-y divide-neutral-100">
                      {deductions.length === 0 ? (
                        <div className="px-3.5 py-4 text-center text-neutral-400">No deductions</div>
                      ) : (
                        deductions.map((d) => (
                          <div key={d.id} className="px-3.5 py-2 flex items-center justify-between">
                            <span className="text-neutral-800 font-medium">{d.component_name}</span>
                            <span className="font-mono font-semibold text-rose-700">
                              {fmt(d.amount)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div className="px-3.5 py-2 bg-neutral-50 border-t border-neutral-200 flex justify-between font-bold text-rose-700">
                    <span>Total Deductions</span>
                    <span className="font-mono">₹{fmt(re.total_deductions)}</span>
                  </div>
                </div>
              </div>

              {/* Net Payable Highlight Box */}
              <div className="bg-[#F4FBF9] border-2 border-[#0D9488]/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-extrabold uppercase text-[#0D9488]">
                    Net Payable Take-Home
                  </div>
                  {layout.netPay?.showInWords !== false && (
                    <div className="text-xs font-medium text-neutral-700 mt-0.5">
                      {numberToWords(re.net_pay)}
                    </div>
                  )}
                </div>
                <div className="text-2xl font-black text-neutral-900 font-mono">
                  {layout.netPay?.currencySymbol || 'INR '}
                  {fmt(re.net_pay)}
                </div>
              </div>

              {/* Employer Statutory Contributions */}
              {layout.contributions?.show !== false && contributions.length > 0 && (
                <div className="border border-neutral-200 rounded-xl overflow-hidden text-xs">
                  <div className="px-3.5 py-2 bg-neutral-100 font-bold text-neutral-700 flex justify-between">
                    <span>
                      {layout.contributions?.title || 'Employer Statutory Contributions (Part of CTC)'}
                    </span>
                    <span className="font-mono">₹{fmt(re.total_contributions)}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-x-4 p-3">
                    {contributions.map((c) => (
                      <div key={c.id} className="flex justify-between py-1">
                        <span className="text-neutral-600">{c.component_name}</span>
                        <span className="font-mono font-semibold text-neutral-800">{fmt(c.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Audit Trace */}
              {showTrace && (
                <div className="border border-sky-200 bg-sky-50/50 rounded-xl p-3 space-y-2 text-[11px] print:hidden">
                  <div className="font-bold text-sky-900">
                    Calculation Engine Audit Trace
                  </div>
                  {lines.map((l) => (
                    <div
                      key={l.id}
                      className="bg-white rounded-lg p-2 border border-sky-100 flex flex-wrap justify-between gap-2"
                    >
                      <div>
                        <span className="font-mono font-bold text-neutral-800">{l.component_code}</span>
                        {l.calculation_trace?.formula && (
                          <span className="ml-2 font-mono text-neutral-500">
                            = {l.calculation_trace.formula}
                          </span>
                        )}
                        {l.calculation_trace?.notes && (
                          <div className="text-sky-800 mt-0.5">{l.calculation_trace.notes}</div>
                        )}
                      </div>
                      <div className="font-mono text-neutral-600">
                        pro-rata: {l.calculation_trace?.pro_rata_factor ?? 1} → ₹{fmt(l.amount)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Notes & Footer */}
              <div className="pt-2 border-t border-neutral-200 text-[11px] text-neutral-500 flex flex-col sm:flex-row justify-between gap-2">
                <div>
                  {re.notes && <div className="text-neutral-600 mb-1">Remarks: {re.notes}</div>}
                  <div className="italic">
                    {layout.footer?.note ||
                      'This is a computer-generated electronic payslip and does not require a physical signature.'}
                  </div>
                </div>
                {layout.footer?.showSignatory && (
                  <div className="font-bold text-neutral-700 sm:text-right pt-3">
                    {layout.footer?.signatoryLabel || 'Authorized Signatory'}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
