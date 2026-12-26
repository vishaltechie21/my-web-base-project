/**
 * Receive a purchased batch into stock. One batch per submission, because the
 * ledger values and expires stock per batch.
 */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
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
import InventoryItemSelect from '@hospital/shared/components/selects/InventoryItemSelect';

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
  const [selectedItem, setSelectedItem] = useState<HmsInventoryItem | null>(initialItem);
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
  const [confirmBelowCost, setConfirmBelowCost] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmBelowCost(false);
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

    setSelectedItem(initialItem);
  }, [open, initialItem]);

  const update = <K extends keyof BatchFormState>(key: K, value: BatchFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const batchValue = toNumber(form.quantity) * toNumber(form.cost_price);
  const expiryDays = daysToExpiry(form.expiry_date || null);
  const mrpBelowCost =
    toNumber(form.cost_price) > 0 &&
    toNumber(form.mrp) > 0 &&
    toNumber(form.mrp) < toNumber(form.cost_price);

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
    if (mrpBelowCost && !confirmBelowCost) {
      setError(
        `MRP (₹${toNumber(form.mrp)}) is lower than Cost Price (₹${toNumber(form.cost_price)}). Check pricing or tick the confirmation box below to proceed.`
      );
      return;
    }

    const payload: Partial<HmsInventoryBatch> & { quantity?: number; confirm_below_cost?: boolean } = {
      item_id: form.item_id,
      batch_number: form.batch_number.trim(),
      expiry_date: form.expiry_date || null,
      quantity,
      cost_price: toNumber(form.cost_price),
      mrp: toNumber(form.mrp),
      supplier: form.supplier.trim() || null,
      received_on: form.received_on || null,
      confirm_below_cost: mrpBelowCost ? confirmBelowCost : undefined,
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
    <Modal
      isOpen={open}
      onClose={onClose}
      title={'Receive stock'}
      subtitle={'Adds a batch and a purchase entry to the ledger'}
      icon="fa-solid fa-truck-ramp-box"
      size="lg"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="receive-stock-form"
          submitLabel={'Receive batch'}
          onCancel={onClose}
          saving={saving}
          icon="fa-solid fa-box-open"
          summary={
            <>
              Batch value <strong className="text-sm">{formatMoney(batchValue)}</strong>
            </>
          }
        />
      }
    >
      <form id="receive-stock-form" onSubmit={handleSubmit} noValidate className="space-y-3">
            {mrpBelowCost && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 space-y-2">
                <p className="font-semibold flex items-center gap-1.5">
                  <i className="fa-solid fa-triangle-exclamation text-amber-600" aria-hidden />
                  MRP (₹{toNumber(form.mrp)}) is lower than Cost Price (₹{toNumber(form.cost_price)}).
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmBelowCost}
                    onChange={(e) => setConfirmBelowCost(e.target.checked)}
                    className="h-4 w-4 rounded text-amber-600"
                  />
                  <span>I confirm this batch is intentionally priced below cost.</span>
                </label>
              </div>
            )}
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
              <InventoryItemSelect
                id="batch-item"
                value={form.item_id}
                initialItem={initialItem}
                disabled={saving}
                onChange={(itemId, item) => {
                  update('item_id', itemId);
                  setSelectedItem(item);
                }}
              />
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
      </form>
    </Modal>
  );
}
