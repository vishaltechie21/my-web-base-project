/** A paper while it is being typed: plain text from the inputs, turned into a request on save. */

import { toNumber } from '@shared/utils/formatters';
import type { DocumentKind, FactoryDocument, FactoryDocumentLine, LineColumn, PlaceStockRow } from './factoryTypes';

export interface DraftItem {
  id: string;
  name: string;
  code: string;
  unit: string;
  /** Products only. One without sizes has a single size, "". */
  sizes?: string[];
}

export interface DraftLine {
  key: number;
  item: DraftItem | null;
  /** Typed values, by column. */
  values: Partial<Record<LineColumn, string>>;
  /** Products only: the quantity typed for each size. */
  bySize?: Record<string, string>;
  /** Line of the order this one receives. */
  parentLine?: number;
  /** What is known already: left to receive, or in the store. */
  known?: number;
}

let lastKey = 0;
export const newLine = (line: Partial<Omit<DraftLine, 'key'>> = {}): DraftLine => {
  lastKey += 1;
  // The key comes last, so a copied line never shares one with its original.
  return { item: null, values: {}, ...line, key: lastKey };
};

/** "6, 7, 8" as it is kept on a product. */
export function sizesOf(value: string | null | undefined): string[] {
  const sizes = (value ?? '').split(',').map((size) => size.trim()).filter(Boolean);
  return sizes.length > 0 ? sizes : [''];
}

/** The last day a paper may be due, when the law sets one. */
export const lastDueDate = (docDate: string, { dueLimitDays }: DocumentKind) =>
  dueLimitDays && docDate ? new Date(Date.parse(docDate) + dueLimitDays * 86_400_000).toISOString().slice(0, 10) : undefined;

const plain = (value: number | undefined) => (value === undefined ? '' : String(value));

const draftItem = ({ items }: FactoryDocument, id: string): DraftItem => {
  const { name, code, unit } = items[id];
  return { id, name, code, unit };
};

/** The lines of an earlier paper, to start a new one from. */
export function copiedLines(source: FactoryDocument): DraftLine[] {
  return source.lines.map(({ item_id, qty, rate, lot }) =>
    newLine({ item: draftItem(source, item_id), values: { qty: plain(qty), rate: plain(rate), lot } }),
  );
}

/**
 * Products of an order or work order, one line for each with its sizes side by
 * side. `quantityOf` says how much of each size to start with.
 */
export function articleLines(source: FactoryDocument, quantityOf = (line: FactoryDocumentLine) => line.qty): DraftLine[] {
  const lines = new Map<string, DraftLine>();
  for (const line of source.lines) {
    const qty = Number(quantityOf(line).toFixed(3));
    if (qty <= 0) continue;
    const { sizes, ...item } = source.items[line.item_id];
    const key = `${line.item_id}|${line.rate ?? ''}`;
    const draft = lines.get(key) ?? newLine({ item: { id: line.item_id, ...item, sizes: sizesOf(sizes) }, values: { rate: plain(line.rate) }, bySize: {} });
    draft.bySize = { ...draft.bySize, [line.size ?? '']: plain(qty) };
    lines.set(key, draft);
  }
  return [...lines.values()];
}

/** What a customer ordered that has no work order yet. */
export const unplannedLines = (order: FactoryDocument) => articleLines(order, ({ qty, planned = 0 }) => qty - planned);

/** What a customer ordered that was not sent yet. */
export const unsentLines = (order: FactoryDocument) => articleLines(order, ({ qty, done = 0 }) => qty - done);

/** What an order still has to bring, ready to be corrected to what came. */
export function receivableLines(order: FactoryDocument): DraftLine[] {
  return order.lines.flatMap(({ line, item_id, qty, done = 0, rate }) => {
    const left = Number((qty - done).toFixed(3));
    if (left <= 0) return [];
    return [
      newLine({
        item: draftItem(order, item_id),
        values: { qty: plain(left), rate: plain(rate) },
        parentLine: line,
        known: left,
      }),
    ];
  });
}

/** The count sheet of a store. The counted box stays empty until somebody counts. */
export function countLines(rows: PlaceStockRow[]): DraftLine[] {
  return rows.map(({ item_id, name, code, unit, lot, qty }) =>
    newLine({ item: { id: item_id, name, code, unit }, values: { lot }, known: qty }),
  );
}

/** What lies in a store, by product and size. */
export type Shelf = Record<string, Record<string, number>>;
export function shelfOf(rows: PlaceStockRow[]): Shelf {
  const shelf: Shelf = {};
  for (const { item_id, size, qty } of rows) shelf[item_id] = { ...shelf[item_id], [size]: qty };
  return shelf;
}

/** The count sheet of products: one line for each, with every size it has. */
export function articleCountLines(rows: PlaceStockRow[]): DraftLine[] {
  const items = new Map(rows.map(({ item_id, name, code, unit, sizes }) => [item_id, { id: item_id, name, code, unit, sizes: sizesOf(sizes) }]));
  return [...items.values()].map((item) => newLine({ item, bySize: {} }));
}

const isTyped = (line: DraftLine) =>
  line.item !== null || [...Object.values(line.values), ...Object.values(line.bySize ?? {})].some((value) => value?.trim());

const sizesTyped = ({ bySize = {} }: DraftLine) => Object.entries(bySize).filter(([, qty]) => toNumber(qty) !== 0);
/** A counted zero says that there are none, so it is kept. */
const sizesCounted = ({ bySize = {} }: DraftLine) => Object.entries(bySize).filter(([, qty]) => qty.trim());

/** Lines worth sending. On a count sheet, an empty box means "not counted", so it is left out. */
export function filledLines(lines: DraftLine[], kind: DocumentKind, isFromOrder = false): DraftLine[] {
  if (kind.lineColumns.includes('counted')) return lines.filter((line) => (line.bySize ? sizesCounted(line).length > 0 : line.values.counted?.trim()));
  // A product of an order that is left empty stays for another day.
  return lines.filter((line) => isTyped(line) && !(isFromOrder && line.bySize && sizesTyped(line).length === 0));
}

export function requestLines(lines: DraftLine[], isCount = false): object[] {
  return lines.flatMap((line): object[] => {
    const { item, values, parentLine } = line;
    if (!line.bySize) return [{ item_id: item?.id, parent_line: parentLine, ...values }];
    if (isCount) return sizesCounted(line).map(([size, counted]) => ({ item_id: item?.id, size, counted, rate: values.rate }));
    return sizesTyped(line).map(([size, qty]) => ({ item_id: item?.id, size, qty, rate: values.rate }));
  });
}

export const lineQuantity = (line: DraftLine) =>
  line.bySize ? sizesTyped(line).reduce((sum, [, qty]) => sum + toNumber(qty), 0) : toNumber(line.values.qty);
export const lineAmount = (line: DraftLine) => lineQuantity(line) * toNumber(line.values.rate);

/** The first thing missing, in the words of the form. The server checks everything again. */
export function lineProblem(lines: DraftLine[], kind: DocumentKind): string | null {
  const what = kind.itemKind === 'article' ? 'product' : 'material';
  if (lines.length === 0) return kind.lineColumns.includes('counted') ? 'Enter at least one counted quantity' : `Add at least one ${what}`;
  const index = lines.findIndex((line) => !line.item);
  if (index >= 0) return `Line ${index + 1}: choose the ${what}`;
  if (kind.lineColumns.includes('counted')) return null;
  const empty = lines.find((line) => line.bySize && lineQuantity(line) === 0);
  return empty ? `Enter how many of ${empty.item?.name}` : null;
}
