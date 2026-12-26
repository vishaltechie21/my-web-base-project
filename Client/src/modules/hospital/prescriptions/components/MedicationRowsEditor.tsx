import { useMemo } from 'react';
import type { HmsInventoryItem } from '@hospital/types';
import {
  QUICK_FREQUENCIES,
  calculateQuantity,
  emptyMedicationRow,
  type MedicationRow,
} from './medicationRows';

const FORM_OPTIONS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Drops',
  'Ointment',
  'Inhaler',
  'Sachet',
];
const ROUTE_OPTIONS = [
  'Oral',
  'Intravenous',
  'Intramuscular',
  'Subcutaneous',
  'Topical',
  'Sublingual',
  'Inhalation',
  'Ophthalmic',
];

const INPUT_CLASS =
  'w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary';

function matchesAllergy(allergiesText: string | null | undefined, drugName: string): boolean {
  if (!allergiesText || !allergiesText.trim() || !drugName.trim()) return false;
  const drug = drugName.toLowerCase();
  const tokens = allergiesText
    .toLowerCase()
    .split(/[,;/\n]+/)
    .map((t) => t.replace(/\b(allergy|allergic|to|intolerance|reaction)\b/g, '').trim())
    .filter((t) => t.length >= 3);
  return tokens.some((tok) => drug.includes(tok) || tok.includes(drug.split(/\s+/)[0] || '___'));
}

interface MedicationRowsEditorProps {
  rows: MedicationRow[];
  onChange: (rows: MedicationRow[]) => void;
  disabled?: boolean;
  inventoryItems?: HmsInventoryItem[];
  patientAllergies?: string | null;
}

