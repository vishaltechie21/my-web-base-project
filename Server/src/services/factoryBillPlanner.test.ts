import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GstSettings } from '../config/factoryTemplates.js';
import { gstRateFor, lastDayForGst, planCreditNote, planSalesBill, planSupplierBill, type BillPaper, type BillPlan, type SavedBill } from './factoryBillPlanner.js';
import { gstSettings } from './factoryInput.js';
import { tallyFiles, type TradeVoucher } from './factoryTallyExport.js';

const RULES = [{ from: '2025-09-22', rate: 5, upto: 2500, rate_above: 18 }];
const GST: GstSettings = { scheme: 'regular', gstin: '09ABCDE1234F1ZY', state_code: '09', rules: RULES, eway_limit: 50000 };
const AGRA = { id: 'c1', name: 'Agra Shoes & Sons', gstin: '09AAACA1111A1ZQ', state_code: '09' };
const DELHI = { id: 'c2', name: 'Delhi Mart', gstin: '07AAACA1111A1ZU', state_code: '07' };
const paper = (over: Partial<BillPaper> = {}): BillPaper => ({
  kind: 'dispatch', doc_no: 'DC-1', doc_date: '2026-12-10', data: {}, party_details: AGRA, gst_rates: {},
  lines: [{ item_id: 'derby', size: '8', qty: 10, rate: 899.5 }, { item_id: 'derby', size: '9', qty: 5, rate: 899.5 }, { item_id: 'boot', qty: 2, rate: 3000 }],
  items: { derby: { name: 'Derby', unit: 'pair', hsn: '6403' }, boot: { name: 'Boot', unit: 'pair', hsn: '6403' } },
  ...over,
});
/** Both sides are the same, and no line is zero: otherwise Accounts refuses the bill. */
function balanced({ entries }: BillPlan) {
  const side = (which: string) => entries.filter(({ dr_cr }) => dr_cr === which).reduce((sum, { amount }) => sum + Math.round(Number(amount) * 100), 0);
  assert.equal(side('DR'), side('CR'));
  assert.ok(entries.every(({ amount }) => Number(amount) > 0));
}
const saved = ({ bill, date }: BillPlan): SavedBill => ({ ...bill, voucher_id: 'v1', no: 'SI-1', type: 'sales_invoice', date });

test('the rate depends on the day and on the price of one pair', () => {
  assert.equal(gstRateFor(RULES, '2026-12-10', 2500), 5);
  assert.equal(gstRateFor(RULES, '2026-12-10', 2500.01), 18);
  assert.equal(gstRateFor(RULES, '2025-09-21', 100), null);
  assert.equal(gstRateFor([...RULES, { from: '2027-01-01', rate: 7 }], '2027-01-01', 9999), 7);
});

test('a bill in the same state has CGST and SGST, one line for each product, and a round total', () => {
  const plan = planSalesBill(paper(), GST, {});
  const { bill } = plan;
  assert.deepEqual(plan.problems, []);
  assert.deepEqual(bill.lines.map(({ sizes, qty, taxable, gst_rate, cgst, sgst, igst }) => [sizes, qty, taxable, gst_rate, cgst, sgst, igst]), [
    ['8 × 10, 9 × 5', 15, 13492.5, 5, 337.31, 337.31, 0],
    [undefined, 2, 6000, 18, 540, 540, 0],
  ]);
  assert.deepEqual([bill.title, bill.taxable, bill.cgst, bill.sgst, bill.total, bill.round_off], ['Tax Invoice', 19492.5, 877.31, 877.31, 21247, -0.12]);
  balanced(plan);
});

test('a bill to another state has IGST', () => {
  const plan = planSalesBill(paper({ party_details: DELHI }), GST, {});
  assert.deepEqual([plan.bill.cgst, plan.bill.igst, plan.bill.place.state], [0, 1754.63, 'Delhi']);
  balanced(plan);
});

test('the price limit counts after the discount', () => {
  const boots = paper({ lines: [{ item_id: 'boot', qty: 1, rate: 2700 }] });
  assert.equal(planSalesBill(boots, GST, {}).bill.lines[0]!.gst_rate, 18);
  const plan = planSalesBill(boots, GST, { discount_percent: '10' });
  assert.deepEqual([plan.bill.lines[0]!.gst_rate, plan.bill.taxable, plan.bill.gross], [5, 2430, 2700]);
  balanced(plan);
});

test('a rate on the product itself counts first, also when it is zero', () => {
  const plan = planSalesBill(paper({ gst_rates: { derby: 0, boot: 12 } }), GST, {});
  assert.deepEqual(plan.bill.lines.map(({ gst_rate }) => gst_rate), [0, 12]);
  balanced(plan);
  assert.equal(planSalesBill(paper({ gst_rates: { derby: 0, boot: 0 } }), GST, {}).bill.title, 'Bill of Supply');
});

