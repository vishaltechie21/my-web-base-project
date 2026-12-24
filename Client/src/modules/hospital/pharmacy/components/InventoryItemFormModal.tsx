/** Create / edit an inventory item (the master record, not its stock). */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import FormField from '@shared/components/ui/FormField';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsInventoryCategory, HmsInventoryItem } from '@hospital/types';
import {
  INVENTORY_CATEGORIES,
  categoryLabel,
  errorMessage,
  toNumber,
} from './pharmacyFormat';

export interface InventoryItemFormModalProps {
  open: boolean;
  /** Null creates a new item. */
  item: HmsInventoryItem | null;
  onClose: () => void;
  onSaved: (item: HmsInventoryItem) => void;
}

interface ItemFormState {
  name: string;
  sku: string;
  category: HmsInventoryCategory;
  composition: string;
  manufacturer: string;
  unit: string;
  units_per_strip: string;
  strips_per_box: string;
  reorder_level: string;
  hsn_code: string;
  gst_rate: string;
  is_prescription_required: boolean;
  is_active: boolean;
}

const EMPTY_FORM: ItemFormState = {
  name: '',
  sku: '',
  category: 'medicine',
  composition: '',
  manufacturer: '',
  unit: 'tablet',
  units_per_strip: '',
  strips_per_box: '',
  reorder_level: '10',
  hsn_code: '',
  gst_rate: '12',
  is_prescription_required: false,
  is_active: true,
};

const INPUT_CLASS =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-800 placeholder-neutral-400 transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

