import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHmsPharmacyMovementRow } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const HospitalPharmacyPayablesPage: React.FC = () => {
  const [rows, setRows] = useState<AccHmsPharmacyMovementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await accountsApi.hmsPharmacyMovements());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pharmacy movements');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePost = async (row: AccHmsPharmacyMovementRow) => {
    setPostingId(row.id);
    try {
      const v = await accountsApi.postHmsPharmacyMovement(row.id);
      toast.success(`Posted ${row.movement_type} → ${v.voucher_no}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post movement');
    } finally {
      setPostingId(null);
    }
  };

  const columns: AccountsTableColumn<AccHmsPharmacyMovementRow>[] = [
    { key: 'created_at', header: 'Date', width: '105px', render: (r) => <span>{r.created_at.slice(0, 10)}</span> },
    {
      key: 'item_name',
      header: 'Medicine / Batch',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.item_name}</div>
          <div className="text-[11px] text-neutral-400">
            {r.batch_number ? `Batch ${r.batch_number}` : ''} {r.supplier ? `· ${r.supplier}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'movement_type',
      header: 'Type',
      align: 'center',
      width: '130px',
      render: (r) => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.movement_type === 'purchase' ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'}`}>
          {r.movement_type.replace(/_/g, ' ')}
        </span>
      ),
    },
    { key: 'quantity', header: 'Qty', align: 'right', render: (r) => <span className="font-mono">{r.quantity}</span> },
    { key: 'total_value', header: 'Value (₹)', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.total_value)}</span> },
    {
      key: 'posted_voucher',
      header: 'Accounts Posting',
      align: 'right',
      width: '170px',
      render: (r) =>
        r.posted_voucher ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
            <i className="fa-solid fa-check text-[9px]" /> {r.posted_voucher.voucher_no}
          </span>
        ) : (
          <button
            type="button"
            disabled={postingId === r.id || r.total_value <= 0}
            onClick={(e) => {
              e.stopPropagation();
              void handlePost(r);
            }}
            className="cursor-pointer rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {postingId === r.id ? 'Posting...' : r.movement_type === 'purchase' ? 'Post PI' : 'Write Off'}
          </button>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Pharmacy Payables & Expiry Write-Offs"
        subtitle="Post supplier purchase invoices (DR Inventory / CR Creditors) and expired stock write-offs directly from HMS stock movements."
        badge={loading ? 'Loading...' : 'HMS Link'}
        metrics={[
          { label: 'Movements', value: String(rows.length), icon: 'fa-solid fa-pills' },
          { label: 'Purchases', value: fmt(rows.filter((r) => r.movement_type === 'purchase').reduce((s, r) => s + r.total_value, 0)), icon: 'fa-solid fa-cart-shopping' },
          { label: 'Expiry Write-Offs', value: fmt(rows.filter((r) => r.movement_type === 'expiry_writeoff').reduce((s, r) => s + r.total_value, 0)), icon: 'fa-solid fa-triangle-exclamation' },
          { label: 'Posted', value: String(rows.filter((r) => r.posted_voucher).length), isPositive: true, icon: 'fa-solid fa-circle-check' },
        ]}
      >
        <button type="button" onClick={() => void load()} className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && <AccountsErrorBanner title="Could not load pharmacy movements" message={error} onRetry={() => void load()} />}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search medicine, batch, or supplier..." />
    </div>
  );
};

export default HospitalPharmacyPayablesPage;
