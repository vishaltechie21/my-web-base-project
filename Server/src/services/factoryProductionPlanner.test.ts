import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentKind, type DocumentKindKey } from '../config/factoryKinds.js';
import { planDocument, type PlanContext, type PlanParent } from './factoryMovementPlanner.js';
import { wholePieces } from './factoryProductionPlanner.js';
import { coloursFrom, recipeFrom, sizesOf, type Recipe } from './factoryRecipe.js';

const id = (digit: number) => `${String(digit).repeat(8)}-0000-4000-8000-000000000000`;
const [BLACK, TAN, LEATHER, SOLE, STORE, CUT, LAST, WORKER, KEY] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(id) as [string, string, string, string, string, string, string, string, string];
const STITCH = 'aaaaaaaa-0000-4000-8000-000000000000';
const SHOP = 'bbbbbbbb-0000-4000-8000-000000000000';

const recipe: Recipe = {
  route: [
    { stage_id: CUT, name: 'Cutting', rate: 5 },
    { stage_id: STITCH, name: 'Stitching', rate: 20 },
    { stage_id: LAST, name: 'Lasting', rate: 0 },
  ],
  bom: [
    { item_id: LEATHER, name: 'Leather', unit: 'sq ft', qty: 1.2, stage_id: CUT },
    { item_id: SOLE, name: 'Sole', unit: 'pair', qty: 1, stage_id: LAST },
  ],
};
const order: PlanParent = {
  id: id(9),
  kind: 'work_order',
  doc_no: 'WO-1',
  status: 'open',
  party_ledger_id: SHOP,
  lines: [{ line: 1, item_id: BLACK, size: '8', qty: 25 }, { line: 2, item_id: BLACK, size: '9', qty: 25 }],
  data: { article_id: BLACK, articles: 'Derby Black', place_id: STORE, recipe },
};
const sales: PlanParent = { ...order, kind: 'sales_order', doc_no: 'SO-1', lines: [{ line: 1, item_id: TAN, size: '8', qty: 5 }, { line: 2, item_id: BLACK, size: '9', qty: 5 }] };

function plan(kind: DocumentKindKey, input: Record<string, unknown>, changes: Partial<PlanContext> = {}) {
  const sizes = ['8', '9'];
  return planDocument(kind, { request_key: KEY, party_ledger_id: SHOP, data: { place_id: STORE }, ...input }, {
    items: new Map([
      [BLACK, { id: BLACK, name: 'Derby Black', is_active: true, sizes }],
      [TAN, { id: TAN, name: 'Derby Tan', is_active: true, sizes }],
    ]),
    recipes: new Map([[BLACK, recipe], [TAN, { route: [], bom: [] }]]),
    placeIds: new Set([STORE]),
    supplierIds: new Set(),
    customerIds: new Set([SHOP]),
    workers: new Map([[WORKER, 'Ramesh']]),
    parent: null,
    fields: documentKind(kind).fields,
    tolerance: 0,
    ...changes,
  });
}
const work = (stage: string, lines: object[], more: object = {}) => plan('production', { stage_id: stage, lines, ...more }, { parent: order });

test('a customer order keeps its products by size and moves nothing', () => {
  const { document, moves } = plan('sales_order', { lines: [{ item_id: BLACK, size: '8', qty: 10, rate: 500 }, { item_id: TAN, size: '9', qty: 2, rate: 600 }] });
  assert.deepEqual(moves, []);
  assert.equal(document['total_amount'], 6200);
  assert.equal((document['data'] as Record<string, unknown>)['articles'], 'Derby Black, Derby Tan');
});

test('a work order copies the recipe, and remembers the customer and the line it is for', () => {
  const { document } = plan('work_order', { party_ledger_id: undefined, lines: [{ item_id: BLACK, size: '9', qty: 5 }, { item_id: BLACK, size: '8', qty: 1 }] }, { parent: sales });
  const lines = document['lines'] as Array<{ parent_line?: number }>;
  assert.deepEqual(lines.map(({ parent_line }) => parent_line), [2, undefined]);
  assert.deepEqual((document['data'] as Record<string, unknown>)['recipe'], recipe);
  assert.equal(document['party_ledger_id'], SHOP);
});

test('the first stage makes pieces out of material', () => {
  const { moves, document } = work(CUT, [{ parent_line: 1, qty: 10 }], { worker_id: WORKER });
  assert.deepEqual(moves, [
    { item_id: BLACK, lot: 'WO-1', size: '8', place_id: CUT, qty: 10, absorb: true, worker_id: WORKER, pay_amount: 50 },
    { item_id: LEATHER, place_id: STORE, qty: -12, any_lot: true },
  ]);
  assert.deepEqual(document['finishes'], []);
});

test('a later stage takes good and rejected pieces from the stage before, and leaves rework there', () => {
  const { moves, document } = work(STITCH, [{ parent_line: 1, qty: 7, rejected: 2, rework: 1, reject_reason: 'Torn' }, { parent_line: 2, qty: 0 }]);
  assert.deepEqual(moves, [
    { item_id: BLACK, lot: 'WO-1', size: '8', place_id: CUT, qty: -9 },
    { item_id: BLACK, lot: 'WO-1', size: '8', place_id: STITCH, qty: 7, absorb: true },
  ]);
  assert.deepEqual(document['lines'], [{ line: 1, item_id: BLACK, qty: 7, size: '8', rejected: 2, rework: 1, reject_reason: 'Torn', parent_line: 1 }]);
});

