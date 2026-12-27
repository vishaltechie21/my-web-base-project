import { Fragment, useMemo, useRef, type KeyboardEvent } from 'react';
import type { HmsPrescribableMedicine } from '@hospital/types';
import {
  MEAL_TIMINGS,
  QUICK_FREQUENCIES,
  applyMealTiming,
  calculateQuantity,
  emptyMedicationRow,
  getActiveMealTiming,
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

const CELL_INPUT =
  'w-full h-8 px-2 text-xs border border-neutral-200 rounded-md bg-white text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary disabled:bg-neutral-50 disabled:text-neutral-500';

const CHIP_BASE =
  'px-1.5 h-6 rounded text-[10px] font-bold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed';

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

function getStockBadge(item: HmsPrescribableMedicine) {
  const qty = Number(item.total_quantity ?? 0);
  if (qty <= 0) {
    return { text: 'Out of stock', cls: 'bg-rose-100 text-rose-700' };
  }
  if (qty <= Number(item.reorder_level ?? 0)) {
    return { text: `Low: ${qty}`, cls: 'bg-amber-100 text-amber-800' };
  }
  return { text: `${qty} ${item.unit}`, cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200/70' };
}

interface MedicationRowsEditorProps {
  rows: MedicationRow[];
  onChange: (rows: MedicationRow[]) => void;
  disabled?: boolean;
  inventoryItems?: HmsPrescribableMedicine[];
  patientAllergies?: string | null;
}

export default function MedicationRowsEditor({
  rows,
  onChange,
  disabled = false,
  inventoryItems = [],
  patientAllergies = null,
}: MedicationRowsEditorProps) {
  const drugInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const inventoryByName = useMemo(() => {
    const map = new Map<string, HmsPrescribableMedicine>();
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
        if (
          !('quantity' in changes) &&
          ('dosage' in changes || 'frequency' in changes || 'duration_days' in changes)
        ) {
          const calc = calculateQuantity(next.dosage, next.frequency, next.duration_days);
          if (calc) next.quantity = calc;
        }
        return next;
      }),
    );
  };

  const handleDrugNameChange = (index: number, raw: string) => {
    const matched = inventoryByName.get(raw.trim().toLowerCase());
    const extra: Partial<MedicationRow> = {};
    if (matched) {
      const current = rows[index];
      if (!current.form && matched.unit) {
        extra.form = matched.unit;
      }
      if (!current.dosage) {
        extra.dosage = '1';
      }
    }
    patchRow(index, {
      drug_name: raw,
      inventory_item_id: matched ? matched.id : null,
      ...extra,
    });
  };

  const appendAndFocusRow = () => {
    const newRow = emptyMedicationRow();
    onChange([...rows, newRow]);
    setTimeout(() => {
      drugInputRefs.current[newRow.key]?.focus();
    }, 0);
  };

  const handleQtyKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === 'Enter' && index === rows.length - 1 && !disabled) {
      event.preventDefault();
      appendAndFocusRow();
    }
  };

  const removeRow = (index: number) => {
    if (rows.length <= 1) return;
    onChange(rows.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2">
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

      {/* Section header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-[11px] font-extrabold text-primary">
            Rx
          </span>
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
            Medications
          </h3>
          <span className="text-[11px] text-neutral-400">({rows.length})</span>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={appendAndFocusRow}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-primary/30 bg-primary/5 px-2.5 text-[11px] font-semibold text-primary-700 hover:bg-primary/10 transition-colors cursor-pointer disabled:opacity-50"
        >
          <i className="fa-solid fa-plus text-[9px]" aria-hidden />
          <span>Add medicine</span>
        </button>
      </div>

      {/* ── DESKTOP: Dense Inline Rx Table (md+) ── */}
      <div className="hidden md:block rounded-lg border border-neutral-200 bg-white overflow-x-auto" data-no-compact="true">
        <table className="w-full border-collapse text-left" data-no-compact="true">
          <thead>
            <tr className="border-b border-neutral-200 bg-neutral-50 text-[10px] font-bold uppercase tracking-wider text-neutral-500">
              <th className="py-2 pl-2.5 pr-1 w-7 text-center">#</th>
              <th className="py-2 px-1.5 min-w-[180px]">
                Medicine <span className="text-error">*</span>
              </th>
              <th className="py-2 px-1.5 w-[130px]">Form / Strength</th>
              <th className="py-2 px-1.5 w-[76px]">
                Dose <span className="text-error">*</span>
              </th>
              <th className="py-2 px-1.5 w-[210px]">
                Freq <span className="text-error">*</span>
              </th>
              <th className="py-2 px-1.5 w-[64px]">
                Days <span className="text-error">*</span>
              </th>
              <th className="py-2 px-1.5 w-[96px]">Meal</th>
              <th className="py-2 px-1.5 w-[62px]">Qty</th>
              <th className="py-2 pl-1 pr-2 w-9 text-center" aria-label="Delete" />
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((row, index) => {
              const linkedItem =
                (row.inventory_item_id &&
                  inventoryItems.find((i) => i.id === row.inventory_item_id)) ||
                inventoryByName.get(row.drug_name.trim().toLowerCase()) ||
                null;
              const stockBadge = linkedItem ? getStockBadge(linkedItem) : null;
              const allergyHit = matchesAllergy(patientAllergies, row.drug_name);
              const activeMeal = getActiveMealTiming(row.instructions);

              return (
                <Fragment key={row.key}>
                  <tr
                    className={`align-top transition-colors ${
                      allergyHit ? 'bg-rose-50/70' : 'hover:bg-neutral-50/60'
                    }`}
                  >
                    <td className="py-2 pl-2.5 pr-1 text-center">
                      <span className="inline-flex h-6 w-5 items-center justify-center rounded bg-neutral-100 text-[10px] font-bold text-neutral-600 mt-1">
                        {index + 1}
                      </span>
                    </td>

                    {/* Medicine autocomplete + compact stock/allergy badge */}
                    <td className="py-1.5 px-1.5">
                      <input
                        ref={(el) => {
                          drugInputRefs.current[row.key] = el;
                        }}
                        type="text"
                        list="medication-inventory-options"
                        value={row.drug_name}
                        disabled={disabled}
                        onChange={(e) => handleDrugNameChange(index, e.target.value)}
                        placeholder="Search or type medicine..."
                        aria-label={`Medicine ${index + 1}`}
                        className={`${CELL_INPUT} ${allergyHit ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-200' : ''}`}
                      />
                      {(stockBadge || allergyHit) && (
                        <div className="mt-1 flex items-center gap-1 flex-wrap">
                          {stockBadge && (
                            <span
                              className={`inline-block rounded px-1.5 py-0.2 text-[9px] font-bold ${stockBadge.cls}`}
                            >
                              {stockBadge.text}
                            </span>
                          )}
                          {allergyHit && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-600 px-1.5 py-0.2 text-[9px] font-bold text-white">
                              <i className="fa-solid fa-triangle-exclamation text-[8px]" aria-hidden />
                              Allergy
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* Form / Strength combined compact */}
                    <td className="py-1.5 px-1.5">
                      <div className="flex flex-col gap-1">
                        <input
                          type="text"
                          list="medication-form-options"
                          value={row.form}
                          disabled={disabled}
                          onChange={(e) => patchRow(index, { form: e.target.value })}
                          placeholder="Tab / Cap"
                          aria-label={`Form ${index + 1}`}
                          className={CELL_INPUT}
                        />
                        <input
                          type="text"
                          value={row.strength}
                          disabled={disabled}
                          onChange={(e) => patchRow(index, { strength: e.target.value })}
                          placeholder="500 mg"
                          aria-label={`Strength ${index + 1}`}
                          className="w-full h-6 px-2 text-[10px] border border-neutral-200 rounded bg-neutral-50/70 text-neutral-700 placeholder:text-neutral-400 focus:outline-none focus:border-primary focus:bg-white"
                        />
                      </div>
                    </td>

                    {/* Dose */}
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.dosage}
                        disabled={disabled}
                        onChange={(e) => patchRow(index, { dosage: e.target.value })}
                        placeholder="1 tab"
                        aria-label={`Dose ${index + 1}`}
                        className={CELL_INPUT}
                      />
                    </td>

                    {/* Frequency + 1-click chips */}
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.frequency}
                        disabled={disabled}
                        onChange={(e) => patchRow(index, { frequency: e.target.value })}
                        placeholder="e.g. 1-0-1"
                        aria-label={`Frequency ${index + 1}`}
                        className={CELL_INPUT}
                      />
                      <div className="mt-1 flex items-center gap-1 flex-wrap">
                        {QUICK_FREQUENCIES.map((qf) => {
                          const active = row.frequency.trim().toUpperCase() === qf.code;
                          return (
                            <button
                              key={qf.code}
                              type="button"
                              disabled={disabled}
                              onClick={() => patchRow(index, { frequency: qf.code })}
                              className={`${CHIP_BASE} ${
                                active
                                  ? 'bg-primary text-white border-primary'
                                  : 'bg-white text-neutral-600 border-neutral-200 hover:border-primary/50 hover:text-primary-700'
                              }`}
                            >
                              {qf.code}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    {/* Duration (days) */}
                    <td className="py-1.5 px-1.5">
                      <input
                        type="number"
                        min={1}
                        value={row.duration_days}
                        disabled={disabled}
                        onChange={(e) => patchRow(index, { duration_days: e.target.value })}
                        placeholder="5"
                        aria-label={`Duration days ${index + 1}`}
                        className={`${CELL_INPUT} text-center tabular-nums`}
                      />
                    </td>

                    {/* Meal Timing BF / AF toggle chips */}
                    <td className="py-1.5 px-1.5">
                      <div className="flex items-center gap-1 pt-1">
                        {MEAL_TIMINGS.map((mt) => {
                          const active = activeMeal === mt.code;
                          return (
                            <button
                              key={mt.code}
                              type="button"
                              disabled={disabled}
                              title={mt.label}
                              onClick={() =>
                                patchRow(index, {
                                  instructions: applyMealTiming(row.instructions, mt.code),
                                })
                              }
                              className={`${CHIP_BASE} flex-1 ${
                                active
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-white text-neutral-600 border-neutral-200 hover:border-sky-400 hover:text-sky-700'
                              }`}
                            >
                              {mt.code}
                            </button>
                          );
                        })}
                      </div>
                    </td>

                    {/* Qty (auto-calculated; Enter appends next row) */}
                    <td className="py-1.5 px-1.5">
                      <input
                        type="number"
                        min={1}
                        value={row.quantity}
                        disabled={disabled}
                        onChange={(e) => patchRow(index, { quantity: e.target.value })}
                        onKeyDown={(e) => handleQtyKeyDown(e, index)}
                        placeholder="Auto"
                        title="Auto-calculated from Dose × Freq × Days. Press Enter on last row to add another."
                        aria-label={`Quantity ${index + 1}`}
                        className={`${CELL_INPUT} text-center tabular-nums font-semibold`}
                      />
                    </td>

                    {/* Delete */}
                    <td className="py-1.5 pl-1 pr-2 text-center">
                      <button
                        type="button"
                        disabled={disabled || rows.length === 1}
                        onClick={() => removeRow(index)}
                        aria-label={`Remove medication ${index + 1}`}
                        title={
                          rows.length === 1
                            ? 'A prescription needs at least one medication'
                            : 'Remove row'
                        }
                        className="mt-1 inline-flex h-6 w-6 items-center justify-center rounded-md text-neutral-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                      >
                        <i className="fa-solid fa-trash-can text-[10px]" aria-hidden />
                      </button>
                    </td>
                  </tr>

                  {allergyHit && (
                    <tr className="bg-rose-50/90">
                      <td colSpan={9} className="px-3 py-1.5 text-[11px] font-medium text-rose-800">
                        <i className="fa-solid fa-triangle-exclamation mr-1.5 text-rose-600" aria-hidden />
                        Patient allergy record mentions &ldquo;{patientAllergies}&rdquo;. Verify before prescribing{' '}
                        <strong>{row.drug_name}</strong>.
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ── MOBILE: Compact 2-Row Cards (< md) ── */}
      <div className="md:hidden space-y-2">
        {rows.map((row, index) => {
          const linkedItem =
            (row.inventory_item_id &&
              inventoryItems.find((i) => i.id === row.inventory_item_id)) ||
            inventoryByName.get(row.drug_name.trim().toLowerCase()) ||
            null;
          const stockBadge = linkedItem ? getStockBadge(linkedItem) : null;
          const allergyHit = matchesAllergy(patientAllergies, row.drug_name);
          const activeMeal = getActiveMealTiming(row.instructions);

          return (
            <div
              key={row.key}
              className={`rounded-lg border p-2.5 space-y-2 ${
                allergyHit ? 'border-rose-400 bg-rose-50/70' : 'border-neutral-200 bg-white'
              }`}
            >
              {/* Row 1: # + Medicine autocomplete + Delete */}
              <div className="flex items-start gap-2">
                <span className="mt-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-primary/10 text-[10px] font-bold text-primary-700">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <input
                    type="text"
                    list="medication-inventory-options"
                    value={row.drug_name}
                    disabled={disabled}
                    onChange={(e) => handleDrugNameChange(index, e.target.value)}
                    placeholder="Medicine name *"
                    aria-label={`Medicine ${index + 1}`}
                    className={`${CELL_INPUT} ${allergyHit ? 'border-rose-400' : ''}`}
                  />
                  {(stockBadge || allergyHit) && (
                    <div className="mt-1 flex items-center gap-1 flex-wrap">
                      {stockBadge && (
                        <span className={`rounded px-1.5 py-0.2 text-[9px] font-bold ${stockBadge.cls}`}>
                          {stockBadge.text}
                        </span>
                      )}
                      {allergyHit && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.2 text-[9px] font-bold text-white">
                          Allergy match
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  disabled={disabled || rows.length === 1}
                  onClick={() => removeRow(index)}
                  aria-label={`Remove medication ${index + 1}`}
                  className="mt-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-neutral-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                >
                  <i className="fa-solid fa-trash-can text-[11px]" aria-hidden />
                </button>
              </div>

              {allergyHit && (
                <p className="rounded bg-rose-100 px-2 py-1 text-[10px] font-medium text-rose-800">
                  Allergy alert: &ldquo;{patientAllergies}&rdquo;
                </p>
              )}

              {/* Row 2: Compact 3-col Dose / Days / Qty + 1-click freq & meal chips */}
              <div className="grid grid-cols-3 gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-neutral-500">Dose *</span>
                  <input
                    type="text"
                    value={row.dosage}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { dosage: e.target.value })}
                    placeholder="1 tab"
                    className={CELL_INPUT}
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-neutral-500">Days *</span>
                  <input
                    type="number"
                    min={1}
                    value={row.duration_days}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { duration_days: e.target.value })}
                    placeholder="5"
                    className={`${CELL_INPUT} tabular-nums`}
                  />
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-semibold text-neutral-500">Qty</span>
                  <input
                    type="number"
                    min={1}
                    value={row.quantity}
                    disabled={disabled}
                    onChange={(e) => patchRow(index, { quantity: e.target.value })}
                    placeholder="Auto"
                    className={`${CELL_INPUT} tabular-nums font-semibold`}
                  />
                </label>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {QUICK_FREQUENCIES.map((qf) => {
                  const active = row.frequency.trim().toUpperCase() === qf.code;
                  return (
                    <button
                      key={qf.code}
                      type="button"
                      disabled={disabled}
                      onClick={() => patchRow(index, { frequency: qf.code })}
                      className={`${CHIP_BASE} ${
                        active
                          ? 'bg-primary text-white border-primary'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                      }`}
                    >
                      {qf.code}
                    </button>
                  );
                })}
                <span className="mx-0.5 h-4 w-px bg-neutral-200" aria-hidden />
                {MEAL_TIMINGS.map((mt) => {
                  const active = activeMeal === mt.code;
                  return (
                    <button
                      key={mt.code}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        patchRow(index, {
                          instructions: applyMealTiming(row.instructions, mt.code),
                        })
                      }
                      className={`${CHIP_BASE} ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                      }`}
                    >
                      {mt.code}
                    </button>
                  );
                })}
                <input
                  type="text"
                  value={row.frequency}
                  disabled={disabled}
                  onChange={(e) => patchRow(index, { frequency: e.target.value })}
                  placeholder="Custom frequency (e.g. QID, HS)"
                  aria-label={`Custom frequency ${index + 1}`}
                  className="h-7 w-full mt-0.5 px-2 text-xs border border-neutral-200 rounded-md bg-white text-neutral-800 placeholder:text-neutral-400 focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          );
        })}
      </div>

      <p className="hidden md:block text-[10px] text-neutral-400">
        Tip: Pick a medicine to link pharmacy stock. Quantity auto-calculates from Dose × Freq × Days. Press{' '}
        <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1 py-0.2 font-mono text-[9px]">Enter</kbd>{' '}
        in the last Qty field to add another row.
      </p>
    </div>
  );
}
