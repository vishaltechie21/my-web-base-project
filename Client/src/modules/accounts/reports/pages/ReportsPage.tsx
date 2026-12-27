import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccTrialBalanceRow } from '@accounts/types';
import { PrintableScreen } from '@shared/print';

export const ReportsPage: React.FC = () => {
  const { reportId = 'trial-balance' } = useParams<{ reportId: string }>();
  const reportTitle = reportId
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [rows, setRows] = useState<AccTrialBalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await accountsApi.trialBalance();
      if (reportId === 'profit-loss') {
        setRows(data.filter((r) => r.category === 'income' || r.category === 'expense'));
      } else if (reportId === 'balance-sheet') {
        setRows(
          data.filter(
            (r) => r.category === 'asset' || r.category === 'liability' || r.category === 'equity'
          )
        );
      } else {
        setRows(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load financial report');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalDebit = rows.reduce((s, r) => s + Number(r.debit || 0), 0);
  const totalCredit = rows.reduce((s, r) => s + Number(r.credit || 0), 0);
  const diff = Math.abs(totalDebit - totalCredit);

  const columns: AccountsTableColumn<AccTrialBalanceRow>[] = [
    {
      key: 'ledger_name',
      header: 'Particulars / Ledger',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-semibold text-neutral-900">{item.ledger_name}</div>
          <div className="text-[11px] capitalize text-neutral-400">
            {item.category} · {item.ledger_type.replace(/_/g, ' ')}
            {item.ledger_code ? ` · ${item.ledger_code}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'debit',
      header: 'Debit (₹)',
      align: 'right',
      width: '180px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-medium text-neutral-900">
          {item.debit > 0
            ? `₹${item.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : '-'}
        </span>
      ),
    },
    {
      key: 'credit',
      header: 'Credit (₹)',
      align: 'right',
      width: '180px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-medium text-neutral-900">
          {item.credit > 0
            ? `₹${item.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : '-'}
        </span>
      ),
    },
    {
      key: 'net_balance',
      header: 'Net Closing (₹)',
      align: 'right',
      width: '200px',
      render: (item) => {
        const isDr = item.balance_type === 'DR';
        return (
          <span className={`font-mono font-bold ${isDr ? 'text-blue-700' : 'text-emerald-700'}`}>
            ₹{Math.abs(item.net_balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
            <span className="text-[10px] font-bold uppercase">{item.balance_type}</span>
          </span>
        );
      },
    },
  ];

  return (
    <PrintableScreen document="accounts_report" title={reportTitle} className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title={reportTitle}
        subtitle="Computed directly in PostgreSQL from posted, non-cancelled double-entry vouchers."
        badge={loading ? 'Computing...' : 'Live RPC'}
        metrics={[
          {
            label: 'Total Debits',
            value: `₹${totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 0 })}`,
            icon: 'fa-solid fa-arrow-trend-up',
          },
          {
            label: 'Total Credits',
            value: `₹${totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 0 })}`,
            icon: 'fa-solid fa-arrow-trend-down',
          },
          {
            label: 'Difference',
            value: diff < 0.01 ? '₹0.00 (Balanced)' : `₹${diff.toLocaleString('en-IN')}`,
            isPositive: diff < 0.01,
            icon: 'fa-solid fa-scale-balanced',
          },
          {
            label: 'Active Lines',
            value: String(rows.length),
            icon: 'fa-solid fa-list',
          },
        ]}
      >
        <AccountsActionButtons
          primaryLabel="Refresh"
          primaryIcon="fa-solid fa-rotate"
          onPrimaryClick={() => void load()}
          onPrint={() => window.print()}
        />
      </AccountsPageHeader>

      {error && (
        <AccountsErrorBanner
          title={`Could not compute ${reportTitle.toLowerCase()}`}
          message={error}
          onRetry={() => void load()}
        />
      )}

      <AccountsTableView
        data={rows}
        columns={columns}
        keyExtractor={(item) => item.ledger_id}
        searchPlaceholder={`Search ${reportTitle.toLowerCase()} lines...`}
      />
    </PrintableScreen>
  );
};

export default ReportsPage;
