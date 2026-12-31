import { describe, expect, it } from 'vitest';
import type { FactoryDocument } from './factoryTypes';
import { notStarted, readyFor, rejectedPieces, totalOf, whereThePiecesAre } from './workOrder';

/** 10 of size 8: 10 cut, 6 stitched and 2 rejected there, 1 of the 6 finished. 5 of size 9: nothing yet. */
const order = {
  data: { place_id: 'store', recipe: { route: [{ stage_id: 'cut', name: 'Cutting' }, { stage_id: 'sew', name: 'Stitching' }, { stage_id: 'last', name: 'Lasting' }], bom: [] } },
  lines: [{ line: 1, item_id: 'a', size: '8', qty: 10, done: 1 }, { line: 2, item_id: 'a', size: '9', qty: 5 }],
  flow: [
    { place_id: 'cut', size: '8', made: 10, waiting: 2 },
    { place_id: 'sew', size: '8', made: 6, waiting: 5 },
    { place_id: 'store', size: '8', made: 1, waiting: 1 },
  ],
  rejects: [{ stage_id: 'sew', size: '8', rejected: 2, rework: 1 }],
} as unknown as FactoryDocument;

describe('work order', () => {
  it('accounts for every piece that was ordered', () => {
    const rows = whereThePiecesAre(order);
    expect(rows.map(({ label, bySize }) => [label, totalOf(bySize)])).toEqual([['Not started', 7], ['Cutting done', 2], ['Stitching done', 5], ['Finished', 1]]);
    expect(rows.reduce((sum, { bySize }) => sum + totalOf(bySize), 0)).toBe(15);
  });

  it('starts a rejected piece again', () => {
    expect(notStarted(order)).toEqual({ 8: 2, 9: 5 });
    expect(rejectedPieces(order)).toEqual({ 8: 2 });
  });

  it('offers each stage what the one before has ready', () => {
    expect(readyFor(order, 'cut')).toEqual({ 8: 2, 9: 5 });
    expect(readyFor(order, 'sew')).toEqual({ 8: 2 });
    expect(readyFor(order, 'last')).toEqual({ 8: 5 });
  });

  it('counts what is with a job worker, once', () => {
    const away = [{ document_id: 'j', doc_no: 'JO-1', job_worker: 'Salim', stage_id: 'cut', stage: 'Cutting', makes: true, size: '9', qty: 3 }];
    const sent = { ...order, away } as unknown as FactoryDocument;
    const rows = whereThePiecesAre(sent);
    expect(rows.map(({ label }) => label)).toContain('With Salim');
    expect(rows.reduce((sum, { bySize }) => sum + totalOf(bySize), 0)).toBe(15);
    expect(readyFor(sent, 'cut')).toEqual({ 8: 2, 9: 2 });
  });

  it('does not fail on an order that has not begun', () => {
    expect(totalOf(notStarted({ ...order, flow: undefined }))).toBe(15);
  });
});
