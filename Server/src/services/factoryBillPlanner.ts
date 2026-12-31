/**
 * Works out GST bills, credit notes and supplier bills, and what each one writes in
 * Accounts. It reads and saves nothing, so every rule can be tested without a database.
 *
 * GST rates are never in this file. They come from the product, or from the dated
 * rules in the factory's settings.
 */

import type { GstRule, GstSettings } from '../config/factoryTemplates.js';
import { GST_STATES } from '../config/gstStates.js';
import { round2 } from '../utils/serviceHelpers.js';
import { amount, date, fail, pastDate, text, type Row } from './factoryInput.js';

/** From this value on, the bill of a customer without GSTIN needs their address and state (Rule 46). */
const ADDRESS_NEEDED_FROM = 50_000;
/** A supplier may round their total. More than this is a mistake. */
const MAX_ROUNDING = 5;

export interface BillParty {
  id?: string;
  name: string;
  gstin?: string | null;
  state_code?: string | null;
  address?: string | null;
  phone?: string | null;
}

export interface BillLine {
  item_id: string;
  name: string;
  hsn?: string;
  unit?: string;
  /** Such as "6 × 10, 7 × 12". */
  sizes?: string;
  qty: number;
  /** Before the discount. */
  rate: number;
  taxable: number;
  gst_rate: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface BillTotals {
  gross: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  round_off: number;
  total: number;
}

/** A bill as it is printed. Kept whole, so it stays the same when a product or rate changes later. */
export interface Bill extends BillTotals {
  title: string;
  scheme: NonNullable<GstSettings['scheme']>;
  seller: { gstin: string; state_code: string; state: string };
  party: BillParty & { state?: string };
  /** Where the goods are supplied. Another state than the seller's means IGST. */
  place: { state_code: string; state: string };
  is_interstate: boolean;
  discount_percent: number;
  due_date?: string | null;
  lines: BillLine[];
  /** On a credit note: the bill it takes back. */
  against?: { no: string; date: string };
  reason?: string;
  note?: string;
}

/** A bill read back from Accounts. */
export interface SavedBill extends Bill {
  voucher_id: string;
  no: string;
  type: string;
  date: string;
}

/** A paper as `fn_fac_document_page` sends it. */
export interface BillPaper {
  kind: string;
  doc_no: string;
  doc_date: string;
  lines: Array<{ item_id: string; size?: string; qty: number; rate?: number; rejected?: number }>;
  items: Record<string, { name: string; unit?: string; hsn?: string | null }>;
  data: Row;
  party_details: BillParty | null;
  /** GST rates set on the product or material itself. */
  gst_rates: Record<string, number>;
  against?: SavedBill | null;
}

export interface BillPlan {
  type: 'sales_invoice' | 'credit_note' | 'purchase_invoice';
  date: string;
  due_date: string | null;
  reference_no?: string;
  against_voucher_id?: string;
  bill: Bill;
  entries: Row[];
  /** What has to be put right first. Shown together, so nobody has to find them one by one. */
  problems: string[];
}

const stateName = (code: string) => GST_STATES[code] ?? '';
const sumOf = <T>(rows: T[], value: (row: T) => number) => round2(rows.reduce((sum, row) => sum + value(row), 0));

/** The rate of a price on a day, or null when no rule covers it. */
export function gstRateFor(rules: GstRule[], day: string, price: number): number | null {
  const rule = [...rules].sort((a, b) => b.from.localeCompare(a.from)).find(({ from }) => from <= day);
  if (!rule) return null;
  return rule.upto !== undefined && price > rule.upto ? (rule.rate_above ?? rule.rate) : rule.rate;
}

/** Half of the tax goes to the state and half to the centre, or all of it is IGST. */
function taxOn(taxable: number, rate: number, isInterstate: boolean) {
  const half = round2((taxable * rate) / 200);
  return isInterstate ? { cgst: 0, sgst: 0, igst: round2((taxable * rate) / 100) } : { cgst: half, sgst: half, igst: 0 };
}

interface Priced {
  item_id: string;
  size?: string;
  qty: number;
  rate: number;
  gst_rate: number;
}

/** One line for each product and price, with its sizes in one text. */
function billLines(rows: Priced[], paper: BillPaper, discount: number, isInterstate: boolean): BillLine[] {
  const groups = new Map<string, Priced[]>();
  for (const row of rows) {
    const key = `${row.item_id}|${row.rate}|${row.gst_rate}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return [...groups.values()].map((group) => {
    const { item_id, rate, gst_rate } = group[0]!;
    const { name = '', hsn, unit } = paper.items[item_id] ?? {};
    const qty = Number(group.reduce((sum, row) => sum + row.qty, 0).toFixed(3));
    const taxable = round2(qty * rate * (1 - discount / 100));
    const sizes = group.filter(({ size }) => size).map((row) => `${row.size} × ${row.qty}`).join(', ');
    return { item_id, name, ...(hsn ? { hsn } : {}), ...(unit ? { unit } : {}), ...(sizes ? { sizes } : {}), qty, rate, taxable, gst_rate, ...taxOn(taxable, gst_rate, isInterstate) };
  });
}

/** Rounded to the rupee, or to the total that is printed on the bill of a supplier. */
function totalsOf(lines: BillLine[], printedTotal?: number): BillTotals {
  const [taxable, cgst, sgst, igst] = [sumOf(lines, (line) => line.taxable), sumOf(lines, (line) => line.cgst), sumOf(lines, (line) => line.sgst), sumOf(lines, (line) => line.igst)];
  const exact = round2(taxable + cgst + sgst + igst);
  const total = printedTotal ?? Math.round(exact);
  return { gross: sumOf(lines, ({ qty, rate }) => qty * rate), taxable, cgst, sgst, igst, round_off: round2(total - exact), total };
}

type Ledger = [code: string, name: string, category: string, type: string, balance: string];
const LEDGERS = {
  sales: ['INC-FAC-SALES', 'Factory Sales', 'income', 'general', 'CR'],
  returns: ['INC-FAC-RETURNS', 'Factory Sales Returns', 'income', 'general', 'DR'],
  purchases: ['EXP-FAC-PURCHASES', 'Factory Purchases', 'expense', 'general', 'DR'],
  job_work: ['EXP-FAC-JOBWORK', 'Job Work Charges', 'expense', 'general', 'DR'],
  round_off: ['EXP-ROUND-OFF', 'Round Off', 'expense', 'general', 'DR'],
} satisfies Record<string, Ledger>;
const TAXES = [['cgst', 'CGST'], ['sgst', 'SGST'], ['igst', 'IGST']] as const;
const taxLedger = (tax: string, isOutput: boolean): Ledger =>
  isOutput ? [`LIA-GST-${tax}`, `Output ${tax}`, 'liability', 'tax', 'CR'] : [`AST-GST-${tax}`, `Input ${tax}`, 'asset', 'tax', 'DR'];

/**
 * The two sides of a bill in Accounts. `goods` is where the value of the goods goes and
 * `isGoodsCredit` its side. GST a factory cannot claim back is part of that value.
 */
function entriesOf(bill: Bill, goods: Ledger, isGoodsCredit: boolean, isOutput: boolean, isTaxClaimed = true): Row[] {
  const [side, other] = isGoodsCredit ? ['CR', 'DR'] : ['DR', 'CR'];
  const roundSide = bill.round_off > 0 ? side : other;
  const entries: Row[] = [
    { party: true, dr_cr: other, amount: bill.total },
    ...bill.lines.map((line) => ({
      ledger: goods,
      dr_cr: side,
      amount: isTaxClaimed ? line.taxable : round2(line.taxable + line.cgst + line.sgst + line.igst),
      item_name: line.name,
      quantity: line.qty,
      rate: round2(line.rate),
      unit: line.unit ?? null,
      hsn_sac_code: line.hsn ?? null,
      gst_rate: line.gst_rate,
      cgst_amount: line.cgst,
      sgst_amount: line.sgst,
      igst_amount: line.igst,
    })),
    ...(isTaxClaimed ? TAXES.map(([key, label]) => ({ ledger: taxLedger(label, isOutput), dr_cr: side, amount: bill[key] })) : []),
    { ledger: LEDGERS.round_off, dr_cr: roundSide, amount: Math.abs(bill.round_off) },
  ];
  // Accounts refuses a line of zero, such as a free sample.
  return entries.filter((entry) => Number(entry['amount']) > 0);
}

const sellerOf = ({ gstin, state_code }: GstSettings) => ({ gstin, state_code, state: stateName(state_code) });

function dueDate(input: Row, day: string): string | null {
  const due = date(input['due_date'], '"Pay by"');
  if (due && due < day) fail('"Pay by" is before the date of the bill');
  return due;
}

/** The GST bill of a dispatch. */
export function planSalesBill(paper: BillPaper, gst: GstSettings, input: Row): BillPlan {
  const problems: string[] = [];
  const day = pastDate(input['date'] || paper.doc_date);
  if (day < paper.doc_date) fail(`The bill cannot be before the goods were sent on ${paper.doc_date}`);
  const discount = amount(input['discount_percent'], 'Discount', 2);
  if (discount >= 100) fail('The discount must be less than 100%');
  const customer = paper.party_details ?? fail('This paper has no customer');
  if (!gst.scheme) problems.push('Say in Settings if the factory charges GST');
  const scheme = gst.scheme ?? 'none';
  const seller = sellerOf(gst);
  const stateCode = customer.gstin?.slice(0, 2) || customer.state_code || seller.state_code;
  const isInterstate = scheme === 'regular' && stateCode !== seller.state_code;

  const missing = new Set<string>();
  const rows = paper.lines.map((line): Priced => {
    const rate = Number(line.rate ?? 0);
    const own = paper.gst_rates[line.item_id];
    // The price limit counts for one pair, after the discount and before GST.
    const found = scheme === 'regular' ? (own ?? gstRateFor(gst.rules, day, round2(rate * (1 - discount / 100)))) : 0;
    if (found === null) missing.add(`Add the GST rate for ${day} in Settings`);
    const { name = '', hsn } = paper.items[line.item_id] ?? {};
    if (scheme === 'regular' && !/^\d{4,8}$/.test((hsn ?? '').trim())) missing.add(`Add the HSN code of ${name}, 4 to 8 numbers, under Products`);
    return { item_id: line.item_id, ...(line.size ? { size: line.size } : {}), qty: line.qty, rate, gst_rate: Number(found ?? 0) };
  });
  problems.push(...missing);

  const lines = billLines(rows, paper, discount, isInterstate);
  const totals = totalsOf(lines);
  if (totals.total <= 0) problems.push('There is nothing to bill: the goods have no price');
  if (scheme === 'composition' && stateCode !== seller.state_code) problems.push('Under the composition scheme, goods cannot be sold to another state');
  if (scheme === 'regular' && !customer.gstin && totals.taxable >= ADDRESS_NEEDED_FROM && !(customer.address && customer.state_code)) {
    problems.push(`Add the address and state of ${customer.name}. The bill is ₹50,000 or more and they have no GSTIN.`);
  }
  const hasTax = lines.some(({ gst_rate }) => gst_rate > 0);
  const due = dueDate(input, day);
  const bill: Bill = {
    title: scheme === 'none' ? 'Bill' : hasTax ? 'Tax Invoice' : 'Bill of Supply',
    scheme,
    seller,
    party: { ...customer, state: stateName(customer.gstin?.slice(0, 2) || customer.state_code || '') },
    place: { state_code: stateCode, state: stateName(stateCode) },
    is_interstate: isInterstate,
    discount_percent: discount,
    ...(due ? { due_date: due } : {}),
    lines,
    ...totals,
    ...(scheme === 'composition' ? { note: 'Composition taxable person, not eligible to collect tax on supplies' } : {}),
  };
  return { type: 'sales_invoice', date: day, due_date: due, bill, entries: entriesOf(bill, LEDGERS.sales, true, true), problems };
}

/** GST can be taken back until 30 November after the financial year of the bill (section 34). */
export function lastDayForGst(billDate: string): string {
  const [year, month] = billDate.split('-').map(Number) as [number, number];
  return `${month >= 4 ? year + 1 : year}-11-30`;
}

/** Takes back what a bill charged for the goods that came back, with the same prices and rates. */
export function planCreditNote(paper: BillPaper, _gst: GstSettings, input: Row): BillPlan {
  const { against } = paper;
  if (!against) return fail(`Make the bill of ${text(paper.data['sent_no'])} first`);
  const day = pastDate(input['date'] || (paper.doc_date > against.date ? paper.doc_date : against.date));
  if (day < against.date || day < paper.doc_date) fail('The credit note cannot be before the bill or before the goods came back');
  const lastDay = lastDayForGst(against.date);
  const isLate = day > lastDay && against.cgst + against.sgst + against.igst > 0;

  const rows = paper.lines.map((line): Priced => {
    const rate = Number(line.rate ?? 0);
    const billed = against.lines.find((entry) => entry.item_id === line.item_id && entry.rate === rate) ?? fail(`${paper.items[line.item_id]?.name} is not on ${against.no}`);
    return { item_id: line.item_id, ...(line.size ? { size: line.size } : {}), qty: Number((line.qty + (line.rejected ?? 0)).toFixed(3)), rate, gst_rate: isLate ? 0 : billed.gst_rate };
  });
  const lines = billLines(rows, paper, against.discount_percent, against.is_interstate)
    // Named as on the bill, even if the product was changed since.
    .map((line) => ({ ...line, ...(({ name, hsn }) => ({ name, ...(hsn ? { hsn } : {}) }))(against.lines.find(({ item_id }) => item_id === line.item_id)!) }));
  const totals = totalsOf(lines);
  const bill: Bill = {
    title: 'Credit Note',
    scheme: against.scheme,
    seller: against.seller,
    party: against.party,
    place: against.place,
    is_interstate: against.is_interstate,
    discount_percent: against.discount_percent,
    lines,
    ...totals,
    against: { no: against.no, date: against.date },
    reason: text(paper.data['reason']),
    ...(isLate ? { note: `Without GST: the GST of ${against.no} could be taken back until ${lastDay}` } : {}),
  };
  return {
    type: 'credit_note',
    date: day,
    due_date: null,
    against_voucher_id: against.voucher_id,
    bill,
    entries: entriesOf(bill, LEDGERS.returns, false, true),
    problems: totals.total > 0 ? [] : ['There is nothing to give back: the goods had no price'],
  };
}

/** The bill of a supplier or job worker, checked against what really came in. */
export function planSupplierBill(paper: BillPaper, gst: GstSettings, input: Row): BillPlan {
  const problems: string[] = [];
  const supplier = paper.party_details ?? fail('This paper has no supplier');
  const day = pastDate(input['date'] || paper.doc_date);
  const billNo = text(input['bill_no'] ?? paper.data['bill_no'], 40);
  if (!billNo) problems.push('Enter the number on the bill');
  const typedRate = text(input['gst_rate']) ? amount(input['gst_rate'], 'GST %', 2) : null;
  if (typedRate !== null && typedRate > 100) fail('GST is at most 100%');
  const isJobWork = paper.kind === 'jobwork_in';
  const state = supplier.gstin?.slice(0, 2) || supplier.state_code || gst.state_code;
  const isInterstate = Boolean(gst.state_code) && state !== gst.state_code;

  const rows = paper.lines.filter(({ qty, rate }) => qty > 0 && Number(rate ?? 0) > 0).map((line): Priced => ({
    item_id: line.item_id,
    ...(line.size ? { size: line.size } : {}),
    qty: line.qty,
    rate: Number(line.rate),
    // Without a GSTIN a supplier may not charge GST. The rate of an item is not the rate of work on it.
    gst_rate: supplier.gstin ? Number(typedRate ?? (isJobWork ? 0 : paper.gst_rates[line.item_id]) ?? 0) : 0,
  }));
  if (!supplier.gstin && typedRate) problems.push(`Add the GSTIN of ${supplier.name}. Without one they cannot charge GST.`);
  const lines = billLines(rows, paper, 0, isInterstate);
  const exact = totalsOf(lines);
  if (exact.total <= 0) problems.push('There is nothing to pay: the lines have no price');
  const printed = text(input['bill_total']) ? amount(input['bill_total'], 'The total on the bill', 2) : undefined;
  if (printed !== undefined && Math.abs(printed - exact.total) > MAX_ROUNDING) {
    problems.push(`The bill says ₹${printed}, but what came in is worth ₹${exact.total}. Check the rates, the GST and the quantity.`);
  }
  const due = dueDate(input, day);
  const bill: Bill = {
    title: isJobWork ? 'Job worker bill' : 'Supplier bill',
    scheme: gst.scheme ?? 'none',
    seller: sellerOf(gst),
    party: { ...supplier, state: stateName(state) },
    place: { state_code: gst.state_code, state: stateName(gst.state_code) },
    is_interstate: isInterstate,
    discount_percent: 0,
    ...(due ? { due_date: due } : {}),
    lines,
    ...totalsOf(lines, printed),
  };
  // Only a factory that charges GST gets the GST it paid back.
  const entries = entriesOf(bill, isJobWork ? LEDGERS.job_work : LEDGERS.purchases, false, false, gst.scheme === 'regular');
  return { type: 'purchase_invoice', date: day, due_date: due, reference_no: billNo, bill, entries, problems };
}
