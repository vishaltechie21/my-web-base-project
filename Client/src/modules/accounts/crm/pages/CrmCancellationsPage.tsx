import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccCrmCancellationRow, AccLedger } from '@accounts/types';

export const CrmCancellationsPage: React.FC = () => {
  const [rows, setRows] = useState<AccCrmCancellationRow[]>([]);
  const [banks, setBanks] = useState<AccLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<AccCrmCancellationRow | null>(null);
  const [bankId, setBankId] = useState('');
  const [advance, setAdvance] = useState('');
  const [forfeiture, setForfeiture] = useState('0');
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, b] = await Promise.all([
        accountsApi.crmCancellations(),
        accountsApi.listLedgers({ type: 'bank', is_active: true, limit: 50 }),
      ]);
      setRows(c);
      setBanks(b.data);
      if (b.data[0]?.id && !bankId) setBankId(b.data[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load unit cancellations');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [bankId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!active || !bankId) return;
    setSaving(true);
    try {
      const v = await accountsApi.postCrmCancellationRefund(active.id, {
        bank_ledger_id: bankId,
        advance_amount: Number(advance),
        forfeiture_amount: Number(forfeiture || 0),
        reference_no: refNo,
      });
      toast.success(`Cancellation refund posted: ${v.voucher_no}`);
      setActive(null);
      setAdvance('');
      setForfeiture('0');
      setRefNo('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post refund');
    } finally {
      setSaving(false);
    }
  };

  const columns: AccountsTableColumn<AccCrmCancellationRow>[] = [
    { key: 'requested_at', header: 'Date', width: '105px', render: (r) => <span>{r.requested_at.slice(0, 10)}</span> },
    {
      key: 'customer_name',
      header: 'Customer / Reason',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.customer_name}</div>
          <div className="max-w-md truncate text-[11px] text-neutral-400">{r.reason}</div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'CRM Status',
      align: 'center',
      width: '120px',
      render: (r) => (
        <span className="inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">{r.status}</span>
      ),
    },
    {
      key: 'refund_voucher',
      header: 'Refund Entry',
      align: 'right',
      width: '170px',
      render: (r) =>
        r.refund_voucher ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
            <i className="fa-solid fa-check text-[9px]" /> {r.refund_voucher.voucher_no}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActive(r);
            }}
            className="cursor-pointer rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white"
          >
            Process Refund
          </button>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Unit Cancellations & Refunds"
        subtitle="Reverse customer booking advances (LIA-CRM-ADV) with forfeiture income and bank refund posting."
        badge={loading ? 'Loading...' : 'CRM Link'}
        metrics={[
          { label: 'Release Requests', value: String(rows.length), icon: 'fa-solid fa-ban' },
          { label: 'Refunds Posted', value: String(rows.filter((r) => r.refund_voucher).length), isPositive: true, icon: 'fa-solid fa-circle-check' },
          { label: 'Pending Finance', value: String(rows.filter((r) => !r.refund_voucher).length), icon: 'fa-solid fa-hourglass-half' },
          { label: 'Bank Ledgers', value: String(banks.length), icon: 'fa-solid fa-building-columns' },
        ]}
      >
        <button type="button" onClick={() => void load()} className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && <AccountsErrorBanner title="Could not load cancellations" message={error} onRetry={() => void load()} />}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search customers or reasons..." />

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={(e) => void handleRefund(e)} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">Cancellation Refund — {active.customer_name}</h3>
            <select required value={bankId} onChange={(e) => setBankId(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm">
              <option value="">Select bank account</option>
              {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.01" required placeholder="Advance received (₹)" value={advance} onChange={(e) => setAdvance(e.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
              <input type="number" step="0.01" placeholder="Forfeited (₹)" value={forfeiture} onChange={(e) => setForfeiture(e.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <input type="text" placeholder="Bank UTR / Ref" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setActive(null)} className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700">Cancel</button>
              <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Posting...' : 'Post Refund'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CrmCancellationsPage;
