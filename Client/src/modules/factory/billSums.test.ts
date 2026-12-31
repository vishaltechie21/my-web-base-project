import { describe, expect, it } from 'vitest';
import { billTotals, costOfOne, gstByHsn, profitOf, profitPercent } from './billSums';
import type { BillLine, BillRow, MadeRow, SoldRow } from './billTypes';

describe('bill sums', () => {
  it('adds the lines of one HSN code and rate', () => {
    const line = { hsn: '6403', gst_rate: 5, taxable: 100.1, cgst: 2.5, sgst: 2.5, igst: 0 } as BillLine;
    expect(gstByHsn([line, line, { ...line, gst_rate: 18 }]).map(({ gst_rate, taxable, cgst }) => [gst_rate, taxable, cgst])).toEqual([[5, 200.2, 5], [18, 100.1, 2.5]]);
  });

  it('takes credit notes off and leaves cancelled bills out', () => {
    const row = (type: BillRow['type'], taxable: number, igst: number, is_cancelled = false) => ({ type, taxable, cgst: 0, sgst: 0, igst, is_cancelled }) as BillRow;
    const rows = [row('sales_invoice', 1000, 50), row('sales_invoice', 900, 45, true), row('credit_note', 200, 10), row('purchase_invoice', 300, 15)];
    expect(billTotals(rows)).toEqual({ sales: 800, gstCharged: 40, gstPaid: 15 });
  });

  it('works out cost and profit, also when nothing is there', () => {
    expect(costOfOne({ finished: 3, finished_cost: 1000 } as MadeRow)).toBe(333.33);
    expect(costOfOne({ finished: 0, finished_cost: 0 } as MadeRow)).toBe(0);
    expect([profitOf({ sales: 900, cost: 600 } as SoldRow), profitPercent({ sales: 900, cost: 600 } as SoldRow)]).toEqual([300, 33.3]);
    expect(profitPercent({ sales: 0, cost: 5 } as SoldRow)).toBe(0);
  });
});
