/** Sums for bills and reports, from what the server sends. */

import type { BillLine, BillRow, MadeRow, SoldRow } from './billTypes';

const round2 = (value: number) => Number(value.toFixed(2));
type Tax = 'taxable' | 'cgst' | 'sgst' | 'igst';
const TAXES: Tax[] = ['taxable', 'cgst', 'sgst', 'igst'];

/** Value and tax of a bill by HSN code and rate. */
export function gstByHsn(lines: BillLine[]): Array<Pick<BillLine, Tax | 'gst_rate'> & { hsn: string }> {
  const rows = new Map<string, Pick<BillLine, Tax | 'gst_rate'> & { hsn: string }>();
  for (const line of lines) {
    const { hsn = '', gst_rate } = line;
    const row = rows.get(`${hsn}|${gst_rate}`) ?? { hsn, gst_rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    for (const tax of TAXES) row[tax] = round2(row[tax] + line[tax]);
    rows.set(`${hsn}|${gst_rate}`, row);
  }
  return [...rows.values()];
}

/** What was billed, taken back and bought, without cancelled bills. GST to pay is a first look, not the return. */
export function billTotals(rows: BillRow[]) {
  const sum = (type: BillRow['type'], value: (row: BillRow) => number) => round2(rows.filter((row) => row.type === type && !row.is_cancelled).reduce((total, row) => total + value(row), 0));
  const gst = ({ cgst, sgst, igst }: BillRow) => cgst + sgst + igst;
  return {
    sales: round2(sum('sales_invoice', ({ taxable }) => taxable) - sum('credit_note', ({ taxable }) => taxable)),
    gstCharged: round2(sum('sales_invoice', gst) - sum('credit_note', gst)),
    gstPaid: sum('purchase_invoice', gst),
  };
}

/** Cost of one good piece, or nothing while none is finished. */
export const costOfOne = ({ finished, finished_cost }: MadeRow) => (finished > 0 ? round2(finished_cost / finished) : 0);
export const profitOf = ({ sales, cost }: SoldRow) => round2(sales - cost);
export const profitPercent = (row: SoldRow) => (row.sales > 0 ? Number(((profitOf(row) / row.sales) * 100).toFixed(1)) : 0);
