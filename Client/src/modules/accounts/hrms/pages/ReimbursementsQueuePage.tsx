import React, { useCallback, useEffect, useState } from 'react';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHrmsAdjustmentRow } from '@accounts/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const ReimbursementsQueuePage: React.FC = () => {
  const [rows, setRows] = useState<AccHrmsAdjustmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await accountsApi.hrmsAdjustments());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load payroll adjustments');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totalEarnings = rows.filter((r) => r.type === 'earning').reduce((s, r) => s + r.amount, 0);
  const totalDeductions = rows.filter((r) => r.type === 'deduction').reduce((s, r) => s + r.amount, 0);

  const columns: AccountsTableColumn<AccHrmsAdjustmentRow>[] = [
    {
      key: 'month',
      header: 'Period',
      width: '100px',
      render: (r) => <span className="font-semibold text-neutral-800">{MONTHS[(r.month - 1) % 12]} {r.year}</span>,
    },
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.employee?.name || 'Employee'}</div>
          <div className="text-[11px] text-neutral-400">{r.employee?.department || '-'}</div>
        </div>
      ),
    },
    {
      key: 'label',
      header: 'Claim / Adjustment',
      render: (r) => (
        <div>
          <div className="font-medium text-neutral-900">{r.label}</div>
          <div className="max-w-sm truncate text-[11px] text-neutral-400">{r.reason}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      align: 'center',
      width: '110px',
      render: (r) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
            r.type === 'earning' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
          }`}
        >
          {r.type}
        </span>
      ),
    },
    { key: 'amount', header: 'Amount (₹)', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.amount)}</span> },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      width: '100px',
      render: (r) => (
        <span className="inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
          {r.status}
        </span>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Reimbursements & Payroll Adjustments"
        subtitle="Audit earnings, expense claims, bonuses, and ad-hoc deductions feeding into monthly payroll journals."
        badge={loading ? 'Loading...' : 'HRMS Link'}
        metrics={[
          { label: 'Total Entries', value: String(rows.length), icon: 'fa-solid fa-receipt' },
          { label: 'Pending', value: String(rows.filter((r) => r.status === 'pending').length), icon: 'fa-solid fa-hourglass-half' },
          { label: 'Earnings / Claims', value: fmt(totalEarnings), isPositive: true, icon: 'fa-solid fa-plus' },
          { label: 'Deductions', value: fmt(totalDeductions), icon: 'fa-solid fa-minus' },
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
        <AccountsErrorBanner title="Could not load reimbursements & adjustments" message={error} onRetry={() => void load()} />
      )}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search claims, employees, or reasons..." />
    </div>
  );
};

export default ReimbursementsQueuePage;
