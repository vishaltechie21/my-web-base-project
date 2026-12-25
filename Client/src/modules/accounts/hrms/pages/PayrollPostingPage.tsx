import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHrmsPayrollRunRow } from '@accounts/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const PayrollPostingPage: React.FC = () => {
  const [runs, setRuns] = useState<AccHrmsPayrollRunRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);
  const [previewRun, setPreviewRun] = useState<AccHrmsPayrollRunRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRuns(await accountsApi.hrmsPayrollRuns());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payroll runs');
      setRuns([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePost = async (run: AccHrmsPayrollRunRow) => {
    setPostingId(run.id);
    try {
      const res = await accountsApi.postHrmsPayrollRun(run.id);
      toast.success(
        `Posted ${res.accrual_voucher.voucher_no}${
          res.contrib_voucher ? ` + ${res.contrib_voucher.voucher_no}` : ''
        }`
      );
      setPreviewRun(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post payroll run');
    } finally {
      setPostingId(null);
    }
  };

  const postedCount = runs.filter((r) => r.posted_voucher !== null).length;
  const readyCount = runs.filter(
    (r) => !r.posted_voucher && ['approved', 'locked', 'paid'].includes(r.status)
  ).length;
  const totalGross = runs.reduce((s, r) => s + r.total_gross, 0);

  const columns: AccountsTableColumn<AccHrmsPayrollRunRow>[] = [
    {
      key: 'month',
      header: 'Period',
      width: '130px',
      render: (r) => (
        <span className="font-bold text-neutral-900">
          {MONTHS[(r.month - 1) % 12]} {r.year}
        </span>
      ),
    },
    {
      key: 'employee_count',
      header: 'Staff',
      width: '75px',
      align: 'center',
      render: (r) => <span className="font-semibold text-neutral-700">{r.employee_count}</span>,
    },
    {
      key: 'total_gross',
      header: 'Gross (DR)',
      align: 'right',
      render: (r) => <span className="font-mono text-neutral-900">{fmt(r.total_gross)}</span>,
    },
    {
      key: 'total_deductions',
      header: 'Deductions',
      align: 'right',
      render: (r) => <span className="font-mono text-neutral-600">{fmt(r.total_deductions)}</span>,
    },
    {
      key: 'total_contributions',
      header: 'Employer PF/ESI',
      align: 'right',
      render: (r) => <span className="font-mono text-neutral-600">{fmt(r.total_contributions)}</span>,
    },
    {
      key: 'total_net',
      header: 'Net Payable',
      align: 'right',
      render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.total_net)}</span>,
    },
    {
      key: 'status',
      header: 'Payroll Status',
      align: 'center',
      width: '120px',
      render: (r) => (
        <span className="inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
          {r.status}
        </span>
      ),
    },
    {
      key: 'posted_voucher',
      header: 'Accounts Posting',
      align: 'right',
      width: '210px',
      render: (r) =>
        r.posted_voucher ? (
          <div className="text-right">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
              <i className="fa-solid fa-check text-[9px]" />
              {r.posted_voucher.voucher_no}
            </span>
            {r.posted_contrib_voucher && (
              <div className="mt-0.5 font-mono text-[10px] text-neutral-400">
                + {r.posted_contrib_voucher.voucher_no}
              </div>
            )}
          </div>
        ) : ['approved', 'locked', 'paid'].includes(r.status) ? (
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewRun(r);
              }}
              className="cursor-pointer rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              Preview
            </button>
            <button
              type="button"
              disabled={postingId === r.id}
              onClick={(e) => {
                e.stopPropagation();
                void handlePost(r);
              }}
              className="cursor-pointer rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              {postingId === r.id ? 'Posting...' : 'Post JV'}
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-neutral-400">Approve run first</span>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Payroll Run Posting Queue"
        subtitle="Convert approved HRMS payroll runs into balanced double-entry salary & employer contribution journals."
        badge={loading ? 'Loading...' : 'HRMS Link'}
        metrics={[
          { label: 'Total Runs', value: String(runs.length), icon: 'fa-solid fa-calendar-days' },
          { label: 'Ready to Post', value: String(readyCount), icon: 'fa-solid fa-hourglass-half' },
          { label: 'Posted Runs', value: String(postedCount), isPositive: true, icon: 'fa-solid fa-circle-check' },
          { label: 'Cumulative Gross', value: fmt(totalGross), icon: 'fa-solid fa-indian-rupee-sign' },
        ]}
      >
        <button
          type="button"
          onClick={() => void load()}
          className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
        >
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && (
        <AccountsErrorBanner title="Could not load HRMS payroll runs" message={error} onRetry={() => void load()} />
      )}

      <AccountsTableView
        data={runs}
        columns={columns}
        keyExtractor={(r) => r.id}
        searchPlaceholder="Search payroll runs..."
      />

      {previewRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Journal Preview — {MONTHS[(previewRun.month - 1) % 12]} {previewRun.year}
                </h3>
                <p className="text-xs text-neutral-500">Idempotent accrual & statutory breakdown</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRun(null)}
                className="cursor-pointer rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              {[
                { side: 'DR', label: 'Salaries & Wages Expense (EXP-SAL-01)', val: previewRun.breakdown.gross },
                { side: 'CR', label: 'Employee PF Payable (LIA-PF-PAY)', val: previewRun.breakdown.emp_pf },
                { side: 'CR', label: 'Employee ESI Payable (LIA-ESI-PAY)', val: previewRun.breakdown.emp_esi },
                { side: 'CR', label: 'Professional Tax Payable (LIA-PT-PAY)', val: previewRun.breakdown.pt },
                { side: 'CR', label: 'TDS Payable u/s 192 (LIA-TDS-192)', val: previewRun.breakdown.tds_192 },
                { side: 'CR', label: 'Loan / Advance Recovery (AST-EMP-ADV)', val: previewRun.breakdown.loan_recovery },
                { side: 'CR', label: 'Net Salaries Payable (LIA-SAL-PAY)', val: previewRun.breakdown.net_payable },
              ]
                .filter((row) => row.val > 0)
                .map((row) => (
                  <div key={row.label} className="flex items-center justify-between rounded-lg bg-neutral-50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          row.side === 'DR' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {row.side}
                      </span>
                      <span className="font-medium text-neutral-800">{row.label}</span>
                    </div>
                    <span className="font-mono font-bold text-neutral-900">{fmt(row.val)}</span>
                  </div>
                ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewRun(null)}
                className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700"
              >
                Close
              </button>
              <button
                type="button"
                disabled={postingId === previewRun.id}
                onClick={() => void handlePost(previewRun)}
                className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {postingId === previewRun.id ? 'Posting...' : 'Confirm & Post to Ledger'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PayrollPostingPage;
