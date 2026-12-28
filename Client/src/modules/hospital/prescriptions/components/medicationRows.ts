import type { HmsPrescriptionItem } from '@hospital/types';

/** One medication line while it is being edited: every field is a raw string. */
export interface MedicationRow {
  key: string;
  inventory_item_id: string | null;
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
  inventory_item_id: string | null;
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

export const QUICK_FREQUENCIES = [
  { code: '1-0-1', label: '1-0-1', timesPerDay: 2 },
  { code: '1-1-1', label: '1-1-1', timesPerDay: 3 },
  { code: '0-0-1', label: '0-0-1', timesPerDay: 1 },
  { code: 'SOS', label: 'SOS', timesPerDay: 0 },
] as const;

export const MEAL_TIMINGS = [
  { code: 'BF', label: 'Before food' },
  { code: 'AF', label: 'After food' },
] as const;

export const FOLLOW_UP_PRESETS = [
  { label: '3d', days: 3 },
  { label: '5d', days: 5 },
  { label: '1w', days: 7 },
  { label: '2w', days: 14 },
  { label: '1m', days: 30 },
] as const;

export function getActiveMealTiming(instructions: string): 'BF' | 'AF' | null {
  const lower = instructions.toLowerCase();
  if (lower.includes('before food') || /\bbf\b/.test(lower)) return 'BF';
  if (lower.includes('after food') || /\baf\b/.test(lower)) return 'AF';
  return null;
}

export function applyMealTiming(instructions: string, code: 'BF' | 'AF'): string {
  const current = getActiveMealTiming(instructions);
  const stripped = instructions
    .replace(/\b(before food|after food|bf|af)\b/gi, '')
    .replace(/^\s*[,;·\-]\s*|\s*[,;·\-]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (current === code) {
    return stripped;
  }

  const label = code === 'BF' ? 'Before food' : 'After food';
  return stripped ? `${label}, ${stripped}` : label;
}

export function frequencyTimesPerDay(freq: string): number {
  const trimmed = freq.trim();
  // Pattern like 1-0-1, 1-1-1, 0-0-1, 1-0-0-1, 0.5-0-0.5
  if (/^\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?){2,3}$/.test(trimmed)) {
    return trimmed
      .split('-')
      .reduce((sum, part) => sum + (Number.isFinite(Number(part)) ? Number(part) : 0), 0);
  }
  const upper = trimmed.toUpperCase();
  if (upper.includes('QID') || upper.includes('FOUR')) return 4;
  if (upper.includes('TDS') || upper.includes('THREE')) return 3;
  if (upper.includes('BD') || upper.includes('TWICE')) return 2;
  if (
    upper.includes('OD') ||
    upper.includes('ONCE') ||
    upper.includes('HS') ||
    upper.includes('BEDTIME')
  ) {
    return 1;
  }
  return 0;
}

export function extractDosageUnits(dosage: string): number {
  const match = dosage.trim().match(/^(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 1;
}

export function calculateQuantity(
  dosage: string,
  frequency: string,
  durationDays: string,
): string | null {
  const days = Number(durationDays);
  const times = frequencyTimesPerDay(frequency);
  if (!Number.isFinite(days) || days <= 0 || times <= 0) return null;
  const perDose = extractDosageUnits(dosage);
  const total = Math.ceil(perDose * times * days);
  return total > 0 ? String(total) : null;
}

export function computeFollowUpDateLabel(prescribedOn: string, daysRaw: string): string | null {
  const days = Number(daysRaw);
  if (!prescribedOn || !Number.isFinite(days) || days <= 0 || days > 3650) return null;
  const base = new Date(`${prescribedOn}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  base.setDate(base.getDate() + Math.round(days));
  return base.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

let rowCounter = 0;
function nextKey(): string {
  rowCounter += 1;
  return `medication-${rowCounter}`;
}

export function emptyMedicationRow(): MedicationRow {
  return {
    key: nextKey(),
    inventory_item_id: null,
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
    inventory_item_id: item.inventory_item_id ?? null,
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
 * them in editor order. For non-draft prescriptions, dosage, frequency, and
 * duration are required.
 */
export function medicationRowsToItems(
  rows: MedicationRow[],
  requireComplete = true,
): MedicationItemsResult {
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

    if (!drugName && !touched) continue;
    if (!drugName) return { ok: false, error: `Medication ${line}: drug name is required` };

    const duration = optionalNumber(row.duration_days, 'duration', line);
    if (typeof duration === 'string') return { ok: false, error: duration };

    const quantity = optionalNumber(row.quantity, 'quantity', line);
    if (typeof quantity === 'string') return { ok: false, error: quantity };

    if (requireComplete) {
      if (!row.dosage.trim()) {
        return { ok: false, error: `Medication ${line} (${drugName}): dosage is required` };
      }
      if (!row.frequency.trim()) {
        return { ok: false, error: `Medication ${line} (${drugName}): frequency is required` };
      }
      if (!duration || duration <= 0) {
        return {
          ok: false,
          error: `Medication ${line} (${drugName}): duration (days) must be greater than 0`,
        };
      }
    }

    items.push({
      inventory_item_id: row.inventory_item_id,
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
