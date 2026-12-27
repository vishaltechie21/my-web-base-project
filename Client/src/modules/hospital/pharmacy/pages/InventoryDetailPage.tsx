/** One inventory item: what it is, which batches hold its stock and what has
 *  moved in and out of it lately. */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import { EntryPanel } from '@shared/components/workbench';
import EmptyState from '@shared/components/ui/EmptyState';
import StatusBadge from '@shared/components/ui/StatusBadge';
import Loader from '@shared/components/Loader';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryBatch, HmsInventoryItem, HmsStockMovement } from '@hospital/types';
import {
  ExpiryChip,
  MovementTypeChip,
  SignedQuantity,
  StockStatusBadge,
} from '@hospital/pharmacy/components/PharmacyChips';
import InventoryItemFormModal from '@hospital/pharmacy/components/InventoryItemFormModal';
import ReceiveStockModal from '@hospital/pharmacy/components/ReceiveStockModal';
import StockAdjustModal from '@hospital/pharmacy/components/StockAdjustModal';
import BatchLabelsModal from '@hospital/pharmacy/components/BatchLabelsModal';
import { Button } from '@shared/components/ui/Button';
import { usePermissions } from '@core/auth/permissions-context';
import {
  batchValue,
  categoryLabel,
  errorMessage,
  expiryMeta,
  formatCount,
  formatDate,
  formatDateTime,
  formatMoney,
  resolveStockStatus,
  shortId,
} from '@hospital/pharmacy/components/pharmacyFormat';

/** Some deployments nest the item's batches in the detail response. */
interface ItemWithBatches extends HmsInventoryItem {
  batches?: HmsInventoryBatch[];
}

/** Fallback window when batches are not nested: the only batch endpoint the
 *  API client exposes is the expiring-soon one, so it is asked for a wide span. */
const BATCH_FALLBACK_DAYS = 1825;
const MOVEMENT_LIMIT = 15;

