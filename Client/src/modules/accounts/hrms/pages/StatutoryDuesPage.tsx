import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHrmsStatutoryDue, AccLedger } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const StatutoryDuesPage: React.FC = () => {
  const [dues, setDues] = useState<AccHrmsStatutoryDue[]>([]);
  const [banks, setBanks] = useState<AccLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeDue, setActiveDue] = useState<AccHrmsStatutoryDue | null>(null);
  const [bankId, setBankId] = useState('');
  const [amount, setAmount] = useState('');
  const [challanRef, setChallanRef] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [duesRes, bankRes] = await Promise.all([
        accountsApi.hrmsStatutoryDues(),
        accountsApi.listLedgers({ type: 'bank', is_active: true, limit: 50 }),
      ]);
      setDues(duesRes);
      setBanks(bankRes.data);
      if (bankRes.data[0]?.id && !bankId) setBankId(bankRes.data[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load statutory dues');
      setDues([]);
    } finally {
      setLoading(false);
    }
  }, [bankId]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalOutstanding = dues.reduce((s, d) => s + d.payable_amount, 0);

  const openRemit = (due: AccHrmsStatutoryDue) => {
    setActiveDue(due);
    setAmount(due.payable_amount > 0 ? String(due.payable_amount) : '');
    setChallanRef('');
  };

  const handleRemit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDue?.ledger_id || !bankId) return;
    setSaving(true);
    try {
      const voucher = await accountsApi.remitHrmsStatutoryDue({
        ledger_id: activeDue.ledger_id,
        bank_ledger_id: bankId,
        amount: Number(amount),
        payment_date: paymentDate,
        challan_ref: challanRef,
        narration: `${activeDue.label} remittance`,
      });
      toast.success(`Remittance posted: ${voucher.voucher_no}`);
      setActiveDue(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record remittance');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
      <AccountsPageHeader
        title="Statutory Dues & Payroll Payouts"
        subtitle="Track live PF, ESI, PT, TDS u/s 192, Net Salaries & F&F liabilities with statutory due dates."
        badge={loading ? 'Loading...' : 'Compliance'}
        metrics={[
          { label: 'Total Outstanding', value: fmt(totalOutstanding), icon: 'fa-solid fa-landmark' },
          { label: 'TDS Due Rule', value: '7th Monthly', icon: 'fa-solid fa-calendar-day' },
          { label: 'PF / ESI Due Rule', value: '15th Monthly', icon: 'fa-solid fa-shield-halved' },
          { label: 'Bank Ledgers', value: String(banks.length), icon: 'fa-solid fa-building-columns' },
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
        <AccountsErrorBanner title="Could not load statutory dues" message={error} onRetry={() => void load()} />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {dues.map((due) => (
          <div
            key={due.code}
            className="flex flex-col justify-between rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-xs"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-[10px] font-bold text-neutral-400">{due.code}</span>
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                  Due: {due.due_date}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-bold text-neutral-900">{due.label}</h3>
              <p className="mt-0.5 text-xs text-neutral-500">{due.due_rule}</p>
              <p className="mt-4 font-mono text-2xl font-bold text-neutral-900">
                {fmt(due.payable_amount)}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-neutral-100 pt-3">
              {!due.is_configured ? (
                <span className="text-[11px] font-medium text-rose-600">Seed Default CoA first</span>
              ) : (
                <span className="text-[11px] text-neutral-400">
                  {due.payable_amount > 0 ? 'Balance payable (CR)' : 'All clear'}
                </span>
              )}
              <button
                type="button"
                disabled={!due.is_configured || due.payable_amount <= 0}
                onClick={() => openRemit(due)}
                className="cursor-pointer rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Record Payment
              </button>
            </div>
          </div>
        ))}
      </div>

      {activeDue && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={(e) => void handleRemit(e)} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">Record Remittance — {activeDue.label}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Bank Ledger</label>
              <select
                required
                value={bankId}
                onChange={(e) => setBankId(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"
              >
                <option value="">Select bank account</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-600">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-neutral-600">Payment Date</label>
                <input
                  type="date"
                  required
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Challan / TRRN / BSR Ref</label>
              <input
                type="text"
                placeholder="e.g., TRRN-2026120001234"
                value={challanRef}
                onChange={(e) => setChallanRef(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveDue(null)}
                className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                {saving ? 'Posting...' : 'Post Payment Voucher'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default StatutoryDuesPage;
