import { useMemo, useState } from 'react';
import { TableHeader } from '@shared/components/ui/TableHeader';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import PayrollAccessGate from '../components/PayrollAccessGate';
import PayrollPeriodPicker from '../components/PayrollPeriodPicker';
import PayslipModal from '../components/PayslipModal';
import { PayrollExportService } from '../api/payrollExportService';
import { PayslipService } from '../api/payslipService';
import { generateDynamicPayslipPDF } from '../utils/payslipPdfGenerator';
import { usePayrollAccess } from '../hooks/usePayrollAccess';
import { buildPayrollPath, MONTH_NAMES, usePayrollPeriod } from '../hooks/usePayrollPeriod';
import { usePayrollRunDetail, usePayrollRuns } from '../hooks/usePayrollQueries';

export default function PayrollPayslipsPage() {
  const navigate = useNavigate();
  const { month, year, setMonthYear } = usePayrollPeriod();
  const { organization, effectiveOrgId, loading, hasPayrollAccess } = usePayrollAccess();

  const { data: allRuns = [] } = usePayrollRuns(effectiveOrgId);
  const currentRunSummary = useMemo(
    () => allRuns.find((r) => r.month === month && r.year === year) || null,
    [allRuns, month, year]
  );

  const { data: runDetail, isLoading: loadingDetail } = usePayrollRunDetail(
    effectiveOrgId,
    currentRunSummary?.id || null
  );

  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready' | 'on_hold'>('all');
  const [previewRunEmpId, setPreviewRunEmpId] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(
    null
  );

  const run = runDetail?.run || currentRunSummary;
  const runEmployees = useMemo(() => runDetail?.employees || [], [runDetail?.employees]);
  const isRunReleased = Boolean(run && ['approved', 'locked', 'paid'].includes(run.status));

  const departments = useMemo(() => {
    const set = new Set<string>();
    runEmployees.forEach((r) => {
      if (r.employee?.department) set.add(r.employee.department);
    });
    return Array.from(set).sort();
  }, [runEmployees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return runEmployees.filter((row) => {
      if (statusFilter === 'ready' && row.status === 'on_hold') return false;
      if (statusFilter === 'on_hold' && row.status !== 'on_hold') return false;
      if (departmentFilter !== 'all' && row.employee?.department !== departmentFilter) {
        return false;
      }
      if (q) {
        return (
          (row.employee?.name || '').toLowerCase().includes(q) ||
          (row.employee?.employee_id || '').toLowerCase().includes(q) ||
          (row.employee?.department || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [runEmployees, search, departmentFilter, statusFilter]);

  const kpis = useMemo(() => {
    const readyCount = runEmployees.filter((e) => e.status !== 'on_hold').length;
    const heldCount = runEmployees.filter((e) => e.status === 'on_hold').length;
    return {
      total: runEmployees.length,
      released: isRunReleased ? readyCount : 0,
      held: heldCount,
      netPool: run?.total_net || 0,
    };
  }, [runEmployees, isRunReleased, run]);

  const handleDownloadSingle = async (runEmployeeId: string) => {
    try {
      const detail = await PayslipService.getPayslipDetail(runEmployeeId);
      const doc = await generateDynamicPayslipPDF(detail);
      const mShort = MONTH_NAMES[detail.month - 1].slice(0, 3);
      const safeName = (detail.runEmployee.employee?.name || 'Employee').replace(
        /[^a-zA-Z0-9]+/g,
        '_'
      );
      const fileName = `Payslip_${safeName}_${mShort}_${detail.year}.pdf`;
      doc.save(fileName);
      await PayslipService.recordPayslipGeneration(
        runEmployeeId,
        detail.template?.id || null,
        fileName
      );
    } catch (err: unknown) {
      await Swal.fire('PDF Error', err instanceof Error ? err.message : 'Download failed', 'error');
    }
  };

  const handleDownloadBatch = async () => {
    const readyVisible = filtered.filter((e) => e.status !== 'on_hold');
    if (readyVisible.length === 0) return;

    if (readyVisible.length > 5) {
      const conf = await Swal.fire({
        title: `Download ${readyVisible.length} Payslip PDFs?`,
        text: 'Your browser may ask to allow multiple file downloads for batch PDF generation.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: 'var(--color-primary)',
        confirmButtonText: 'Start Download',
      });
      if (!conf.isConfirmed) return;
    }

    setBatchProgress({ current: 0, total: readyVisible.length });
    try {
      for (let i = 0; i < readyVisible.length; i++) {
        setBatchProgress({ current: i + 1, total: readyVisible.length });
        await handleDownloadSingle(readyVisible[i].id);
      }
      await Swal.fire({
        icon: 'success',
        title: `Downloaded ${readyVisible.length} Payslip PDFs`,
        timer: 1500,
        showConfirmButton: false,
      });
    } finally {
      setBatchProgress(null);
    }
  };

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Payslips..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title={`Payslips — ${MONTH_NAMES[month - 1]} ${year}`}
          subtitle={`${organization?.name || 'Organization'} — Preview, Trace Calculation Breakdowns & Download PDF Payslips`}
          icon={<i className="fas fa-file-invoice-dollar text-primary" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PayrollPeriodPicker month={month} year={year} onChange={setMonthYear} />
              {run && runEmployees.length > 0 && (
                <button
                  type="button"
                  onClick={() => PayrollExportService.exportPayrollRegisterExcel(run, runEmployees)}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-primary-50 border border-primary-100 text-primary text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <i className="fas fa-file-excel" />
                  <span>Register (.xlsx)</span>
                </button>
              )}
            </div>
          }
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard minimal title="Processed Payslips" value={kpis.total} color="primary" />
            <StatCard
              minimal
              title="Live in My Salary"
              value={kpis.released}
              subtext={isRunReleased ? 'Visible to staff' : 'Awaiting run approval'}
              color="emerald"
            />
            <StatCard
              minimal
              title="Held Payouts"
              value={kpis.held}
              subtext="Hidden from My Salary"
              color={kpis.held > 0 ? 'rose' : 'info'}
            />
            <StatCard
              minimal
              title="Net Payout Total"
              value={`₹${Math.round(kpis.netPool).toLocaleString('en-IN')}`}
              color="amber"
            />
          </div>
        </PageBanner>

        {run && !isRunReleased && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              <i className="fas fa-clock mr-1.5" />
              Run status is currently <strong>{run.status.replace(/_/g, ' ').toUpperCase()}</strong>.
              Payslips are available here for Admin preview only and release to employees&apos; <strong>My Salary</strong> once Approved in Monthly Run.
            </span>
            <button
              type="button"
              onClick={() =>
                navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year, { step: 'approve' }))
              }
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
            >
              Go to Approve Step →
            </button>
          </div>
        )}

        {/* Toolbar */}
        {run && runEmployees.length > 0 && (
          <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee name, ID or dept..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-primary"
                />
              </div>

              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded-lg bg-white text-neutral-700"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'ready' | 'on_hold')}
                className="px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded-lg bg-white text-neutral-700"
              >
                <option value="all">All Status</option>
                <option value="ready">Ready / Released</option>
                <option value="on_hold">On Hold</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleDownloadBatch}
              disabled={
                Boolean(batchProgress) || filtered.filter((e) => e.status !== 'on_hold').length === 0
              }
              className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <i className={`fas ${batchProgress ? 'fa-spinner fa-spin' : 'fa-file-pdf'}`} />
              <span>
                {batchProgress
                  ? `Downloading ${batchProgress.current}/${batchProgress.total}...`
                  : `Download Batch PDFs (${filtered.filter((e) => e.status !== 'on_hold').length})`}
              </span>
            </button>
          </div>
        )}

        {/* Payslips Table */}
        <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
          <TableHeader title="Payslips" subtitle={`${runEmployees.length} payslip${runEmployees.length !== 1 ? 's' : ''}`} />
          {loadingDetail ? (
            <div className="p-8 text-center text-xs text-neutral-500">
              <i className="fas fa-spinner fa-spin mr-2 text-primary" />
              Loading payslips for {MONTH_NAMES[month - 1]} {year}...
            </div>
          ) : !run || runEmployees.length === 0 ? (
            <div className="p-10 text-center space-y-3 text-xs text-neutral-500">
              <i className="fas fa-file-invoice text-3xl text-primary" />
              <div className="text-sm font-bold text-neutral-900">
                No Payslips Generated for {MONTH_NAMES[month - 1]} {year}
              </div>
              <p className="max-w-md mx-auto">
                Run payroll calculation inside Monthly Run first to generate formatted payslips and PDF downloads.
              </p>
              <button
                type="button"
                onClick={() => navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year))}
                className="px-4 py-2 rounded-xl bg-primary text-white font-semibold cursor-pointer"
              >
                Open Monthly Run →
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase tracking-wider text-neutral-600">
                    <th className="py-2.5 px-3.5">Employee</th>
                    <th className="py-2.5 px-3 text-center">Paid / LOP Days</th>
                    <th className="py-2.5 px-3 text-right">Earned Gross</th>
                    <th className="py-2.5 px-3 text-right">Deductions</th>
                    <th className="py-2.5 px-3 text-right">Net Payable</th>
                    <th className="py-2.5 px-3 text-center">Release Status</th>
                    <th className="py-2.5 px-3.5 text-right">Payslip Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 text-xs">
                  {filtered.map((row) => (
                    <tr key={row.id} className="hover:bg-neutral-50/70">
                      <td className="py-2.5 px-3.5">
                        <div className="font-semibold text-neutral-900">
                          {row.employee?.name || 'Employee'}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {row.employee?.employee_id || row.employee_id.slice(0, 8)}
                          {row.employee?.department ? ` • ${row.employee.department}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono">
                        <span className="font-bold text-primary">{row.paid_days}</span> /{' '}
                        {row.days_in_month}
                        {row.lop_days > 0 && (
                          <span className="ml-1 text-rose-600 font-bold">({row.lop_days} LOP)</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-neutral-900">
                        ₹{row.gross.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-rose-600">
                        -₹{row.total_deductions.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-extrabold text-emerald-700">
                        ₹{row.net_pay.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {row.status === 'on_hold' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-100 text-rose-700">
                            On Hold
                          </span>
                        ) : isRunReleased ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-700">
                            Released
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                            Draft Preview
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewRunEmpId(row.id)}
                            className="px-2.5 py-1 rounded-lg bg-primary-50 hover:bg-primary-100 border border-primary-100 text-primary-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <i className="fas fa-eye mr-1" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingle(row.id)}
                            title="Download Payslip PDF"
                            className="px-2.5 py-1 rounded-lg border border-neutral-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-neutral-700 text-[11px] font-semibold cursor-pointer"
                          >
                            <i className="fas fa-file-pdf mr-1" />
                            PDF
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <PayslipModal
          runEmployeeId={previewRunEmpId}
          isOpen={Boolean(previewRunEmpId)}
          onClose={() => setPreviewRunEmpId(null)}
          allowTrace={true}
        />
      </div>
    </PayrollAccessGate>
  );
}