export default function MedicationRowsEditor({
  rows,
  onChange,
  disabled = false,
  inventoryItems = [],
  patientAllergies = null,
}: MedicationRowsEditorProps) {
  const inventoryByName = useMemo(() => {
    const map = new Map<string, HmsInventoryItem>();
    for (const item of inventoryItems) {
      map.set(item.name.trim().toLowerCase(), item);
    }
    return map;
  }, [inventoryItems]);

  const patchRow = (index: number, changes: Partial<MedicationRow>) => {
    onChange(
      rows.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...changes };
        // Auto-calculate quantity when dosage/frequency/duration change and user didn't explicitly edit quantity
        if (
          !('quantity' in changes) &&
          ('dosage' in changes || 'frequency' in changes || 'duration_days' in changes)
        ) {
          const calc = calculateQuantity(next.dosage, next.frequency, next.duration_days);
          if (calc) next.quantity = calc;
        }
        return next;
      })
    );
  };

  const handleDrugNameChange = (index: number, raw: string) => {
    const matched = inventoryByName.get(raw.trim().toLowerCase());
    patchRow(index, {
      drug_name: raw,
      inventory_item_id: matched ? matched.id : null,
    });
  };

  return (
    <div>
      <datalist id="medication-inventory-options">
        {inventoryItems.map((item) => (
          <option key={item.id} value={item.name}>
            {`${item.name} (${Number(item.total_quantity ?? 0)} ${item.unit} in stock)`}
          </option>
        ))}
      </datalist>
      <datalist id="medication-form-options">
        {FORM_OPTIONS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <datalist id="medication-route-options">
        {ROUTE_OPTIONS.map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>

      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">
            Medications
          </h3>
          <p className="text-[11px] text-neutral-400">
            Type to pick from pharmacy inventory. Dosage, frequency &amp; duration are required.
          </p>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...rows, emptyMedicationRow()])}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-neutral-200 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-700 cursor-pointer disabled:opacity-50"
        >
          <i className="fa-solid fa-plus text-[9px]" aria-hidden="true" />
          <span>Add medication</span>
        </button>
      </div>

      <div className="space-y-2.5">
        {rows.map((row, index) => {
          const linkedItem =
            (row.inventory_item_id && inventoryItems.find((i) => i.id === row.inventory_item_id)) ||
            inventoryByName.get(row.drug_name.trim().toLowerCase()) ||
            null;
          const stockQty = linkedItem ? Number(linkedItem.total_quantity ?? 0) : null;
          const allergyHit = matchesAllergy(patientAllergies, row.drug_name);

          return (
            <div
              key={row.key}
              className={`rounded-xl border p-2.5 sm:p-3 ${
                allergyHit
                  ? 'border-rose-400 bg-rose-50/70'
                  : 'border-neutral-200 bg-neutral-50/60'
              }`}
            >
              <div className="flex items-center justify-between mb-2 gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary text-white text-[10px] font-bold">
                    {index + 1}
                  </span>
                  {linkedItem && stockQty !== null && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        stockQty <= 0
                          ? 'bg-rose-100 text-rose-700'
                          : stockQty <= Number(linkedItem.reorder_level ?? 0)
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-700'
                      }`}
                    >
                      {stockQty <= 0
                        ? 'Out of stock (0)'
                        : `${stockQty} ${linkedItem.unit} in stock`}
                    </span>
                  )}
                  {allergyHit && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white">
                      <i className="fa-solid fa-triangle-exclamation text-[9px]" aria-hidden />
                      ALLERGY MATCH
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={disabled || rows.length === 1}
                  onClick={() => onChange(rows.filter((_, idx) => idx !== index))}
                  aria-label={`Remove medication ${index + 1}`}
                  title={rows.length === 1 ? 'A prescription needs at least one medication' : 'Remove'}
                  className="h-6 w-6 rounded-md text-neutral-400 hover:text-rose-600 hover:bg-white cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <i className="fa-solid fa-trash-can text-[10px]" aria-hidden="true" />
                </button>
              </div>

              {allergyHit && (
                <p className="mb-2 rounded-lg bg-rose-100 border border-rose-300 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800">
                  Warning: Patient allergy record mentions &ldquo;{patientAllergies}&rdquo;. Verify before prescribing <strong>{row.drug_name}</strong>.
                </p>
              )}

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                <label className="col-span-2 lg:col-span-2 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">
                    Drug name <span className="text-error">*</span>
                  </span>
                  <input
                    type="text"
                    list="medication-inventory-options"
                    value={row.drug_name}
                    disabled={disabled}
                    onChange={(e) => handleDrugNameChange(index, e.target.value)}
                    placeholder="Type medicine name..."
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">Strength</span>
                  <input
                    type="text"
                    value={row.strength}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { strength: e.target.value })}
                    placeholder="500 mg"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">Form</span>
                  <input
                    type="text"
                    list="medication-form-options"
                    value={row.form}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { form: e.target.value })}
                    placeholder="Tablet"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">
                    Dosage <span className="text-error">*</span>
                  </span>
                  <input
                    type="text"
                    value={row.dosage}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { dosage: e.target.value })}
                    placeholder="1 tablet"
                    className={INPUT_CLASS}
                  />
                </label>

                <div className="flex flex-col gap-1 col-span-2 lg:col-span-2">
                  <span className="text-[11px] font-semibold text-neutral-700">
                    Frequency <span className="text-error">*</span>
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {QUICK_FREQUENCIES.map((qf) => {
                      const active = row.frequency.toUpperCase().startsWith(qf.code);
                      return (
                        <button
                          key={qf.code}
                          type="button"
                          disabled={disabled}
                          onClick={() => patchRow(index, { frequency: qf.label })}
                          className={`px-2 py-1 rounded text-[10px] font-bold border transition cursor-pointer ${
                            active
                              ? 'bg-primary text-white border-primary'
                              : 'bg-white text-neutral-600 border-neutral-300 hover:border-primary/50'
                          }`}
                        >
                          {qf.code}
                        </button>
                      );
                    })}
                    <input
                      type="text"
                      value={row.frequency}
                      disabled={disabled}
                      onChange={(e) => patchRow(index, { frequency: e.target.value })}
                      placeholder="Custom..."
                      className={`${INPUT_CLASS} flex-1 min-w-[100px]`}
                    />
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">Route</span>
                  <input
                    type="text"
                    list="medication-route-options"
                    value={row.route}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { route: e.target.value })}
                    placeholder="Oral"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">
                    Duration (days) <span className="text-error">*</span>
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={row.duration_days}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { duration_days: e.target.value })}
                    placeholder="5"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">Quantity (auto)</span>
                  <input
                    type="number"
                    min={1}
                    value={row.quantity}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { quantity: e.target.value })}
                    placeholder="Auto"
                    className={INPUT_CLASS}
                  />
                </label>

                <label className="col-span-2 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-neutral-700">Instructions</span>
                  <input
                    type="text"
                    value={row.instructions}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { instructions: e.target.value })}
                    placeholder="e.g. After food, with plenty of water"
                    className={INPUT_CLASS}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
