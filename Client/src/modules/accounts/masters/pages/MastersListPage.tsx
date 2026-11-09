import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';

interface MasterRecord {
  id: string;
  name: string;
  code?: string;
  category: string;
  type: string;
  balance?: number;
  balance_type?: 'DR' | 'CR';
  is_active: boolean;
}

export const MastersListPage: React.FC = () => {
  const { entity = 'ledgers' } = useParams<{ entity: string }>();

  const entityTitle = entity
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [records, setRecords] = useState<MasterRecord[]>([
    {
      id: 'm-1',
      name: 'HDFC Bank - Current Account',
      code: 'BANK-HDFC-01',
      category: 'Asset',
      type: 'Bank Account',
      balance: 14820000,
      balance_type: 'DR',
      is_active: true
    },
    {
      id: 'm-2',
      name: 'ICICI Bank - Cash Credit (CC)',
      code: 'BANK-ICICI-CC',
      category: 'Liability',
      type: 'Bank OD/CC',
      balance: 4500000,
      balance_type: 'CR',
      is_active: true
    },
    {
      id: 'm-3',
      name: 'Sundry Debtors - Trade Receivables',
      code: 'GRP-DEBTORS',
      category: 'Asset',
      type: 'Group',
      balance: 32400000,
      balance_type: 'DR',
      is_active: true
    },
    {
      id: 'm-4',
      name: 'Office Rent & Facilities Expense',
      code: 'EXP-RENT-01',
      category: 'Expense',
      type: 'Indirect Expense',
      balance: 935000,
      balance_type: 'DR',
      is_active: true
    },
    {
      id: 'm-5',
      name: 'Output IGST @ 18%',
      code: 'TAX-IGST-18',
      category: 'Liability',
      type: 'Duties & Taxes',
      balance: 1820000,
      balance_type: 'CR',
      is_active: true
    }
  ]);

  const columns: AccountsTableColumn<MasterRecord>[] = [
    {
      key: 'name',
      header: 'Master / Account Name',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-semibold text-neutral-900">{item.name}</div>
          {item.code && <div className="text-[11px] font-mono text-neutral-400">{item.code}</div>}
        </div>
      )
    },
    {
      key: 'category',
      header: 'Category',
      width: '130px',
      render: (item) => (
        <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-700">
          {item.category}
        </span>
      )
    },
    {
      key: 'type',
      header: 'Under Group / Type',
      width: '160px',
      render: (item) => <span className="text-neutral-600">{item.type}</span>
    },
    {
      key: 'balance',
      header: 'Closing Balance',
      align: 'right',
      width: '160px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-bold text-neutral-900">
          ₹{(item.balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
          <span className="text-[11px] text-neutral-500 font-semibold">{item.balance_type}</span>
        </span>
      )
    },
    {
      key: 'is_active',
      header: 'Status',
      align: 'center',
      width: '90px',
      render: (item) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
            item.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500'
          }`}
        >
          {item.is_active ? 'ACTIVE' : 'INACTIVE'}
        </span>
      )
    }
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto">
      {/* 1. Header */}
      <AccountsPageHeader
        title={`Chart of Accounts — ${entityTitle}`}
        subtitle={`Configure and audit master classifications for double-entry bookkeeping.`}
        badge="Master Directory"
        metrics={[
          { label: 'Total Masters', value: records.length, icon: 'fa-solid fa-folder-tree' },
          { label: 'Active Ledgers', value: records.filter((r) => r.is_active).length, icon: 'fa-solid fa-circle-check' },
          { label: 'Tax Accounts', value: '4', icon: 'fa-solid fa-percent' },
          { label: 'Integrity', value: 'Verified', isPositive: true, icon: 'fa-solid fa-shield-halved' }
        ]}
      >
        {/* 2. Action Buttons */}
        <AccountsActionButtons
          primaryLabel={`+ Add ${entityTitle.slice(0, -1) || 'Master'}`}
          onPrimaryClick={() => alert(`Creating new ${entityTitle}...`)}
          onExport={() => alert('Exporting Chart of Accounts to Excel...')}
          onPrint={() => window.print()}
          onImport={() => alert('Importing Masters from Tally/Excel...')}
        />
      </AccountsPageHeader>

      {/* 3. Table View */}
      <AccountsTableView
        data={records}
        columns={columns}
        keyExtractor={(item) => item.id}
        searchPlaceholder={`Search ${entityTitle.toLowerCase()} by name, code...`}
        onRowClick={(item) => alert(`Editing master: ${item.name}`)}
        emptyTitle={`No ${entityTitle} defined`}
        emptySubtitle={`Add your first ${entityTitle.toLowerCase()} to begin posting vouchers.`}
      />
    </div>
  );
};

export default MastersListPage;
