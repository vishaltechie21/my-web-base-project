import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHmsCashCounterSummary, AccLedger } from '@accounts/types';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { FieldError } from '@shared/components/ui/FieldError';
import { cashDepositSchema } from '@accounts/hospital/schemas';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const HospitalCashCounterPage: React.FC = () => {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<AccHmsCashCounterSummary | null>(null);
  const [banks, setBanks] = useState<AccLedger[]>([]);
  const [bankId, setBankId] = useState('');
  const [depositAmt, setDepositAmt] = useState('');
  const [refNo, setRefNo] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [s, b] = await Promise.all([
        accountsApi.hmsCashCounter(date),
        accountsApi.listLedgers({ type: 'bank', is_active: true, limit: 50 }),
      ]);
      setSummary(s);
      setDepositAmt(s.cash_net > 0 ? String(s.cash_net) : '');
      setBanks(b.data);
      if (b.data[0]?.id && !bankId) setBankId(b.data[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cash counter summary');
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [date, bankId]);

  useEffect(() => {
    void load();
  }, [load]);

  const validation = useFormValidation(cashDepositSchema, {
    'deposit-bank': bankId,
    'deposit-amount': depositAmt,
  });

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validate()) return;
    if (!bankId || Number(depositAmt) <= 0) return;
    setSaving(true);
    try {
      const v = await accountsApi.postHmsCashDeposit({
        date,
        bank_ledger_id: bankId,
        amount: Number(depositAmt),
        reference_no: refNo,
      });
      toast.success(`Cash deposit contra posted: ${v.voucher_no}`);
      setRefNo('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post cash deposit');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <AccountsPageHeader
        title="Shift Cash & Counter Close"
        subtitle="Reconcile daily HMS collections by mode (cash/UPI/card) and post bank deposit contra vouchers."
        badge={loading ? 'Loading...' : date}
        metrics={[
          { label: 'Net Collections', value: fmt(summary?.net_total ?? 0), isPositive: true, icon: 'fa-solid fa-cash-register' },
          { label: 'Cash in Counter', value: fmt(summary?.cash_net ?? 0), icon: 'fa-solid fa-coins' },
          { label: 'Receipts Count', value: String(summary?.receipt_count ?? 0), icon: 'fa-solid fa-receipt' },
          { label: 'Deposits Posted', value: String(summary?.deposits.length ?? 0), icon: 'fa-solid fa-building-columns' },
        ]}
      >
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700"
        />
      </AccountsPageHeader>

      {error && (
        <AccountsErrorBanner title="Could not load shift cash summary" message={error} onRetry={() => void load()} />
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 lg:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">Breakdown by Payment Method</h3>
          <div className="mt-4 divide-y divide-neutral-100">
            {(summary?.by_method ?? []).length === 0 ? (
              <p className="py-6 text-center text-sm text-neutral-400">No payments recorded on {date}.</p>
            ) : (
              (summary?.by_method ?? []).map((row) => (
                <div key={row.payment_method} className="flex items-center justify-between py-3 text-sm">
                  <div>
                    <span className="font-bold uppercase text-neutral-900">{row.payment_method}</span>
                    <span className="ml-2 text-xs text-neutral-400">{row.count} receipt(s)</span>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-neutral-900">{fmt(row.net)}</div>
                    {row.refunded > 0 && (
                      <div className="text-[11px] text-rose-600">Refunds: -{fmt(row.refunded)}</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <Form unstyled errors={validation.errors} onSubmit={(e) => void handleDeposit(e)} className="space-y-3 rounded-2xl border border-neutral-200/80 bg-white p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">Post Cash Deposit (Contra)</h3>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600">Deposit to Bank</label>
            <select id="deposit-bank" value={bankId} onChange={(e) => setBankId(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm">
              <option value="">Select bank account</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <FieldError id="deposit-bank" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600">Amount (₹)</label>
            <input id="deposit-amount" type="number" step="0.01" value={depositAmt} onChange={(e) => setDepositAmt(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            <FieldError id="deposit-amount" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-600">Slip / Ref No</label>
            <input type="text" placeholder="Cash deposit slip" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
          </div>
          <button
            type="submit"
            disabled={saving || !depositAmt || Number(depositAmt) <= 0}
            className="w-full cursor-pointer rounded-lg bg-primary py-2.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Posting...' : 'Post Bank Deposit'}
          </button>
        </Form>
      </div>
    </div>
  );
};

export default HospitalCashCounterPage;
