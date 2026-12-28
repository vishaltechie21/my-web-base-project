/**
 * The arithmetic of the pharmacy counter, with no screen in it.
 *
 * Prices are worked out exactly as `fn_hms_counter_sale` does when the bill is
 * saved: first to expire first, tax already inside the MRP, rounded per batch.
 * The database still has the last word.
 */
import { round2, toNumber, todayInputValue } from '@hospital/billing/components/billingFormat';
import { comparableBarcode, parseBarcode } from '@shared/utils/barcode';
import type { HmsCounterBatch, HmsCounterItem, HmsPrescription } from '@hospital/types';

export interface CartLine {
  key: string;
  itemId: string;
  /** Empty sells the batch that expires first. */
  batchId: string;
  quantity: string;
  /** The quantity counts strips, not single tablets. */
  byStrip: boolean;
  /** Percent. Empty uses the discount of the whole bill. */
  discount: string;
  /** What the prescription asked for, when the line came from one. */
  prescribedAs?: string;
}

export interface PricedLine {
  line: CartLine;
  item: HmsCounterItem | undefined;
  /** In dispensing units, whatever the quantity was typed in. */
  units: number;
  taken: Array<{ batch: HmsCounterBatch; quantity: number }>;
  gross: number;
  total: number;
  problem: string | null;
}

export interface PricedCart {
  lines: PricedLine[];
  gross: number;
  discount: number;
  tax: number;
  roundOff: number;
  total: number;
  problem: string | null;
  /** The law asks for the buyer's and the doctor's name on this bill. */
  needsPrescriber: boolean;
}

export const isRegisterDrug = (item: HmsCounterItem) =>
  item.schedule_type === 'H1' || item.schedule_type === 'X';

export function sellableBatches(item: HmsCounterItem, today = todayInputValue()): HmsCounterBatch[] {
  return item.batches.filter((batch) => batch.quantity > 0 && (!batch.expiry_date || batch.expiry_date >= today));
}

export function stockOf(item: HmsCounterItem): number {
  return round2(sellableBatches(item).reduce((sum, batch) => sum + batch.quantity, 0));
}

export function newLine(item: HmsCounterItem, changes: Partial<CartLine> = {}): CartLine {
  return {
    key: crypto.randomUUID(),
    itemId: item.id,
    batchId: '',
    quantity: '1',
    byStrip: false,
    discount: '',
    ...changes,
  };
}

/** Scanning the same thing again adds one more instead of a second line. */
export function addToCart(lines: CartLine[], item: HmsCounterItem, batchId = ''): CartLine[] {
  const existing = lines.find((line) => line.itemId === item.id && line.batchId === batchId);
  if (!existing) return [...lines, newLine(item, { batchId })];
  return lines.map((line) =>
    line === existing ? { ...line, quantity: String(toNumber(line.quantity) + 1) } : line
  );
}

export function priceCart(
  lines: CartLine[],
  items: ReadonlyMap<string, HmsCounterItem>,
  billDiscount: string
): PricedCart {
  // Two lines of one medicine share its stock.
  const used = new Map<string, number>();
  let gross = 0;
  let discount = 0;
  let tax = 0;
  let needsPrescriber = false;

  const priced = lines.map((line): PricedLine => {
    const item = items.get(line.itemId);
    if (!item) {
      return { line, item, units: 0, taken: [], gross: 0, total: 0, problem: 'No longer in the medicine list' };
    }
    if (isRegisterDrug(item)) needsPrescriber = true;

    const units = round2(toNumber(line.quantity) * (line.byStrip ? item.units_per_strip || 1 : 1));
    const percent = toNumber(line.discount === '' ? billDiscount : line.discount);
    const batches = sellableBatches(item).filter((batch) => !line.batchId || batch.id === line.batchId);
    const taken: PricedLine['taken'] = [];
    let left = units;
    let lineGross = 0;
    let lineOff = 0;
    const charge = (quantity: number, mrp: number) => {
      const batchGross = round2(quantity * mrp);
      const off = round2((batchGross * percent) / 100);
      lineGross += batchGross;
      lineOff += off;
      tax += round2(batchGross - off - round2(((batchGross - off) * 100) / (100 + item.gst_rate)));
    };
    for (const batch of batches) {
      if (left <= 0) break;
      const quantity = round2(Math.min(left, batch.quantity - (used.get(batch.id) ?? 0)));
      if (quantity <= 0) continue;
      used.set(batch.id, (used.get(batch.id) ?? 0) + quantity);
      left = round2(left - quantity);
      taken.push({ batch, quantity });
      charge(quantity, batch.mrp);
    }
    // The bill cannot be saved like this, but its total should match the quantity on screen.
    if (left > 0 && batches.length > 0) charge(left, batches[batches.length - 1].mrp);
    gross += lineGross;
    discount += lineOff;

    let problem: string | null = null;
    if (units <= 0) problem = 'Enter a quantity';
    else if (percent < 0 || percent > 100) problem = 'Discount must be between 0 and 100%';
    else if (left > 0) problem = units === left ? 'Out of stock' : `Only ${round2(units - left)} ${item.unit} in stock`;
    else if (taken.some(({ batch }) => batch.mrp <= 0)) problem = 'This batch has no MRP';
    return { line, item, units, taken, gross: round2(lineGross), total: round2(lineGross - lineOff), problem };
  });

  const exact = round2(gross - discount);
  const total = Math.round(exact);
  const bad = priced.find((line) => line.problem);
  return {
    lines: priced,
    gross: round2(gross),
    discount: round2(discount),
    tax: round2(tax),
    roundOff: round2(total - exact),
    total,
    problem: bad ? `${bad.item?.name ?? 'A medicine'}: ${bad.problem}` : null,
    needsPrescriber,
  };
}

