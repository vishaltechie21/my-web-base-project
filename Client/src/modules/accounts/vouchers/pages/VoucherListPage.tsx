import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsFormModal, { type FormVoucherLine } from '@accounts/dashboard/components/AccountsFormModal';

interface VoucherRecord {
  id: string;
  voucher_no: string;
  voucher_date: string;
  party_name: string;
  payment_mode?: string;
  reference_no?: string;
  total_amount: number;
  status: 'posted' | 'draft' | 'cancelled';
  narration?: string;
}

// Default mock ledgers for the reusable form selector
const DEFAULT_LEDGERS = [
  { id: '1', name: 'HDFC Bank A/c 5020001234', category: 'Bank Accounts' },
  { id: '2', name: 'ICICI Bank A/c 0011050098', category: 'Bank Accounts' },
  { id: '3', name: 'Petty Cash', category: 'Cash-in-hand' },
  { id: '4', name: 'Apex Infotech Solutions Pvt Ltd', category: 'Sundry Debtors' },
  { id: '5', name: 'Sharma Logistics Ltd', category: 'Sundry Creditors' },
  { id: '6', name: 'Office Rent Expenses', category: 'Indirect Expenses' },
  { id: '7', name: 'Software Subscription Fees', category: 'Indirect Expenses' },
  { id: '8', name: 'Sales Revenue - Domestic', category: 'Sales Accounts' },
  { id: '9', name: 'Input CGST @ 9%', category: 'Duties & Taxes' },
  { id: '10', name: 'Input SGST @ 9%', category: 'Duties & Taxes' }
];