test('the last stage puts good pieces in the store and finishes the work order', () => {
  const { moves, document } = work(LAST, [{ parent_line: 1, qty: 9, rejected: 1 }, { parent_line: 2, qty: 5 }], { materials: [{ item_id: SOLE, qty: '16' }] });
  assert.deepEqual(document['finishes'], [{ line: 1, qty: 9 }, { line: 2, qty: 5 }]);
  assert.deepEqual(moves.filter(({ qty = 0 }) => qty > 0).map(({ place_id }) => place_id), [STORE, STORE]);
  assert.equal(moves.at(-1)?.qty, -16);
  // 15 pieces should have used 15 soles; 16 were measured.
  assert.deepEqual((document['data'] as Record<string, unknown>)['materials'], [{ item_id: SOLE, name: 'Sole', unit: 'pair', standard: 15, qty: 16 }]);
});

test('what cannot be right is refused in plain words', () => {
  const wrong: Array<[string, () => unknown, RegExp]> = [
    ['no work order', () => plan('production', { stage_id: CUT, lines: [] }), /Choose the work order/],
    ['another stage', () => work(STORE, [{ parent_line: 1, qty: 1 }]), /Choose the stage/],
    ['an unknown worker', () => work(CUT, [{ parent_line: 1, qty: 1 }], { worker_id: SHOP }), /Choose the worker/],
    ['nothing done', () => work(CUT, [{ parent_line: 1, qty: '' }]), /how many were done/],
    ['a size that was not ordered', () => work(CUT, [{ parent_line: 7, qty: 1 }]), /not on WO-1/],
    ['a size twice', () => work(CUT, [{ parent_line: 1, qty: 1 }, { parent_line: 1, qty: 1 }]), /twice/],
    ['less than nothing', () => work(CUT, [{ parent_line: 1, qty: -1 }]), /0 or more/],
    ['a size the product does not have', () => plan('sales_order', { lines: [{ item_id: BLACK, size: '12', qty: 1 }] }), /not made in size 12/],
    ['a size left out', () => plan('sales_order', { lines: [{ item_id: BLACK, qty: 1 }] }), /choose the size/],
    ['two products on a work order', () => plan('work_order', { lines: [{ item_id: BLACK, size: '8', qty: 1 }, { item_id: TAN, size: '8', qty: 1 }] }), /one product and colour/],
    ['a product without stages', () => plan('work_order', { lines: [{ item_id: TAN, size: '8', qty: 1 }] }), /has no stages/],
    ['a customer nobody knows', () => plan('sales_order', { party_ledger_id: STORE, lines: [{ item_id: BLACK, size: '8', qty: 1 }] }), /Choose the customer/],
    ['a closed work order', () => plan('production', { stage_id: CUT, lines: [{ parent_line: 1, qty: 1 }] }, { parent: { ...order, status: 'done' } }), /is closed/],
  ];
  for (const [name, run, message] of wrong) assert.throws(run, message, name);
});

test('a recipe is checked against the lists of the factory', () => {
  const stages = new Map([[CUT, 'Cutting'], [LAST, 'Lasting']]);
  const materials = new Map([[LEATHER, { id: LEATHER, name: 'Leather', unit: 'sq ft' }]]);
  const read = (route: object[], bom: object[] = []) => recipeFrom({ route, bom }, stages, materials);
  assert.deepEqual(read([{ stage_id: CUT, rate: '5' }], [{ item_id: LEATHER, qty: '1.25', stage_id: CUT, name: 'typed' }]).bom, [
    { item_id: LEATHER, name: 'Leather', unit: 'sq ft', qty: 1.25, stage_id: CUT },
  ]);
  assert.throws(() => read([{ stage_id: STITCH }]), /choose the stage/);
  assert.throws(() => read([{ stage_id: CUT }, { stage_id: CUT }]), /only once/);
  assert.throws(() => read([{ stage_id: CUT }], [{ item_id: LEATHER, qty: 1, stage_id: LAST }]), /choose the stage that uses it/);
  assert.throws(() => read([{ stage_id: CUT }], [{ item_id: LEATHER, qty: 0, stage_id: CUT }]), /how much one piece needs/);
  assert.throws(() => read([{ stage_id: CUT }], [{ item_id: SOLE, qty: 1, stage_id: CUT }]), /choose the material/);
});

test('sizes and colours are read as a person types them', () => {
  assert.deepEqual(sizesOf(' 6, 7 ,7,, 8'), ['6', '7', '8']);
  assert.deepEqual(sizesOf(''), ['']);
  assert.deepEqual(coloursFrom([{ name: ' Black ' }, { name: '' }, { id: BLACK, name: 'Tan' }]), [{ name: 'Black' }, { name: 'Tan', id: BLACK }]);
  assert.throws(() => coloursFrom([{ name: 'Red' }, { name: 'red' }]), /twice/);
});

test('half a pair cannot be made, half a metre can', () => {
  assert.equal(wholePieces(0.5, 'metre', 'The quantity'), 0.5);
  assert.equal(wholePieces(2, 'pair', 'The quantity'), 2);
  for (const unit of ['pair', 'Pcs.', ' nos ', 'set']) assert.throws(() => wholePieces(0.5, unit, 'The quantity'), { status: 400 });
});