export default function InventoryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [item, setItem] = useState<HmsInventoryItem | null>(null);
  const [batches, setBatches] = useState<HmsInventoryBatch[]>([]);
  const [batchesFromFallback, setBatchesFromFallback] = useState(false);
  const [movements, setMovements] = useState<HmsStockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [adjusting, setAdjusting] = useState<HmsInventoryBatch | null>(null);
  const [labelling, setLabelling] = useState<HmsInventoryBatch | null>(null);
  const canAdjust = usePermissions().hasPermission('adjust_hospital_stock');

  const load = useCallback(async () => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const detail = (await hospitalPharmacyApi.getItem(id)) as ItemWithBatches | null;
      if (!detail) {
        setNotFound(true);
        return;
      }
      setItem(detail);
      setNotFound(false);

      if (Array.isArray(detail.batches)) {
        setBatches(detail.batches);
        setBatchesFromFallback(false);
      } else {
        const expiring = await hospitalPharmacyApi.expiring(BATCH_FALLBACK_DAYS);
        setBatches((expiring?.data ?? []).filter((batch) => batch.item_id === id));
        setBatchesFromFallback(true);
      }
    } catch (err) {
      toast.error(errorMessage(err));
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const loadMovements = useCallback(async () => {
    if (!id) return;
    try {
      const result = await hospitalPharmacyApi.movements({
        itemId: id,
        limit: MOVEMENT_LIMIT,
        sortBy: 'created_at',
        sortOrder: 'desc',
      });
      setMovements(result?.data ?? []);
    } catch (err) {
      toast.error(errorMessage(err));
      setMovements([]);
    }
  }, [id]);

  useEffect(() => {
    void load();
    void loadMovements();
  }, [load, loadMovements]);

  const sortedBatches = useMemo(
    () =>
      [...batches].sort((a, b) => {
        // First to expire first, undated batches last.
        if (!a.expiry_date) return 1;
        if (!b.expiry_date) return -1;
        return a.expiry_date.localeCompare(b.expiry_date);
      }),
    [batches],
  );

  const stats = useMemo(() => {
    const onHand = sortedBatches.reduce(
      (sum, batch) => sum + (Number(batch.quantity_on_hand) || 0),
      0,
    );
    const value = sortedBatches.reduce((sum, batch) => sum + batchValue(batch), 0);
    const expired = sortedBatches.filter(
      (batch) => expiryMeta(batch.expiry_date).level === 'expired',
    ).length;
    const nearExpiry = sortedBatches.filter((batch) =>
      ['critical', 'warning'].includes(expiryMeta(batch.expiry_date).level),
    ).length;
    const nearest = sortedBatches.find((batch) => Boolean(batch.expiry_date));
    return { onHand, value, expired, nearExpiry, nearest };
  }, [sortedBatches]);

  const batchColumns: DataTableColumn<HmsInventoryBatch>[] = [
    {
      key: 'batch_number',
      header: 'Batch',
      icon: 'fa-barcode',
      cell: (batch) => (
        <span className="font-mono text-[12px] font-bold text-neutral-900">
          {batch.batch_number}
        </span>
      ),
    },
    {
      key: 'expiry_date',
      header: 'Expiry',
      icon: 'fa-hourglass-end',
      widthClassName: 'w-[190px]',
      cell: (batch) => <ExpiryChip expiry={batch.expiry_date} withDate />,
    },
    {
      key: 'quantity_on_hand',
      header: 'Qty on Hand',
      icon: 'fa-boxes-stacked',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (batch) => (
        <span
          className={`font-mono text-[13px] font-bold ${
            (Number(batch.quantity_on_hand) || 0) <= 0 ? 'text-neutral-400' : 'text-neutral-900'
          }`}
        >
          {formatCount(batch.quantity_on_hand)}
        </span>
      ),
    },
    {
      key: 'cost_price',
      header: 'Cost',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (batch) => <span className="text-neutral-700">{formatMoney(batch.cost_price)}</span>,
    },
    {
      key: 'mrp',
      header: 'MRP',
      icon: 'fa-tag',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (batch) => (
        <span className="font-semibold text-neutral-900">{formatMoney(batch.mrp)}</span>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier',
      icon: 'fa-truck',
      cell: (batch) => (
        <span className="block max-w-[160px] truncate text-neutral-700">
          {batch.supplier || '--'}
        </span>
      ),
    },
    {
      key: 'received_on',
      header: 'Received',
      icon: 'fa-calendar-check',
      widthClassName: 'w-[120px]',
      cell: (batch) => (
        <span className="whitespace-nowrap text-[11px] text-neutral-600">
          {formatDate(batch.received_on)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      icon: 'fa-circle-half-stroke',
      widthClassName: 'w-[140px]',
      cell: (batch) => <StockStatusBadge status={batch.status} />,
    },
  ];

  const movementColumns: DataTableColumn<HmsStockMovement>[] = [
    {
      key: 'created_at',
      header: 'When',
      icon: 'fa-clock',
      widthClassName: 'w-[180px]',
      cell: (movement) => (
        <span className="whitespace-nowrap text-neutral-700">
          {formatDateTime(movement.created_at)}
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
      widthClassName: 'w-[110px]',
      cell: (movement) => (
        <SignedQuantity quantity={movement.quantity} unit={item?.unit ?? undefined} />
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
      key: 'batch_id',
      header: 'Batch',
      icon: 'fa-barcode',
      widthClassName: 'w-[120px]',
      cell: (movement) => (
        <span className="font-mono text-[11px] text-neutral-500">
          {shortId(movement.batch_id)}
        </span>
      ),
    },
    {
      key: 'notes',
      header: 'Reference',
      icon: 'fa-link',
      cell: (movement) => (
        <span className="block max-w-[220px] truncate text-[11px] text-neutral-600">
          {movement.notes || movement.reference_type || '--'}
        </span>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl pt-10">
        <Loader embedded label="Loading item..." />
      </div>
    );
  }

  if (notFound || !item) {
    return (
      <div className="mx-auto w-full max-w-7xl pt-6">
        <EmptyState
          icon="fa-circle-question"
          title="Item not found"
          description="This inventory item may have been removed, or the link is out of date."
          actionLabel="Back to inventory"
          onAction={() => navigate('/hospital/pharmacy/items')}
        />
      </div>
    );
  }

  const details: Array<{ label: string; value: string }> = [
    { label: 'Category', value: categoryLabel(item.category) },
    { label: 'SKU', value: item.sku || '--' },
    { label: 'Composition', value: item.composition || '--' },
    { label: 'Manufacturer', value: item.manufacturer || '--' },
    { label: 'Dispensing unit', value: item.unit || '--' },
    {
      label: 'Pack',
      value:
        item.units_per_strip || item.strips_per_box
          ? `${item.units_per_strip ?? '--'} per strip · ${item.strips_per_box ?? '--'} strips per box`
          : '--',
    },
    { label: 'Barcode', value: item.barcode || '--' },
    { label: 'Rack', value: item.rack_location || '--' },
    { label: 'Schedule', value: item.schedule_type && item.schedule_type !== 'none' ? item.schedule_type : '--' },
    { label: 'Reorder level', value: formatCount(item.reorder_level) },
    { label: 'GST', value: `${item.gst_rate ?? 0}%` },
    { label: 'HSN code', value: item.hsn_code || '--' },
    { label: 'Prescription', value: item.is_prescription_required ? 'Required' : 'Not required' },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title={item.name}
        subtitle={[item.composition, item.manufacturer].filter(Boolean).join(' · ') || 'Inventory item'}
        icon="fa-solid fa-prescription-bottle-medical"
        onBack={() => navigate('/hospital/pharmacy/items')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
            >
              <i className="fa-solid fa-pen text-[11px]" aria-hidden />
              Edit Item
            </button>
            <button
              type="button"
              onClick={() => setReceiveOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark"
            >
              <i className="fa-solid fa-truck-ramp-box text-[11px]" aria-hidden />
              Receive Stock
            </button>
          </div>
        }
      />

      <EntryPanel open={editOpen || receiveOpen}>
        <InventoryItemFormModal
          open={editOpen}
          item={item}
          onClose={() => setEditOpen(false)}
          onSaved={(saved) => setItem(saved)}
        />
        <ReceiveStockModal
          open={receiveOpen}
          initialItem={item}
          onClose={() => setReceiveOpen(false)}
          onReceived={() => {
            void load();
            void loadMovements();
          }}
        />
      </EntryPanel>
      {adjusting && (
        <StockAdjustModal
          batch={adjusting}
          itemName={item.name}
          unit={item.unit}
          onClose={() => setAdjusting(null)}
          onSaved={() => {
            void load();
            void loadMovements();
          }}
        />
      )}
      {labelling?.label_no !== undefined && (
        <BatchLabelsModal
          batches={[
            {
              ...labelling,
              label_no: labelling.label_no,
              name: item.name,
              unit: item.unit,
              units_per_strip: item.units_per_strip,
              suggested: Math.ceil(Number(labelling.quantity_on_hand) / (item.units_per_strip || 1)) || 1,
            },
          ]}
          onClose={() => setLabelling(null)}
        />
      )}

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile
          label="On hand"
          value={`${formatCount(item.total_quantity ?? stats.onHand)} ${item.unit ?? ''}`.trim()}
          icon="fa-boxes-stacked"
          hint={`Reorder at ${formatCount(item.reorder_level)}`}
        />
        <StatTile
          label="Batches"
          value={formatCount(item.batch_count ?? sortedBatches.length)}
          icon="fa-layer-group"
          accentClass="bg-sky-50 text-sky-600"
          hint={stats.expired > 0 ? `${stats.expired} expired` : 'None expired'}
        />
        <StatTile
          label="Nearest expiry"
          value={stats.nearest ? formatDate(stats.nearest.expiry_date) : '--'}
          icon="fa-hourglass-end"
          accentClass={
            stats.nearExpiry > 0 ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
          }
          hint={stats.nearExpiry > 0 ? `${stats.nearExpiry} batch(es) expiring soon` : undefined}
        />
        <StatTile
          label="Stock value"
          value={formatMoney(stats.value)}
          icon="fa-indian-rupee-sign"
          accentClass="bg-primary-50 text-primary"
          hint="At cost price"
        />
      </div>

      <div className="rounded-xl border border-neutral-200/80 bg-white p-4 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <StockStatusBadge status={resolveStockStatus(item)} size="md" />
          <StatusBadge status={item.is_active === false ? 'inactive' : 'active'} />
          {item.is_prescription_required && (
            <StatusBadge tone="purple" label="Prescription only" />
          )}
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
          {details.map((detail) => (
            <div key={detail.label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                {detail.label}
              </dt>
              <dd className="truncate text-sm font-semibold text-neutral-800" title={detail.value}>
                {detail.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <DataTable<HmsInventoryBatch>
        title="Batches"
        subtitle={
          batchesFromFallback
            ? 'Batches with a recorded expiry date, first to expire first'
            : 'First to expire first -- dispensing follows the same order'
        }
        data={sortedBatches}
        columns={batchColumns}
        rowClassName={(batch) => expiryMeta(batch.expiry_date).rowClass}
        rowActions={(batch) => (
          <div className="flex justify-end gap-1.5">
            {batch.label_no !== undefined && (
              <Button variant="secondary" size="xs" iconOnly icon="fa-solid fa-barcode" aria-label={`Print stickers for ${batch.batch_number}`} onClick={() => setLabelling(batch)} />
            )}
            {canAdjust && (
              <Button variant="secondary" size="xs" iconOnly icon="fa-solid fa-sliders" aria-label={`Adjust ${batch.batch_number}`} onClick={() => setAdjusting(batch)} />
            )}
          </div>
        )}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={50}
        stickyHeader
        emptyState={
          <EmptyState
            icon="fa-layer-group"
            title="No batches in stock"
            description="Receive a batch to start tracking stock, expiry and value for this item."
            actionLabel="Receive stock"
            onAction={() => setReceiveOpen(true)}
          />
        }
      />

      <DataTable<HmsStockMovement>
        title="Recent Stock Movements"
        subtitle={`Last ${MOVEMENT_LIMIT} entries for this item`}
        data={movements}
        columns={movementColumns}
        showSearch={false}
        showItemsPerPageSelector={false}
        defaultItemsPerPage={MOVEMENT_LIMIT}
        headerActions={
          <button
            type="button"
            onClick={() => navigate('/hospital/pharmacy/movements')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            <i className="fa-solid fa-list text-[11px]" aria-hidden />
            Full ledger
          </button>
        }
        emptyState={
          <EmptyState
            icon="fa-arrow-right-arrow-left"
            title="Nothing has moved yet"
            description="Purchases, dispenses and adjustments for this item will appear here."
            compact
          />
        }
      />


    </div>
  );
}
