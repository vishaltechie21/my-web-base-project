import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccCrmVoucherRow } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const CrmBrokeragePage: React.FC = () => {
  const [rows, setRows] = useState<AccCrmVoucherRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [partner, setPartner] = useState('');
  const [base, setBase] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [applyTds, setApplyTds] = useState(true);
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await accountsApi.crmBrokerage());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load brokerage bills');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const v = await accountsApi.postCrmBrokerage({
        partner_name: partner,
        base_amount: Number(base),
        gst_rate: Number(gstRate),
        apply_tds_194h: applyTds,
        reference_no: refNo,
      });
      toast.success(`Brokerage bill posted: ${v.voucher_no}`);
      setPartner('');
      setBase('');
      setRefNo('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post brokerage bill');
    } finally {
      setSaving(false);
    }
  };

  const b = Number(base || 0);
  const gst = Math.round(((b * Number(gstRate)) / 100) * 100) / 100;
  const tds = applyTds ? Math.round(b * 0.02 * 100) / 100 : 0;
  const net = Math.round((b + gst - tds) * 100) / 100;

  const columns: AccountsTableColumn<AccCrmVoucherRow>[] = [
    { key: 'voucher_date', header: 'Date', width: '110px' },
    { key: 'voucher_no', header: 'Voucher', width: '155px', render: (r) => <span className="font-mono font-bold text-primary">{r.voucher_no}</span> },
    { key: 'narration', header: 'Partner & Tax Split', render: (r) => <span className="text-neutral-800">{r.narration || '-'}</span> },
    { key: 'reference_no', header: 'Bill Ref', width: '130px', render: (r) => <span className="font-mono text-xs text-neutral-500">{r.reference_no || '-'}</span> },
    { key: 'total_amount', header: 'Gross (₹)', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.total_amount)}</span> },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <AccountsPageHeader
        title="Channel Partner Brokerage (TDS 194H)"
        subtitle="Post commission bills with 18% GST and automatic 2% TDS u/s 194H (Budget 2025 threshold ₹20,000/FY)."
        badge={loading ? 'Loading...' : 'CRM Link'}
        metrics={[
          { label: 'Bills Posted', value: String(rows.length), icon: 'fa-solid fa-handshake' },
          { label: 'Total Gross', value: fmt(rows.reduce((s, r) => s + Number(r.total_amount || 0), 0)), icon: 'fa-solid fa-indian-rupee-sign' },
          { label: 'Sec 194H Rate', value: '2%', icon: 'fa-solid fa-percent' },
          { label: 'FY Threshold', value: '₹20,000', icon: 'fa-solid fa-scale-balanced' },
        ]}
      />

      {error && <AccountsErrorBanner title="Could not load brokerage bills" message={error} onRetry={() => void load()} />}

      <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 gap-3 rounded-2xl border border-neutral-200/80 bg-white p-5 md:grid-cols-6">
        <input type="text" required placeholder="Channel partner / broker" value={partner} onChange={(e) => setPartner(e.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs md:col-span-2" />
        <input type="number" step="0.01" required placeholder="Base brokerage (₹)" value={base} onChange={(e) => setBase(e.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
        <select value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">
          <option value="18">GST 18%</option>
          <option value="0">GST 0% (Unreg)</option>
        </select>
        <input type="text" placeholder="Invoice ref" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
        <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
          {saving ? 'Posting...' : 'Post Bill'}
        </button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-600 md:col-span-6">
          <label className="inline-flex items-center gap-2">
            <input type="checkbox" checked={applyTds} onChange={(e) => setApplyTds(e.target.checked)} />
            Deduct 2% TDS u/s 194H
          </label>
          <span className="font-mono">GST: {fmt(gst)} · TDS 194H: {fmt(tds)} · Net Payable: <strong>{fmt(net)}</strong></span>
        </div>
      </form>

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search brokerage bills..." />
    </div>
  );
};

export default CrmBrokeragePage;
