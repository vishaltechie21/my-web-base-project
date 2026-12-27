/** Batches running out of shelf life, with the money at risk if they are not used. */
import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import DataTable, { type DataTableColumn } from '@shared/components/ui/DataTable';
import PageHeader from '@shared/components/ui/PageHeader';
import EmptyState from '@shared/components/ui/EmptyState';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryBatch } from '@hospital/types';
import { ExpiryChip } from '@hospital/pharmacy/components/PharmacyChips';
import {
  EXPIRY_WINDOWS,
  type ExpiryWindow,
  batchValue,
  errorMessage,
  expiryMeta,
  formatCount,
  formatDate,
  formatMoney,
} from '@hospital/pharmacy/components/pharmacyFormat';
import { Button } from '@shared/components/ui/Button';
import { WhatsAppButton } from '@shared/components/ui';
import { usePermissions } from '@core/auth/permissions-context';
import { usePrintFormat } from '@shared/print';
import StockAdjustModal from '@hospital/pharmacy/components/StockAdjustModal';
import PurchaseReturnModal from '@hospital/pharmacy/purchases/PurchaseReturnModal';

export default function ExpiringStockPage() {
  const navigate = useNavigate();

  const { hasPermission } = usePermissions();
  const canReturn = hasPermission('manage_hospital_pharmacy');
  const canWriteOff = hasPermission('adjust_hospital_stock');
  const hospitalName = usePrintFormat('default').name;
  const [returning, setReturning] = useState<HmsInventoryBatch[] | null>(null);
  const [writingOff, setWritingOff] = useState<HmsInventoryBatch | null>(null);
  const [days, setDays] = useState<ExpiryWindow>(90);
  const [batches, setBatches] = useState<HmsInventoryBatch[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await hospitalPharmacyApi.expiring(days);
      setBatches(result?.data ?? []);
    } catch (err) {
      toast.error(errorMessage(err));
      setBatches([]);
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  // First to expire first; batches with no expiry date sink to the bottom.
  const sorted = useMemo(
    () =>
      [...batches].sort((a, b) => {
        if (!a.expiry_date) return 1;
        if (!b.expiry_date) return -1;
        return a.expiry_date.localeCompare(b.expiry_date);
      }),
    [batches],
  );

  const stats = useMemo(() => {
    const units = batches.reduce((sum, batch) => sum + (Number(batch.quantity_on_hand) || 0), 0);
    const value = batches.reduce((sum, batch) => sum + batchValue(batch), 0);
    const expired = batches.filter(
      (batch) => expiryMeta(batch.expiry_date).level === 'expired',
    ).length;
    const within30 = batches.filter((batch) => {
      const meta = expiryMeta(batch.expiry_date);
      return meta.days !== null && meta.days >= 0 && meta.days <= 30;
    }).length;
    return { units, value, expired, within30 };
  }, [batches]);

  const columns: DataTableColumn<HmsInventoryBatch>[] = [
    {
      key: 'item_name',
      header: 'Item',
      icon: 'fa-pills',
      cell: (batch) => (
        <span className="font-semibold text-neutral-900">{batch.item_name || '--'}</span>
      ),
    },
    {
      key: 'batch_number',
      header: 'Batch',
      icon: 'fa-barcode',
      widthClassName: 'w-[130px]',
      cell: (batch) => (
        <span className="font-mono text-[12px] font-bold text-neutral-700">
          {batch.batch_number}
        </span>
      ),
    },
    {
      key: 'expiry_date',
      header: 'Expiry',
      icon: 'fa-calendar-xmark',
      widthClassName: 'w-[120px]',
      cell: (batch) => (
        <span className="whitespace-nowrap font-semibold text-neutral-800">
          {formatDate(batch.expiry_date)}
        </span>
      ),
    },
    {
      key: 'days_remaining',
      header: 'Days Left',
      icon: 'fa-hourglass-half',
      widthClassName: 'w-[150px]',
      cell: (batch) => <ExpiryChip expiry={batch.expiry_date} />,
    },
    {
      key: 'quantity_on_hand',
      header: 'Qty on Hand',
      icon: 'fa-boxes-stacked',
      align: 'right',
      widthClassName: 'w-[110px]',
      cell: (batch) => (
        <span className="font-mono text-[13px] font-bold text-neutral-900">
          {formatCount(batch.quantity_on_hand)}
        </span>
      ),
    },
    {
      key: 'cost_price',
      header: 'Cost',
      icon: 'fa-indian-rupee-sign',
      align: 'right',
      widthClassName: 'w-[100px]',
      cell: (batch) => <span className="text-neutral-700">{formatMoney(batch.cost_price)}</span>,
    },
    {
      key: 'value_at_risk',
      header: 'Value at Risk',
      icon: 'fa-sack-xmark',
      align: 'right',
      widthClassName: 'w-[130px]',
      cell: (batch) => {
        const meta = expiryMeta(batch.expiry_date);
        return (
          <span
            className={`font-bold ${
              meta.level === 'expired' || meta.level === 'critical'
                ? 'text-rose-600'
                : meta.level === 'warning'
                  ? 'text-amber-600'
                  : 'text-neutral-900'
            }`}
          >
            {formatMoney(batchValue(batch))}
          </span>
        );
      },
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
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 pb-6 pt-2">
      <PageHeader
        title="Expiring Stock"
        subtitle={`Batches expiring within ${days} days, first to expire first`}
        icon="fa-solid fa-hourglass-end"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5"
              role="group"
              aria-label="Expiry window"
            >
              {EXPIRY_WINDOWS.map((window) => (
                <button
                  key={window}
                  type="button"
                  onClick={() => setDays(window)}
                  aria-pressed={days === window}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    days === window
                      ? 'bg-primary text-white shadow-2xs'
                      : 'text-neutral-600 hover:bg-neutral-50'
                  }`}
                >
                  {window}d
                </button>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              icon={`fa-solid fa-rotate ${loading ? 'fa-spin' : ''}`}
              aria-label="Refresh"
              onClick={() => void load()}
              disabled={loading}
            />
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile
          label="Batches"
          value={formatCount(batches.length)}
          icon="fa-layer-group"
          hint={`Within ${days} days`}
        />
        <StatTile
          label="Expiring in 30 days"
          value={formatCount(stats.within30)}
          icon="fa-clock"
          accentClass="bg-amber-50 text-amber-600"
        />
        <StatTile
          label="Already expired"
          value={formatCount(stats.expired)}
          icon="fa-ban"
          accentClass="bg-rose-50 text-rose-600"
          hint="Write these off"
        />
        <StatTile
          label="Value at risk"
          value={formatMoney(stats.value)}
          icon="fa-sack-xmark"
          accentClass="bg-primary-50 text-primary"
          hint={`${formatCount(stats.units)} units at cost`}
        />
      </div>

      <DataTable<HmsInventoryBatch>
        title="Expiring Batches"
        subtitle={`${formatCount(sorted.length)} batch(es) · ${formatMoney(stats.value)} at risk`}
        data={sorted}
        columns={columns}
        loading={loading}
        onRowClick={(batch) => navigate(`/hospital/pharmacy/items/${batch.item_id}`)}
        bulkActions={
          canReturn
            ? [{ label: 'Return to supplier', icon: 'fa-solid fa-truck-arrow-right', onClick: (chosen: HmsInventoryBatch[]) => setReturning(chosen) }]
            : undefined
        }
        headerActions={
          sorted.length > 0 && (
            <WhatsAppButton
              label="Send list"
              message={() =>
                [
                  `Near-expiry stock at ${hospitalName || 'our pharmacy'}:`,
                  ...sorted.map((batch) => `- ${batch.item_name}, batch ${batch.batch_number}, exp ${formatDate(batch.expiry_date, 'MM/yy')}: ${formatCount(batch.quantity_on_hand)}`),
                  'Can you take these back?',
                ].join('\n')
              }
            />
          )
        }
        rowActions={(batch) => (
          <div className="flex justify-end gap-1.5">
            {canReturn && <Button variant="secondary" size="xs" onClick={() => setReturning([batch])}>Return</Button>}
            {canWriteOff && <Button variant="secondary" size="xs" onClick={() => setWritingOff(batch)}>Write off</Button>}
          </div>
        )}
        rowClassName={(batch) => expiryMeta(batch.expiry_date).rowClass}
        showSearch
        searchPlaceholder="Search item, batch or supplier..."
        searchKeys={['item_name', 'batch_number', 'supplier']}
        defaultItemsPerPage={25}
        itemsPerPageOptions={[10, 25, 50, 100]}
        stickyHeader
        striped
        emptyState={
          <EmptyState
            icon="fa-circle-check"
            title="Nothing expiring in this window"
            description={`No batches expire within ${days} days. Try a wider window to look further ahead.`}
            actionLabel={days === 180 ? undefined : 'Look 180 days ahead'}
            onAction={days === 180 ? undefined : () => setDays(180)}
          />
        }
      />
      {returning && (
        <PurchaseReturnModal
          returnAll
          batches={returning.map((batch) => ({ ...batch, name: batch.item_name ?? 'Medicine' }))}
          // Filled in only when every batch came from the same supplier.
          initialSupplierId={returning.every((batch) => batch.supplier_id === returning[0].supplier_id) ? returning[0].supplier_id ?? '' : ''}
          onClose={() => setReturning(null)}
          onSaved={() => {
            setReturning(null);
            void load();
          }}
        />
      )}
      {writingOff && (
        <StockAdjustModal batch={writingOff} itemName={writingOff.item_name ?? 'Medicine'} unit="units" onClose={() => setWritingOff(null)} onSaved={() => void load()} />
      )}
    </div>
  );
}
