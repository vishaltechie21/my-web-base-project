import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccDashboardSummary, AccSourceModule, AccVoucher } from '@accounts/types';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

const SOURCE_BADGE: Record<AccSourceModule, { label: string; cls: string }> = {
  manual: { label: 'Manual', cls: 'bg-neutral-100 text-neutral-600' },
  crm: { label: 'CRM', cls: 'bg-sky-50 text-sky-700' },
  hrms: { label: 'HRMS', cls: 'bg-violet-50 text-violet-700' },
  hospital: { label: 'Hospital', cls: 'bg-emerald-50 text-emerald-700' },
};

export const AccountsDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<AccDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await accountsApi.dashboard();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load accounts dashboard');
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSeedCoa = async () => {
    setSeeding(true);
    try {
      const result = await accountsApi.seedCoa();
      toast.success(`Chart of Accounts ready (${result.inserted} new / ${result.total} standard ledgers)`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to seed Chart of Accounts');
    } finally {
      setSeeding(false);
    }
  };

  const columns: AccountsTableColumn<AccVoucher>[] = [
    { key: 'voucher_date', header: 'Date', width: '110px' },
    {
      key: 'voucher_no',
      header: 'Voucher No',
      width: '150px',
      render: (item) => <span className="font-mono font-bold text-primary">{item.voucher_no}</span>,
    },
    {
      key: 'voucher_type',
      header: 'Type',
      width: '130px',
      render: (item) => (
        <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-semibold capitalize text-neutral-700">
          {item.voucher_type.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'source_module',
      header: 'Source',
      width: '100px',
      render: (item) => {
        const badge = SOURCE_BADGE[item.source_module] ?? SOURCE_BADGE.manual;
        return (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badge.cls}`}>
            {badge.label}
          </span>
        );
      },
    },
    {
      key: 'party_name',
      header: 'Party / Narration',
      render: (item) => (
        <span className="font-semibold text-neutral-800">
          {item.party_name || item.narration || 'General Entry'}
        </span>
      ),
    },
    {
      key: 'total_amount',
      header: 'Amount (₹)',
      align: 'right',
      width: '140px',
      render: (item) => (
        <span className="font-bold text-neutral-900">
          ₹{Number(item.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      width: '100px',
      render: (item) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
            item.status === 'posted'
              ? 'bg-emerald-50 text-emerald-700'
              : item.status === 'cancelled'
              ? 'bg-rose-50 text-rose-700'
              : 'bg-amber-50 text-amber-700'
          }`}
        >
          {item.status}
        </span>
      ),
    },
  ];

  const bySource = summary?.by_source_module;

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <AccountsPageHeader
        title="Accounts & Financial Overview"
        subtitle="Unified double-entry general ledger linked to CRM, HRMS Payroll, and Hospital (HMS)."
        badge={summary ? `FY ${summary.financial_year}` : 'Live Ledger'}
        metrics={[
          {
            label: 'Bank & Cash Balance',
            value: summary ? formatInr(summary.bank_and_cash_balance) : loading ? '...' : '—',
            icon: 'fa-solid fa-building-columns',
          },
          {
            label: 'Receivables (Debtors)',
            value: summary ? formatInr(summary.receivables_total) : loading ? '...' : '—',
            icon: 'fa-solid fa-hand-holding-dollar',
          },
          {
            label: 'Payables (Creditors)',
            value: summary ? formatInr(summary.payables_total) : loading ? '...' : '—',
            icon: 'fa-solid fa-file-invoice-dollar',
          },
          {
            label: 'Net Operating Profit',
            value: summary ? formatInr(summary.net_profit) : loading ? '...' : '—',
            isPositive: (summary?.net_profit ?? 0) >= 0,
            icon: 'fa-solid fa-chart-line',
          },
        ]}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedCoa()}
            className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50"
          >
            <i className="fa-solid fa-wand-magic-sparkles mr-1.5 text-primary" />
            {seeding ? 'Setting up...' : 'Setup Default CoA'}
          </button>
          <AccountsActionButtons
            primaryLabel="+ New Voucher"
            onPrimaryClick={() => navigate('/accounts/vouchers/payment')}
            onPrint={() => window.print()}
          />
        </div>
      </AccountsPageHeader>

      {error && (
        <AccountsErrorBanner
          title="Could not load accounts overview"
          message={error}
          onRetry={() => void load()}
        />
      )}

      {/* Connected Module Breakdown */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          { key: 'crm' as const, label: 'CRM (Real Estate)', icon: 'fa-solid fa-building', cls: 'bg-sky-50 text-sky-700', path: '/accounts/vouchers/sales-invoice' },
          { key: 'hrms' as const, label: 'HRMS & Payroll', icon: 'fa-solid fa-users-gear', cls: 'bg-violet-50 text-violet-700', path: '/accounts/vouchers/journal' },
          { key: 'hospital' as const, label: 'Hospital (HMS)', icon: 'fa-solid fa-hospital', cls: 'bg-emerald-50 text-emerald-700', path: '/accounts/vouchers/receipt' },
          { key: 'manual' as const, label: 'Manual Entries', icon: 'fa-solid fa-pen-to-square', cls: 'bg-neutral-100 text-neutral-700', path: '/accounts/vouchers/payment' },
        ].map((mod) => {
          const stats = bySource?.[mod.key] ?? { count: 0, total_amount: 0 };
          return (
            <button
              key={mod.key}
              type="button"
              onClick={() => navigate(mod.path)}
              className="flex cursor-pointer items-center justify-between rounded-xl border border-neutral-200/80 bg-white p-3.5 text-left shadow-xs transition hover:border-primary/40 hover:shadow-sm"
            >
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${mod.cls}`}>
                  <i className={`${mod.icon} text-sm`} />
                </span>
                <div>
                  <div className="text-xs font-bold text-neutral-900">{mod.label}</div>
                  <div className="text-[11px] text-neutral-500">
                    {stats.count} posted · {formatInr(stats.total_amount)}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Integration Queue Status Banner */}
      {summary && (summary.pending_integration_events > 0 || summary.failed_integration_events > 0) && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>
            <i className="fa-solid fa-triangle-exclamation mr-2 text-amber-600" />
            Sync Queue: <strong>{summary.pending_integration_events}</strong> pending,{' '}
            <strong>{summary.failed_integration_events}</strong> failed cross-module events.
          </span>
          <button
            type="button"
            onClick={() => navigate('/accounts/automation/capture-inbox')}
            className="cursor-pointer font-bold text-amber-800 underline"
          >
            Review Queue
          </button>
        </div>
      )}

      {/* Recent Vouchers */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-700">
            Recent Accounting Vouchers
          </h2>
          <button
            type="button"
            onClick={() => navigate('/accounts/vouchers/payment')}
            className="cursor-pointer text-xs font-semibold text-primary hover:underline"
          >
            View All Vouchers &rarr;
          </button>
        </div>

        <AccountsTableView
          data={summary?.recent_vouchers ?? []}
          columns={columns}
          keyExtractor={(item) => item.id}
          searchPlaceholder="Search recent transactions..."
          onRowClick={(item) =>
            navigate(`/accounts/vouchers/${item.voucher_type.replace(/_/g, '-')}`)
          }
        />
      </div>
    </div>
  );
};

export default AccountsDashboard;
