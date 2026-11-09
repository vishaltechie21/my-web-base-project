import React from 'react';
import { useNavigate } from 'react-router-dom';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';

interface RecentVoucher {
  id: string;
  voucher_no: string;
  type: string;
  party: string;
  date: string;
  amount: number;
  status: string;
}

export const AccountsDashboard: React.FC = () => {
  const navigate = useNavigate();

  const recentVouchers: RecentVoucher[] = [
    {
      id: '1',
      voucher_no: 'PV-2026-0042',
      type: 'Payment',
      party: 'Apex Infotech Solutions Pvt Ltd',
      date: '2026-11-01',
      amount: 125000,
      status: 'posted'
    },
    {
      id: '2',
      voucher_no: 'RV-2026-0089',
      type: 'Receipt',
      party: 'Sharma Logistics Client',
      date: '2026-11-01',
      amount: 450000,
      status: 'posted'
    },
    {
      id: '3',
      voucher_no: 'SI-2026-0112',
      type: 'Sales Invoice',
      party: 'BlueDart Enterprises',
      date: '2026-10-31',
      amount: 980000,
      status: 'posted'
    },
    {
      id: '4',
      voucher_no: 'PI-2026-0056',
      type: 'Purchase Invoice',
      party: 'Tata Steel Distributors',
      date: '2026-10-31',
      amount: 672000,
      status: 'posted'
    },
    {
      id: '5',
      voucher_no: 'JV-2026-0019',
      type: 'Journal',
      party: 'Depreciation Provision',
      date: '2026-10-31',
      amount: 85000,
      status: 'posted'
    }
  ];

  const columns: AccountsTableColumn<RecentVoucher>[] = [
    {
      key: 'date',
      header: 'Date',
      width: '110px'
    },
    {
      key: 'voucher_no',
      header: 'Voucher No',
      width: '130px',
      render: (item) => <span className="font-mono font-bold text-primary">{item.voucher_no}</span>
    },
    {
      key: 'type',
      header: 'Type',
      width: '120px',
      render: (item) => (
        <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-700">
          {item.type}
        </span>
      )
    },
    {
      key: 'party',
      header: 'Party / Ledger Particulars',
      render: (item) => <span className="font-semibold text-neutral-800">{item.party}</span>
    },
    {
      key: 'amount',
      header: 'Amount (₹)',
      align: 'right',
      width: '140px',
      render: (item) => (
        <span className="font-bold text-neutral-900">
          ₹{item.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      )
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      width: '100px',
      render: (item) => (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {item.status}
        </span>
      )
    }
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* 1. Header */}
      <AccountsPageHeader
        title="Accounts & Financial Overview"
        subtitle="Real-time double-entry general ledger, bank balances, and compliance cockpit."
        badge="FY 2026-27 Active"
        metrics={[
          {
            label: 'Bank & Cash Balance',
            value: '₹1,93,20,000',
            change: '+8.4%',
            isPositive: true,
            icon: 'fa-solid fa-building-columns'
          },
          {
            label: 'Receivables (Debtors)',
            value: '₹4,12,50,000',
            change: '₹34L Due',
            isPositive: false,
            icon: 'fa-solid fa-hand-holding-dollar'
          },
          {
            label: 'Payables (Creditors)',
            value: '₹1,85,00,000',
            change: '₹12L MSME',
            icon: 'fa-solid fa-file-invoice-dollar'
          },
          {
            label: 'Net Operating Profit',
            value: '₹68,90,000',
            change: '+14.2%',
            isPositive: true,
            icon: 'fa-solid fa-chart-line'
          }
        ]}
      >
        <AccountsActionButtons
          primaryLabel="+ New Voucher"
          onPrimaryClick={() => navigate('/accounts/vouchers/payment')}
          onExport={() => alert('Exporting Accounts Summary...')}
          onPrint={() => window.print()}
        />
      </AccountsPageHeader>

      {/* Quick Launchpad Buttons */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          { label: 'Payment Voucher', path: '/accounts/vouchers/payment', key: 'F5', icon: 'fa-solid fa-arrow-up-right-from-square', bg: 'bg-blue-50 text-blue-700' },
          { label: 'Receipt Voucher', path: '/accounts/vouchers/receipt', key: 'F6', icon: 'fa-solid fa-arrow-down-left-and-up-right-to-center', bg: 'bg-emerald-50 text-emerald-700' },
          { label: 'Sales Invoice', path: '/accounts/sales/sales-invoice', key: 'F8', icon: 'fa-solid fa-file-invoice-dollar', bg: 'bg-purple-50 text-purple-700' },
          { label: 'Purchase Invoice', path: '/accounts/purchase/purchase-invoice', key: 'F9', icon: 'fa-solid fa-cart-shopping', bg: 'bg-amber-50 text-amber-700' }
        ].map((btn, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => navigate(btn.path)}
            className="flex items-center justify-between rounded-xl border border-neutral-200/80 bg-white p-3.5 shadow-xs transition-all hover:border-primary/50 hover:shadow-sm cursor-pointer text-left"
          >
            <div className="flex items-center gap-3">
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${btn.bg}`}>
                <i className={`${btn.icon} text-sm`} />
              </span>
              <div>
                <div className="text-xs font-bold text-neutral-900">{btn.label}</div>
                <div className="text-[10px] text-neutral-400">Quick Entry</div>
              </div>
            </div>
            <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-neutral-500">
              {btn.key}
            </span>
          </button>
        ))}
      </div>

      {/* Recent Vouchers Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-neutral-700">
            Recent Accounting Vouchers
          </h2>
          <button
            onClick={() => navigate('/accounts/vouchers/payment')}
            className="text-xs font-semibold text-primary hover:underline cursor-pointer"
          >
            View All Vouchers &rarr;
          </button>
        </div>

        <AccountsTableView
          data={recentVouchers}
          columns={columns}
          keyExtractor={(item) => item.id}
          searchPlaceholder="Search recent transactions..."
          onRowClick={(item) => navigate(`/accounts/vouchers/${item.type.toLowerCase()}`)}
        />
      </div>
    </div>
  );
};

export default AccountsDashboard;
