/**
 * A supplier's bill, line by line, with no screen in it.
 *
 * Lines are typed the way the bill is printed, usually per strip. Stock and
 * prices are kept per tablet, so they are converted on the way out. Totals are
 * worked out exactly as `fn_hms_save_purchase` does.
 */
import { round2, toNumber, todayInputValue } from '@hospital/billing/components/billingFormat';
import { comparableBarcode } from '@shared/utils/barcode';
import type { HmsInventoryItem } from '@hospital/types';

export interface PurchaseLine {
  key: string;
  itemId: string;
  /** What an uploaded file called it, until a medicine is chosen. */
  importedName?: string;
  batch: string;
  /** As typed: 12/27, or a full date. */
  expiry: string;
  quantity: string;
  free: string;
  rate: string;
  mrp: string;
  discount: string;
  gst: string;
  /** Quantity, rate and MRP are for a whole strip. */
  byStrip: boolean;
}

export interface PricedPurchaseLine {
  line: PurchaseLine;
  taxable: number;
  tax: number;
  problem: string | null;
}

export const newPurchaseLine = (changes: Partial<PurchaseLine> = {}): PurchaseLine => ({
  key: crypto.randomUUID(),
  itemId: '',
  batch: '',
  expiry: '',
  quantity: '',
  free: '',
  rate: '',
  mrp: '',
  discount: '',
  gst: '',
  byStrip: false,
  ...changes,
});

/** What is known about a line as soon as its medicine is chosen. */
export const itemDefaults = (item: HmsInventoryItem): Partial<PurchaseLine> => ({
  itemId: item.id,
  gst: String(item.gst_rate ?? 0),
  byStrip: (item.units_per_strip ?? 0) > 1,
});

const packSize = (line: PurchaseLine, item: HmsInventoryItem | undefined) =>
  line.byStrip ? item?.units_per_strip || 1 : 1;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Reads 12/27, 12-2027, Dec-27, 31/12/2027 or 2027-12-31. A month means its last day. */
