/** What is printed on the stickers of a paper. */

import type { FactoryDocument, LabelDetails, LabelKind } from './factoryTypes';

export interface BoxLabel {
  key: string;
  name: string;
  size: string;
  unit: string;
  /** Printed as a barcode: the code of the product and its size. */
  code: string;
  /** Work order the piece was made on. */
  batch: string;
  details: LabelDetails;
  /** How many to suggest. */
  count: number;
}

const NO_DETAILS: LabelDetails = { mrp: null, bis_standard: null, bis_licence: null };

/** One row for each product and size, with one sticker for each piece. */
export function boxLabels({ lines, items, kind, doc_no }: FactoryDocument, details: Record<string, LabelDetails> = {}): BoxLabel[] {
  const rows = new Map<string, BoxLabel>();
  for (const { item_id, size = '', qty } of lines) {
    const key = `${item_id}|${size}`;
    const { name = '', code = '', unit = '' } = items[item_id] ?? {};
    const count = Math.ceil(qty);
    const row = rows.get(key);
    if (row) row.count += count;
    else rows.set(key, { key, name, size, unit, code: [code, size].filter(Boolean).join('-'), batch: kind === 'work_order' ? doc_no : '', details: details[item_id] ?? NO_DETAILS, count });
  }
  return [...rows.values()];
}

/** The cartons of a dispatch, or one when nobody counted them. */
export const cartonCount = ({ data }: FactoryDocument) => Math.max(1, Math.floor(Number(data.cartons ?? 0)) || 1);

export const LABEL_NAMES: Record<LabelKind, string> = { piece: 'One for each piece', carton: 'One for each carton' };
/** So one click never fills a whole roll by mistake. */
export const MAX_LABELS = 1000;
export const totalLabels = (counts: string[]) => counts.reduce((sum, count) => sum + Math.max(0, Math.floor(Number(count) || 0)), 0);