export default function InventoryItemFormModal({
  open,
  item,
  onClose,
  onSaved,
}: InventoryItemFormModalProps) {
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm(
      item
        ? {
            name: item.name ?? '',
            sku: item.sku ?? '',
            category: item.category ?? 'medicine',
            composition: item.composition ?? '',
            manufacturer: item.manufacturer ?? '',
            unit: item.unit ?? '',
            units_per_strip:
              item.units_per_strip === null || item.units_per_strip === undefined
                ? ''
                : String(item.units_per_strip),
            strips_per_box:
              item.strips_per_box === null || item.strips_per_box === undefined
                ? ''
                : String(item.strips_per_box),
            reorder_level: String(item.reorder_level ?? 0),
            hsn_code: item.hsn_code ?? '',
            gst_rate: String(item.gst_rate ?? 0),
            is_prescription_required: Boolean(item.is_prescription_required),
            is_active: item.is_active !== false,
          }
        : EMPTY_FORM,
    );
  }, [open, item]);

  const update = <K extends keyof ItemFormState>(key: K, value: ItemFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('An item name is required.');
      return;
    }
    if (!form.unit.trim()) {
      setError('A dispensing unit is required (tablet, bottle, strip...).');
      return;
    }
    if (toNumber(form.reorder_level) < 0) {
      setError('Reorder level cannot be negative.');
      return;
    }

    const payload: Partial<HmsInventoryItem> = {
      name: form.name.trim(),
      sku: form.sku.trim() || null,
      category: form.category,
      composition: form.composition.trim() || null,
      manufacturer: form.manufacturer.trim() || null,
      unit: form.unit.trim(),
      units_per_strip: form.units_per_strip ? toNumber(form.units_per_strip) : null,
      strips_per_box: form.strips_per_box ? toNumber(form.strips_per_box) : null,
      reorder_level: toNumber(form.reorder_level),
      hsn_code: form.hsn_code.trim() || null,
      gst_rate: toNumber(form.gst_rate),
      is_prescription_required: form.is_prescription_required,
      is_active: form.is_active,
    };

    setSaving(true);
    setError(null);
    try {
      const saved = item
        ? await hospitalPharmacyApi.updateItem(item.id, payload)
        : await hospitalPharmacyApi.createItem(payload);
      toast.success(`${payload.name} ${item ? 'updated' : 'added to the item master'}`);
      onSaved(saved);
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
      aria-labelledby="inventory-item-title"
      onClick={() => !saving && onClose()}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-neutral-200 bg-white shadow-2xl sm:max-w-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-50 text-primary">
              <i className="fa-solid fa-pills text-sm" aria-hidden />
            </span>
            <h2 id="inventory-item-title" className="text-base font-bold text-neutral-900">
              {item ? 'Edit Item' : 'Add Item'}
            </h2>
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Item Name" required htmlFor="item-name" className="sm:col-span-2">
                <input
                  id="item-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="e.g. Paracetamol 500mg"
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField label="Category" required htmlFor="item-category">
                <select
                  id="item-category"
                  value={form.category}
                  onChange={(e) => update('category', e.target.value as HmsInventoryCategory)}
                  className={INPUT_CLASS}
                >
                  {INVENTORY_CATEGORIES.map((value) => (
                    <option key={value} value={value}>
                      {categoryLabel(value)}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="SKU" htmlFor="item-sku">
                <input
                  id="item-sku"
                  type="text"
                  value={form.sku}
                  onChange={(e) => update('sku', e.target.value)}
                  placeholder="Internal code"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Composition" htmlFor="item-composition" className="sm:col-span-2">
                <input
                  id="item-composition"
                  type="text"
                  value={form.composition}
                  onChange={(e) => update('composition', e.target.value)}
                  placeholder="Paracetamol IP 500mg"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Manufacturer" htmlFor="item-manufacturer">
                <input
                  id="item-manufacturer"
                  type="text"
                  value={form.manufacturer}
                  onChange={(e) => update('manufacturer', e.target.value)}
                  placeholder="Brand or maker"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                label="Dispensing Unit"
                required
                htmlFor="item-unit"
                hint="tablet, bottle, strip, piece..."
              >
                <input
                  id="item-unit"
                  type="text"
                  value={form.unit}
                  onChange={(e) => update('unit', e.target.value)}
                  placeholder="tablet"
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField label="Units per Strip" htmlFor="item-units-strip">
                <input
                  id="item-units-strip"
                  type="number"
                  min={0}
                  step="1"
                  value={form.units_per_strip}
                  onChange={(e) => update('units_per_strip', e.target.value)}
                  placeholder="10"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Strips per Box" htmlFor="item-strips-box">
                <input
                  id="item-strips-box"
                  type="number"
                  min={0}
                  step="1"
                  value={form.strips_per_box}
                  onChange={(e) => update('strips_per_box', e.target.value)}
                  placeholder="10"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField
                label="Reorder Level"
                required
                htmlFor="item-reorder"
                hint="Low stock warnings start at or below this"
              >
                <input
                  id="item-reorder"
                  type="number"
                  min={0}
                  step="1"
                  value={form.reorder_level}
                  onChange={(e) => update('reorder_level', e.target.value)}
                  className={INPUT_CLASS}
                  required
                />
              </FormField>

              <FormField label="GST Rate (%)" htmlFor="item-gst">
                <input
                  id="item-gst"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={form.gst_rate}
                  onChange={(e) => update('gst_rate', e.target.value)}
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="HSN Code" htmlFor="item-hsn">
                <input
                  id="item-hsn"
                  type="text"
                  value={form.hsn_code}
                  onChange={(e) => update('hsn_code', e.target.value)}
                  placeholder="3004"
                  className={INPUT_CLASS}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.is_prescription_required}
                  onChange={(e) => update('is_prescription_required', e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-primary focus:ring-primary/30"
                />
                <span className="text-xs font-semibold text-neutral-700">
                  Prescription required
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => update('is_active', e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-primary focus:ring-primary/30"
                />
                <span className="text-xs font-semibold text-neutral-700">
                  Active -- available to dispense
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-4 py-3 sm:px-5">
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
                className={`fa-solid ${saving ? 'fa-circle-notch fa-spin' : 'fa-check'} text-[11px]`}
                aria-hidden
              />
              {saving ? 'Saving...' : item ? 'Save Changes' : 'Add Item'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
