import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PageBanner from '@shared/components/ui/PageBanner';
import { StatCard } from '@shared/components/StatCards';
import PayrollAccessGate from '../components/PayrollAccessGate';
import PayrollPeriodPicker from '../components/PayrollPeriodPicker';
import { PayrollExportService } from '../api/payrollExportService';
import { usePayrollAccess } from '../hooks/usePayrollAccess';
import { buildPayrollPath, MONTH_NAMES, usePayrollPeriod } from '../hooks/usePayrollPeriod';
import {
  usePayrollAuditLogs,
  usePayrollRunDetail,
  usePayrollRuns,
} from '../hooks/usePayrollQueries';

type ReportTabKey = 'pf' | 'esi' | 'pt' | 'bank' | 'audit';

const REPORT_TABS: Array<{ key: ReportTabKey; label: string; icon: string }> = [
  { key: 'pf', label: 'PF (EPFO ECR)', icon: 'fas fa-shield-alt' },
  { key: 'esi', label: 'ESI Return', icon: 'fas fa-notes-medical' },
  { key: 'pt', label: 'Professional Tax (PT)', icon: 'fas fa-landmark' },
  { key: 'bank', label: 'Bank Advice (NEFT)', icon: 'fas fa-university' },
  { key: 'audit', label: 'Audit Trail', icon: 'fas fa-history' },
];

