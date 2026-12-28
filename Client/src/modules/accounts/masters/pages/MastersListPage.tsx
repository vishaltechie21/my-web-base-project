import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import AccountsPageHeader from '@accounts/dashboard/components/AccountsPageHeader';
import AccountsActionButtons from '@accounts/dashboard/components/AccountsActionButtons';
import AccountsTableView, { type AccountsTableColumn } from '@accounts/dashboard/components/AccountsTableView';
import AccountsErrorBanner from '@accounts/dashboard/components/AccountsErrorBanner';
import { accountsApi } from '@shared/api/accountsApi';
import type { AccLedger } from '@accounts/types';
import { PrintableScreen } from '@shared/print';

export const MastersListPage: React.FC = () => {
  const { entity = 'ledgers' } = useParams<{ entity: string }>();

  const entityTitle = entity
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const [records, setRecords] = useState<AccLedger[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const typeFilter =
        entity === 'banks'
          ? 'bank'
          : entity === 'account-groups'
          ? 'group'
          : entity === 'fixed-assets'
          ? 'fixed_asset'
          : undefined;

      const res = await accountsApi.listLedgers({ limit: 100, type: typeFilter });
      setRecords(res.data);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load masters');
      setRecords([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [entity]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSeedCoa = async () => {
    setSeeding(true);
    try {
      const result = await accountsApi.seedCoa();
      toast.success(`Seeded ${result.inserted} new ledgers (${result.total} standard total)`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to seed Chart of Accounts');
    } finally {
      setSeeding(false);
    }
  };

  const columns: AccountsTableColumn<AccLedger>[] = [
    {
      key: 'name',
      header: 'Master / Account Name',
      sortable: true,
      render: (item) => (
        <div>
          <div className="font-semibold text-neutral-900">{item.name}</div>
          {item.code && <div className="font-mono text-[11px] text-neutral-400">{item.code}</div>}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      width: '120px',
      render: (item) => (
        <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-semibold capitalize text-neutral-700">
          {item.category}
        </span>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      width: '130px',
      render: (item) => (
        <span className="capitalize text-neutral-600">{item.type.replace(/_/g, ' ')}</span>
      ),
    },
    {
      key: 'current_balance',
      header: 'Closing Balance',
      align: 'right',
      width: '170px',
      sortable: true,
      render: (item) => (
        <span className="font-mono font-bold text-neutral-900">
          ₹{Number(item.current_balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}{' '}
          <span className="text-[11px] font-semibold text-neutral-500">
            {item.current_balance_type}
          </span>
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      align: 'center',
      width: '100px',
      render: (item) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
            item.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500'
          }`}
        >
          {item.is_active ? 'Active' : 'Inactive'}
        </span>
      ),
    },
  ];

  return (
    <PrintableScreen document="accounts_report" title={entityTitle} className="mx-auto max-w-7xl space-y-4 p-4 sm:p-6">
      <AccountsPageHeader
        title={`${entityTitle}`}
        subtitle="Tenant-scoped Chart of Accounts covering CRM (Real Estate), HRMS (Payroll), and Hospital (HMS)."
        badge={loading ? 'Loading...' : `${total} records`}
        metrics={[
          { label: 'Total Shown', value: String(records.length), icon: 'fa-solid fa-database' },
          {
            label: 'Assets',
            value: String(records.filter((r) => r.category === 'asset').length),
            icon: 'fa-solid fa-building-columns',
          },
          {
            label: 'Liabilities & Tax',
            value: String(records.filter((r) => r.category === 'liability').length),
            icon: 'fa-solid fa-scale-balanced',
          },
          {
            label: 'Income & Expense',
            value: String(
              records.filter((r) => r.category === 'income' || r.category === 'expense').length
            ),
            icon: 'fa-solid fa-chart-line',
          },
        ]}
      >
        <AccountsActionButtons
          primaryLabel={seeding ? 'Seeding...' : 'Seed Default Indian CoA'}
          primaryIcon="fa-solid fa-wand-magic-sparkles"
          onPrimaryClick={() => void handleSeedCoa()}
          onPrint={() => window.print()}
        />
      </AccountsPageHeader>

      {error && (
        <AccountsErrorBanner
          title={`Could not load ${entityTitle.toLowerCase()}`}
          message={error}
          onRetry={() => void load()}
        />
      )}

      <AccountsTableView
        data={records}
        columns={columns}
        keyExtractor={(item) => item.id}
        searchPlaceholder={`Search ${entityTitle.toLowerCase()} by name or code...`}
        onEmptyAction={error ? undefined : () => void handleSeedCoa()}
        emptyActionLabel="Seed Default Indian CoA"
      />
    </PrintableScreen>
  );
};

export default MastersListPage;