/** The medicine a barcode belongs to: the pack's own code, our sticker (`B42`) or the item code. */
export function findByCode(items: HmsCounterItem[], raw: string): { item: HmsCounterItem; batchId: string } | null {
  const { code, batch: batchNumber } = parseBarcode(raw);
  const wanted = comparableBarcode(code);
  if (!wanted) return null;

  const item = items.find(
    (row) =>
      (row.barcode && comparableBarcode(row.barcode) === wanted) || (row.sku && comparableBarcode(row.sku) === wanted)
  );
  if (item) {
    const batch = batchNumber && sellableBatches(item).find((row) => row.batch_number === batchNumber);
    return { item, batchId: batch ? batch.id : '' };
  }

  const label = /^B(\d+)$/.exec(wanted)?.[1];
  if (!label) return null;
  for (const row of items) {
    const batch = row.batches.find((entry) => String(entry.label_no) === label);
    if (batch) return { item: row, batchId: batch.id };
  }
  return null;
}

/** Every typed word must appear in the name, salt or code. Names that start with it come first. */
export function searchItems(items: HmsCounterItem[], query: string, limit = 12): HmsCounterItem[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const rank = (item: HmsCounterItem) =>
    (item.name.toLowerCase().startsWith(words[0]) ? 0 : 1) + (stockOf(item) > 0 ? 0 : 2);
  return items
    .filter((item) => {
      const text = [item.name, item.composition, item.sku, item.barcode].join(' ').toLowerCase();
      return words.every((word) => text.includes(word));
    })
    .map((item) => ({ item, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ item }) => item);
}

const salt = (item: HmsCounterItem) => (item.composition ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Other brands with exactly the same salt and strength, in stock, cheapest first. */
export function substitutesFor(items: HmsCounterItem[], item: HmsCounterItem): HmsCounterItem[] {
  const wanted = salt(item);
  if (!wanted) return [];
  return items
    .filter((row) => row.id !== item.id && salt(row) === wanted && stockOf(row) > 0)
    .sort((a, b) => sellableBatches(a)[0].mrp - sellableBatches(b)[0].mrp);
}

/** Finds the stocked medicine for a prescribed one. A near match still has to be checked by a person. */
export function matchPrescribed<T extends { id: string; name: string }>(
  items: T[],
  drugName: string | null | undefined,
  inventoryItemId: string | null | undefined
): T | undefined {
  const linked = inventoryItemId ? items.find((item) => item.id === inventoryItemId) : undefined;
  const wanted = drugName?.trim().toLowerCase();
  if (linked || !wanted) return linked;
  return (
    items.find((item) => item.name.trim().toLowerCase() === wanted) ??
    items.find((item) => item.name.toLowerCase().includes(wanted) || wanted.includes(item.name.toLowerCase()))
  );
}

/** What is still to be handed out on a prescription. */
export function pendingMedicines(prescription: HmsPrescription) {
  return (prescription.items ?? [])
    .filter((entry) => !entry.is_dispensed)
    .map((entry) => {
      const given = toNumber(entry.dispensed_quantity);
      const quantity = toNumber(entry.remaining_quantity) || toNumber(entry.quantity);
      return {
        entry,
        quantity,
        prescribedAs: [
          entry.drug_name,
          entry.strength,
          entry.form,
          given > 0 && entry.quantity ? `(${given}/${entry.quantity} already given)` : '',
        ]
          .filter(Boolean)
          .join(' '),
        instructions: [entry.dosage, entry.frequency, entry.duration_days ? `${entry.duration_days} days` : '']
          .filter(Boolean)
          .join(' · '),
      };
    });
}

/** Why nothing more can be dispensed on a prescription, or null if something can. The server refuses the same ones. */
export function dispenseBlock(prescription: HmsPrescription): { title: string; description: string } | null {
  if (prescription.status === 'cancelled') {
    return { title: 'Prescription cancelled', description: 'Medicines cannot be dispensed on a cancelled prescription.' };
  }
  const items = prescription.items ?? [];
  if (prescription.status === 'completed' || (items.length > 0 && items.every((entry) => entry.is_dispensed))) {
    return { title: 'Already dispensed', description: 'Nothing is left to give on this prescription. Load a different one to continue.' };
  }
  return null;
}

/** Takes a saved bill out of the stock on screen, without asking the server for all of it again. */
export function afterSale(items: HmsCounterItem[], cart: PricedCart): HmsCounterItem[] {
  const sold = new Map<string, number>();
  cart.lines.forEach(({ taken }) =>
    taken.forEach(({ batch, quantity }) => sold.set(batch.id, (sold.get(batch.id) ?? 0) + quantity))
  );
  return items.map((item) =>
    item.batches.some((batch) => sold.has(batch.id))
      ? {
          ...item,
          batches: item.batches.map((batch) => ({
            ...batch,
            quantity: round2(batch.quantity - (sold.get(batch.id) ?? 0)),
          })),
        }
      : item
  );
}