function downloadCsvFile(headers: string[], rows: Array<Array<string | number>>, filename: string) {
  const escapeCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
    '\r\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function PayrollReportsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { month, year, setMonthYear } = usePayrollPeriod();
  const { organization, effectiveOrgId, loading, hasPayrollAccess } = usePayrollAccess();

  const rawTab = searchParams.get('tab') as ReportTabKey | null;
  const activeTab: ReportTabKey =
    rawTab && REPORT_TABS.some((t) => t.key === rawTab) ? rawTab : 'pf';

  const { data: allRuns = [] } = usePayrollRuns(effectiveOrgId);
  const currentRunSummary = useMemo(
    () => allRuns.find((r) => r.month === month && r.year === year) || null,
    [allRuns, month, year]
  );

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const prevRunSummary = useMemo(
    () => allRuns.find((r) => r.month === prevMonth && r.year === prevYear) || null,
    [allRuns, prevMonth, prevYear]
  );

  const { data: runDetail, isLoading: loadingRun } = usePayrollRunDetail(
    effectiveOrgId,
    currentRunSummary?.id || null
  );
  const { data: prevRunDetail } = usePayrollRunDetail(effectiveOrgId, prevRunSummary?.id || null);
  const { data: auditLogs = [], isLoading: loadingAudit } = usePayrollAuditLogs(
    effectiveOrgId,
    150
  );

  const [auditSearch, setAuditSearch] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('all');

  const run = runDetail?.run || currentRunSummary;
  const runEmployees = useMemo(() => runDetail?.employees || [], [runDetail?.employees]);
  const activeRunEmployees = useMemo(
    () => runEmployees.filter((e) => e.status !== 'on_hold'),
    [runEmployees]
  );

  const setTab = (nextTab: ReportTabKey) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  // 1. PF Dataset
  const pfData = useMemo(() => {
    const rows = activeRunEmployees.map((e) => {
      const pfEeLine = e.lines?.find((l) => l.component_code === 'PF_EE' || l.component_code === 'PF');
      const pfErLine = e.lines?.find((l) => l.component_code === 'PF_ER');
      const basicLine = e.lines?.find((l) => l.component_code === 'BASIC');

      const basicEarned = basicLine ? basicLine.amount : 0;
      const epfWage = Math.min(15000, Math.round(basicEarned));
      const eeShare = pfEeLine ? Math.round(pfEeLine.amount) : 0;
      const erTotal = pfErLine ? Math.round(pfErLine.amount) : 0;
      const epsShare = pfErLine ? Math.round(epfWage * 0.0833) : 0;
      const erEpfDiff = Math.max(0, erTotal - epsShare);

      return {
        row: e,
        uan: (e.employee?.uan_number || '').trim(),
        epfWage,
        eeShare,
        epsShare,
        erEpfDiff,
        ncpDays: Math.max(0, Math.round(e.lop_days)),
      };
    });

    const ecrEligible = rows.filter((r) => Boolean(r.uan));
    const missingUanCount = rows.filter((r) => !r.uan && r.eeShare > 0).length;
    const totalEe = ecrEligible.reduce((s, r) => s + r.eeShare, 0);
    const totalEr = ecrEligible.reduce((s, r) => s + r.epsShare + r.erEpfDiff, 0);
    const totalWage = ecrEligible.reduce((s, r) => s + r.epfWage, 0);

    return { rows: ecrEligible, allRows: rows, missingUanCount, totalEe, totalEr, totalWage };
  }, [activeRunEmployees]);

  // 2. ESI Dataset
  const esiData = useMemo(() => {
    const rows = activeRunEmployees.map((e) => {
      const esiEeLine = e.lines?.find(
        (l) => l.component_code === 'ESI_EE' || l.component_code === 'ESI'
      );
      const esiErLine = e.lines?.find((l) => l.component_code === 'ESI_ER');
      return {
        row: e,
        ipNumber: (e.employee?.esi_number || '').trim(),
        paidDays: Math.round(e.paid_days),
        gross: e.gross,
        eeEsi: esiEeLine ? esiEeLine.amount : 0,
        erEsi: esiErLine ? esiErLine.amount : 0,
        reasonCode: Math.round(e.paid_days) === 0 ? 'LOP' : '',
      };
    });

    const esiEligible = rows.filter((r) => Boolean(r.ipNumber));
    const missingIpCount = rows.filter((r) => !r.ipNumber && r.eeEsi > 0).length;
    const totalGross = esiEligible.reduce((s, r) => s + r.gross, 0);
    const totalEe = esiEligible.reduce((s, r) => s + r.eeEsi, 0);
    const totalEr = esiEligible.reduce((s, r) => s + r.erEsi, 0);

    return { rows: esiEligible, missingIpCount, totalGross, totalEe, totalEr };
  }, [activeRunEmployees]);

  // 3. PT Dataset
  const ptData = useMemo(() => {
    const stateSummary = new Map<string, { count: number; tax: number }>();
    const rows = activeRunEmployees.map((e) => {
      const ptLine = e.lines?.find(
        (l) => l.component_code === 'PT' || l.component_name.toLowerCase().includes('professional tax')
      );
      const stateName = e.employee?.state?.trim() || 'Unspecified';
      const tax = ptLine ? ptLine.amount : 0;
      if (tax > 0) {
        const cur = stateSummary.get(stateName) || { count: 0, tax: 0 };
        cur.count += 1;
        cur.tax += tax;
        stateSummary.set(stateName, cur);
      }
      return { row: e, stateName, tax };
    });

    const totalPt = rows.reduce((s, r) => s + r.tax, 0);
    const taxableCount = rows.filter((r) => r.tax > 0).length;
    return {
      rows,
      totalPt,
      taxableCount,
      stateBreakdown: Array.from(stateSummary.entries()),
    };
  }, [activeRunEmployees]);

  // 4. Bank Advice Dataset
  const bankData = useMemo(() => {
    const rows = activeRunEmployees.filter((e) => e.net_pay > 0);
    const missingBankCount = rows.filter(
      (e) => !e.employee?.bank_account_number || !e.employee?.bank_ifsc
    ).length;
    const totalNet = rows.reduce((s, e) => s + e.net_pay, 0);
    return { rows, missingBankCount, totalNet };
  }, [activeRunEmployees]);

  // 5. Audit Dataset
  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (auditEntityFilter !== 'all' && log.entity !== auditEntityFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        log.entity.toLowerCase().includes(q) ||
        JSON.stringify(log.new_value || {}).toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSearch, auditEntityFilter]);

  const mShort = MONTH_NAMES[month - 1].slice(0, 3);

  return (
    <PayrollAccessGate
      loading={loading}
      hasPayrollAccess={hasPayrollAccess}
      effectiveOrgId={effectiveOrgId}
      loadingLabel="Loading Payroll Reports..."
    >
      <div className="mx-auto w-full max-w-7xl pt-0 pb-6 space-y-4">
        <PageBanner
          title={`Payroll Reports — ${MONTH_NAMES[month - 1]} ${year}`}
          subtitle={`${organization?.name || 'Organization'} — PF ECR, ESIC Return, State PT, Bank Advice NEFT & Immutable Audit Trail`}
          icon={<i className="fas fa-chart-line text-primary" />}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <PayrollPeriodPicker month={month} year={year} onChange={setMonthYear} />
              {run && runEmployees.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => PayrollExportService.exportPayrollRegisterExcel(run, runEmployees)}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-primary-50 border border-primary-100 text-primary text-xs font-semibold cursor-pointer"
                  >
                    <i className="fas fa-file-excel mr-1" />
                    Register
                  </button>
                  <button
                    type="button"
                    onClick={() => PayrollExportService.exportDepartmentSummary(run, runEmployees)}
                    className="px-3 py-2 rounded-xl bg-white hover:bg-primary-50 border border-primary-100 text-neutral-700 text-xs font-semibold cursor-pointer"
                  >
                    <i className="fas fa-building mr-1" />
                    Dept Cost
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      PayrollExportService.exportVarianceReport(
                        run,
                        prevRunSummary,
                        runEmployees,
                        prevRunDetail?.employees || []
                      )
                    }
                    className="px-3 py-2 rounded-xl bg-white hover:bg-primary-50 border border-primary-100 text-neutral-700 text-xs font-semibold cursor-pointer"
                  >
                    <i className="fas fa-balance-scale mr-1" />
                    Variance
                  </button>
                </>
              )}
            </div>
          }
        />

        {/* 5 Sub-tabs: PF | ESI | PT | Bank Advice | Audit */}
        <div className="bg-white rounded-2xl border border-neutral-200/80 p-1.5 flex items-center gap-1 overflow-x-auto shadow-2xs">
          {REPORT_TABS.map((t) => {
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap flex items-center gap-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-neutral-600 hover:bg-primary-50 hover:text-primary'
                }`}
              >
                <i className={`${t.icon} text-[11px]`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Empty Monthly Run Guard (applies to PF/ESI/PT/Bank when no run exists) */}
        {activeTab !== 'audit' && !loadingRun && (!run || runEmployees.length === 0) && (
          <div className="bg-white rounded-2xl border border-neutral-200/80 p-10 text-center space-y-3 text-xs text-neutral-500 shadow-2xs">
            <i className="fas fa-calculator text-3xl text-primary" />
            <h3 className="text-sm font-bold text-neutral-900">
              No Payroll Run Found for {MONTH_NAMES[month - 1]} {year}
            </h3>
            <p className="max-w-md mx-auto">
              Statutory &amp; bank transfer reports require a calculated monthly payroll run for the selected period.
            </p>
            <button
              type="button"
              onClick={() => navigate(buildPayrollPath('/hrms/payroll/monthly-run', month, year))}
              className="px-4 py-2 rounded-xl bg-primary text-white font-semibold cursor-pointer"
            >
              Process {MONTH_NAMES[month - 1]} {year} Run →
            </button>
          </div>
        )}

        {/* TAB 1: PF */}
        {activeTab === 'pf' && run && runEmployees.length > 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatCard minimal title="UAN Enrolled Staff" value={pfData.rows.length} color="primary" />
              <StatCard
                minimal
                title="EPF Contributory Wages"
                value={`₹${Math.round(pfData.totalWage).toLocaleString('en-IN')}`}
                color="info"
              />
              <StatCard
                minimal
                title="Employee PF (12%)"
                value={`₹${Math.round(pfData.totalEe).toLocaleString('en-IN')}`}
                color="emerald"
              />
              <StatCard
                minimal
                title="Employer EPF + EPS"
                value={`₹${Math.round(pfData.totalEr).toLocaleString('en-IN')}`}
                color="amber"
              />
            </div>

            {pfData.missingUanCount > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                <i className="fas fa-exclamation-triangle mr-1.5" />
                {pfData.missingUanCount} employee(s) have PF deductions calculated but are missing a UAN number in their profile and will be omitted from the ECR `.txt` export.
              </div>
            )}

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-900">
                  EPFO Electronic Challan cum Return (ECR) Preview
                </span>
                <button
                  type="button"
                  onClick={() => PayrollExportService.exportPfEcr(run, runEmployees)}
                  disabled={pfData.rows.length === 0}
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <i className="fas fa-download" />
                  <span>Download EPFO ECR (.txt)</span>
                </button>
              </div>
              {pfData.rows.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  No active employees with UAN numbers found in this run.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase text-neutral-600">
                        <th className="py-2.5 px-3.5">Member Name</th>
                        <th className="py-2.5 px-3">UAN</th>
                        <th className="py-2.5 px-3 text-right">Gross</th>
                        <th className="py-2.5 px-3 text-right">EPF / EPS Wage</th>
                        <th className="py-2.5 px-3 text-right">EE Share</th>
                        <th className="py-2.5 px-3 text-right">ER EPS (8.33%)</th>
                        <th className="py-2.5 px-3 text-right">ER EPF Diff</th>
                        <th className="py-2.5 px-3.5 text-center">NCP Days</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs">
                      {pfData.rows.map((r) => (
                        <tr key={r.row.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3.5 font-semibold text-neutral-900">
                            {r.row.employee?.name || 'Employee'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-neutral-700">{r.uan}</td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            ₹{Math.round(r.row.gross).toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            ₹{r.epfWage.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-primary">
                            ₹{r.eeShare.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            ₹{r.epsShare.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            ₹{r.erEpfDiff.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3.5 text-center font-mono">{r.ncpDays}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ESI */}
        {activeTab === 'esi' && run && runEmployees.length > 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatCard minimal title="ESIC IP Enrolled" value={esiData.rows.length} color="primary" />
              <StatCard
                minimal
                title="Total ESIC Wages"
                value={`₹${Math.round(esiData.totalGross).toLocaleString('en-IN')}`}
                color="info"
              />
              <StatCard
                minimal
                title="Employee ESI (0.75%)"
                value={`₹${Math.round(esiData.totalEe).toLocaleString('en-IN')}`}
                color="emerald"
              />
              <StatCard
                minimal
                title="Employer ESI (3.25%)"
                value={`₹${Math.round(esiData.totalEr).toLocaleString('en-IN')}`}
                color="amber"
              />
            </div>

            {esiData.missingIpCount > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
                <i className="fas fa-exclamation-triangle mr-1.5" />
                {esiData.missingIpCount} employee(s) have ESI deductions but are missing an ESI IP Number in their profile.
              </div>
            )}

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-900">
                  ESIC Monthly Contribution Register
                </span>
                <button
                  type="button"
                  onClick={() => PayrollExportService.exportEsiReturnCsv(run, runEmployees)}
                  disabled={esiData.rows.length === 0}
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <i className="fas fa-download" />
                  <span>Download ESIC Return (.csv)</span>
                </button>
              </div>
              {esiData.rows.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  No active employees with ESIC IP numbers found in this run.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase text-neutral-600">
                        <th className="py-2.5 px-3.5">IP Name</th>
                        <th className="py-2.5 px-3">IP Number</th>
                        <th className="py-2.5 px-3 text-center">Paid Days</th>
                        <th className="py-2.5 px-3 text-right">Monthly Wages</th>
                        <th className="py-2.5 px-3 text-right">EE Share</th>
                        <th className="py-2.5 px-3 text-right">ER Share</th>
                        <th className="py-2.5 px-3.5 text-center">Reason Code</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 text-xs">
                      {esiData.rows.map((r) => (
                        <tr key={r.row.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3.5 font-semibold text-neutral-900">
                            {r.row.employee?.name || 'Employee'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-neutral-700">{r.ipNumber}</td>
                          <td className="py-2.5 px-3 text-center font-mono">{r.paidDays}</td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            ₹{r.gross.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-primary">
                            ₹{r.eeEsi.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono">
                            ₹{r.erEsi.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3.5 text-center font-mono text-neutral-500">
                            {r.reasonCode || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: PT */}
        {activeTab === 'pt' && run && runEmployees.length > 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatCard minimal title="PT Taxable Staff" value={ptData.taxableCount} color="primary" />
              <StatCard
                minimal
                title="States Covered"
                value={ptData.stateBreakdown.length}
                color="info"
              />
              <StatCard
                minimal
                title="Total PT Collected"
                value={`₹${Math.round(ptData.totalPt).toLocaleString('en-IN')}`}
                color="emerald"
              />
              <StatCard
                minimal
                title="Filing Period"
                value={`${mShort} ${year}`}
                color="amber"
              />
            </div>

            {ptData.stateBreakdown.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ptData.stateBreakdown.map(([state, agg]) => (
                  <div
                    key={state}
                    className="bg-white rounded-xl border border-neutral-200/80 p-3 text-xs shadow-2xs"
                  >
                    <div className="text-[10px] font-bold uppercase text-neutral-400">{state}</div>
                    <div className="text-sm font-extrabold text-neutral-900 font-mono mt-0.5">
                      ₹{Math.round(agg.tax).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] text-neutral-500">{agg.count} employees taxed</div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-900">
                  State-Wise Professional Tax (PT) Deduction Register
                </span>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvFile(
                      ['Employee ID', 'Employee Name', 'State', 'Earned Gross', 'PT Deducted'],
                      ptData.rows.map((r) => [
                        r.row.employee?.employee_id || r.row.employee_id,
                        r.row.employee?.name || 'Employee',
                        r.stateName,
                        r.row.gross.toFixed(2),
                        r.tax.toFixed(2),
                      ]),
                      `PT_Register_${mShort}_${year}.csv`
                    )
                  }
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fas fa-download" />
                  <span>Download PT Register (.csv)</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase text-neutral-600">
                      <th className="py-2.5 px-3.5">Employee</th>
                      <th className="py-2.5 px-3">Work State</th>
                      <th className="py-2.5 px-3 text-right">Earned Gross</th>
                      <th className="py-2.5 px-3.5 text-right">PT Deducted</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-xs">
                    {ptData.rows.map((r) => (
                      <tr key={r.row.id} className="hover:bg-neutral-50/70">
                        <td className="py-2.5 px-3.5 font-semibold text-neutral-900">
                          {r.row.employee?.name || 'Employee'}
                        </td>
                        <td className="py-2.5 px-3 text-neutral-700">{r.stateName}</td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          ₹{r.row.gross.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono font-bold text-primary">
                          ₹{r.tax.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: BANK ADVICE */}
        {activeTab === 'bank' && run && runEmployees.length > 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatCard minimal title="NEFT Payout Rows" value={bankData.rows.length} color="primary" />
              <StatCard
                minimal
                title="Bank Details Ready"
                value={bankData.rows.length - bankData.missingBankCount}
                color="emerald"
              />
              <StatCard
                minimal
                title="Missing A/C or IFSC"
                value={bankData.missingBankCount}
                color={bankData.missingBankCount > 0 ? 'amber' : 'info'}
              />
              <StatCard
                minimal
                title="Total Transfer Value"
                value={`₹${Math.round(bankData.totalNet).toLocaleString('en-IN')}`}
                color="emerald"
              />
            </div>

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              <div className="px-4 py-3 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-neutral-900">
                  Bank Advice NEFT Payout Sheet
                </span>
                <button
                  type="button"
                  onClick={() => PayrollExportService.exportBankAdviceCsv(run, runEmployees)}
                  disabled={bankData.rows.length === 0}
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <i className="fas fa-download" />
                  <span>Download Bank Advice (.csv)</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-primary-50 border-b border-primary-100 text-[11px] font-bold uppercase text-neutral-600">
                      <th className="py-2.5 px-3.5">Beneficiary Name</th>
                      <th className="py-2.5 px-3">Account Number</th>
                      <th className="py-2.5 px-3">IFSC Code</th>
                      <th className="py-2.5 px-3">Bank Name</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3.5 text-center">Bank Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 text-xs">
                    {bankData.rows.map((e) => {
                      const ready = Boolean(e.employee?.bank_account_number && e.employee?.bank_ifsc);
                      return (
                        <tr key={e.id} className="hover:bg-neutral-50/70">
                          <td className="py-2.5 px-3.5 font-semibold text-neutral-900">
                            {e.employee?.name || 'Employee'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-neutral-700">
                            {e.employee?.bank_account_number || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-neutral-700">
                            {e.employee?.bank_ifsc || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-neutral-600">
                            {e.employee?.bank_name || '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                            ₹{e.net_pay.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 px-3.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                ready
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {ready ? 'Ready' : 'Missing Details'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: AUDIT TRAIL */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-neutral-200/80 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px] max-w-sm">
                  <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter by action, entity or details..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-primary"
                  />
                </div>
                <select
                  value={auditEntityFilter}
                  onChange={(e) => setAuditEntityFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-semibold border border-neutral-200 rounded-lg bg-white text-neutral-700"
                >
                  <option value="all">All Entities</option>
                  <option value="payroll_run">Payroll Runs</option>
                  <option value="employee_salary_assignment">Salary Assignments</option>
                  <option value="statutory_config">Statutory Config</option>
                  <option value="payroll_settings">Payroll Settings</option>
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  downloadCsvFile(
                    ['Timestamp', 'Entity', 'Entity ID', 'Action', 'New Value', 'Old Value'],
                    filteredAudit.map((l) => [
                      l.at,
                      l.entity,
                      l.entity_id,
                      l.action,
                      JSON.stringify(l.new_value || {}),
                      JSON.stringify(l.old_value || {}),
                    ]),
                    `Payroll_Audit_Log_${mShort}_${year}.csv`
                  )
                }
                disabled={filteredAudit.length === 0}
                className="px-3.5 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer disabled:opacity-50"
              >
                <i className="fas fa-download text-primary mr-1.5" />
                Export Audit (.csv)
              </button>
            </div>

            <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
              {loadingAudit ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  <i className="fas fa-spinner fa-spin mr-2 text-primary" />
                  Loading payroll audit logs...
                </div>
              ) : filteredAudit.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-500">
                  No payroll audit events match the selected filters.
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 text-xs">
                  {filteredAudit.map((log) => (
                    <div
                      key={log.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2 hover:bg-neutral-50/70"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-primary-50 text-primary font-mono text-[10px] font-bold">
                            {log.action}
                          </span>
                          <span className="text-neutral-700 font-semibold">{log.entity}</span>
                          <span className="font-mono text-[10px] text-neutral-400">
                            {log.entity_id.slice(0, 8)}
                          </span>
                        </div>
                        {log.new_value && (
                          <div className="text-[11px] text-neutral-500 font-mono break-all">
                            {JSON.stringify(log.new_value)}
                          </div>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-neutral-400 shrink-0">
                        {new Date(log.at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </PayrollAccessGate>
  );
}
