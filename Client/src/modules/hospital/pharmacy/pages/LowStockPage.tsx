/** Items at or below their reorder level, with the shortfall spelled out. */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntryPanel } from '@shared/components/workbench';
import EmptyState from '@shared/components/ui/EmptyState';
import FilterBar from '@shared/components/ui/FilterBar';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryItem } from '@hospital/types';
import {
  ExpiryChip,
  StockStatusBadge,
} from '@hospital/pharmacy/components/PharmacyChips';
import ReceiveStockModal from '@hospital/pharmacy/components/ReceiveStockModal';
import {
  INVENTORY_CATEGORIES,
  categoryLabel,
  errorMessage,
  formatCount,
  resolveStockStatus,
  shortfallOf,
} from '@hospital/pharmacy/components/pharmacyFormat';
import { Button } from '@shared/components/ui/Button';
import { WhatsAppButton } from '@shared/components/ui';
import { usePrintFormat } from '@shared/print';

/** Twice the reorder level lasts until the next order. */
const orderQuantity = (item: HmsInventoryItem) =>
  Math.max(1, Math.ceil(Number(item.reorder_level) * 2 - (Number(item.total_quantity) || 0)));

export default function LowStockPage() {
  const navigate = useNavigate();
  const hospitalName = usePrintFormat('default').name;

  const [items, setItems] = useState<HmsInventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [receiveItem, setReceiveItem] = useState<HmsInventoryItem | null>(null);
  const [receiveOpen, setReceiveOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await hospitalPharmacyApi.lowStock({ limit: 1000 });
      setItems(result?.data ?? []);
    } catch (err) {
      toast.error(errorMessage(err));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items
      .filter((item) => {
        if (category !== 'all' && item.category !== category) return false;
        if (!query) return true;
        return [item.name, item.composition, item.manufacturer, item.sku]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(query));
      })
      .sort((a, b) => shortfallOf(b) - shortfallOf(a));
  }, [items, search, category]);

  const stats = useMemo(() => {
    const out = items.filter((item) => (Number(item.total_quantity) || 0) <= 0).length;
    const shortfallUnits = items.reduce((sum, item) => sum + shortfallOf(item), 0);
    return { out, shortfallUnits };
  }, [items]);

  const openReceive = (item: HmsInventoryItem) => {
    setReceiveItem(item);
    setReceiveOpen(true);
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
            {[item.composition, item.manufacturer].filter(Boolean).join(' · ') ||
              categoryLabel(item.category)}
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
      key: 'total_quantity',
      header: 'In Stock',
      icon: 'fa-boxes-stacked',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (item) => {
        const quantity = Number(item.total_quantity) || 0;
        return (
          <span
            className={`font-mono text-[13px] font-bold ${
              quantity <= 0 ? 'text-rose-600' : 'text-amber-600'
            }`}
          >
            {formatCount(quantity)}
            <span className="ml-1 font-sans text-[10px] font-semibold text-neutral-500">
              {item.unit}
            </span>
          </span>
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
      key: 'shortfall',
      header: 'Shortfall',
      icon: 'fa-arrow-trend-down',
      align: 'right',
      widthClassName: 'w-[120px]',
      cell: (item) => {
        const shortfall = shortfallOf(item);
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[12px] font-bold ${
              shortfall > 0 ? 'bg-rose-50 text-rose-700' : 'bg-neutral-100 text-neutral-500'
            }`}
          >
            {shortfall > 0 ? `-${formatCount(shortfall)}` : '0'}
          </span>
        );
      },
    },
    {
      key: 'stock_status',
      header: 'Status',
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
        onClick={() => openReceive(item)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark"
      >
        <i className="fa-solid fa-truck-ramp-box text-[10px]" aria-hidden />
        <span className="hidden sm:inline">Receive</span>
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

  const hasActiveFilters = Boolean(search || category !== 'all');

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Low Stock"
        subtitle="Items at or below their reorder level -- order these before they run out"
        icon="fa-solid fa-triangle-exclamation"
        actions={
          <div className="flex items-center gap-2">
            {filtered.length > 0 && (
              <WhatsAppButton
                label="Send order"
                message={() =>
                  [
                    `Order from ${hospitalName || 'our pharmacy'}:`,
                    ...filtered.map((item) => `- ${item.name}: ${formatCount(orderQuantity(item))} ${item.unit}`),
                    'Please confirm the rate and delivery date.',
                  ].join('\n')
                }
              />
            )}
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              icon={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`}
              aria-label="Refresh"
              onClick={() => void load()}
              disabled={loading}
            />
            <button
              type="button"
              onClick={() => {
                setReceiveItem(null);
                setReceiveOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark"
            >
              <i className="fa-solid fa-truck-ramp-box text-[11px]" aria-hidden />
              Receive Stock
            </button>
          </div>
        }
      />

      <EntryPanel open={receiveOpen}>
        <ReceiveStockModal
          open={receiveOpen}
          initialItem={receiveItem}
          onClose={() => {
            setReceiveOpen(false);
            setReceiveItem(null);
          }}
          onReceived={() => void load()}
        />
      </EntryPanel>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile
          label="Items to reorder"
          value={formatCount(items.length)}
          icon="fa-cart-plus"
          accentClass="bg-amber-50 text-amber-600"
        />
        <StatTile
          label="Out of stock"
          value={formatCount(stats.out)}
          icon="fa-circle-xmark"
          accentClass="bg-rose-50 text-rose-600"
          hint="Nothing on the shelf"
        />
        <StatTile
          label="Units short"
          value={formatCount(stats.shortfallUnits)}
          icon="fa-arrow-trend-down"
          accentClass="bg-sky-50 text-sky-600"
          hint="To reach reorder levels"
        />
      </div>

      <FilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search item, composition or maker..."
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
        onReset={() => {
          setSearch('');
          setCategory('all');
        }}
      />

      <DataTable<HmsInventoryItem>
        title="Below Reorder Level"
        subtitle="Biggest shortfall first"
        data={filtered}
        columns={columns}
        loading={loading}
        onRowClick={(item) => navigate(`/hospital/pharmacy/items/${item.id}`)}
        rowActions={renderRowActions}
        rowActionsHeader="Actions"
        rowActionsClassName="text-right"
        rowClassName={(item) => ((Number(item.total_quantity) || 0) <= 0 ? 'bg-rose-50/40' : '')}
        showSearch={false}
        defaultItemsPerPage={25}
        itemsPerPageOptions={[10, 25, 50, 100]}
        stickyHeader
        striped
        emptyState={
          <EmptyState
            icon="fa-circle-check"
            title={hasActiveFilters ? 'No matches in the low stock list' : 'Stock levels look fine'}
            description={
              hasActiveFilters
                ? 'Clear a filter to see everything that needs reordering.'
                : 'Nothing is at or below its reorder level right now.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : 'Open inventory'}
            onAction={() => {
              if (hasActiveFilters) {
                setSearch('');
                setCategory('all');
                return;
              }
              navigate('/hospital/pharmacy/items');
            }}
          />
        }
      />

    </div>
  );
}
