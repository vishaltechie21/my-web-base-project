import { describe, expect, it } from 'vitest';
import type { FactoryDocument } from './factoryTypes';
import { expectedUse, leftWith, splitLines, valueSent } from './jobWork';

const challan = {
  data: { article_id: 'shoe', recipe: { route: [], bom: [{ item_id: 'thread', qty: 0.1 }] } },
  lines: [
    { line: 1, item_id: 'shoe', size: '8', qty: 20, done: 5 },
    { line: 2, item_id: 'thread', qty: 0.4 },
    { line: 3, item_id: 'thread', qty: 3, done: 1 },
    { line: 4, item_id: 'glue', qty: 2 },
  ],
  movements: [{ item_id: 'shoe', lot: 'WO-1', qty: -20, value: -200, is_reversal: false }, { item_id: 'shoe', lot: 'WO-1', qty: 20, value: 200, is_reversal: false }],
} as unknown as FactoryDocument;

describe('job work', () => {
  it('tells pieces from materials, and what is still outside', () => {
    const { pieces, materials } = splitLines(challan);
    expect([pieces.length, materials.length]).toEqual([1, 3]);
    expect([...pieces, ...materials].map(leftWith)).toEqual([15, 0.4, 2, 2]);
  });

  it('uses material by the recipe, line after line, never more than is there', () => {
    expect(expectedUse(challan, 10, {})).toEqual({ 2: 0.4, 3: 0.6, 4: 0 });
    expect(expectedUse(challan, 100, { 3: '1.5' })).toEqual({ 2: 0.4, 3: 0.5, 4: 0 });
  });

  it('adds up what was sent, or says nothing when costs are hidden', () => {
    expect(valueSent(challan)).toBe(200);
    expect(valueSent({ ...challan, movements: challan.movements.map(({ value: _, ...move }) => move) })).toBeUndefined();
    expect(valueSent({ ...challan, movements: [] })).toBeUndefined();
  });
});
