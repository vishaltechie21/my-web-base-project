import type { HmsPrescriptionItem } from '@hospital/types';

/** One medication line while it is being edited: every field is a raw string. */
export interface MedicationRow {
  key: string;
  drug_name: string;
  strength: string;
  form: string;
  dosage: string;
  frequency: string;
  route: string;
  duration_days: string;
  quantity: string;
  instructions: string;
}

/**
 * What the server accepts for a prescription line. `HmsPrescriptionItem`
 * describes a *stored* row (id, line_no, timestamps), so it cannot describe a
 * line being created.
 */
export interface PrescriptionItemInput {
  drug_name: string;
  strength: string | null;
  form: string | null;
  dosage: string | null;
  frequency: string | null;
  route: string | null;
  duration_days: number | null;
  quantity: number | null;
  instructions: string | null;
}

let rowCounter = 0;
function nextKey(): string {
  rowCounter += 1;
  return `medication-${rowCounter}`;
}

export function emptyMedicationRow(): MedicationRow {
  return {
    key: nextKey(),
    drug_name: '',
    strength: '',
    form: '',
    dosage: '',
    frequency: '',
    route: '',
    duration_days: '',
    quantity: '',
    instructions: '',
  };
}

export function medicationRowFromItem(item: HmsPrescriptionItem): MedicationRow {
  return {
    key: item.id || nextKey(),
    drug_name: item.drug_name,
    strength: item.strength ?? '',
    form: item.form ?? '',
    dosage: item.dosage ?? '',
    frequency: item.frequency ?? '',
    route: item.route ?? '',
    duration_days: item.duration_days === null ? '' : String(item.duration_days),
    quantity: item.quantity === null ? '' : String(item.quantity),
    instructions: item.instructions ?? '',
  };
}

export type MedicationItemsResult =
  | { ok: true; items: PrescriptionItemInput[] }
  | { ok: false; error: string };

function optionalNumber(raw: string, label: string, line: number): number | null | string {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return `Medication ${line}: ${label} must be 0 or more`;
  }
  return parsed;
}

/**
 * Ignores rows the prescriber never touched, validates the rest and returns
 * them in editor order. A prescription with no medication is refused here
 * rather than at the server.
 */
export function medicationRowsToItems(rows: MedicationRow[]): MedicationItemsResult {
  const items: PrescriptionItemInput[] = [];

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    const line = index + 1;
    const drugName = row.drug_name.trim();
    const touched = [
      row.strength,
      row.form,
      row.dosage,
      row.frequency,
      row.route,
      row.duration_days,
      row.quantity,
      row.instructions,
    ].some((value) => value.trim() !== '');

    // A completely blank row is just an unused editor line.
    if (!drugName && !touched) continue;
    if (!drugName) return { ok: false, error: `Medication ${line}: drug name is required` };

    const duration = optionalNumber(row.duration_days, 'duration', line);
    if (typeof duration === 'string') return { ok: false, error: duration };

    const quantity = optionalNumber(row.quantity, 'quantity', line);
    if (typeof quantity === 'string') return { ok: false, error: quantity };

    items.push({
      drug_name: drugName,
      strength: row.strength.trim() || null,
      form: row.form.trim() || null,
      dosage: row.dosage.trim() || null,
      frequency: row.frequency.trim() || null,
      route: row.route.trim() || null,
      duration_days: duration,
      quantity,
      instructions: row.instructions.trim() || null,
    });
  }

  if (items.length === 0) {
    return { ok: false, error: 'Add at least one medication' };
  }

  return { ok: true, items };
}
