import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccHrmsLoanRow, AccLedger } from '@accounts/types';

const fmt = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

export const EmployeeAdvancesPage: React.FC = () => {
  const [loans, setLoans] = useState<AccHrmsLoanRow[]>([]);
  const [ledgerBalance, setLedgerBalance] = useState(0);
  const [ledgerType, setLedgerType] = useState('DR');
  const [banks, setBanks] = useState<AccLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLoan, setSelectedLoan] = useState<AccHrmsLoanRow | null>(null);
  const [bankId, setBankId] = useState('');
  const [refNo, setRefNo] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loanRes, bankRes] = await Promise.all([
        accountsApi.hrmsLoans(),
        accountsApi.listLedgers({ type: 'bank', is_active: true, limit: 50 }),
      ]);
      setLoans(loanRes.loans);
      setLedgerBalance(loanRes.advance_ledger_balance);
      setLedgerType(loanRes.advance_ledger_type);
      setBanks(bankRes.data);
      if (bankRes.data[0]?.id && !bankId) setBankId(bankRes.data[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load employee loans');
      setLoans([]);
    } finally {
      setLoading(false);
    }
  }, [bankId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDisburse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoan || !bankId) return;
    setSaving(true);
    try {
      const v = await accountsApi.disburseHrmsLoan(selectedLoan.id, {
        bank_ledger_id: bankId,
        reference_no: refNo,
      });
      toast.success(`Loan disbursed via ${v.voucher_no}`);
      setSelectedLoan(null);
      setRefNo('');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to disburse loan');
    } finally {
      setSaving(false);
    }
  };

  const columns: AccountsTableColumn<AccHrmsLoanRow>[] = [
    {
      key: 'employee',
      header: 'Employee',
      render: (r) => (
        <div>
          <div className="font-semibold text-neutral-900">{r.employee?.name || 'Employee'}</div>
          <div className="text-[11px] text-neutral-400">{r.employee?.department || r.employee?.email || '-'}</div>
        </div>
      ),
    },
    { key: 'principal', header: 'Principal', align: 'right', render: (r) => <span className="font-mono">{fmt(r.principal)}</span> },
    { key: 'emi', header: 'Monthly EMI', align: 'right', render: (r) => <span className="font-mono">{fmt(r.emi)}</span> },
    { key: 'outstanding', header: 'Outstanding', align: 'right', render: (r) => <span className="font-mono font-bold text-neutral-900">{fmt(r.outstanding)}</span> },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      width: '100px',
      render: (r) => (
        <span className="inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
          {r.status}
        </span>
      ),
    },
    {
      key: 'disbursed_voucher',
      header: 'Disbursement PV',
      align: 'right',
      width: '170px',
      render: (r) =>
        r.disbursed_voucher ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
            <i className="fa-solid fa-check text-[9px]" /> {r.disbursed_voucher.voucher_no}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedLoan(r);
            }}
            className="cursor-pointer rounded-md bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:opacity-90"
          >
            Disburse via Bank
          </button>
        ),
    },
  ];

  const totalOutstanding = loans.reduce((s, l) => s + l.outstanding, 0);

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title="Staff Loans & Advances"
        subtitle="Disburse employee loans into AST-EMP-ADV and reconcile automatic EMI recoveries from payroll."
        badge={loading ? 'Loading...' : 'HRMS Link'}
        metrics={[
          { label: 'Active Loans', value: String(loans.filter((l) => l.status === 'active').length), icon: 'fa-solid fa-hand-holding-dollar' },
          { label: 'HRMS Outstanding', value: fmt(totalOutstanding), icon: 'fa-solid fa-indian-rupee-sign' },
          { label: 'GL Balance (AST-EMP-ADV)', value: `${fmt(ledgerBalance)} ${ledgerType}`, icon: 'fa-solid fa-book' },
          { label: 'Posted Disbursements', value: String(loans.filter((l) => l.disbursed_voucher).length), isPositive: true, icon: 'fa-solid fa-circle-check' },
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
        <AccountsErrorBanner title="Could not load employee advances" message={error} onRetry={() => void load()} />
      )}

      <AccountsTableView data={loans} columns={columns} keyExtractor={(r) => r.id} searchPlaceholder="Search employees or loans..." />

      {selectedLoan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={(e) => void handleDisburse(e)} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-neutral-900">
              Disburse Advance — {selectedLoan.employee?.name || 'Employee'} ({fmt(selectedLoan.principal)})
            </h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">Bank Ledger</label>
              <select required value={bankId} onChange={(e) => setBankId(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm">
                <option value="">Select bank account</option>
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-neutral-600">UTR / Cheque Reference</label>
              <input type="text" value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="NEFT/IMPS ref" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelectedLoan(null)} className="cursor-pointer rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50">
                {saving ? 'Posting...' : 'Post Payment Voucher'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default EmployeeAdvancesPage;
