import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planDocument, type PlanContext, type PlanParent } from './factoryMovementPlanner.js';

const id = (digit: number) => `${String(digit).repeat(8)}-0000-4000-8000-000000000000`;
const [SHOE, BOOT, STORE, CUSTOMER, KEY] = [1, 2, 3, 4, 5].map(id) as [string, string, string, string, string];
const order: PlanParent = {
  id: id(6), kind: 'sales_order', doc_no: 'SO-1', status: 'open', party_ledger_id: CUSTOMER,
  lines: [{ line: 1, item_id: SHOE, size: '8', qty: 10, rate: 900 }, { line: 2, item_id: SHOE, size: '9', qty: 10, rate: 900 }],
};
const sent: PlanParent = {
  id: id(7), kind: 'dispatch', doc_no: 'DC-1', status: 'done', party_ledger_id: CUSTOMER, doc_date: '2026-12-10',
  lines: [{ line: 1, item_id: SHOE, size: '8', qty: 10, rate: 900, done: 4 }, { line: 2, item_id: BOOT, qty: 3, rate: 2000 }],
};
const context = (parent: PlanParent | null): PlanContext => ({
  items: new Map([[SHOE, { id: SHOE, name: 'Derby', is_active: true, sizes: ['8', '9'] }], [BOOT, { id: BOOT, name: 'Boot', is_active: true, sizes: [''] }]]),
  placeIds: new Set([STORE]), supplierIds: new Set(), customerIds: new Set([CUSTOMER]), parent, fields: [], tolerance: 0,
});
const plan = (kind: 'dispatch' | 'sales_return' | 'product_count', input: object, parent: PlanParent | null = null) =>
  planDocument(kind, { request_key: KEY, doc_date: '2026-12-20', data: { place_id: STORE }, ...input }, context(parent));

test('a dispatch takes the oldest goods, uses the prices of the order and counts on it', () => {
  const { document, moves } = plan('dispatch', { lines: [{ item_id: SHOE, size: '9', qty: 4 }, { item_id: SHOE, size: '8', qty: 5, rate: 850 }] }, order);
  assert.deepEqual(moves, [
    { item_id: SHOE, size: '9', place_id: STORE, qty: -4, any_lot: true },
    { item_id: SHOE, size: '8', place_id: STORE, qty: -5, any_lot: true },
  ]);
  assert.deepEqual(document['finishes'], [{ line: 2, qty: 4 }, { line: 1, qty: 5 }]);
  assert.equal(document['total_amount'], 4 * 900 + 5 * 850);
  assert.equal(document['party_ledger_id'], CUSTOMER);
  assert.equal(document['status'], 'done');
});

test('goods can be sent without an order, but never something that is not on it', () => {
  const { document } = plan('dispatch', { party_ledger_id: CUSTOMER, lines: [{ item_id: BOOT, qty: 2, rate: 100 }] });
  assert.deepEqual([document['finishes'], document['total_amount']], [[], 200]);
  assert.throws(() => plan('dispatch', { lines: [{ item_id: BOOT, qty: 2 }] }, order), /Boot is not on SO-1/);
  assert.throws(() => plan('dispatch', { lines: [{ item_id: BOOT, qty: 2 }] }), /Choose the customer/);
  assert.throws(() => plan('dispatch', { lines: [{ item_id: SHOE, size: '8', qty: 1 }] }, { ...order, status: 'done' }), /closed/);
});

test('good pieces go back into stock, damaged ones do not, and both are given back', () => {
  const { document, moves } = plan('sales_return', { lines: [{ parent_line: 1, qty: 2, rejected: 1 }, { parent_line: 2, rejected: 1 }] }, sent);
  assert.deepEqual(moves, [{ item_id: SHOE, size: '8', place_id: STORE, qty: 2, return_of: sent.id }]);
  assert.deepEqual(document['finishes'], [{ line: 1, qty: 3 }, { line: 2, qty: 1 }]);
  assert.equal(document['total_amount'], 3 * 900 + 2000);
  assert.equal(document['tolerance'], 0);
  assert.equal((document['data'] as Record<string, unknown>)['rejected'], 2);
});

test('a return that cannot be right is refused', () => {
  assert.throws(() => plan('sales_return', { lines: [{ parent_line: 1, qty: 7 }] }, sent), /only 6 can still come back/);
  assert.throws(() => plan('sales_return', { lines: [{ parent_line: 9, qty: 1 }] }, sent), /not on DC-1/);
  assert.throws(() => plan('sales_return', { lines: [] }, sent), /how many came back/);
  assert.throws(() => plan('sales_return', { doc_date: '2026-12-09', lines: [{ parent_line: 1, qty: 1 }] }, sent), /before the goods were sent/);
});

test('a product count corrects all lots of a size together', () => {
  const { moves } = plan('product_count', { lines: [{ item_id: SHOE, size: '8', counted: 0 }, { item_id: SHOE, size: '9', counted: 12, rate: 400 }] });
  assert.deepEqual(moves, [
    { item_id: SHOE, size: '8', place_id: STORE, set_qty: 0, any_lot: true, reason: 'Product count' },
    { item_id: SHOE, size: '9', place_id: STORE, set_qty: 12, any_lot: true, unit_cost: 400, reason: 'Product count' },
  ]);
  assert.throws(() => plan('product_count', { lines: [{ item_id: SHOE, size: '8' }] }), /how many you counted/);
});