export const VoucherListPage: React.FC = () => {
  const { type = 'payment' } = useParams<{ type: string }>();

  // Format voucher title nicely (e.g. payment -> Payment Vouchers)
  const voucherTitle = type
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Sample initial records demonstrating the reusable table view
  const [records, setRecords] = useState<VoucherRecord[]>([
    {
      id: 'v-101',
      voucher_no: 'PV-2026-0042',
      voucher_date: '2026-11-01',
      party_name: 'Apex Infotech Solutions Pvt Ltd',
      payment_mode: 'HDFC Bank A/c',
      reference_no: 'NEFT-88492019',
      total_amount: 125000,
      status: 'posted',
      narration: 'Being IT infrastructure support payment for October 2026'
    },
    {
      id: 'v-102',
      voucher_no: 'PV-2026-0041',
      voucher_date: '2026-11-01',
      party_name: 'Office Rent Expenses',
      payment_mode: 'ICICI Bank A/c',
      reference_no: 'CHQ-004918',
      total_amount: 85000,
      status: 'posted',
      narration: 'Monthly rent for Head Office premises'
    },
    {
      id: 'v-103',
      voucher_no: 'PV-2026-0040',
      voucher_date: '2026-10-31',
      party_name: 'Sharma Logistics Ltd',
      payment_mode: 'Petty Cash',
      reference_no: 'CASH-REC',
      total_amount: 14500,
      status: 'draft',
      narration: 'Courier & local freight reimbursement'
    }
  ]);

  // Compute metrics for header
  const totalAmount = records.reduce((sum, r) => sum + r.total_amount, 0);
  const postedCount = records.filter((r) => r.status === 'posted').length;

  const columns: AccountsTableColumn<VoucherRecord>[] = [
    {
      key: 'voucher_date',
      header: 'Date',
      width: '110px',
      sortable: true
    },
    {
      key: 'voucher_no',
      header: 'Voucher No',
      width: '130px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-bold text-primary">{item.voucher_no}</span>
      )
    },
    {
      key: 'party_name',
      header: 'Particulars / Ledger',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-semibold text-neutral-900">{item.party_name}</div>
          {item.narration && (
            <div className="truncate text-[11px] text-neutral-400 max-w-sm">
              {item.narration}
            </div>
          )}
        </div>
      )
    },
    {
      key: 'payment_mode',
      header: 'Account / Mode',
      render: (item) => (
        <span className="inline-flex items-center gap-1 text-neutral-600">
          <i className="fa-solid fa-building-columns text-[10px] text-neutral-400" />
          <span>{item.payment_mode || 'Bank'}</span>
        </span>
      )
    },
    {
      key: 'reference_no',
      header: 'Reference / Chq',
      width: '130px',
      render: (item) => (
        <span className="font-mono text-xs text-neutral-500">{item.reference_no || '-'}</span>
      )
    },
    {
      key: 'total_amount',
      header: 'Amount (₹)',
      align: 'right',
      width: '130px',
      sortable: true,
      render: (item) => (
        <span className="font-bold text-neutral-900">
          ₹{item.total_amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      )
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
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isPosted ? 'bg-emerald-500' : isDraft ? 'bg-amber-500' : 'bg-rose-500'
              }`}
            />
            {item.status}
          </span>
        );
      }
    }
  ];

  const handleSaveVoucher = async (payload: {
    voucher_no: string;
    voucher_date: string;
    reference_no: string;
    narration: string;
    lines: FormVoucherLine[];
    total_amount: number;
  }) => {
    // Reusable save handler: adds new record to table
    const partyLine = payload.lines.find((l) => l.dr_cr === 'DR') || payload.lines[0];
    const newRecord: VoucherRecord = {
      id: `v-${Date.now()}`,
      voucher_no: payload.voucher_no,
      voucher_date: payload.voucher_date,
      party_name: partyLine?.ledger_name || 'General Expense',
      payment_mode: 'HDFC Bank A/c',
      reference_no: payload.reference_no,
      total_amount: payload.total_amount,
      status: 'posted',
      narration: payload.narration
    };

    setRecords((prev) => [newRecord, ...prev]);
    setIsModalOpen(false);
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      {/* 1. Reusable Header */}
      <AccountsPageHeader
        title={`${voucherTitle} Vouchers`}
        subtitle={`Manage, record, and reconcile all ${voucherTitle.toLowerCase()} transactions.`}
        badge="FY 2026-27"
        metrics={[
          {
            label: 'Total Value',
            value: `₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 0 })}`,
            icon: 'fa-solid fa-indian-rupee-sign'
          },
          {
            label: 'Posted Count',
            value: `${postedCount} Vouchers`,
            icon: 'fa-solid fa-circle-check'
          },
          {
            label: 'Pending Approvals',
            value: '0',
            icon: 'fa-solid fa-hourglass'
          },
          {
            label: 'Books Health',
            value: '100% Invariant',
            isPositive: true,
            icon: 'fa-solid fa-shield'
          }
        ]}
      >
        {/* 2. Reusable Action Buttons */}
        <AccountsActionButtons
          primaryLabel={`+ Record ${voucherTitle}`}
          onPrimaryClick={() => setIsModalOpen(true)}
          onExport={() => alert('Exporting vouchers as Excel/CSV...')}
          onPrint={() => window.print()}
          onImport={() => alert('Opening statement/voucher import wizard...')}
        />
      </AccountsPageHeader>

      {/* 3. Reusable Table View */}
      <AccountsTableView
        data={records}
        columns={columns}
        keyExtractor={(item) => item.id}
        searchPlaceholder={`Search ${voucherTitle.toLowerCase()} vouchers by no, party, amount...`}
        statusOptions={[
          { label: 'All Vouchers', value: 'all' },
          { label: 'Posted', value: 'posted' },
          { label: 'Drafts', value: 'draft' }
        ]}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        onRowClick={(item) => alert(`Selected voucher: ${item.voucher_no}`)}
        onEmptyAction={() => setIsModalOpen(true)}
        emptyActionLabel={`+ Record First ${voucherTitle}`}
      />

      {/* 4. Reusable Form Modal */}
      <AccountsFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={`New ${voucherTitle} Entry`}
        voucherType={type}
        availableLedgers={DEFAULT_LEDGERS}
        onSave={handleSaveVoucher}
      />
    </div>
  );
};

export default VoucherListPage;
