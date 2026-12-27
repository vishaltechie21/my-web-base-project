import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHmsDoctorPayoutRow, AccLedger } from '@accounts/types';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { FieldError } from '@shared/components/ui/FieldError';
import { payoutSchema } from '@accounts/hospital/schemas';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const HospitalDoctorPayoutsPage: React.FC = () => {
  const [rows, setRows] = useState<AccHmsDoctorPayoutRow[]>([]);
  const [banks, setBanks] = useState<AccLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<AccHmsDoctorPayoutRow | null>(null);
  const [bankId, setBankId] = useState('');
  const [gross, setGross] = useState('');
  const [applyTds, setApplyTds] = useState(true);
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [d, b] = await Promise.all([
        accountsApi.hmsDoctorPayouts(),
        accountsApi.listLedgers({ type: 'bank', is_active: true, limit: 50 }),
      ]);
      setRows(d);
      setBanks(b.data);
      if (b.data[0]?.id && !bankId) setBankId(b.data[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load doctor payouts');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [bankId]);

  useEffect(() => {
    void load();
  }, [load]);

  const validation = useFormValidation(payoutSchema, {
    'payout-bank': bankId,
    'payout-gross': gross,
  });

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validate()) return;
    if (!active || !bankId) return;
    setSaving(true);
    try {
      const v = await accountsApi.payHmsDoctorFee(active.id, {
        bank_ledger_id: bankId,
        gross_fee: Number(gross),
        apply_tds_194j: applyTds,
        tds_rate: 10,
        reference_no: refNo,
      });
      toast.success(`Doctor payout posted: ${v.voucher_no}`);
      setActive(null);
      setGross('');
      setRefNo('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post doctor payout');
    } finally {
      setSaving(false);
    }
  };

  const columns: AccountsTableColumn<AccHmsDoctorPayoutRow>[] = [
    {
      key: 'doctor_name',
      header: 'Consultant Doctor',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">Dr. {r.doctor_name}</div>
          <div className="text-[11px] text-neutral-400">{r.department_name || '-'} {r.specialization ? `· ${r.specialization}` : ''}</div>
        </div>
      ),
    },
    { key: 'total_billed', header: 'Billed Revenue', align: 'right', render: (r) => <span className="font-mono">{fmt(r.total_billed)}</span> },
    { key: 'total_paid_gross', header: 'Gross Paid', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.total_paid_gross)}</span> },
    {
      key: 'tds_threshold_exceeded',
      header: 'Sec 194J (₹50k)',
      align: 'center',
      render: (r) => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${r.tds_threshold_exceeded ? 'bg-amber-50 text-amber-700' : 'bg-neutral-100 text-neutral-600'}`}>
          {r.tds_threshold_exceeded ? 'TDS Applicable' : 'Below ₹50k'}
        </span>
      ),
    },
    {
      key: 'payout_count',
      header: 'Action',
      align: 'right',
      width: '130px',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActive(r);
            setApplyTds(r.tds_threshold_exceeded || true);
          }}
          className="cursor-pointer rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
        >
          Pay Fee
        </button>
      ),
    },
  ];

  const tdsPreview = applyTds ? Math.round(Number(gross || 0) * 0.1 * 100) / 100 : 0;
  const netPreview = Math.max(0, Math.round((Number(gross || 0) - tdsPreview) * 100) / 100);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Consultant Doctor Payouts (TDS 194J)"
        subtitle="Pay visiting/consultant doctors with automatic 10% TDS u/s 194J (Budget 2025 annual threshold ₹50,000)."
        badge={loading ? 'Loading...' : 'HMS Link'}
        metrics={[
          { label: 'Active Doctors', value: String(rows.length), icon: 'fa-solid fa-user-doctor' },
          { label: 'Above ₹50k Threshold', value: String(rows.filter((r) => r.tds_threshold_exceeded).length), icon: 'fa-solid fa-triangle-exclamation' },
          { label: 'Total Paid (Gross)', value: fmt(rows.reduce((s, r) => s + r.total_paid_gross, 0)), icon: 'fa-solid fa-indian-rupee-sign' },
          { label: 'TDS Rate', value: '10% (194J)', icon: 'fa-solid fa-percent' },
        ]}
      >
        <button type="button" onClick={() => void load()} className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && <AccountsErrorBanner title="Could not load doctor payouts" message={error} onRetry={() => void load()} />}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search doctors or departments..." />

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Form unstyled errors={validation.errors} onSubmit={(e) => void handlePay(e)} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">Pay Dr. {active.doctor_name}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Bank Ledger</label>
              <select id="payout-bank" value={bankId} onChange={(e) => setBankId(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm">
                <option value="">Select bank account</option>
                {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <FieldError id="payout-bank" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Gross Professional Fee (₹)</label>
              <input id="payout-gross" type="number" step="0.01" value={gross} onChange={(e) => setGross(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
              <FieldError id="payout-gross" />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-neutral-700">
              <input type="checkbox" checked={applyTds} onChange={(e) => setApplyTds(e.target.checked)} />
              Deduct 10% TDS u/s 194J (TDS: {fmt(tdsPreview)} · Net Payout: {fmt(netPreview)})
            </label>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">UTR / Cheque Ref</label>
              <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setActive(null)} className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700">Cancel</button>
              <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50">{saving ? 'Posting...' : 'Post Payout'}</button>
            </div>
          </Form>
        </div>
      )}
    </div>
  );
};

export default HospitalDoctorPayoutsPage;
