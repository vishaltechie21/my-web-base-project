import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHmsInvoiceRow } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const HospitalRevenuePostingPage: React.FC = () => {
  const [rows, setRows] = useState<AccHmsInvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [postingId, setPostingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await accountsApi.hmsInvoices());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load HMS invoices');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handlePost = async (inv: AccHmsInvoiceRow, isTpa = false) => {
    setPostingId(inv.id);
    try {
      const v = await accountsApi.postHmsInvoice(inv.id, { is_tpa: isTpa });
      toast.success(`Posted ${inv.invoice_no} → ${v.voucher_no}`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post invoice');
    } finally {
      setPostingId(null);
    }
  };

  const exemptTotal = rows.reduce((s, r) => s + r.exempt_amount, 0);
  const taxableTotal = rows.reduce((s, r) => s + r.taxable_amount, 0);
  const postedCount = rows.filter((r) => r.posted_voucher !== null).length;

  const columns: AccountsTableColumn<AccHmsInvoiceRow>[] = [
    { key: 'invoice_date', header: 'Date', width: '105px' },
    {
      key: 'invoice_no',
      header: 'HMS Invoice',
      width: '135px',
      render: (r) => <span className="font-mono font-bold text-primary">{r.invoice_no}</span>,
    },
    {
      key: 'patient_name',
      header: 'Patient / Doctor',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.patient_name || 'Patient'}</div>
          <div className="text-[11px] uppercase text-neutral-400">
            {r.encounter_type} {r.patient_uhid ? `· ${r.patient_uhid}` : ''} {r.doctor_name ? `· Dr. ${r.doctor_name}` : ''}
          </div>
        </div>
      ),
    },
    { key: 'exempt_amount', header: 'Exempt (₹)', align: 'right', render: (r) => <span className="font-mono text-emerald-700">{fmt(r.exempt_amount)}</span> },
    { key: 'taxable_amount', header: 'Taxable (₹)', align: 'right', render: (r) => <span className="font-mono text-amber-700">{fmt(r.taxable_amount)}</span> },
    { key: 'tax_amount', header: 'GST (₹)', align: 'right', render: (r) => <span className="font-mono text-neutral-600">{fmt(r.tax_amount)}</span> },
    { key: 'grand_total', header: 'Total (₹)', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.grand_total)}</span> },
    {
      key: 'posted_voucher',
      header: 'Posting',
      align: 'right',
      width: '190px',
      render: (r) =>
        r.posted_voucher ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
            <i className="fa-solid fa-check text-[9px]" /> {r.posted_voucher.voucher_no}
          </span>
        ) : (
          <div className="flex justify-end gap-1">
            <button
              type="button"
              disabled={postingId === r.id}
              onClick={(e) => {
                e.stopPropagation();
                void handlePost(r, false);
              }}
              className="cursor-pointer rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              Post Bill
            </button>
            <button
              type="button"
              disabled={postingId === r.id}
              onClick={(e) => {
                e.stopPropagation();
                void handlePost(r, true);
              }}
              className="cursor-pointer rounded-md border border-neutral-200 bg-white px-2 py-1 text-[10px] font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
            >
              As TPA
            </button>
          </div>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Hospital Daily Revenue Sync"
        subtitle="Splits OPD/IPD/Lab bills into GST-exempt healthcare (Notif. 12/2017 Sl. 74), room rent > ₹5k (5% GST), and taxable OP pharmacy."
        badge={loading ? 'Loading...' : 'HMS Link'}
        metrics={[
          { label: 'Invoices Loaded', value: String(rows.length), icon: 'fa-solid fa-file-invoice' },
          { label: 'Posted to GL', value: String(postedCount), isPositive: true, icon: 'fa-solid fa-circle-check' },
          { label: 'Exempt Revenue', value: fmt(exemptTotal), icon: 'fa-solid fa-heart-pulse' },
          { label: 'Taxable Base', value: fmt(taxableTotal), icon: 'fa-solid fa-percent' },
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
        <AccountsErrorBanner title="Could not load HMS invoices" message={error} onRetry={() => void load()} />
      )}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search HMS invoices or patients..." />
    </div>
  );
};

export default HospitalRevenuePostingPage;