test('everything that is missing is said together', () => {
  const { problems } = planSalesBill(paper({ doc_date: '2025-01-01', items: { derby: { name: 'Derby' }, boot: { name: 'Boot', hsn: '64' } } }), GST, {});
  assert.equal(problems.length, 3);
  assert.match(planSalesBill(paper(), { ...GST, scheme: null }, {}).problems[0]!, /charges GST/);
  const big = paper({ party_details: { name: 'Walk in' }, lines: [{ item_id: 'derby', qty: 60, rate: 900 }] });
  assert.match(planSalesBill(big, GST, {}).problems[0]!, /address and state/);
  assert.deepEqual(planSalesBill({ ...big, party_details: { name: 'Walk in', state_code: '07', address: 'Delhi' } }, GST, {}).problems, []);
});

test('without GST, or under composition, no tax is charged', () => {
  const none = planSalesBill(paper(), { ...GST, scheme: 'none', gstin: '', state_code: '' }, {});
  assert.deepEqual([none.problems, none.bill.title, none.bill.taxable, none.bill.total], [[], 'Bill', 19492.5, 19493]);
  balanced(none);
  const composition = planSalesBill(paper(), { ...GST, scheme: 'composition' }, {});
  assert.deepEqual([composition.bill.title, composition.bill.cgst], ['Bill of Supply', 0]);
  assert.match(composition.bill.note!, /not eligible to collect tax/);
  assert.match(planSalesBill(paper({ party_details: DELHI }), { ...GST, scheme: 'composition' }, {}).problems[0]!, /another state/);
});

test('a bill is not dated before the goods were sent', () => {
  assert.throws(() => planSalesBill(paper(), GST, { date: '2026-12-09' }), /before the goods/);
  assert.throws(() => planSalesBill(paper(), GST, { due_date: '2026-12-09' }), /Pay by/);
  assert.throws(() => planSalesBill(paper(), GST, { discount_percent: 100 }), /less than 100/);
});

const back = (against: SavedBill, over: Partial<BillPaper> = {}) =>
  paper({ kind: 'sales_return', doc_no: 'SR-1', doc_date: '2026-12-15', data: { sent_no: 'DC-1', reason: 'Wrong size' }, against, lines: [{ item_id: 'derby', size: '8', qty: 2, rejected: 1, rate: 899.5 }], ...over });

test('a credit note takes back what was billed, at the rates of the bill', () => {
  const bill = planSalesBill(paper(), GST, { discount_percent: 10 });
  const plan = planCreditNote(back(saved(bill)), { ...GST, rules: [{ from: '2026-01-01', rate: 28 }] }, {});
  assert.deepEqual([plan.bill.lines[0]!.qty, plan.bill.taxable, plan.bill.cgst, plan.bill.total], [3, 2428.65, 60.72, 2550]);
  assert.deepEqual([plan.bill.against, plan.bill.reason, plan.against_voucher_id], [{ no: 'SI-1', date: '2026-12-10' }, 'Wrong size', 'v1']);
  balanced(plan);
  // Everything back gives everything back.
  const all = planCreditNote(back(saved(bill), { lines: paper().lines }), GST, {});
  assert.deepEqual([all.bill.taxable, all.bill.cgst, all.bill.total], [bill.bill.taxable, bill.bill.cgst, bill.bill.total]);
});

test('a credit note needs the bill, and gives no GST back once it is too late', () => {
  assert.throws(() => planCreditNote({ ...back(saved(planSalesBill(paper(), GST, {}))), against: null }, GST, {}), /Make the bill of DC-1 first/);
  assert.equal(lastDayForGst('2026-12-10'), '2027-11-30');
  assert.equal(lastDayForGst('2026-03-31'), '2026-11-30');
  const old = { ...saved(planSalesBill(paper({ doc_date: '2025-10-01' }), GST, {})) };
  const plan = planCreditNote(back(old), GST, {});
  assert.deepEqual([plan.bill.cgst, plan.bill.total], [0, 2699]);
  assert.match(plan.bill.note!, /Without GST/);
  balanced(plan);
});

const receipt = (over: Partial<BillPaper> = {}) =>
  paper({ kind: 'goods_receipt', doc_no: 'GRN-1', data: { bill_no: 'B-7' }, party_details: DELHI, lines: [{ item_id: 'leather', qty: 100, rate: 90, rejected: 5 }, { item_id: 'glue', qty: 0, rate: 10 }], items: { leather: { name: 'Leather', unit: 'sq ft', hsn: '4107' }, glue: { name: 'Glue' } }, gst_rates: { leather: 5 }, ...over });