export function parseExpiry(text: string): string | null {
  const value = text.trim().toLowerCase();
  let year: number;
  let month: number;
  let day = 0;
  let found: RegExpMatchArray | null;
  if ((found = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [year, month, day] = [+found[1], +found[2], +found[3]];
  else if ((found = value.match(/^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})$/))) [day, month, year] = [+found[1], +found[2], +found[3]];
  else if ((found = value.match(/^(\d{1,2})[/.\- ]?(\d{4}|\d{2})$/))) [month, year] = [+found[1], +found[2]];
  else if ((found = value.match(/^([a-z]{3})[a-z]*[/.\- ,]*(\d{4}|\d{2})$/))) [month, year] = [MONTHS.indexOf(found[1]) + 1, +found[2]];
  else return null;
  if (year < 100) year += 2000;
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > lastDay) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day || lastDay).padStart(2, '0')}`;
}

export function pricePurchase(lines: PurchaseLine[], items: Map<string, HmsInventoryItem>, today = todayInputValue()) {
  const priced = lines.map((line): PricedPurchaseLine => {
    const item = items.get(line.itemId);
    const pack = packSize(line, item);
    const units = round2(toNumber(line.quantity) * pack);
    const taxable = round2((units * (toNumber(line.rate) / pack) * (100 - toNumber(line.discount))) / 100);
    const expiry = parseExpiry(line.expiry);
    const problem = !item
      ? line.importedName
        ? `Choose which medicine "${line.importedName}" is`
        : 'Choose the medicine'
      : !line.batch.trim()
        ? 'Enter the batch number'
        : line.expiry.trim() && !expiry
          ? 'Write the expiry as month/year, for example 12/27'
          : expiry && expiry < today
            ? 'This batch has already expired'
            : units <= 0
              ? 'Enter the quantity'
              : toNumber(line.mrp) <= 0
                ? 'Enter the MRP'
                : toNumber(line.discount) > 100
                  ? 'The discount cannot be over 100%'
                  : null;
    return { line, taxable, tax: round2((taxable * toNumber(line.gst)) / 100), problem };
  });
  const taxable = round2(priced.reduce((sum, row) => sum + row.taxable, 0));
  const tax = round2(priced.reduce((sum, row) => sum + row.tax, 0));
  return { lines: priced, taxable, tax, total: Math.round(round2(taxable + tax)) };
}

/** The lines as the server stores them: per tablet. */
export function purchaseItems(lines: PurchaseLine[], items: Map<string, HmsInventoryItem>) {
  return lines.map((line) => {
    const pack = packSize(line, items.get(line.itemId));
    return {
      item_id: line.itemId,
      batch_number: line.batch.trim(),
      expiry_date: parseExpiry(line.expiry),
      quantity: round2(toNumber(line.quantity) * pack),
      free_quantity: round2(toNumber(line.free) * pack),
      rate: Number((toNumber(line.rate) / pack).toFixed(8)),
      mrp: Number((toNumber(line.mrp) / pack).toFixed(4)),
      discount_percent: toNumber(line.discount),
      gst_rate: toNumber(line.gst),
    };
  });
}

// ---------------------------------------------------------------------------
// Uploaded files
// ---------------------------------------------------------------------------

/** The headings suppliers use, best match first. */
const HEADINGS = {
  name: [/^(product|item|medicine|drug) ?(name|description)/, /particular|description/, /^(product|item|medicine|drug|name)s?$/],
  barcode: [/bar ?code|^ean|^gtin/],
  batch: [/batch|^b ?no|^lot/],
  expiry: [/^exp/],
  free: [/free|bonus|scheme/],
  quantity: [/^(billed )?(qty|quantity)/, /qty|quantity/],
  mrp: [/mrp/],
  rate: [/^(purchase |net )?rate|^ptr|^pts/, /^(purchase |cost |unit )?price|^cost/],
  discount: [/disc/],
  cgst: [/^cgst/],
  sgst: [/^sgst/],
  gst: [/^gst|^igst|^tax/],
};
type Heading = keyof typeof HEADINGS;

const plain = (value: unknown) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

function findColumns(row: unknown[]): Partial<Record<Heading, number>> {
  const titles = row.map(plain);
  const columns: Partial<Record<Heading, number>> = {};
  for (const [field, patterns] of Object.entries(HEADINGS) as Array<[Heading, RegExp[]]>) {
    for (const pattern of patterns) {
      const index = titles.findIndex(
        (title, at) => pattern.test(title) && !/ (amt|amount|value|no)$/.test(title.replace(/^b(atch)? no$/, 'batch')) && !Object.values(columns).includes(at),
      );
      if (index < 0) continue;
      columns[field] = index;
      break;
    }
  }
  return columns;
}

/** Turns the rows of a supplier's file into lines to check. Never guesses a medicine. */
export function linesFromRows(rows: unknown[][], items: HmsInventoryItem[]): PurchaseLine[] {
  const start = rows.slice(0, 25).findIndex((row) => {
    const columns = findColumns(row);
    return columns.name !== undefined && columns.quantity !== undefined;
  });
  if (start < 0) return [];
  const columns = findColumns(rows[start]);
  const byName = new Map(items.map((item) => [plain(item.name), item]));
  const byBarcode = new Map(items.filter((item) => item.barcode).map((item) => [comparableBarcode(item.barcode ?? ''), item]));

  return rows.slice(start + 1).flatMap((row) => {
    const text = (field: Heading) => (columns[field] === undefined ? '' : String(row[columns[field]] ?? '').trim());
    const figure = (field: Heading) => {
      const value = text(field).replace(/[^\d.]/g, '');
      return value && Number.isFinite(Number(value)) ? value : '';
    };
    const name = text('name');
    // Totals and blank rows at the foot of the bill have no quantity or no name.
    if (!name || !(Number(figure('quantity')) > 0) || /^(grand |sub ?)?total/i.test(name)) return [];
    const item = byBarcode.get(comparableBarcode(text('barcode'))) ?? byName.get(plain(name));
    const halves = toNumber(figure('cgst')) + toNumber(figure('sgst'));
    const gst = figure('gst') || (halves ? String(halves) : '');
    return [
      newPurchaseLine({
        ...(item ? itemDefaults(item) : { importedName: name }),
        batch: text('batch'),
        expiry: text('expiry'),
        quantity: figure('quantity'),
        free: figure('free'),
        rate: figure('rate'),
        mrp: figure('mrp'),
        discount: figure('discount'),
        ...(gst && { gst }),
      }),
    ];
  });
}

/** Reads a CSV or Excel file into rows of plain text. */
export async function readRows(file: File): Promise<unknown[][]> {
  const XLSX = await import('xlsx');
  // Raw keeps a CSV's 12/27 as it is written instead of turning it into a date.
  const book = XLSX.read(await file.arrayBuffer(), { raw: true });
  return XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: '' });
}
