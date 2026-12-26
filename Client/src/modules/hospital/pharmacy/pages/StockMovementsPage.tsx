/** The stock ledger: every purchase, dispense, return and adjustment. */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import FilterBar from '@shared/components/ui/FilterBar';
import { Pagination } from '@shared/components/ui';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryItem, HmsListQuery, HmsStockMovement } from '@hospital/types';
import {
  MovementTypeChip,
  SignedQuantity,
} from '@hospital/pharmacy/components/PharmacyChips';
import {
  MOVEMENT_TYPES,
  errorMessage,
  formatCount,
  formatDateTime,
  formatMoney,
  movementTypeLabel,
  movementValue,
  shortId,
} from '@hospital/pharmacy/components/pharmacyFormat';

const PAGE_SIZE = 25;

export default function StockMovementsPage() {
  const [movements, setMovements] = useState<HmsStockMovement[]>([]);
  const [items, setItems] = useState<HmsInventoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [itemId, setItemId] = useState('all');
  const [movementType, setMovementType] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    let cancelled = false;
    hospitalPharmacyApi
      .listItems({ limit: 500, sortBy: 'name', sortOrder: 'asc' })
      .then((result) => {
        if (!cancelled) setItems(result?.data ?? []);
      })
      .catch((err: unknown) => {
        if (!cancelled) toast.error(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setPage(1);
  }, [itemId, movementType, fromDate, toDate]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query: HmsListQuery = {
        page,
        limit: PAGE_SIZE,
        sortBy: 'created_at',
        sortOrder: 'desc',
      };
      if (itemId !== 'all') query.itemId = itemId;
      if (movementType !== 'all') query.movementType = movementType;
      if (fromDate) query.from = fromDate;
      if (toDate) query.to = toDate;

      const result = await hospitalPharmacyApi.movements(query);
      setMovements(result?.data ?? []);
      setTotal(result?.total ?? 0);
      setTotalPages(Math.max(1, result?.totalPages ?? 1));
    } catch (err) {
      toast.error(errorMessage(err));
      setMovements([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [page, itemId, movementType, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const inUnits = movements
      .filter((movement) => (Number(movement.quantity) || 0) > 0)
      .reduce((sum, movement) => sum + (Number(movement.quantity) || 0), 0);
    const outUnits = movements
      .filter((movement) => (Number(movement.quantity) || 0) < 0)
      .reduce((sum, movement) => sum + Math.abs(Number(movement.quantity) || 0), 0);
    return {
      inUnits,
      outUnits,
      purchased: movementValue(movements, 'purchase'),
      dispensed: movementValue(movements, 'dispense'),
    };
  }, [movements]);

  const unitFor = useCallback(
    (movement: HmsStockMovement) =>
      items.find((item) => item.id === movement.item_id)?.unit ?? undefined,
    [items],
  );

  const hasActiveFilters = Boolean(
    itemId !== 'all' || movementType !== 'all' || fromDate || toDate,
  );

  const resetFilters = () => {
    setItemId('all');
    setMovementType('all');
    setFromDate('');
    setToDate('');
  };

  const columns: DataTableColumn<HmsStockMovement>[] = [
    {
      key: 'created_at',
      header: 'Date',
      icon: 'fa-clock',
      widthClassName: 'w-[180px]',
      cell: (movement) => (
        <span className="whitespace-nowrap text-neutral-700">
          {formatDateTime(movement.created_at)}
        </span>
      ),
    },
    {
      key: 'item_name',
      header: 'Item',
      icon: 'fa-pills',
      cell: (movement) => (
        <span className="font-semibold text-neutral-900">
          {movement.item_name || items.find((item) => item.id === movement.item_id)?.name || '--'}
        </span>
      ),
    },
    {
      key: 'batch_id',
      header: 'Batch',
      icon: 'fa-barcode',
      widthClassName: 'w-[120px]',
      cell: (movement) => (
        <span className="font-mono text-[11px] text-neutral-700">
          {movement.batch_number || shortId(movement.batch_id)}
        </span>
      ),
    },
    {
      key: 'movement_type',
      header: 'Type',
      icon: 'fa-arrows-turn-to-dots',
      widthClassName: 'w-[160px]',
      cell: (movement) => <MovementTypeChip type={movement.movement_type} />,
    },
    {
      key: 'quantity',
      header: 'Quantity',
      icon: 'fa-plus-minus',
      align: 'right',
      widthClassName: 'w-[120px]',
      cell: (movement) => (
        <SignedQuantity quantity={movement.quantity} unit={unitFor(movement)} />
      ),
    },
    {
      key: 'unit_price',
      header: 'Unit Price',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (movement) => (
        <span className="text-neutral-700">{formatMoney(movement.unit_price)}</span>
      ),
    },
    {
      key: 'reference_type',
      header: 'Reference',
      icon: 'fa-link',
      cell: (movement) => (
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold text-neutral-700">
            {movement.reference_label
              ? movement.reference_type === 'prescription'
                ? `Rx ${movement.reference_label}`
                : movement.reference_label
              : movement.reference_type
                ? `${movement.reference_type} ${shortId(movement.reference_id)}`
                : '--'}
          </p>
          {movement.patient_name && (
            <p className="truncate text-[11px] text-neutral-500">{movement.patient_name}</p>
          )}
          {movement.notes && (
            <p className="truncate text-[11px] text-neutral-500" title={movement.notes}>
              {movement.notes}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'performed_by',
      header: 'By',
      icon: 'fa-user',
      widthClassName: 'w-[140px]',
      cell: (movement) => (
        <span className="text-[11px] font-medium text-neutral-700 truncate block">
          {movement.performed_by_name || (movement.performed_by ? shortId(movement.performed_by) : '--')}
        </span>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Stock Movements"
        subtitle={`${formatCount(total)} ledger entr${total === 1 ? 'y' : 'ies'} match the current filters`}
        icon="fa-solid fa-right-left"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Pharmacy' },
          { label: 'Stock Movements' },
        ]}
        actions={
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-60"
          >
            <i
              className={`fa-solid fa-rotate text-[11px] ${loading ? 'fa-spin' : ''}`}
              aria-hidden
            />
            Refresh
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Units in"
          value={`+${formatCount(stats.inUnits)}`}
          icon="fa-arrow-down-to-line"
          accentClass="bg-emerald-50 text-emerald-600"
          hint="On this page"
        />
        <StatTile
          label="Units out"
          value={`-${formatCount(stats.outUnits)}`}
          icon="fa-arrow-up-from-line"
          accentClass="bg-rose-50 text-rose-600"
          hint="On this page"
        />
        <StatTile
          label="Purchased"
          value={formatMoney(stats.purchased)}
          icon="fa-indian-rupee-sign"
          accentClass="bg-primary-50 text-primary"
          hint="At cost price, on this page"
        />
        <StatTile
          label="Dispensed"
          value={formatMoney(stats.dispensed)}
          icon="fa-indian-rupee-sign"
          accentClass="bg-primary-50 text-primary"
          hint="At MRP, on this page"
        />
      </div>

      <FilterBar
        statusValue={movementType}
        onStatusChange={setMovementType}
        statusOptions={[
          { value: 'all', label: 'All Movement Types' },
          ...MOVEMENT_TYPES.map((value) => ({ value, label: movementTypeLabel(value) })),
        ]}
        selectFilters={[
          {
            id: 'item',
            label: 'Filter by item',
            value: itemId,
            onChange: setItemId,
            allLabel: 'All Items',
            options: items.map((item) => ({ value: item.id, label: item.name })),
          },
        ]}
        startDate={fromDate}
        onStartDateChange={setFromDate}
        endDate={toDate}
        onEndDateChange={setToDate}
        hasActiveFilters={hasActiveFilters}
        onReset={resetFilters}
      />

      <DataTable<HmsStockMovement>
        title="Ledger"
        subtitle={`Page ${page} of ${totalPages} · newest first`}
        data={movements}
        columns={columns}
        loading={loading}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={PAGE_SIZE}
        stickyHeader
        striped
        mobileFallback
        emptyState={
          <EmptyState
            icon="fa-right-left"
            title={hasActiveFilters ? 'No movements match these filters' : 'The ledger is empty'}
            description={
              hasActiveFilters
                ? 'Try widening the date range or clearing the item filter.'
                : 'Receiving and dispensing stock will record entries here.'
            }
            actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
            onAction={hasActiveFilters ? resetFilters : undefined}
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
    </div>
  );
}
