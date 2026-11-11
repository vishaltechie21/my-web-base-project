import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';

interface ReportRow {
  id: string;
  particulars: string;
  group_type: string;
  debit: number;
  credit: number;
  net_balance: number;
}

export const ReportsPage: React.FC = () => {
  const { reportId = 'trial-balance' } = useParams<{ reportId: string }>();

  const reportTitle = reportId
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [rows] = useState<ReportRow[]>([
    {
      id: 'r-1',
      particulars: 'Capital & Shareholder Reserves',
      group_type: 'Equity',
      debit: 0,
      credit: 50000000,
      net_balance: -50000000
    },
    {
      id: 'r-2',
      particulars: 'HDFC Current & Term Deposits',
      group_type: 'Current Assets (Bank)',
      debit: 28400000,
      credit: 0,
      net_balance: 28400000
    },
    {
      id: 'r-3',
      particulars: 'Trade Receivables (Debtors)',
      group_type: 'Current Assets',
      debit: 41250000,
      credit: 0,
      net_balance: 41250000
    },
    {
      id: 'r-4',
      particulars: 'Trade Payables (Creditors)',
      group_type: 'Current Liabilities',
      debit: 0,
      credit: 18500000,
      net_balance: -18500000
    },
    {
      id: 'r-5',
      particulars: 'Revenue from Operations (Sales)',
      group_type: 'Operating Income',
      debit: 0,
      credit: 72400000,
      net_balance: -72400000
    },
    {
      id: 'r-6',
      particulars: 'Cost of Materials & Direct Expenses',
      group_type: 'Direct Expenses',
      debit: 45800000,
      credit: 0,
      net_balance: 45800000
    },
    {
      id: 'r-7',
      particulars: 'Employee Benefit Expenses',
      group_type: 'Indirect Expenses',
      debit: 19650000,
      credit: 0,
      net_balance: 19650000
    },
    {
      id: 'r-8',
      particulars: 'Duties & Taxes (Net GST ITC / Payable)',
      group_type: 'Duties & Taxes',
      debit: 5800000,
      credit: 0,
      net_balance: 5800000
    }
  ]);

  const totalDebit = rows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = rows.reduce((s, r) => s + r.credit, 0);

  const columns: AccountsTableColumn<ReportRow>[] = [
    {
      key: 'particulars',
      header: 'Particulars / Account Group',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-semibold text-neutral-900">{item.particulars}</div>
          <div className="text-[11px] text-neutral-400">{item.group_type}</div>
        </div>
      )
    },
    {
      key: 'debit',
      header: 'Debit (₹)',
      align: 'right',
      width: '180px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-medium text-neutral-900">
          {item.debit > 0
            ? `₹${item.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : '-'}
        </span>
      )
    },
    {
      key: 'credit',
      header: 'Credit (₹)',
      align: 'right',
      width: '180px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-medium text-neutral-900">
          {item.credit > 0
            ? `₹${item.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
            : '-'}
        </span>
      )
    },
    {
      key: 'net_balance',
      header: 'Net Closing (₹)',
      align: 'right',
      width: '200px',
      render: (item) => {
        const isDr = item.net_balance >= 0;
        return (
          <span
            className={`font-mono font-bold ${isDr ? 'text-blue-700' : 'text-emerald-700'}`}
          >
            ₹{Math.abs(item.net_balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
            <span className="text-[10px] uppercase font-bold">{isDr ? 'Dr' : 'Cr'}</span>
          </span>
        );
      }
    }
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      {/* 1. Reusable Header */}
      <AccountsPageHeader
        title={reportTitle}
        subtitle="Financial statement generated dynamically from posted double-entry journal vouchers."
        badge="Statutory Schedule III"
        metrics={[
          {
            label: 'Total Debits',
            value: `₹${totalDebit.toLocaleString('en-IN', { minimumFractionDigits: 0 })}`,
            icon: 'fa-solid fa-arrow-trend-up'
          },
          {
            label: 'Total Credits',
            value: `₹${totalCredit.toLocaleString('en-IN', { minimumFractionDigits: 0 })}`,
            icon: 'fa-solid fa-arrow-trend-down'
          },
          {
            label: 'Difference',
            value: totalDebit === totalCredit ? '₹0.00 (Balanced)' : `₹${Math.abs(totalDebit - totalCredit)}`,
            isPositive: totalDebit === totalCredit,
            icon: 'fa-solid fa-scale-balanced'
          },
          {
            label: 'Audit Status',
            value: 'CARO Ready',
            isPositive: true,
            icon: 'fa-solid fa-stamp'
          }
        ]}
      >
        {/* 2. Reusable Action Buttons */}
        <AccountsActionButtons
          primaryLabel="Detailed View"
          primaryIcon="fa-solid fa-layer-group"
          onPrimaryClick={() => alert('Switching between Condensed and Detailed ledger drilldown...')}
          onExport={() => alert('Exporting statutory report to Excel/PDF...')}
          onPrint={() => window.print()}
        />
      </AccountsPageHeader>

      {/* 3. Reusable Table View */}
      <AccountsTableView
        data={rows}
        columns={columns}
        keyExtractor={(item) => item.id}
        searchPlaceholder={`Search ${reportTitle.toLowerCase()} lines...`}
        onRowClick={(item) => alert(`Drill down into ${item.particulars} ledger statement...`)}
      />
    </div>
  );
};

export default ReportsPage;
