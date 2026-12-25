import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccCrmQuotationRow } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const CrmDemandsPage: React.FC = () => {
  const [rows, setRows] = useState<AccCrmQuotationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [demandRow, setDemandRow] = useState<AccCrmQuotationRow | null>(null);
  const [receiptRow, setReceiptRow] = useState<AccCrmQuotationRow | null>(null);
  const [gstRate, setGstRate] = useState('5');
  const [baseAmount, setBaseAmount] = useState('');
  const [isAdvance, setIsAdvance] = useState(true);
  const [apply194ia, setApply194ia] = useState(false);
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await accountsApi.crmQuotations());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load CRM quotations');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePostDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demandRow) return;
    setSaving(true);
    try {
      const v = await accountsApi.postCrmDemand({
        quotation_id: demandRow.id,
        customer_name: demandRow.customer_name,
        project_name: demandRow.project_name,
        base_amount: Number(baseAmount),
        gst_rate: Number(gstRate),
        reference_no: demandRow.quotation_number,
      });
      toast.success(`Demand posted: ${v.voucher_no}`);
      setDemandRow(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post demand note');
    } finally {
      setSaving(false);
    }
  };

  const handlePostReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptRow) return;
    setSaving(true);
    try {
      const v = await accountsApi.postCrmReraReceipt({
        customer_name: receiptRow.customer_name,
        gross_amount: Number(baseAmount),
        is_advance: isAdvance,
        apply_tds_194ia: apply194ia,
        reference_no: refNo,
      });
      toast.success(`RERA 70/30 receipt posted: ${v.voucher_no}`);
      setReceiptRow(null);
      setRefNo('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post receipt');
    } finally {
      setSaving(false);
    }
  };

  const columns: AccountsTableColumn<AccCrmQuotationRow>[] = [
    { key: 'quotation_date', header: 'Date', width: '105px' },
    { key: 'quotation_number', header: 'Quotation', width: '125px', render: (r) => <span className="font-mono font-bold text-primary">{r.quotation_number}</span> },
    {
      key: 'customer_name',
      header: 'Customer / Project',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.customer_name}</div>
          <div className="text-[11px] text-neutral-400">{r.project_name} {r.customer_phone ? `· ${r.customer_phone}` : ''}</div>
        </div>
      ),
    },
    { key: 'total_amount', header: 'Value (₹)', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.total_amount)}</span> },
    {
      key: 'tds_194ia_applicable',
      header: '194-IA',
      align: 'center',
      width: '100px',
      render: (r) => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.tds_194ia_applicable ? 'bg-amber-50 text-amber-700' : 'bg-neutral-100 text-neutral-500'}`}>
          {r.tds_194ia_applicable ? '1% TDS' : 'N/A'}
        </span>
      ),
    },
    {
      key: 'posted_demand',
      header: 'Actions',
      align: 'right',
      width: '220px',
      render: (r) => (
        <div className="flex justify-end gap-1.5">
          {r.posted_demand ? (
            <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
              {r.posted_demand.voucher_no}
            </span>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDemandRow(r);
                setBaseAmount(String(r.total_amount));
                setGstRate('5');
              }}
              className="cursor-pointer rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-white"
            >
              Demand Note
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setReceiptRow(r);
              setBaseAmount('');
              setApply194ia(r.tds_194ia_applicable);
              setIsAdvance(true);
            }}
            className="cursor-pointer rounded-md border border-neutral-200 bg-white px-2 py-1 text-[10px] font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            70/30 Receipt
          </button>
        </div>
      ),
    },
  ];

  const amt = Number(baseAmount || 0);
  const tdsPreview = apply194ia ? Math.round(amt * 0.01 * 100) / 100 : 0;
  const rera70 = Math.round((amt - tdsPreview) * 0.7 * 100) / 100;
  const ops30 = Math.round((amt - tdsPreview - rera70) * 100) / 100;

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="CRM Milestone Demands & Bookings"
        subtitle="Raise GST demand letters (1% affordable / 5% residential / 12% commercial / 0% OC) and collect with RERA 70/30 split."
        badge={loading ? 'Loading...' : 'CRM Link'}
        metrics={[
          { label: 'Quotations', value: String(rows.length), icon: 'fa-solid fa-file-signature' },
          { label: 'Demands Posted', value: String(rows.filter((r) => r.posted_demand).length), isPositive: true, icon: 'fa-solid fa-circle-check' },
          { label: '≥ ₹50L (194-IA)', value: String(rows.filter((r) => r.tds_194ia_applicable).length), icon: 'fa-solid fa-percent' },
          { label: 'Pipeline Value', value: fmt(rows.reduce((s, r) => s + r.total_amount, 0)), icon: 'fa-solid fa-building' },
        ]}
      >
        <button type="button" onClick={() => void load()} className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && <AccountsErrorBanner title="Could not load CRM quotations" message={error} onRetry={() => void load()} />}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search quotation, customer, or project..." />

      {demandRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={(e) => void handlePostDemand(e)} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">Raise Demand Note — {demandRow.customer_name}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Milestone Base Amount (₹)</label>
              <input type="number" step="0.01" required value={baseAmount} onChange={(e) => setBaseAmount(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">GST Category</label>
              <select value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm">
                <option value="0">0% — Completed (Post-OC / CC)</option>
                <option value="1">1% — Affordable Housing (No ITC)</option>
                <option value="5">5% — Standard Residential (No ITC)</option>
                <option value="12">12% — Commercial (With ITC)</option>
                <option value="18">18% — Other Services</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDemandRow(null)} className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700">Cancel</button>
              <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Posting...' : 'Post Sales Invoice'}</button>
            </div>
          </form>
        </div>
      )}

      {receiptRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={(e) => void handlePostReceipt(e)} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">RERA 70/30 Receipt — {receiptRow.customer_name}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Gross Collection Amount (₹)</label>
              <input type="number" step="0.01" required value={baseAmount} onChange={(e) => setBaseAmount(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex flex-col gap-1.5 text-xs text-neutral-700">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={isAdvance} onChange={(e) => setIsAdvance(e.target.checked)} />
                Record as Booking Advance (LIA-CRM-ADV)
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={apply194ia} onChange={(e) => setApply194ia(e.target.checked)} />
                Buyer deducted 1% TDS u/s 194-IA (Form 26QB)
              </label>
            </div>
            <div className="rounded-lg bg-neutral-50 p-3 text-xs text-neutral-700 space-y-1 font-mono">
              <div>RERA Escrow (70%): <strong>{fmt(rera70)}</strong></div>
              <div>Free Operations (30%): <strong>{fmt(ops30)}</strong></div>
              {apply194ia && <div>TDS Receivable (1%): <strong>{fmt(tdsPreview)}</strong></div>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">UTR / Form 26QB Ref</label>
              <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReceiptRow(null)} className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700">Cancel</button>
              <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{saving ? 'Posting...' : 'Post Split Receipt'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CrmDemandsPage;
