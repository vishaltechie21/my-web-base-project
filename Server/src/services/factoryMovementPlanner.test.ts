import assert from 'node:assert/strict';
import { test } from 'node:test';
import { documentKind, type DocumentKindKey } from '../config/factoryKinds.js';
import { planDocument, type PlanContext, type PlanParent } from './factoryMovementPlanner.js';

const id = (digit: number) => `${String(digit).repeat(8)}-0000-4000-8000-000000000000`;
const [LEATHER, THREAD, OLD_ITEM, STORE, SUPPLIER, ORDER, KEY] = [1, 2, 3, 4, 5, 6, 7].map(id) as [string, string, string, string, string, string, string];

const order: PlanParent = {
  id: ORDER,
  kind: 'purchase_order',
  doc_no: 'PO-1',
  status: 'open',
  party_ledger_id: SUPPLIER,
  lines: [
    { line: 1, item_id: LEATHER, qty: 100, rate: 120 },
    { line: 2, item_id: THREAD, qty: 10, rate: 50 },
  ],
};

function plan(kind: DocumentKindKey, input: Record<string, unknown>, changes: Partial<PlanContext> = {}) {
  const context: PlanContext = {
    items: new Map([
      [LEATHER, { id: LEATHER, name: 'Leather', is_active: true }],
      [THREAD, { id: THREAD, name: 'Thread', is_active: true }],
      [OLD_ITEM, { id: OLD_ITEM, name: 'Old glue', is_active: false }],
    ]),
    placeIds: new Set([STORE]),
    supplierIds: new Set([SUPPLIER]),
    parent: null,
    fields: documentKind(kind).fields,
    tolerance: 0,
    ...changes,
  };
  return planDocument(kind, { request_key: KEY, party_ledger_id: SUPPLIER, data: { place_id: STORE, issued_to: 'Cutting' }, ...input }, context);
}

test('an order moves no stock and adds up its value', () => {
  const { document, moves } = plan('purchase_order', { lines: [{ item_id: LEATHER, qty: '100', rate: '120.5' }, { item_id: THREAD, qty: 10, rate: 50 }] });
  assert.deepEqual(moves, []);
  assert.equal(document['total_amount'], 12550);
  assert.equal(document['status'], 'open');
});

test('a receipt adds only what was accepted, and counts it against the order', () => {
  const { document, moves } = plan(
    'goods_receipt',
    { party_ledger_id: 'ignored', lines: [{ item_id: LEATHER, parent_line: 1, qty: 95, rejected: 5, reject_reason: 'Hole or cut', lot: 'L1' }] },
    { parent: order }
  );
  assert.deepEqual(moves, [{ item_id: LEATHER, place_id: STORE, lot: 'L1', qty: 95, unit_cost: 120 }]);
  assert.deepEqual(document['finishes'], [{ line: 1, qty: 95 }]);
  assert.equal(document['party_ledger_id'], SUPPLIER);
  assert.equal(document['status'], 'done');
});

test('a fully rejected line is kept on paper but moves nothing', () => {
  const { document, moves } = plan('goods_receipt', { lines: [{ item_id: LEATHER, parent_line: 1, qty: 0, rejected: 100 }] }, { parent: order });
  assert.deepEqual(moves, []);
  assert.deepEqual(document['finishes'], []);
  assert.equal((document['lines'] as unknown[]).length, 1);
});

test('a rate of zero typed on purpose is not replaced by the order rate', () => {
  const { moves } = plan('goods_receipt', { lines: [{ item_id: LEATHER, parent_line: 1, qty: 1, rate: 0 }] }, { parent: order });
  assert.equal(moves[0]?.unit_cost, 0);
});

