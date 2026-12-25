/**
 * Receive a purchased batch into stock. One batch per submission, because the
 * ledger values and expires stock per batch.
 */
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import FormField from '@shared/components/ui/FormField';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryBatch, HmsInventoryItem } from '@hospital/types';
import {
  categoryLabel,
  daysToExpiry,
  errorMessage,
  formatMoney,
  todayInputValue,
  toNumber,
} from './pharmacyFormat';

export interface ReceiveStockModalProps {
  open: boolean;
  onClose: () => void;
  onReceived: (batch: HmsInventoryBatch) => void;
  /** Pre-selects the item when opened from an item screen. */
  initialItem?: HmsInventoryItem | null;
}

interface BatchFormState {
  item_id: string;
  batch_number: string;
  expiry_date: string;
  quantity: string;
  cost_price: string;
  mrp: string;
  supplier: string;
  received_on: string;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

export default function ReceiveStockModal({
  open,
  onClose,
  onReceived,
  initialItem = null,
}: ReceiveStockModalProps) {
  const [items, setItems] = useState<HmsInventoryItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [form, setForm] = useState<BatchFormState>({
    item_id: '',
    batch_number: '',
    expiry_date: '',
    quantity: '',
    cost_price: '',
    mrp: '',
    supplier: '',
    received_on: todayInputValue(),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm({
      item_id: initialItem?.id ?? '',
      batch_number: '',
      expiry_date: '',
      quantity: '',
      cost_price: '',
      mrp: '',
      supplier: '',
      received_on: todayInputValue(),
    });

    let cancelled = false;
    setItemsLoading(true);
    hospitalPharmacyApi
      .listItems({ limit: 500, sortBy: 'name', sortOrder: 'asc' })
      .then((result) => {
        if (cancelled) return;
        const loaded = result?.data ?? [];
        // Keep the pre-selected item available even if it is off the first page.
        const hasInitial = initialItem && loaded.some((row) => row.id === initialItem.id);
        setItems(initialItem && !hasInitial ? [initialItem, ...loaded] : loaded);
      })
      .catch((err: unknown) => {
        if (!cancelled) toast.error(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setItemsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, initialItem]);

  const update = <K extends keyof BatchFormState>(key: K, value: BatchFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const selectedItem = useMemo(
    () => items.find((item) => item.id === form.item_id) ?? null,
    [items, form.item_id],
  );

  const batchValue = toNumber(form.quantity) * toNumber(form.cost_price);
  const expiryDays = daysToExpiry(form.expiry_date || null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.item_id) {
      setError('Pick the item this batch belongs to.');
      return;
    }
    if (!form.batch_number.trim()) {
      setError('A batch number is required -- stock is tracked per batch.');
      return;
    }
    const quantity = toNumber(form.quantity);
    if (quantity <= 0) {
      setError('Quantity received must be greater than zero.');
      return;
    }
    if (toNumber(form.cost_price) < 0 || toNumber(form.mrp) < 0) {
      setError('Prices cannot be negative.');
      return;
    }
    if (expiryDays !== null && expiryDays < 0) {
      setError('That expiry date has already passed. Check the batch before receiving it.');
      return;
    }

    const payload: Partial<HmsInventoryBatch> & { quantity?: number } = {
      item_id: form.item_id,
      batch_number: form.batch_number.trim(),
      expiry_date: form.expiry_date || null,
      quantity,
      cost_price: toNumber(form.cost_price),
      mrp: toNumber(form.mrp),
      supplier: form.supplier.trim() || null,
      received_on: form.received_on || null,
    };

    setSaving(true);
    setError(null);
    try {
      const batch = await hospitalPharmacyApi.receiveStock(payload);
      toast.success(
        `${quantity} ${selectedItem?.unit ?? 'unit'}(s) of ${selectedItem?.name ?? 'stock'} received`,
      );
      onReceived(batch);
      onClose();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[9000] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receive-stock-title"
      onClick={() => !saving && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary">
              <i className="fa-solid fa-truck-ramp-box text-sm" aria-hidden />
            </span>
            <div>
              <h2 id="receive-stock-title" className="text-base font-bold text-neutral-900">
                Receive Stock
              </h2>
              <p className="text-[11px] text-neutral-500">
                Adds a batch and a purchase entry to the ledger
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700"
          >
            <i className="fa-solid fa-xmark text-base" aria-hidden />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-4 py-4 sm:px-5">
            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                <i className="fa-solid fa-circle-exclamation mt-0.5 text-[11px]" aria-hidden />
                <span>{error}</span>
              </div>
            )}

            <FormField
              label="Item"
              required
              htmlFor="batch-item"
              hint={
                selectedItem
                  ? `${categoryLabel(selectedItem.category)} · on hand ${
                      selectedItem.total_quantity ?? 0
                    } ${selectedItem.unit}`
                  : undefined
              }
            >
              <select
                id="batch-item"
                value={form.item_id}
                onChange={(e) => update('item_id', e.target.value)}
                disabled={saving || itemsLoading}
                className={INPUT_CLASS}
                required
              >
                <option value="">{itemsLoading ? 'Loading items...' : 'Select an item'}</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {item.manufacturer ? ` - ${item.manufacturer}` : ''}
                  </option>
                ))}
              </select>
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Batch Number" required htmlFor="batch-number">
                <input
                  id="batch-number"
                  type="text"
                  value={form.batch_number}
                  onChange={(e) => update('batch_number', e.target.value)}
                  placeholder="e.g. B2401-A"
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField
                label="Expiry Date"
                htmlFor="batch-expiry"
                hint={
                  expiryDays === null
                    ? 'Leave blank for stock that does not expire'
                    : expiryDays < 0
                      ? 'This batch has already expired'
                      : `${expiryDays} days of shelf life`
                }
                error={expiryDays !== null && expiryDays < 0 ? 'Already expired' : null}
              >
                <input
                  id="batch-expiry"
                  type="date"
                  value={form.expiry_date}
                  onChange={(e) => update('expiry_date', e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                label="Quantity Received"
                required
                htmlFor="batch-quantity"
                hint={selectedItem ? `In ${selectedItem.unit}` : undefined}
              >
                <input
                  id="batch-quantity"
                  type="number"
                  min={1}
                  step="1"
                  value={form.quantity}
                  onChange={(e) => update('quantity', e.target.value)}
                  placeholder="0"
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField label="Received On" htmlFor="batch-received">
                <input
                  id="batch-received"
                  type="date"
                  value={form.received_on}
                  onChange={(e) => update('received_on', e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Cost Price (₹)" htmlFor="batch-cost" hint="Per unit, pre-tax">
                <input
                  id="batch-cost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.cost_price}
                  onChange={(e) => update('cost_price', e.target.value)}
                  placeholder="0.00"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="MRP (₹)" htmlFor="batch-mrp" hint="Printed price per unit">
                <input
                  id="batch-mrp"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.mrp}
                  onChange={(e) => update('mrp', e.target.value)}
                  placeholder="0.00"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Supplier" htmlFor="batch-supplier" className="sm:col-span-2">
                <input
                  id="batch-supplier"
                  type="text"
                  value={form.supplier}
                  onChange={(e) => update('supplier', e.target.value)}
                  placeholder="Distributor or vendor name"
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-5">
            <div className="text-xs font-semibold text-neutral-600">
              Batch value
              <span className="ml-2 text-base font-bold text-neutral-900">
                {formatMoney(batchValue)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-lg px-3.5 py-2 text-xs font-semibold text-neutral-700 transition-colors hover:bg-neutral-200/70 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:opacity-50"
              >
                <i
                  className={`fa-solid ${saving ? 'fa-circle-notch fa-spin' : 'fa-box-open'} text-[11px]`}
                  aria-hidden
                />
                {saving ? 'Receiving...' : 'Receive Batch'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
