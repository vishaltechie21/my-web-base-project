/** Create / edit an inventory item (the master record, not its stock). */
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { Modal } from '@shared/components/ui/Modal';
import { FormActions } from '@shared/components/ui/FormActions';
import FormField from '@shared/components/ui/FormField';
import { hospitalPharmacyApi } from '@shared/api/hospitalApi';
import type { HmsDrugSchedule, HmsInventoryCategory, HmsInventoryItem } from '@hospital/types';
import { Select } from '@shared/components/ui';
import { useBarcodeScanner } from '@shared/hooks/useBarcodeScanner';
import { parseBarcode } from '@shared/utils/barcode';
import { useQueryClient } from '@tanstack/react-query';
import { stockChanged } from '@hospital/pharmacy/counter/useCounterCatalog';
import {
  INVENTORY_CATEGORIES,
  categoryLabel,
  errorMessage,
  toNumber,
} from './pharmacyFormat';
import { CreatableSelect } from '@shared/components/ui/CreatableSelect';
import { Form } from '@shared/components/ui/FormLayout';
import { useFormValidation } from '@shared/validation/useFormValidation';
import { inventoryItemSchema } from '@hospital/shared/validation/schemas';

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
  barcode: string;
  rack_location: string;
  schedule_type: HmsDrugSchedule;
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
  // Most medicines moved from 12% to 5% on 22 September 2025.
  gst_rate: '5',
  barcode: '',
  rack_location: '',
  schedule_type: 'none',
  is_prescription_required: false,
  is_active: true,
};

const SCHEDULES: Array<{ value: HmsDrugSchedule; label: string }> = [
  { value: 'none', label: 'Not scheduled' },
  { value: 'H', label: 'Schedule H' },
  { value: 'H1', label: 'Schedule H1 (register needed)' },
  { value: 'X', label: 'Schedule X (register needed)' },
];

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
            barcode: item.barcode ?? '',
            rack_location: item.rack_location ?? '',
            schedule_type: item.schedule_type ?? 'none',
            is_prescription_required: Boolean(item.is_prescription_required),
            is_active: item.is_active !== false,
          }
        : EMPTY_FORM,
    );
  }, [open, item]);

  const update = <K extends keyof ItemFormState>(key: K, value: ItemFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const client = useQueryClient();
  useBarcodeScanner((code) => update('barcode', parseBarcode(code).code), open);

  const validation = useFormValidation(inventoryItemSchema, {
    'item-name': form.name,
    'item-unit': form.unit,
    'item-reorder': form.reorder_level,
    'item-units-strip': form.units_per_strip,
    'item-strips-box': form.strips_per_box,
    'item-hsn': form.hsn_code,
    'item-gst': form.gst_rate,
  }, open);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validation.validate()) return;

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
    // Left out when untouched, so items can still be saved before old migration 103.
    const barcode = form.barcode.trim() || null;
    const rack = form.rack_location.trim() || null;
    if (barcode !== (item?.barcode ?? null)) payload.barcode = barcode;
    if (rack !== (item?.rack_location ?? null)) payload.rack_location = rack;
    if (form.schedule_type !== (item?.schedule_type ?? 'none')) payload.schedule_type = form.schedule_type;

    setSaving(true);
    setError(null);
    try {
      const saved = item
        ? await hospitalPharmacyApi.updateItem(item.id, payload)
        : await hospitalPharmacyApi.createItem(payload);
      toast.success(`${payload.name} ${item ? 'updated' : 'added to the item master'}`);
      stockChanged(client);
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
    <Modal
      isOpen={open}
      onClose={onClose}
      title={item ? 'Edit item' : 'New item'}
      icon="fa-solid fa-pills"
      size="lg"
      disableDismiss={saving}
      footer={
        <FormActions
          formId="inventory-item-form"
          submitLabel={item ? 'Save changes' : 'Add item'}
          onCancel={onClose}
          saving={saving}
        />
      }
    >
      <Form unstyled errors={validation.errors} id="inventory-item-form" onSubmit={handleSubmit} className="space-y-3">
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

              <FormField label="Barcode" htmlFor="item-barcode" hint="Scan the pack, or type the number under the bars">
                <input
                  id="item-barcode"
                  type="text"
                  value={form.barcode}
                  maxLength={60}
                  onChange={(e) => update('barcode', e.target.value)}
                  placeholder="8901234567890"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Rack" htmlFor="item-rack" hint="Where it is kept">
                <input
                  id="item-rack"
                  type="text"
                  value={form.rack_location}
                  maxLength={40}
                  onChange={(e) => update('rack_location', e.target.value)}
                  placeholder="A-3"
                  className={INPUT_CLASS}
                />
              </FormField>

              <FormField label="Drug Schedule" htmlFor="item-schedule">
                <Select
                  id="item-schedule"
                  value={form.schedule_type}
                  options={SCHEDULES}
                  onChange={(e) => {
                    const schedule = e.target.value as HmsDrugSchedule;
                    setForm((current) => ({
                      ...current,
                      schedule_type: schedule,
                      is_prescription_required: schedule !== 'none' || current.is_prescription_required,
                    }));
                  }}
                />
              </FormField>

              <FormField label="Category" required htmlFor="item-category">
                <CreatableSelect
                  id="item-category"
                  size="md"
                  value={form.category}
                  onChange={(value) => update('category', value as HmsInventoryCategory)}
                  options={INVENTORY_CATEGORIES.map((value) => ({ value, label: categoryLabel(value) }))}
                />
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
      </Form>
    </Modal>
  );
}
