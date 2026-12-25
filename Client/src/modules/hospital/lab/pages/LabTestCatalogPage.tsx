/** The test catalogue: what the lab offers, what it costs and how long it takes. */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import StatusBadge from '@shared/components/ui/StatusBadge';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import FilterBar from '@shared/components/ui/FilterBar';
import { hospitalLabApi } from '@shared/api/hospitalApi';
import type { HmsLabTest } from '@hospital/types';
import LabTestFormModal from '@hospital/lab/components/LabTestFormModal';
import {
  errorMessage,
  formatCount,
  formatMoney,
} from '@hospital/lab/components/labFormat';

export default function LabTestCatalogPage() {
  const [tests, setTests] = useState<HmsLabTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<HmsLabTest | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HmsLabTest | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await hospitalLabApi.listTests({
        limit: 500,
        sortBy: 'name',
        sortOrder: 'asc',
      });
      setTests(result?.data ?? []);
    } catch (err) {
      toast.error(errorMessage(err));
      setTests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
      if (activeFilter === 'active' && test.is_active === false) return false;
      if (activeFilter === 'inactive' && test.is_active !== false) return false;
      if (!query) return true;
      return [test.name, test.code, test.category, test.sample_type, test.unit]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(query));
    });
  }, [tests, search, category, activeFilter]);

  const stats = useMemo(() => {
    const active = tests.filter((test) => test.is_active !== false).length;
    const averagePrice =
      tests.length === 0
        ? 0
        : tests.reduce((sum, test) => sum + (Number(test.price) || 0), 0) / tests.length;
    const fastest = tests.reduce<number | null>((min, test) => {
      const hours = Number(test.turnaround_hours);
      if (!Number.isFinite(hours)) return min;
      return min === null ? hours : Math.min(min, hours);
    }, null);
    return { active, averagePrice, fastest };
  }, [tests]);

  const toggleActive = async (test: HmsLabTest) => {
    setTogglingId(test.id);
    try {
      await hospitalLabApi.updateTest(test.id, { is_active: test.is_active === false });
      setTests((current) =>
        current.map((row) =>
          row.id === test.id ? { ...row, is_active: row.is_active === false } : row,
        ),
      );
      toast.success(`${test.name} ${test.is_active === false ? 'activated' : 'deactivated'}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTogglingId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hospitalLabApi.removeTest(deleteTarget.id);
      setTests((current) => current.filter((row) => row.id !== deleteTarget.id));
      toast.success(`${deleteTarget.name} removed from the catalogue`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns: DataTableColumn<HmsLabTest>[] = [
    {
      key: 'name',
      header: 'Test',
      icon: 'fa-vial',
      cell: (test) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-neutral-900">{test.name}</p>
          {test.description && (
            <p className="truncate text-[11px] text-neutral-500">{test.description}</p>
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
      key: 'reference_range',
      header: 'Reference',
      icon: 'fa-ruler-horizontal',
      cell: (test) => (
        <span className="whitespace-nowrap text-[11px] text-neutral-600">
          {test.reference_range || '--'}
          {test.unit ? ` ${test.unit}` : ''}
        </span>
      ),
    },
    {
      key: 'turnaround_hours',
      header: 'TAT',
      icon: 'fa-stopwatch',
      align: 'center',
      widthClassName: 'w-[80px]',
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
        <span className="font-bold text-neutral-900">{formatMoney(test.price)}</span>
      ),
    },
    {
      key: 'is_active',
      header: 'Status',
      icon: 'fa-toggle-on',
      widthClassName: 'w-[110px]',
      cell: (test) => (
        <StatusBadge status={test.is_active === false ? 'inactive' : 'active'} />
      ),
    },
  ];

  const renderRowActions = (test: HmsLabTest) => (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => {
          setEditing(test);
          setModalOpen(true);
        }}
        title="Edit test"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-primary"
      >
        <i className="fa-solid fa-pen text-[11px]" aria-hidden />
        <span className="sr-only">Edit {test.name}</span>
      </button>
      <button
        type="button"
        onClick={() => void toggleActive(test)}
        disabled={togglingId === test.id}
        title={test.is_active === false ? 'Activate' : 'Deactivate'}
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-amber-600 disabled:opacity-50"
      >
        <i
          className={`fa-solid ${
            togglingId === test.id
              ? 'fa-circle-notch fa-spin'
              : test.is_active === false
                ? 'fa-toggle-off'
                : 'fa-toggle-on'
          } text-[11px]`}
          aria-hidden
        />
        <span className="sr-only">
          {test.is_active === false ? 'Activate' : 'Deactivate'} {test.name}
        </span>
      </button>
      <button
        type="button"
        onClick={() => setDeleteTarget(test)}
        title="Delete test"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-500 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
      >
        <i className="fa-solid fa-trash text-[11px]" aria-hidden />
        <span className="sr-only">Delete {test.name}</span>
      </button>
    </div>
  );

  const hasActiveFilters = Boolean(search || category !== 'all' || activeFilter !== 'all');

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Test Catalogue"
        subtitle="Tests the lab offers, with prices, turnaround and reference ranges"
        icon="fa-solid fa-microscope"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Laboratory' },
          { label: 'Test Catalogue' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark"
          >
            <i className="fa-solid fa-plus text-[11px]" aria-hidden />
            Add Test
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Tests" value={formatCount(tests.length)} icon="fa-vials" />
        <StatTile
          label="Active"
          value={formatCount(stats.active)}
          icon="fa-circle-check"
          accentClass="bg-emerald-50 text-emerald-600"
        />
        <StatTile
          label="Categories"
          value={formatCount(categories.length)}
          icon="fa-layer-group"
          accentClass="bg-sky-50 text-sky-600"
        />
        <StatTile
          label="Average price"
          value={formatMoney(stats.averagePrice)}
          icon="fa-indian-rupee-sign"
          accentClass="bg-amber-50 text-amber-600"
          hint={stats.fastest === null ? undefined : `Fastest TAT ${stats.fastest}h`}
        />
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search test, code or sample..."
        statusValue={activeFilter}
        onStatusChange={setActiveFilter}
        statusOptions={[
          { value: 'all', label: 'All Tests' },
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
        loading={loading}
        rowActions={renderRowActions}
        rowActionsHeader="Actions"
        rowActionsClassName="text-right"
        showSearch={false}
        defaultItemsPerPage={25}
        itemsPerPageOptions={[10, 25, 50, 100]}
        stickyHeader
        striped
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-microscope"
            title={hasActiveFilters ? 'No tests match these filters' : 'The catalogue is empty'}
            description={
              hasActiveFilters
                ? 'Clear a filter to see the rest of the catalogue.'
                : 'Add the tests your lab offers so they can be ordered and billed.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : 'Add the first test'}
            onAction={() => {
              if (hasActiveFilters) {
                setSearch('');
                setCategory('all');
                setActiveFilter('all');
                return;
              }
              setEditing(null);
              setModalOpen(true);
            }}
          />
        }
      />

      <LabTestFormModal
        open={modalOpen}
        test={editing}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        onSaved={() => void load()}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title="Delete this test?"
        message={
          <span>
            <strong>{deleteTarget?.name}</strong> will be removed from the catalogue. Orders that
            already include it keep their recorded line items. This cannot be undone.
          </span>
        }
        confirmLabel="Delete test"
        variant="danger"
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
