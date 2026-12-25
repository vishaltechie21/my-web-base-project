/** Pharmacy item master, with live stock figures on every row. */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import FilterBar from '@shared/components/ui/FilterBar';
import { Pagination } from '@shared/components/ui';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryItem, HmsListQuery } from '@hospital/types';
import {
  ExpiryChip,
  StockStatusBadge,
} from '@hospital/pharmacy/components/PharmacyChips';
import InventoryItemFormModal from '@hospital/pharmacy/components/InventoryItemFormModal';
import ReceiveStockModal from '@hospital/pharmacy/components/ReceiveStockModal';
import {
  INVENTORY_CATEGORIES,
  STOCK_STATUSES,
  categoryLabel,
  errorMessage,
  formatCount,
  resolveStockStatus,
  stockStatusLabel,
} from '@hospital/pharmacy/components/pharmacyFormat';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 350;

export default function InventoryListPage() {
  const navigate = useNavigate();

  const [items, setItems] = useState<HmsInventoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [stockStatus, setStockStatus] = useState('all');

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editing, setEditing] = useState<HmsInventoryItem | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveItem, setReceiveItem] = useState<HmsInventoryItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, category, stockStatus]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query: HmsListQuery = { page, limit: PAGE_SIZE, sortBy: 'name', sortOrder: 'asc' };
      if (debouncedSearch) query.search = debouncedSearch;
      if (category !== 'all') query.category = category;
      if (stockStatus !== 'all') query.stockStatus = stockStatus;

      const result = await hospitalPharmacyApi.listItems(query);
      setItems(result?.data ?? []);
      setTotal(result?.total ?? 0);
      setTotalPages(Math.max(1, result?.totalPages ?? 1));
    } catch (err) {
      toast.error(errorMessage(err));
      setItems([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, category, stockStatus]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const low = items.filter((item) => resolveStockStatus(item) === 'low_stock').length;
    const out = items.filter((item) => resolveStockStatus(item) === 'out_of_stock').length;
    const units = items.reduce((sum, item) => sum + (Number(item.total_quantity) || 0), 0);
    return { low, out, units };
  }, [items]);

  const hasActiveFilters = Boolean(search || category !== 'all' || stockStatus !== 'all');

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setStockStatus('all');
  };

  const columns: DataTableColumn<HmsInventoryItem>[] = [
    {
      key: 'name',
      header: 'Item',
      icon: 'fa-pills',
      cell: (item) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-neutral-900">{item.name}</p>
          <p className="truncate text-[11px] text-neutral-500">
            {item.sku ? `${item.sku} · ` : ''}
            {item.is_prescription_required ? 'Rx only' : 'OTC'}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      icon: 'fa-layer-group',
      widthClassName: 'w-[120px]',
      cell: (item) => (
        <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
          {categoryLabel(item.category)}
        </span>
      ),
    },
    {
      key: 'composition',
      header: 'Composition',
      icon: 'fa-flask',
      cell: (item) => (
        <span className="block max-w-[200px] truncate text-neutral-700" title={item.composition ?? ''}>
          {item.composition || '--'}
        </span>
      ),
    },
    {
      key: 'manufacturer',
      header: 'Manufacturer',
      icon: 'fa-industry',
      cell: (item) => (
        <span className="block max-w-[160px] truncate text-neutral-700">
          {item.manufacturer || '--'}
        </span>
      ),
    },
    {
      key: 'unit',
      header: 'Unit',
      icon: 'fa-ruler',
      widthClassName: 'w-[90px]',
      cell: (item) => <span className="text-neutral-600">{item.unit || '--'}</span>,
    },
    {
      key: 'total_quantity',
      header: 'In Stock',
      icon: 'fa-boxes-stacked',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (item) => {
        const quantity = Number(item.total_quantity) || 0;
        const reorder = Number(item.reorder_level) || 0;
        const short = quantity <= reorder;
        return (
          <div className="text-right">
            <span
              className={`font-mono text-[13px] font-bold ${
                quantity <= 0 ? 'text-rose-600' : short ? 'text-amber-600' : 'text-neutral-900'
              }`}
            >
              {formatCount(quantity)}
            </span>
            <p className="text-[10px] text-neutral-500">
              {item.batch_count ? `${formatCount(item.batch_count)} batch(es)` : 'No batches'}
            </p>
          </div>
        );
      },
    },
    {
      key: 'reorder_level',
      header: 'Reorder At',
      icon: 'fa-arrow-down-short-wide',
      align: 'right',
      widthClassName: 'w-[100px]',
      cell: (item) => (
        <span className="font-mono text-[12px] text-neutral-600">
          {formatCount(item.reorder_level)}
        </span>
      ),
    },
    {
      key: 'stock_status',
      header: 'Stock Status',
      icon: 'fa-circle-half-stroke',
      widthClassName: 'w-[140px]',
      cell: (item) => <StockStatusBadge status={resolveStockStatus(item)} />,
    },
    {
      key: 'nearest_expiry',
      header: 'Nearest Expiry',
      icon: 'fa-hourglass-end',
      widthClassName: 'w-[170px]',
      cell: (item) =>
        item.nearest_expiry ? (
          <ExpiryChip expiry={item.nearest_expiry} withDate />
        ) : (
          <span className="text-[11px] text-neutral-400">--</span>
        ),
    },
  ];

  const renderRowActions = (item: HmsInventoryItem) => (
    <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => {
          setReceiveItem(item);
          setReceiveOpen(true);
        }}
        title="Receive stock"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-primary"
      >
        <i className="fa-solid fa-truck-ramp-box text-[11px]" aria-hidden />
        <span className="sr-only">Receive stock for {item.name}</span>
      </button>
      <button
        type="button"
        onClick={() => {
          setEditing(item);
          setItemModalOpen(true);
        }}
        title="Edit item"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-primary"
      >
        <i className="fa-solid fa-pen text-[11px]" aria-hidden />
        <span className="sr-only">Edit {item.name}</span>
      </button>
      <button
        type="button"
        onClick={() => navigate(`/hospital/pharmacy/items/${item.id}`)}
        title="Open item"
        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-300 bg-white text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-primary"
      >
        <i className="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden />
        <span className="sr-only">Open {item.name}</span>
      </button>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Pharmacy Inventory"
        subtitle={`${formatCount(total)} item${total === 1 ? '' : 's'} in the master, with live stock`}
        icon="fa-solid fa-pills"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Pharmacy' },
          { label: 'Inventory' },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/hospital/pharmacy/low-stock')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <i className="fa-solid fa-triangle-exclamation text-[11px]" aria-hidden />
              Low Stock
            </button>
            <button
              type="button"
              onClick={() => {
                setReceiveItem(null);
                setReceiveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary-100"
            >
              <i className="fa-solid fa-truck-ramp-box text-[11px]" aria-hidden />
              Receive Stock
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setItemModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark"
            >
              <i className="fa-solid fa-plus text-[11px]" aria-hidden />
              Add Item
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Items" value={formatCount(total)} icon="fa-boxes-stacked" />
        <StatTile
          label="Units on this page"
          value={formatCount(stats.units)}
          icon="fa-cubes"
          accentClass="bg-sky-50 text-sky-600"
        />
        <StatTile
          label="Low stock"
          value={formatCount(stats.low)}
          icon="fa-triangle-exclamation"
          accentClass="bg-amber-50 text-amber-600"
          hint="On this page"
        />
        <StatTile
          label="Out of stock"
          value={formatCount(stats.out)}
          icon="fa-circle-xmark"
          accentClass="bg-rose-50 text-rose-600"
          hint="On this page"
        />
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search item, composition or maker..."
        statusValue={stockStatus}
        onStatusChange={setStockStatus}
        statusOptions={[
          { value: 'all', label: 'All Stock Levels' },
          ...STOCK_STATUSES.map((value) => ({ value, label: stockStatusLabel(value) })),
        ]}
        selectFilters={[
          {
            id: 'category',
            label: 'Filter by category',
            value: category,
            onChange: setCategory,
            allLabel: 'All Categories',
            options: INVENTORY_CATEGORIES.map((value) => ({
              value,
              label: categoryLabel(value),
            })),
          },
        ]}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <DataTable<HmsInventoryItem>
        title="Item Master"
        subtitle={`Page ${page} of ${totalPages}`}
        data={items}
        columns={columns}
        loading={loading}
        onRowClick={(item) => navigate(`/hospital/pharmacy/items/${item.id}`)}
        rowActions={renderRowActions}
        rowActionsHeader="Actions"
        rowActionsClassName="text-right"
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        stickyHeader
        striped
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-pills"
            title={hasActiveFilters ? 'No items match these filters' : 'The item master is empty'}
            description={
              hasActiveFilters
                ? 'Clear a filter to see the rest of the inventory.'
                : 'Add the medicines and supplies your pharmacy stocks.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : 'Add the first item'}
            onAction={() => {
              if (hasActiveFilters) {
                resetFilters();
                return;
              }
              setEditing(null);
              setItemModalOpen(true);
            }}
          />
        }
      />

      <Pagination
        page={page}
        total={total}
        limit={PAGE_SIZE}
        loading={loading}
        onPageChange={setPage}
      />

      <InventoryItemFormModal
        open={itemModalOpen}
        item={editing}
        onClose={() => {
          setItemModalOpen(false);
          setEditing(null);
        }}
        onSaved={() => void load()}
      />

      <ReceiveStockModal
        open={receiveOpen}
        initialItem={receiveItem}
        onClose={() => {
          setReceiveOpen(false);
          setReceiveItem(null);
        }}
        onReceived={() => void load()}
      />
    </div>
  );
}
