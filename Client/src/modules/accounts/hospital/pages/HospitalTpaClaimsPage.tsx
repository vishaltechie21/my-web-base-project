import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHmsTpaClaimRow, AccLedger } from '@accounts/types';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { FieldError } from '@shared/components/ui/FieldError';
import { tpaSchema } from '@accounts/hospital/schemas';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const HospitalTpaClaimsPage: React.FC = () => {
  const [rows, setRows] = useState<AccHmsTpaClaimRow[]>([]);
  const [banks, setBanks] = useState<AccLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<AccHmsTpaClaimRow | null>(null);
  const [bankId, setBankId] = useState('');
  const [received, setReceived] = useState('');
  const [tds, setTds] = useState('');
  const [disallowance, setDisallowance] = useState('');
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, b] = await Promise.all([
        accountsApi.hmsTpaClaims(),
        accountsApi.listLedgers({ type: 'bank', is_active: true, limit: 50 }),
      ]);
      setRows(c);
      setBanks(b.data);
      if (b.data[0]?.id && !bankId) setBankId(b.data[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load TPA claims');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [bankId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openSettle = (row: AccHmsTpaClaimRow) => {
    const base = row.amount_due > 0 ? row.amount_due : row.grand_total;
    const estTds = Math.round(base * 0.1 * 100) / 100;
    setActive(row);
    setReceived(String(Math.round((base - estTds) * 100) / 100));
    setTds(String(estTds));
    setDisallowance('0');
    setRefNo('');
  };

  const validation = useFormValidation(tpaSchema(active ? (active.amount_due > 0 ? active.amount_due : active.grand_total) : 0), {
    'tpa-bank': bankId,
    'tpa-received': received,
    'tpa-tds': tds,
    'tpa-disallowance': disallowance,
  });

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.validate()) return;
    if (!active || !bankId) return;
    setSaving(true);
    try {
      const v = await accountsApi.settleHmsTpaClaim(active.id, {
        bank_ledger_id: bankId,
        received_amount: Number(received || 0),
        tds_amount: Number(tds || 0),
        disallowance_amount: Number(disallowance || 0),
        reference_no: refNo,
      });
      toast.success(`TPA claim settled: ${v.voucher_no}`);
      setActive(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to settle TPA claim');
    } finally {
      setSaving(false);
    }
  };

  const totalDue = rows.reduce((s, r) => s + r.amount_due, 0);

  const columns: AccountsTableColumn<AccHmsTpaClaimRow>[] = [
    { key: 'invoice_no', header: 'Invoice', width: '130px', render: (r) => <span className="font-mono font-bold text-primary">{r.invoice_no}</span> },
    {
      key: 'patient_name',
      header: 'Patient / Insurer',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.patient_name || 'Patient'}</div>
          <div className="text-[11px] text-neutral-400">
            {r.insurance_provider || 'Pending / Direct Due'} {r.insurance_policy_number ? `· ${r.insurance_policy_number}` : ''}
          </div>
        </div>
      ),
    },
    { key: 'grand_total', header: 'Billed', align: 'right', render: (r) => <span className="font-mono">{fmt(r.grand_total)}</span> },
    { key: 'amount_due', header: 'Due / Claim', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.amount_due)}</span> },
    {
      key: 'settled_voucher',
      header: 'Settlement',
      align: 'right',
      width: '160px',
      render: (r) =>
        r.settled_voucher ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
            <i className="fa-solid fa-check text-[9px]" /> {r.settled_voucher.voucher_no}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openSettle(r);
            }}
            className="cursor-pointer rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
          >
            Settle Claim
          </button>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="TPA & Insurance Claim Receivables"
        subtitle="Settle cashless claims cleanly into Bank Receipt + TDS Receivable (10%) + Disallowance Write-off."
        badge={loading ? 'Loading...' : 'HMS Link'}
        metrics={[
          { label: 'Claims Listed', value: String(rows.length), icon: 'fa-solid fa-shield-heart' },
          { label: 'Outstanding Claims', value: fmt(totalDue), icon: 'fa-solid fa-clock' },
          { label: 'Settled Vouchers', value: String(rows.filter((r) => r.settled_voucher).length), isPositive: true, icon: 'fa-solid fa-circle-check' },
          { label: 'Default TDS', value: '10% (194J)', icon: 'fa-solid fa-percent' },
        ]}
      >
        <button type="button" onClick={() => void load()} className="cursor-pointer rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50">
          <i className="fa-solid fa-rotate mr-1.5" /> Refresh
        </button>
      </AccountsPageHeader>

      {error && <AccountsErrorBanner title="Could not load TPA claims" message={error} onRetry={() => void load()} />}

      <AccountsTableView data={rows} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search patient, invoice, or insurer..." />

      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Form unstyled errors={validation.errors} onSubmit={(e) => void handleSettle(e)} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">Settle TPA Claim — {active.invoice_no}</h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Bank Ledger</label>
              <select id="tpa-bank" value={bankId} onChange={(e) => setBankId(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm">
                <option value="">Select bank account</option>
                {banks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <FieldError id="tpa-bank" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-neutral-600">Bank Recd (₹)</label>
                <input id="tpa-received" type="number" step="0.01" value={received} onChange={(e) => setReceived(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-xs" />
                <FieldError id="tpa-received" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-neutral-600">TDS (₹)</label>
                <input id="tpa-tds" type="number" step="0.01" value={tds} onChange={(e) => setTds(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-xs" />
                <FieldError id="tpa-tds" />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-neutral-600">Disallow (₹)</label>
                <input id="tpa-disallowance" type="number" step="0.01" value={disallowance} onChange={(e) => setDisallowance(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-xs" />
                <FieldError id="tpa-disallowance" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">UTR / Settlement Ref</label>
              <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setActive(null)} className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700">Cancel</button>
              <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50">{saving ? 'Posting...' : 'Post Settlement'}</button>
            </div>
          </Form>
        </div>
      )}
    </div>
  );
};

export default HospitalTpaClaimsPage;
