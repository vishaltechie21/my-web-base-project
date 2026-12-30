import { describe, expect, it } from 'vitest';
import { countLines, filledLines, lineProblem, newLine, receivableLines, requestLines } from './documentDraft';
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
      { item_id: 'a', name: 'Leather', code: 'M-1', unit: 'sq ft', lot: 'L1', qty: 5 },
      { item_id: 'a', name: 'Leather', code: 'M-1', unit: 'sq ft', lot: 'L2', qty: 7 },
    ]);
    lines[1].values.counted = '0';
    expect(requestLines(filledLines(lines, kind(['lot', 'counted'])))).toEqual([{ item_id: 'a', parent_line: undefined, lot: 'L2', counted: '0' }]);
  });

  it('gives a copied line its own key', () => {
    const line = newLine({ item });
    expect(newLine({ ...line }).key).not.toBe(line.key);
  });

  it('ignores the empty line at the foot but not a half-typed one', () => {
    const lines = [newLine({ item, values: { qty: '5' } }), newLine(), newLine({ values: { qty: '3' } })];
    const filled = filledLines(lines, kind(['qty']));
    expect(filled).toHaveLength(2);
    expect(lineProblem(filled, kind(['qty']))).toBe('Line 2: choose the material');
    expect(lineProblem([], kind(['qty']))).toBe('Add at least one material');
  });
});
