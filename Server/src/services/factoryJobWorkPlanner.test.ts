import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOCUMENT_KINDS, MASTER_KINDS, documentKind } from '../config/factoryKinds.js';
import { fieldValues, masterRow } from './factoryInput.js';
import { dueDateOf, planDocument, type PlanContext, type PlanParent } from './factoryMovementPlanner.js';
import type { Recipe } from './factoryRecipe.js';

const id = (digit: number) => `${String(digit).repeat(8)}-0000-4000-8000-000000000000`;
const [SHOE, THREAD, LEATHER, STORE, CUT, SEW, LAST, SALIM, KEY] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id) as [string, string, string, string, string, string, string, string, string];
const recipe: Recipe = {
  route: [{ stage_id: CUT, name: 'Cutting', rate: 5 }, { stage_id: SEW, name: 'Stitching', rate: 20 }, { stage_id: LAST, name: 'Lasting', rate: 0 }],
  bom: [{ item_id: THREAD, name: 'Thread', unit: 'cone', qty: 0.1, stage_id: SEW }, { item_id: LEATHER, name: 'Leather', unit: 'sq ft', qty: 2, stage_id: CUT }],
};
const order: PlanParent = {
  id: id(9), kind: 'work_order', doc_no: 'WO-1', status: 'open', party_ledger_id: null,
  lines: [{ line: 1, item_id: SHOE, size: '8', qty: 25 }, { line: 2, item_id: SHOE, size: '9', qty: 25 }],
  data: { article_id: SHOE, articles: 'Derby Black', place_id: STORE, recipe },
};
const context = (parent: PlanParent | null): PlanContext => ({
  items: new Map([[SHOE, { id: SHOE, name: 'Derby Black', is_active: true }], [THREAD, { id: THREAD, name: 'Thread', is_active: true }], [LEATHER, { id: LEATHER, name: 'Leather', is_active: true }]]),
  placeIds: new Set([STORE]), supplierIds: new Set(), jobWorkers: new Map([[SALIM, 'Salim']]), parent, fields: [], tolerance: 5,
});
type Data = Record<string, unknown>;
const send = (input: object, parent: PlanParent | null = order) =>
  planDocument('jobwork_out', { request_key: KEY, job_worker_id: SALIM, doc_date: '2026-12-01', data: { place_id: STORE }, ...input }, context(parent));
/** The challan as it is read back from the database. */
const challan = (input: object, parent: PlanParent | null = order, done: Record<number, number> = {}): PlanParent => {
  const { document } = send(input, parent);
  const lines = (document['lines'] as PlanParent['lines']).map((line) => ({ ...line, done: done[line.line] ?? 0 }));
  return { id: id(7), kind: 'jobwork_out', doc_no: 'JO-1', status: 'open', party_ledger_id: null, lines, data: document['data'] as Data };
};
const receive = (from: PlanParent, input: object) => planDocument('jobwork_in', { request_key: KEY, ...input }, context(from));
const STITCHING = { stage_id: SEW, piece_rate: 15, pieces: [{ parent_line: 1, qty: 20 }, { parent_line: 2, qty: '' }], lines: [{ item_id: THREAD, qty: 3 }] };

test('a challan takes pieces from the stage before and material from the store, to the job worker', () => {
  const { document, moves } = send(STITCHING);
  assert.deepEqual(moves, [
    { item_id: SHOE, size: '8', lot: 'WO-1', place_id: CUT, to_place_id: SALIM, qty: -20 },
    { item_id: THREAD, place_id: STORE, to_place_id: SALIM, qty: -3, any_lot: true },
  ]);
  assert.equal(document['total_amount'], 300);
  assert.equal(document['due_date'], '2027-12-01');
  const data = document['data'] as Data;
  assert.deepEqual([data['job_worker'], data['stage'], data['order_no'], data['articles'], data['makes']], ['Salim', 'Stitching', 'WO-1', 'Derby Black, Thread', undefined]);
});

test('the first stage sends no pieces, because there are none yet', () => {
  const { document, moves } = send({ stage_id: CUT, pieces: [{ parent_line: 1, qty: 10 }], lines: [{ item_id: LEATHER, qty: 20, lot: 'L1' }] });
  assert.deepEqual(moves, [{ item_id: LEATHER, place_id: STORE, to_place_id: SALIM, qty: -20, lot: 'L1' }]);
  assert.equal((document['data'] as Data)['makes'], true);
});

test('a challan that cannot be right is refused', () => {
  assert.throws(() => send({ ...STITCHING, job_worker_id: STORE }), /job worker/);
  assert.throws(() => send({ ...STITCHING, stage_id: STORE }), /work to be done/);
  assert.throws(() => send({ ...STITCHING, pieces: [] }), /how many pieces/);
  assert.throws(() => send({ ...STITCHING, pieces: [{ parent_line: 9, qty: 1 }] }), /not on WO-1/);
  assert.throws(() => send({ ...STITCHING, pieces: [{ parent_line: 1, qty: 1 }, { parent_line: 1, qty: 1 }] }), /twice/);
  assert.throws(() => send({}, null), /what you are sending/);
  assert.throws(() => send({ ...STITCHING, due_date: '2027-12-02' }), /within 365 days/);
  assert.throws(() => send({ ...STITCHING, due_date: '2026-11-30' }), /before the date/);
});