test('the bill of a supplier is for what was accepted, and its GST can be claimed', () => {
  const plan = planSupplierBill(receipt(), GST, { bill_total: '9450.4' });
  assert.deepEqual([plan.problems, plan.reference_no, plan.bill.taxable, plan.bill.igst, plan.bill.total, plan.bill.round_off], [[], 'B-7', 9000, 450, 9450.4, 0.4]);
  assert.deepEqual(plan.entries.map(({ dr_cr, amount }) => [dr_cr, amount]), [['CR', 9450.4], ['DR', 9000], ['DR', 450], ['DR', 0.4]]);
  balanced(plan);
  assert.match(planSupplierBill(receipt(), GST, { bill_total: 9900 }).problems[0]!, /The bill says/);
  assert.match(planSupplierBill(receipt({ data: {} }), GST, {}).problems[0]!, /number on the bill/);
});

test('GST that cannot be claimed is part of the cost', () => {
  const plan = planSupplierBill(receipt(), { ...GST, scheme: 'composition' }, {});
  assert.deepEqual(plan.entries.map(({ amount }) => amount), [9450, 9450]);
  const small = planSupplierBill(receipt({ party_details: { name: 'Ramu' } }), GST, { gst_rate: 5 });
  assert.match(small.problems[0]!, /Add the GSTIN of Ramu/);
  assert.equal(small.bill.total, 9000);
});

test('GST settings are checked and kept with the newest rate first', () => {
  const rules = [{ from: '2025-09-22', rate: '5', upto: '2500', rate_above: '18' }, { from: '2027-04-01', rate: '0', upto: '' }];
  assert.deepEqual(gstSettings({ scheme: 'regular', gstin: ' 09abcde1234f1zy', rules }), {
    scheme: 'regular', gstin: '09ABCDE1234F1ZY', state_code: '09', rules: [{ from: '2027-04-01', rate: 0 }, { from: '2025-09-22', rate: 5, upto: 2500, rate_above: 18 }], eway_limit: 50000,
  });
  assert.throws(() => gstSettings({ scheme: 'regular' }), /Enter the GSTIN/);
  assert.throws(() => gstSettings({ scheme: 'regular', gstin: '99ABCDE1234F1Z5' }), /not valid/);
  assert.throws(() => gstSettings({ scheme: 'none', rules: [{ from: '2026-01-01' }] }), /Enter the GST rate/);
  assert.throws(() => gstSettings({ scheme: 'none', rules: [rules[0], rules[0]] }), /same day/);
});

test('Tally files hold each ledger once, balance, and leave out cancelled bills', () => {
  const plan = planSalesBill(paper(), GST, {});
  const party = { ledger_id: 'c1', ledger: AGRA.name, code: null, type: 'customer', gstin: AGRA.gstin, state_code: '09', is_party: true };
  const entry = (code: string, dr_cr: 'DR' | 'CR', amount: number) => ({ ...party, ledger_id: code, ledger: code, code, gstin: null, is_party: false, dr_cr, amount });
  const voucher = {
    id: 'v1', type: 'sales_invoice', no: 'SI-1', date: '2026-12-10', reference_no: 'DC-1', is_cancelled: false, narration: 'A < B', total: 21247, party: AGRA.name, bill: plan.bill,
    document_id: 'd', kind: 'dispatch', doc_no: 'DC-1', bill_ref: 'SI-1', bill_ref_type: 'new_ref',
    entries: [{ ...party, dr_cr: 'DR', amount: 21247 }, entry('INC-FAC-SALES', 'CR', 19492.5), entry('LIA-GST-CGST', 'CR', 877.31), entry('LIA-GST-SGST', 'CR', 877.31), entry('EXP-ROUND-OFF', 'DR', 0.12)],
  } as TradeVoucher;
  const files = tallyFiles([voucher, { ...voucher, id: 'v2' }, { ...voucher, id: 'v3', is_cancelled: true }]);
  assert.equal(files.count, 2);
  assert.equal(files.ledgers.match(/<LEDGER /g)!.length, 5);
  assert.match(files.ledgers, /<NAME>Agra Shoes &amp; Sons<\/NAME><\/NAME\.LIST><PARENT>Sundry Debtors<\/PARENT>/);
  assert.match(files.ledgers, /<PARENT>Duties &amp; Taxes<\/PARENT>.*<GSTDUTYHEAD>Central Tax<\/GSTDUTYHEAD>/);
  assert.match(files.vouchers, /<DATE>20261210<\/DATE>/);
  assert.match(files.vouchers, /A &lt; B/);
  const amounts = [...files.vouchers.matchAll(/<\/ISPARTYLEDGER><AMOUNT>(-?[\d.]+)</g)].map(([, value]) => Math.round(Number(value) * 100));
  assert.equal(amounts.reduce((sum, value) => sum + value, 0), 0);
});
