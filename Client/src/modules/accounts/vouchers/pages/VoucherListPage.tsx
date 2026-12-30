import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsFormModal, { type FormVoucherLine } from '@accounts/dashboard/components/AccountsFormModal';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccLedger, AccSourceModule, AccVoucher, AccVoucherType } from '@accounts/types';
import { PrintableScreen } from '@shared/print';

const VALID_VOUCHER_TYPES = new Set<string>([
  'payment',
  'receipt',
  'contra',
  'journal',
  'cheque_return',
  'reversing_journal',
  'memorandum',
  'sales_invoice',
  'credit_note',
  'sales_debit_note',
  'purchase_invoice',
  'debit_note',
]);

const SOURCE_BADGE: Record<AccSourceModule, { label: string; cls: string }> = {
  manual: { label: 'Manual', cls: 'bg-neutral-100 text-neutral-600' },
  crm: { label: 'CRM', cls: 'bg-sky-50 text-sky-700' },
  hrms: { label: 'HRMS', cls: 'bg-violet-50 text-violet-700' },
  hospital: { label: 'Hospital', cls: 'bg-emerald-50 text-emerald-700' },
  factory: { label: 'Factory', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
};

export const VoucherListPage: React.FC = () => {
  const { type = 'payment' } = useParams<{ type: string }>();
  const normalizedSlug = type.replace(/-/g, '_');
  const activeVoucherType: AccVoucherType = VALID_VOUCHER_TYPES.has(normalizedSlug)
    ? (normalizedSlug as AccVoucherType)
    : 'journal';

  const voucherTitle = type
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [records, setRecords] = useState<AccVoucher[]>([]);
  const [ledgers, setLedgers] = useState<AccLedger[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [voucherRes, ledgerRes] = await Promise.all([
        accountsApi.listVouchers({
          limit: 100,
          type: VALID_VOUCHER_TYPES.has(normalizedSlug) ? normalizedSlug : undefined,
          status: selectedStatus === 'all' ? undefined : selectedStatus,
        }),
        accountsApi.listLedgers({ limit: 100, is_active: true }),
      ]);
      setRecords(voucherRes.data);
      setLedgers(ledgerRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load vouchers');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [normalizedSlug, selectedStatus]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalAmount = records.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
  const postedCount = records.filter((r) => r.status === 'posted').length;

  const columns: AccountsTableColumn<AccVoucher>[] = [
    { key: 'voucher_date', header: 'Date', width: '110px', sortable: true },
    {
      key: 'voucher_no',
      header: 'Voucher No',
      width: '155px',
      sortable: true,
      render: (item) => <span className="font-mono font-bold text-primary">{item.voucher_no}</span>,
    },
    {
      key: 'source_module',
      header: 'Source',
      width: '95px',
      render: (item) => {
        const badge = SOURCE_BADGE[item.source_module] ?? SOURCE_BADGE.manual;
        return (
          <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badge.cls}`}>
            {badge.label}
          </span>
        );
      },
    },
    {
      key: 'party_name',
      header: 'Particulars / Narration',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-semibold text-neutral-900">{item.party_name || 'Journal Entry'}</div>
          {item.narration && (
            <div className="max-w-sm truncate text-[11px] text-neutral-400">{item.narration}</div>
          )}
        </div>
      ),
    },
    {
      key: 'reference_no',
      header: 'Reference / Chq',
      width: '130px',
      render: (item) => (
        <span className="font-mono text-xs text-neutral-500">{item.reference_no || '-'}</span>
      ),
    },
    {
      key: 'total_amount',
      header: 'Amount (₹)',
      align: 'right',
      width: '135px',
      sortable: true,
      render: (item) => (
        <span className="font-bold text-neutral-900">
          ₹{Number(item.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      width: '100px',
      render: (item) => {
        const isPosted = item.status === 'posted';
        const isDraft = item.status === 'draft';
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              isPosted
                ? 'bg-emerald-50 text-emerald-700'
                : isDraft
                ? 'bg-amber-50 text-amber-700'
                : 'bg-rose-50 text-rose-700'
            }`}
          >
            {item.status}
          </span>
        );
      },
    },
  ];

  const handleSaveVoucher = async (payload: {
    voucher_no: string;
    voucher_date: string;
    reference_no: string;
    narration: string;
    lines: FormVoucherLine[];
    total_amount: number;
  }) => {
    setSaving(true);
    try {
      const apiLines = payload.lines
        .filter((l) => l.ledger_id && (l.debit > 0 || l.credit > 0))
        .map((l) => ({
          ledger_id: l.ledger_id,
          dr_cr: l.debit > 0 ? ('DR' as const) : ('CR' as const),
          amount: l.debit > 0 ? Number(l.debit) : Number(l.credit),
          line_narration: l.narration || null,
        }));

      const partyLine = apiLines.find((l) => l.dr_cr === 'DR') || apiLines[0];

      await accountsApi.postVoucher({
        voucher_type: activeVoucherType,
        voucher_no: payload.voucher_no.trim() || undefined,
        voucher_date: payload.voucher_date,
        reference_no: payload.reference_no.trim() || undefined,
        narration: payload.narration.trim() || undefined,
        party_ledger_id: partyLine?.ledger_id ?? null,
        lines: apiLines,
      });

      toast.success(`${voucherTitle} voucher posted`);
      setIsModalOpen(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to post voucher');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const ledgerOptions = ledgers
    .filter((l) => l.type !== 'group')
    .map((l) => ({ id: l.id, name: l.name, category: l.category }));

  return (
    <PrintableScreen document="accounts_report" title={`${voucherTitle} Vouchers`} className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title={`${voucherTitle} Vouchers`}
        subtitle={`Record and reconcile ${voucherTitle.toLowerCase()} transactions with atomic double-entry posting.`}
        badge={loading ? 'Loading...' : 'Live RPC'}
        metrics={[
          {
            label: 'Total Value',
            value: `₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 0 })}`,
            icon: 'fa-solid fa-indian-rupee-sign',
          },
          {
            label: 'Posted Count',
            value: `${postedCount} Vouchers`,
            icon: 'fa-solid fa-circle-check',
          },
          {
            label: 'Ledgers Loaded',
            value: String(ledgerOptions.length),
            icon: 'fa-solid fa-book',
          },
          {
            label: 'Books Health',
            value: 'Atomic DR=CR',
            isPositive: true,
            icon: 'fa-solid fa-shield',
          },
        ]}
      >
        <AccountsActionButtons
          primaryLabel={`+ Record ${voucherTitle}`}
          onPrimaryClick={() => setIsModalOpen(true)}
          onPrint={() => window.print()}
        />
      </AccountsPageHeader>

      {error && (
        <AccountsErrorBanner
          title={`Could not load ${voucherTitle.toLowerCase()} vouchers`}
          message={error}
          onRetry={() => void load()}
        />
      )}

      <AccountsTableView
        data={records}
        columns={columns}
        keyExtractor={(item) => item.id}
        searchPlaceholder={`Search ${voucherTitle.toLowerCase()} vouchers by no, party, narration...`}
        statusOptions={[
          { label: 'All Vouchers', value: 'all' },
          { label: 'Posted', value: 'posted' },
          { label: 'Drafts', value: 'draft' },
          { label: 'Cancelled', value: 'cancelled' },
        ]}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        onEmptyAction={error ? undefined : () => setIsModalOpen(true)}
        emptyActionLabel={`+ Record First ${voucherTitle}`}
      />

      <AccountsFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`New ${voucherTitle} Entry`}
        voucherType={activeVoucherType}
        availableLedgers={ledgerOptions}
        onSave={handleSaveVoucher}
        isLoading={saving}
      />
    </PrintableScreen>
  );
};

export default VoucherListPage;