test('an issue takes the oldest lot unless one is named', () => {
  const { moves } = plan('material_issue', { lines: [{ item_id: LEATHER, qty: 5 }, { item_id: THREAD, qty: 2, lot: 'T9' }] });
  assert.deepEqual(moves, [
    { item_id: LEATHER, place_id: STORE, qty: -5, any_lot: true },
    { item_id: THREAD, place_id: STORE, qty: -2, lot: 'T9' },
  ]);
});

test('a count sends what was counted, including zero', () => {
  const { moves } = plan('stock_count', { lines: [{ item_id: LEATHER, counted: 0, lot: 'L1' }] });
  assert.equal(moves[0]?.set_qty, 0);
});

const refused: Array<[string, DocumentKindKey, Record<string, unknown>, Partial<PlanContext>, RegExp]> = [
  ['no lines', 'purchase_order', { lines: [] }, {}, /at least one item/],
  ['an unknown material', 'purchase_order', { lines: [{ item_id: ORDER, qty: 1 }] }, {}, /Line 1: choose the material/],
  ['a material no longer used', 'purchase_order', { lines: [{ item_id: OLD_ITEM, qty: 1 }] }, {}, /no longer in use/],
  ['a zero quantity', 'purchase_order', { lines: [{ item_id: LEATHER, qty: 0 }] }, {}, /enter the quantity/],
  ['a negative quantity', 'material_issue', { lines: [{ item_id: LEATHER, qty: -5 }] }, {}, /0 or more/],
  ['a quantity that is not a number', 'purchase_order', { lines: [{ item_id: LEATHER, qty: 'ten' }] }, {}, /must be a number/],
  ['a supplier of somebody else', 'purchase_order', { party_ledger_id: ORDER, lines: [{ item_id: LEATHER, qty: 1 }] }, {}, /Choose the supplier/],
  ['a store of somebody else', 'material_issue', { data: { place_id: ORDER, issued_to: 'x' }, lines: [{ item_id: LEATHER, qty: 1 }] }, {}, /Choose the store/],
  ['an issue to nobody', 'material_issue', { data: { place_id: STORE }, lines: [{ item_id: LEATHER, qty: 1 }] }, {}, /Enter: Given to/],
  ['an item that is not on the order', 'goods_receipt', { lines: [{ item_id: THREAD, parent_line: 1, qty: 1 }] }, { parent: order }, /not on PO-1/],
  ['a receipt for a cancelled order', 'goods_receipt', { lines: [{ item_id: LEATHER, parent_line: 1, qty: 1 }] }, { parent: { ...order, status: 'cancelled' } }, /is cancelled/],
  ['a receipt for a closed order', 'goods_receipt', { lines: [{ item_id: LEATHER, parent_line: 1, qty: 1 }] }, { parent: { ...order, status: 'done' } }, /is closed/],
  ['a receipt made from a receipt', 'goods_receipt', { lines: [{ item_id: LEATHER, parent_line: 1, qty: 1 }] }, { parent: { ...order, kind: 'goods_receipt' } }, /cannot be made from/],
  ['the same lot counted twice', 'stock_count', { lines: [{ item_id: LEATHER, counted: 1 }, { item_id: LEATHER, counted: 2 }] }, {}, /counted twice/],
  ['a blank count', 'stock_count', { lines: [{ item_id: LEATHER, counted: '' }] }, {}, /you counted/],
  ['a date in the future', 'stock_count', { doc_date: '2999-01-01', lines: [{ item_id: LEATHER, counted: 1 }] }, {}, /in the future/],
  ['a date that does not exist', 'stock_count', { doc_date: '2026-02-30', lines: [{ item_id: LEATHER, counted: 1 }] }, {}, /not a valid date/],
  ['a promised date before the order', 'purchase_order', { doc_date: '2026-05-10', due_date: '2026-05-09', lines: [{ item_id: LEATHER, qty: 1 }] }, {}, /before the date/],
];
for (const [name, kind, input, changes, message] of refused) {
  test(`refuses ${name}`, () => assert.throws(() => plan(kind, input, changes), message));
}
