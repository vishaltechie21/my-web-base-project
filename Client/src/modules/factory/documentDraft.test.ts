import { describe, expect, it } from 'vitest';
import { articleCountLines, articleLines, countLines, filledLines, lineProblem, newLine, lineAmount, receivableLines, requestLines, shelfOf, sizesOf, unplannedLines, unsentLines } from './documentDraft';
import type { DocumentKind, FactoryDocument } from './factoryTypes';

const kind = (lineColumns: DocumentKind['lineColumns']) => ({ lineColumns }) as DocumentKind;
const item = { id: 'a', name: 'Leather', code: 'M-1', unit: 'sq ft' };

describe('document draft', () => {
  it('offers only what an order still has to bring', () => {
    const order = {
      items: { a: { code: 'M-1', name: 'Leather', unit: 'sq ft' }, b: { code: 'M-2', name: 'Sole', unit: 'pair' } },
      lines: [
        { line: 1, item_id: 'a', qty: 100, done: 100, rate: 120 },
        { line: 2, item_id: 'b', qty: 0.3, done: 0.1, rate: 40 },
      ],
    } as unknown as FactoryDocument;
    const lines = receivableLines(order);
    expect(requestLines(lines)).toEqual([{ item_id: 'b', parent_line: 2, qty: '0.2', rate: '40' }]);
  });

  it('leaves uncounted rows out of a count, but keeps a counted zero', () => {
    const lines = countLines([
      { item_id: 'a', name: 'Leather', code: 'M-1', unit: 'sq ft', lot: 'L1', qty: 5, size: '', sizes: null },
      { item_id: 'a', name: 'Leather', code: 'M-1', unit: 'sq ft', lot: 'L2', qty: 7, size: '', sizes: null },
    ]);
    lines[1].values.counted = '0';
    expect(requestLines(filledLines(lines, kind(['lot', 'counted'])))).toEqual([{ item_id: 'a', parent_line: undefined, lot: 'L2', counted: '0' }]);
  });

  it('gives a copied line its own key', () => {
    const line = newLine({ item });
    expect(newLine({ ...line }).key).not.toBe(line.key);
  });

  it('puts the sizes of a product on one line, and sends one line for each size', () => {
    const order = {
      items: { p: { code: 'D-BLK', name: 'Derby Black', unit: 'pair', sizes: '8, 9, 10' } },
      lines: [
        { line: 1, item_id: 'p', size: '8', qty: 10, planned: 10, rate: 500 },
        { line: 2, item_id: 'p', size: '9', qty: 10, planned: 4, rate: 500 },
      ],
    } as unknown as FactoryDocument;
    const [line, ...others] = articleLines(order);
    expect(others).toEqual([]);
    expect(line.item?.sizes).toEqual(['8', '9', '10']);
    expect(line.bySize).toEqual({ 8: '10', 9: '10' });
    expect(lineAmount(line)).toBe(10000);
    expect(requestLines(unplannedLines(order))).toEqual([{ item_id: 'p', size: '9', qty: '6', rate: '500' }]);
    expect(lineProblem([{ ...line, bySize: { 8: '' } }], kind(['size', 'qty']))).toBe('Enter how many of Derby Black');
  });

  it('gives a product without sizes one box', () => {
    expect(sizesOf(null)).toEqual(['']);
    expect(sizesOf('6, 7')).toEqual(['6', '7']);
  });

  it('ignores the empty line at the foot but not a half-typed one', () => {
    const lines = [newLine({ item, values: { qty: '5' } }), newLine(), newLine({ values: { qty: '3' } })];
    const filled = filledLines(lines, kind(['qty']));
    expect(filled).toHaveLength(2);
    expect(lineProblem(filled, kind(['qty']))).toBe('Line 2: choose the material');
    expect(lineProblem([], kind(['qty']))).toBe('Add at least one material');
  });

  it('sends what is left of an order, and counts products by size', () => {
    const order = {
      items: { p: { code: 'D-BLK', name: 'Derby Black', unit: 'pair', sizes: '8, 9' } },
      lines: [{ line: 1, item_id: 'p', size: '8', qty: 10, done: 10, rate: 500 }, { line: 2, item_id: 'p', size: '9', qty: 10, done: 4, planned: 10, rate: 500 }],
    } as unknown as FactoryDocument;
    expect(requestLines(unsentLines(order))).toEqual([{ item_id: 'p', size: '9', qty: '6', rate: '500' }]);
    const [unsent] = unsentLines(order);
    unsent.bySize = {};
    expect(filledLines([unsent], kind(['size', 'qty']), true)).toEqual([]);
    expect(filledLines([unsent], kind(['size', 'qty']))).toHaveLength(1);

    const row = { item_id: 'p', code: 'D-BLK', name: 'Derby Black', unit: 'pair', lot: '', sizes: '8, 9' };
    const rows = [{ ...row, size: '8', qty: 4 }, { ...row, size: '9', qty: 2 }];
    expect(shelfOf(rows)).toEqual({ p: { 8: 4, 9: 2 } });
    const [line] = articleCountLines(rows);
    expect(line.item?.sizes).toEqual(['8', '9']);
    const count = kind(['size', 'counted', 'rate']);
    expect(filledLines([line], count)).toEqual([]);
    line.bySize = { 8: '0', 9: '' };
    expect(lineProblem(filledLines([line], count), count)).toBeNull();
    expect(requestLines(filledLines([line], count), true)).toEqual([{ item_id: 'p', size: '8', counted: '0', rate: undefined }]);
  });
});
