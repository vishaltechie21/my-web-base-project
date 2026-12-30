/** Turns an Excel sheet of materials into rows for the import, whatever order its columns are in. */

import type { FactoryField } from './factoryTypes';

/** Column heading in the sample file, the field it fills, and other names people use for it. */
const COLUMNS: Array<[heading: string, key: string, names: string[]]> = [
  ['Name', 'name', ['material', 'materialname', 'item', 'itemname', 'description', 'particulars']],
  ['Code', 'code', ['itemcode', 'materialcode', 'sku']],
  ['Unit', 'unit', ['uom', 'units']],
  ['Reorder level', 'reorder_level', ['minimum', 'minstock', 'minimumstock', 'reorder']],
  ['Opening quantity', 'opening_qty', ['openingqty', 'qty', 'quantity', 'stock', 'openingstock', 'closingstock']],
  ['Rate', 'opening_rate', ['openingrate', 'price', 'cost', 'unitprice']],
];

export const sheetHeadings = (fields: FactoryField[]) => [...COLUMNS.map(([heading]) => heading), ...fields.map(({ label }) => label)];

const compact = (value: unknown) => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const NUMBERS = new Set(['reorder_level', 'opening_qty', 'opening_rate']);

export interface MaterialRow {
  /** Row in the sheet, so a problem can be found there. */
  row: number;
  name: string;
  data: Record<string, string>;
  [key: string]: unknown;
}

export function materialRows(sheet: unknown[][], fields: FactoryField[]): MaterialRow[] {
  const names = new Map<string, { key: string; own: boolean }>();
  for (const [heading, key, others] of COLUMNS) {
    for (const name of [heading, ...others]) names.set(compact(name), { key, own: false });
  }
  for (const { key, label } of fields) names.set(compact(label), { key, own: true });

  // Some files have a title above the headings.
  const headingRow = sheet.slice(0, 10).findIndex((cells) => cells.some((cell) => names.get(compact(cell))?.key === 'name'));
  if (headingRow < 0) return [];
  const columns = sheet[headingRow].map((cell) => names.get(compact(cell)));

  return sheet.slice(headingRow + 1).flatMap((cells, index) => {
    if (!cells.some((cell) => String(cell ?? '').trim())) return [];
    const row: MaterialRow = { row: headingRow + index + 2, name: '', data: {} };
    columns.forEach((column, position) => {
      const text = String(cells[position] ?? '').trim();
      if (!column || !text) return;
      if (column.own) row.data[column.key] = text;
      // Excel shows 1,25,000 for 125000.
      else row[column.key] = NUMBERS.has(column.key) ? text.replace(/[,₹\s]/g, '') : text;
    });
    return [row];
  });
}