test('what comes back carries the job charge, and material is used by the recipe', () => {
  const { document, moves } = receive(challan(STITCHING), { lines: [{ parent_line: 1, qty: 18, rejected: 2, reject_reason: 'Hole' }, { parent_line: 2, qty: 0.5 }] });
  assert.deepEqual(moves, [
    { item_id: SHOE, size: '8', lot: 'WO-1', place_id: SALIM, qty: -20 },
    { item_id: SHOE, size: '8', lot: 'WO-1', place_id: SEW, qty: 18, absorb: true, extra_cost: 270 },
    { item_id: THREAD, place_id: SALIM, any_lot: true, to_place_id: STORE, qty: -0.5, unit_charge: 0 },
    { item_id: THREAD, place_id: SALIM, any_lot: true, qty: -2 },
  ]);
  assert.deepEqual(document['finishes'], [{ line: 1, qty: 20 }, { line: 2, qty: 2.5 }]);
  assert.equal(document['total_amount'], 270);
  assert.equal(document['tolerance'], 0);
  const data = document['data'] as Data;
  assert.deepEqual([data['sent_no'], data['rejected'], data['articles'], data['order_finishes']], ['JO-1', 2, 'Derby Black, Thread', undefined]);
});

test('a bill with another charge, and measured material, win over the challan and the recipe', () => {
  const { moves, document } = receive(challan(STITCHING), { piece_rate: '16.5', lines: [{ parent_line: 1, qty: 10 }, { parent_line: 2, used: '1.2' }] });
  assert.equal(document['total_amount'], 165);
  assert.equal(moves[2]!.qty, -1.2);
});

test('the recipe never uses more than the job worker still has', () => {
  const { moves } = receive(challan({ ...STITCHING, lines: [{ item_id: THREAD, qty: 0.4 }, { item_id: THREAD, qty: 1 }] }), { lines: [{ parent_line: 1, qty: 10 }] });
  assert.deepEqual(moves.slice(2).map(({ qty }) => qty), [-0.4, -0.6]);
});

test('no more comes back than was sent and not yet returned', () => {
  const half = challan(STITCHING, order, { 1: 12 });
  assert.throws(() => receive(half, { lines: [{ parent_line: 1, qty: 8, rejected: 1 }] }), /Size 8: only 8 still with Salim/);
  assert.throws(() => receive(half, { lines: [{ parent_line: 2, qty: 3.5 }] }), /Thread: only 3 still with Salim/);
  assert.throws(() => receive(half, { lines: [] }), /what came back/);
  assert.throws(() => receive(half, { lines: [{ parent_line: 7, qty: 1 }] }), /not on JO-1/);
  assert.throws(() => planDocument('jobwork_in', { request_key: KEY, lines: [] }, context(null)), /challan/);
});

test('the last stage done outside goes to the store and finishes the work order', () => {
  const { moves, document } = receive(challan({ stage_id: LAST, pieces: [{ parent_line: 2, qty: 5 }] }), { lines: [{ parent_line: 1, qty: 5 }] });
  assert.equal(moves[1]!.place_id, STORE);
  assert.deepEqual((document['data'] as Data)['order_finishes'], [{ line: 2, qty: 5 }]);
});

test('material alone comes back with its charge, less what was lost', () => {
  const dyeing = challan({ lines: [{ item_id: LEATHER, qty: 40, rate: 5 }] }, null);
  const { moves, document } = receive(dyeing, { lines: [{ parent_line: 1, qty: 38, used: 2 }] });
  assert.deepEqual(moves, [
    { item_id: LEATHER, place_id: SALIM, any_lot: true, to_place_id: STORE, qty: -38, unit_charge: 5 },
    { item_id: LEATHER, place_id: SALIM, any_lot: true, qty: -2 },
  ]);
  assert.equal(document['total_amount'], 190);
});

test('a promised date is only limited where the law says so', () => {
  assert.equal(dueDateOf(documentKind('purchase_order'), '2029-01-01', '2026-01-01'), '2029-01-01');
  assert.equal(dueDateOf(documentKind('purchase_order'), '', '2026-01-01'), null);
  assert.equal(dueDateOf(documentKind('goods_receipt'), '2026-02-01', '2026-01-01'), null);
});

test('a GSTIN is checked and a login is kept apart from the other fields', () => {
  const { fields } = MASTER_KINDS.job_worker;
  assert.equal(fieldValues(fields, { gstin: '09aaach7409r1zz' })['gstin'], '09AAACH7409R1ZZ');
  assert.throws(() => fieldValues(fields, { gstin: '123' }), /GSTIN/);
  const worker = masterRow(MASTER_KINDS.worker, MASTER_KINDS.worker.fields, { name: 'Asha', data: { user_id: SALIM, day_rate: '400' } }, true);
  assert.equal(worker['user_id'], SALIM);
  assert.deepEqual(worker['data'], { phone: null, day_rate: 400, notes: null });
  assert.equal('user_id' in masterRow(MASTER_KINDS.worker, [], { name: 'Asha' }, false), false);
  assert.throws(() => masterRow(MASTER_KINDS.worker, MASTER_KINDS.worker.fields, { name: 'A', data: { user_id: 'me' } }, true), /Employee login/);
});

test('only wage sheets are hidden from people who may see the rest', () => {
  assert.deepEqual(Object.entries(DOCUMENT_KINDS).filter(([, kind]) => 'viewPermission' in kind).map(([key]) => key), ['wage_sheet']);
  assert.throws(() => planDocument('wage_sheet', { request_key: KEY }, context(null)), /own page/);
});
