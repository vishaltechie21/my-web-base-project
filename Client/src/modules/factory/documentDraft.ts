/** A paper while it is being typed: plain text from the inputs, turned into a request on save. */

import { toNumber } from '@shared/utils/formatters';
import type { DocumentKind, FactoryDocument, LineColumn, PlaceStockRow } from './factoryTypes';

export interface DraftItem {
  id: string;
  name: string;
  code: string;
  unit: string;
}

export interface DraftLine {
  key: number;
  item: DraftItem | null;
  /** Typed values, by column. */
  values: Partial<Record<LineColumn, string>>;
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

const plain = (value: number | undefined) => (value === undefined ? '' : String(value));

/** The lines of an earlier paper, to start a new one from. */
export function copiedLines(source: FactoryDocument): DraftLine[] {
  return source.lines.map(({ item_id, qty, rate, lot }) =>
    newLine({ item: { id: item_id, ...source.items[item_id] }, values: { qty: plain(qty), rate: plain(rate), lot } }),
  );
}

/** What an order still has to bring, ready to be corrected to what came. */
export function receivableLines(order: FactoryDocument): DraftLine[] {
  return order.lines.flatMap(({ line, item_id, qty, done = 0, rate }) => {
    const left = Number((qty - done).toFixed(3));
    if (left <= 0) return [];
    return [
      newLine({
        item: { id: item_id, ...order.items[item_id] },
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

const isTyped = (line: DraftLine) => line.item !== null || Object.values(line.values).some((value) => value?.trim());

/** Lines worth sending. On a count sheet, an empty box means "not counted", so it is left out. */
export function filledLines(lines: DraftLine[], kind: DocumentKind): DraftLine[] {
  if (kind.lineColumns.includes('counted')) return lines.filter((line) => line.values.counted?.trim());
  return lines.filter(isTyped);
}

export function requestLines(lines: DraftLine[]): object[] {
  return lines.map(({ item, values, parentLine }) => ({ item_id: item?.id, parent_line: parentLine, ...values }));
}

export const lineAmount = ({ values }: DraftLine) => toNumber(values.qty) * toNumber(values.rate);

/** The first thing missing, in the words of the form. The server checks everything again. */
export function lineProblem(lines: DraftLine[], kind: DocumentKind): string | null {
  if (lines.length === 0) return kind.lineColumns.includes('counted') ? 'Enter at least one counted quantity' : 'Add at least one material';
  const index = lines.findIndex((line) => !line.item);
  return index >= 0 ? `Line ${index + 1}: choose the material` : null;
}
