import React, { useCallback, useEffect, useState } from 'react';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccCrmReraEscrowSummary, AccCrmVoucherRow } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const CrmReraEscrowPage: React.FC = () => {
  const [data, setData] = useState<AccCrmReraEscrowSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await accountsApi.crmReraEscrow());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load RERA escrow monitor');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const b = data?.balances ?? {};
  const bal = (code: string) => b[code]?.balance ?? 0;

  const columns: AccountsTableColumn<AccCrmVoucherRow>[] = [
    { key: 'voucher_date', header: 'Date', width: '110px' },
    { key: 'voucher_no', header: 'Receipt No', width: '155px', render: (r) => <span className="font-mono font-bold text-primary">{r.voucher_no}</span> },
    { key: 'narration', header: 'Details', render: (r) => <span className="text-neutral-800">{r.narration || '-'}</span> },
    { key: 'reference_no', header: 'UTR / 26QB', width: '140px', render: (r) => <span className="font-mono text-xs text-neutral-500">{r.reference_no || '-'}</span> },
    { key: 'total_amount', header: 'Gross (₹)', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.total_amount)}</span> },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <AccountsPageHeader
        title="RERA 70/30 Escrow & TDS 194-IA Monitor"
        subtitle="Track mandatory 70% Escrow vs 30% Free Operations balances, booking advances, and buyer Form 26QB TDS credits."
        badge={loading ? 'Loading...' : 'RERA Sec 4(2)(l)(D)'}
        metrics={[
          { label: 'RERA Escrow (70%)', value: fmt(bal('AST-RERA-70')), isPositive: true, icon: 'fa-solid fa-vault' },
          { label: 'Free Ops Bank (30%)', value: fmt(bal('AST-BANK-30')), icon: 'fa-solid fa-building-columns' },
          { label: 'TDS 194-IA (26AS)', value: fmt(bal('AST-TDS-194IA')), icon: 'fa-solid fa-receipt' },
          { label: 'Booking Advances', value: fmt(bal('LIA-CRM-ADV')), icon: 'fa-solid fa-hand-holding-dollar' },
        ]}
      >
        <button type="button" onClick={() => void load()} className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && <AccountsErrorBanner title="Could not load RERA escrow summary" message={error} onRetry={() => void load()} />}

      <AccountsTableView
        data={data?.recent_receipts ?? []}
        columns={columns}
        keyExtractor={(r) => r.id}
        searchPlaceholder="Search split receipts or UTR..."
      />
    </div>
  );
};

export default CrmReraEscrowPage;
