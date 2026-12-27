/** The test catalogue: what the lab offers, what it costs and how long it takes. */
import { useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntrySearch } from '@shared/components/workbench';
import { useEntrySearch } from '@shared/hooks/useEntrySearch';
import { usePermissions } from '@core/auth/permissions-context';
import EmptyState from '@shared/components/ui/EmptyState';
import StatusBadge from '@shared/components/ui/StatusBadge';
import { Button } from '@shared/components/ui/Button';
import { RowActions } from '@shared/components/ui/RowActions';
import { Alert } from '@shared/components/ui/Alert';
import FilterBar from '@shared/components/ui/FilterBar';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabTest } from '@hospital/types';
import LabTestFormModal from '@hospital/lab/components/LabTestFormModal';
import ReadyTestsModal from '@hospital/lab/components/ReadyTestsModal';
import { isPackage, useLabTests } from '@hospital/lab/useLabTests';
import {
  errorMessage,
  formatMoney,
} from '@hospital/lab/components/labFormat';

export default function LabTestCatalogPage() {
  const { tests, isLoading, error, refresh } = useLabTests();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');

  const entry = useEntrySearch<HmsLabTest>();
  const canManage = usePermissions().hasPermission('manage_hospital_lab_catalog');
  const [addingReady, setAddingReady] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    tests.forEach((test) => {
      if (test.category) unique.add(test.category);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [tests]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return tests.filter((test) => {
      if (category !== 'all' && test.category !== category) return false;
      if (activeFilter === 'review' && !test.needs_review) return false;
      if (activeFilter === 'active' && (test.is_active === false || test.needs_review)) return false;
      if (activeFilter === 'inactive' && test.is_active !== false) return false;
      if (!query) return true;
      return [test.name, test.code, test.category, test.sample_type]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query));
    });
  }, [tests, search, category, activeFilter]);

  const toggleActive = async (test: HmsLabTest) => {
    setTogglingId(test.id);
    try {
      await hospitalLabApi.updateTest(test.id, { is_active: test.is_active === false });
      await refresh();
      toast.success(`${test.name} ${test.is_active === false ? 'activated' : 'deactivated'}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const waiting = tests.filter((test) => test.needs_review).length;

  const columns: DataTableColumn<HmsLabTest>[] = [
    {
      key: 'name',
      header: 'Test',
      icon: 'fa-vial',
      cell: (test) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-neutral-900">{test.name}</p>
          {isPackage(test) && (
            <p className="text-[11px] text-neutral-500">Package of {test.package_test_ids.length} tests</p>
          )}
        </div>
      ),
    },
    {
      key: 'code',
      header: 'Code',
      icon: 'fa-barcode',
      widthClassName: 'w-[100px]',
      cell: (test) => (
        <span className="font-mono text-[11px] font-bold text-neutral-700">
          {test.code || '--'}
        </span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      icon: 'fa-layer-group',
      cell: (test) =>
        test.category ? (
          <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
            {test.category}
          </span>
        ) : (
          <span className="text-neutral-400">--</span>
        ),
    },
    {
      key: 'sample_type',
      header: 'Sample',
      icon: 'fa-droplet',
      cell: (test) => <span className="text-neutral-700">{test.sample_type || '--'}</span>,
    },
    {
      key: 'turnaround_hours',
      header: 'Ready in',
      icon: 'fa-stopwatch',
      align: 'center',
      widthClassName: 'w-[100px]',
      cell: (test) => (
        <span className="whitespace-nowrap text-[11px] font-semibold text-neutral-700">
          {Number.isFinite(Number(test.turnaround_hours)) ? `${test.turnaround_hours}h` : '--'}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (test) => (
        <span className="font-bold text-neutral-900">
          {test.needs_review && Number(test.price) === 0 ? 'Not set' : formatMoney(test.price)}
        </span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      icon: 'fa-toggle-on',
      widthClassName: 'w-[110px]',
      cell: (test) =>
        test.needs_review ? (
          <StatusBadge tone="amber" label="To check" />
        ) : (
          <StatusBadge status={test.is_active === false ? 'inactive' : 'active'} />
        ),
    },
  ];

  const renderRowActions = (test: HmsLabTest) => (
    <RowActions label={test.name} onEdit={() => entry.open(test)}>
      <Button
        variant="secondary"
        size="xs"
        icon={`fa-solid ${test.is_active === false ? 'fa-toggle-off' : 'fa-toggle-on'}`}
        loading={togglingId === test.id}
        aria-label={`${test.is_active === false ? 'Activate' : 'Stop'} ${test.name}`}
        onClick={() => void toggleActive(test)}
      >
        {test.is_active === false ? 'Activate' : 'Stop'}
      </Button>
    </RowActions>
  );

  const hasActiveFilters = Boolean(search || category !== 'all' || activeFilter !== 'all');

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Lab Tests"
        subtitle="Tests and packages the lab offers, with prices, values and normal ranges"
        icon="fa-solid fa-microscope"
        actions={
          canManage && (
            <Button variant="secondary" size="sm" icon="fa-solid fa-list-check" onClick={() => setAddingReady(true)}>
              Add common tests
            </Button>
          )
        }
      />

      <EntrySearch
        state={entry}
        canCreate={canManage}
        newLabel="New test"
        entry={<LabTestFormModal test={entry.record} onClose={entry.close} />}
      >
      {waiting > 0 && activeFilter !== 'review' && (
        <Alert tone="warning">
          {waiting} {waiting === 1 ? 'test waits' : 'tests wait'} for a price and a check of the normal ranges, and cannot be
          ordered until then.{' '}
          <button type="button" className="font-bold underline" onClick={() => setActiveFilter('review')}>
            Show them
          </button>
        </Alert>
      )}

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search test, code or sample..."
        statusValue={activeFilter}
        onStatusChange={setActiveFilter}
        statusOptions={[
          { value: 'all', label: 'All Tests' },
          { value: 'review', label: 'To Check' },
          { value: 'active', label: 'Active Only' },
          { value: 'inactive', label: 'Inactive Only' },
        ]}
        selectFilters={[
          {
            id: 'category',
            label: 'Filter by category',
            value: category,
            onChange: setCategory,
            allLabel: 'All Categories',
            options: categories.map((value) => ({ value, label: value })),
          },
        ]}
        hasActiveFilters={hasActiveFilters}
        onReset={() => {
          setSearch('');
          setCategory('all');
          setActiveFilter('all');
        }}
      />

      <DataTable<HmsLabTest>
        title="Catalogue"
        data={filtered}
        columns={columns}
        loading={isLoading}
        rowActions={canManage ? renderRowActions : undefined}
        showSearch={false}
        defaultItemsPerPage={25}
        itemsPerPageOptions={[10, 25, 50, 100]}
        stickyHeader
        striped
        emptyState={
          <EmptyState
            icon="fa-microscope"
            title={
              error ? 'Tests could not be loaded' : hasActiveFilters ? 'No tests match these filters' : 'No tests yet'
            }
            description={
              error
                ? errorMessage(error)
                : hasActiveFilters
                  ? 'Clear a filter to see the rest.'
                  : 'Start from the list of common tests, then set your prices.'
            }
            actionLabel={error ? undefined : hasActiveFilters ? 'Clear filters' : canManage ? 'Add common tests' : undefined}
            onAction={() => {
              if (hasActiveFilters) {
                setSearch('');
                setCategory('all');
                setActiveFilter('all');
                return;
              }
              setAddingReady(true);
            }}
          />
        }
      />
      </EntrySearch>

      {addingReady && <ReadyTestsModal onClose={() => setAddingReady(false)} />}
    </div>
  );
}
