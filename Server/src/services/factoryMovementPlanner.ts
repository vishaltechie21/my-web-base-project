/**
 * What each paper does to stock.
 *
 * Takes what a person typed and works out the document to keep and the stock
 * movements to make. It reads nothing and saves nothing, so every rule here can
 * be tested without a database. The database then applies the result in one
 * transaction (`fn_fac_post_document`), using the stock as it is at that moment.
 */

import { round2 } from '../utils/serviceHelpers.js';
import { documentKind, isDocumentKind, type DocumentKind, type DocumentKindKey, type FactoryField } from '../config/factoryKinds.js';
import { planDispatch, planProductCount, planSalesReturn } from './factoryDispatchPlanner.js';
import { planJobWorkIn, planJobWorkOut } from './factoryJobWorkPlanner.js';
import { planProduction, planSalesOrder, planWorkOrder } from './factoryProductionPlanner.js';
import type { Recipe } from './factoryRecipe.js';
import { amount, asRow, date, fail, fieldValues, isUuid, pastDate, text, uuid, type Row } from './factoryInput.js';

const MAX_LINES = 200;

export interface PlanItem {
  id: string;
  name: string;
  unit?: string;
  is_active: boolean;
  /** Products only. */
  sizes?: string[];
}

/** The order a paper is made from. */
export interface PlanParent {
  id: string;
  kind: string;
  doc_no: string;
  status: string;
  party_ledger_id: string | null;
  doc_date?: string;
  lines: Array<{ line: number; item_id: string; qty: number; size?: string; rate?: number; done?: number; lot?: string; parent_line?: number }>;
  data?: Row;
}

export interface PlanContext {
  items: Map<string, PlanItem>;
  placeIds: Set<string>;
  supplierIds: Set<string>;
  customerIds?: Set<string>;
  /** Names by id. */
  workers?: Map<string, string>;
  jobWorkers?: Map<string, string>;
  /** By product item. */
  recipes?: Map<string, Recipe>;
  parent: PlanParent | null;
  fields: FactoryField[];
  tolerance: number;
}

export interface PlannedMove {
  item_id: string;
  place_id: string;
  size?: string;
  lot?: string;
  qty?: number;
  /** A counted quantity: the database moves the difference. */
  set_qty?: number;
  /** Take from the oldest lots first. */
  any_lot?: boolean;
  /** Comes back from this dispatch, with the lot and cost it left with. */
  return_of?: string;
  unit_cost?: number;
  /** Takes over the cost of everything that went out on the same paper. */
  absorb?: boolean;
  /** Paid to somebody outside for it. Part of its cost. */
  extra_cost?: number;
  /** Goes there with the same lot and cost, plus `unit_charge` for each. */
  to_place_id?: string;
  unit_charge?: number;
  worker_id?: string;
  pay_amount?: number;
  reason?: string;
}

export interface DocumentLine {
  line: number;
  item_id: string;
  qty: number;
  size?: string;
  rate?: number;
  lot?: string;
  rejected?: number;
  rework?: number;
  /** Material a job worker used up. */
  used?: number;
  reject_reason?: string;
  parent_line?: number;
}

export interface DocumentPlan {
  document: Row;
  moves: PlannedMove[];
}

/** The items a form names, so the service can look them up in one query. */
export function itemIdsOf(input: Row): string[] {
  const lines = Array.isArray(input['lines']) ? input['lines'] : [];
  return [...new Set(lines.map((line) => asRow(line)['item_id']).filter(isUuid))];
}

export interface LineInput {
  number: number;
  source: Row;
  item: PlanItem;
}

function readLines(input: Row, items: Map<string, PlanItem>): LineInput[] {
  const lines = Array.isArray(input['lines']) ? input['lines'] : [];
  if (lines.length === 0) fail('Add at least one item');
  if (lines.length > MAX_LINES) fail(`Use at most ${MAX_LINES} lines. Make a second one for the rest.`);
  return lines.map((raw, index) => {
    const source = asRow(raw);
    const number = index + 1;
    const item = items.get(String(source['item_id'])) ?? fail(`Line ${number}: choose the item`);
    if (!item.is_active) fail(`Line ${number}: ${item.name} is no longer in use`);
    return { number, source, item };
  });
}

function quantity({ number, source, item }: LineInput): number {
  const qty = amount(source['qty'], `Line ${number}: quantity`);
  return qty > 0 ? qty : fail(`Line ${number}: enter the quantity of ${item.name}`);
}

const total = (lines: DocumentLine[]) => round2(lines.reduce((sum, { qty, rate = 0 }) => sum + qty * rate, 0));

export interface Planned {
  lines: DocumentLine[];
  moves: PlannedMove[];
  /** When it is not simply quantity times rate. */
  total?: number;
  /** What it completes on the lines of its parent. */
  finishes?: Array<{ line: number; qty: number }>;
  /** Facts to keep on the paper. */
  data?: Row;
}

type Rule = (lines: LineInput[], placeId: string, context: PlanContext) => Planned;

/** An order is a promise. It moves nothing. */
const planPurchaseOrder: Rule = (lines) => ({
  lines: lines.map((line) => ({
    line: line.number,
    item_id: line.item.id,
    qty: quantity(line),
    rate: amount(line.source['rate'], `Line ${line.number}: rate`, 4),
  })),
  moves: [],
});

/** Accepted goods go into the store. Rejected goods are noted and go back with the driver. */
const planGoodsReceipt: Rule = (lines, placeId, { parent }) => {
  const kept: DocumentLine[] = [];
  const moves: PlannedMove[] = [];
  const finishes: Array<{ line: number; qty: number }> = [];

  for (const { number, source, item } of lines) {
    const label = `Line ${number}`;
    const qty = amount(source['qty'], `${label}: quantity`);
    const rejected = amount(source['rejected'], `${label}: rejected`);
    if (qty === 0 && rejected === 0) fail(`${label}: enter how much ${item.name} came`);

    const ordered = parent?.lines.find(({ line }) => line === Number(source['parent_line']));
    if (parent && ordered?.item_id !== item.id) fail(`${label}: ${item.name} is not on ${parent.doc_no}`);

    const hasRate = source['rate'] !== undefined && source['rate'] !== null && source['rate'] !== '';
    const rate = hasRate ? amount(source['rate'], `${label}: rate`, 4) : Number(ordered?.rate ?? 0);
    const lot = text(source['lot'], 40);
    const reason = text(source['reject_reason'], 60);
    kept.push({
      line: number,
      item_id: item.id,
      qty,
      rate,
      ...(lot ? { lot } : {}),
      ...(rejected > 0 ? { rejected, ...(reason ? { reject_reason: reason } : {}) } : {}),
      ...(ordered ? { parent_line: ordered.line } : {}),
    });
    if (qty === 0) continue;
    moves.push({ item_id: item.id, place_id: placeId, lot, qty, unit_cost: rate });
    if (ordered) finishes.push({ line: ordered.line, qty });
  }
  return { lines: kept, moves, finishes };
};

/** Material leaves the store. With no lot chosen, the oldest goes first. */
const planMaterialIssue: Rule = (lines, placeId) => {
  const kept = lines.map((line): DocumentLine => {
    const lot = text(line.source['lot'], 40);
    return { line: line.number, item_id: line.item.id, qty: quantity(line), ...(lot ? { lot } : {}) };
  });
  return {
    lines: kept,
    moves: kept.map(({ item_id, qty, lot }) => ({
      item_id,
      place_id: placeId,
      qty: -qty,
      ...(lot ? { lot } : { any_lot: true }),
    })),
  };
};

/** The shelf is right and the screen is corrected to it. */
const planStockCount: Rule = (lines, placeId) => {
  const seen = new Set<string>();
  const kept = lines.map(({ number, source, item }): DocumentLine => {
    if (source['counted'] === undefined || source['counted'] === null || source['counted'] === '') {
      fail(`Line ${number}: enter how much ${item.name} you counted`);
    }
    const lot = text(source['lot'], 40);
    const key = `${item.id}|${lot}`;
    if (seen.has(key)) fail(`Line ${number}: ${item.name}${lot ? ` lot ${lot}` : ''} is counted twice`);
    seen.add(key);
    return { line: number, item_id: item.id, qty: amount(source['counted'], `Line ${number}: counted`), ...(lot ? { lot } : {}) };
  });
  return {
    lines: kept,
    moves: kept.map(({ item_id, qty, lot = '' }) => ({ item_id, place_id: placeId, lot, set_qty: qty, reason: 'Stock count' })),
  };
};

/** Papers whose lines are not simply items to choose, but come from the paper before. */
type OwnRule = 'production' | 'jobwork_out' | 'jobwork_in' | 'sales_return' | 'wage_sheet';
const RULES: Record<Exclude<DocumentKindKey, OwnRule>, Rule> = {
  purchase_order: planPurchaseOrder,
  goods_receipt: planGoodsReceipt,
  material_issue: planMaterialIssue,
  stock_count: planStockCount,
  product_count: planProductCount,
  sales_order: planSalesOrder,
  work_order: planWorkOrder,
  dispatch: planDispatch,
};

function planLines(kind: DocumentKindKey, input: Row, placeId: string, context: PlanContext): Planned {
  switch (kind) {
    case 'production':
      return planProduction(input, context);
    case 'jobwork_out':
      return planJobWorkOut(input, itemIdsOf(input).length > 0 ? readLines(input, context.items) : [], placeId, context);
    case 'jobwork_in':
      return planJobWorkIn(input, context);
    case 'sales_return':
      return planSalesReturn(input, placeId, context);
    case 'wage_sheet':
      return fail('Wages are closed on their own page');
    default:
      return RULES[kind](readLines(input, context.items), placeId, context);
  }
}

/** The promised date, never later than the law allows. */
export function dueDateOf({ dueLabel, dueLimitDays }: DocumentKind, input: unknown, docDate: string): string | null {
  if (!dueLabel) return null;
  const due = date(input, dueLabel);
  const limit = dueLimitDays ? new Date(Date.parse(docDate) + dueLimitDays * 86_400_000).toISOString().slice(0, 10) : null;
  if (due && due < docDate) fail(`"${dueLabel}" is before the date of the paper`);
  if (due && limit && due > limit) fail(`"${dueLabel}" is too late: it has to be back within ${dueLimitDays} days`);
  return due ?? limit;
}

export function planDocument(kind: DocumentKindKey, input: Row, context: PlanContext): DocumentPlan {
  const definition = documentKind(kind);
  const { parent } = context;
  if (parent && parent.kind !== definition.parent) fail(`A ${definition.label.toLowerCase()} cannot be made from ${parent.doc_no}`);
  if (parent?.status === 'cancelled') fail(`${parent.doc_no} is cancelled`);
  // Goods come back from a dispatch that is done, so only orders have to be open.
  if (parent?.status === 'done' && isDocumentKind(parent.kind) && documentKind(parent.kind).isOrder) fail(`${parent.doc_no} is closed. Open it again, or enter this without an order.`);

  // A work order remembers its customer, but nobody has to choose one.
  let partyId = definition.party ? null : (parent?.party_ledger_id ?? null);
  if (definition.party) {
    // Goods against an order always come from the supplier on that order.
    const choose = `Choose the ${definition.party}`;
    partyId = parent?.party_ledger_id ?? uuid(input['party_ledger_id'], choose);
    const known = definition.party === 'customer' ? context.customerIds : context.supplierIds;
    if (!parent && !known?.has(partyId)) fail(choose);
  }

  const placeId = definition.hasPlace ? String(asRow(input['data'])['place_id'] ?? '') : '';
  if (definition.hasPlace && !context.placeIds.has(placeId)) fail('Choose the store');

  const docDate = pastDate(input['doc_date']);
  if (kind === 'sales_return' && parent?.doc_date && docDate < parent.doc_date) fail(`This is before the goods were sent on ${parent.doc_no}`);
  const dueDate = dueDateOf(definition, input['due_date'], docDate);
  const planned = planLines(kind, input, placeId, context);
  return {
    document: {
      kind,
      prefix: definition.prefix,
      request_key: uuid(input['request_key'], 'This form is out of date. Open it again.'),
      doc_date: docDate,
      due_date: dueDate,
      status: definition.isOrder ? 'open' : 'done',
      party_ledger_id: partyId,
      parent_id: parent?.id ?? null,
      total_qty: planned.lines.reduce((sum, { qty }) => sum + qty, 0),
      total_amount: planned.total ?? total(planned.lines),
      lines: planned.lines,
      finishes: planned.finishes ?? [],
      // More may be made than was ordered, but never may more come back than was sent.
      tolerance: kind === 'jobwork_in' || kind === 'sales_return' ? 0 : context.tolerance,
      order_tolerance: context.tolerance,
      data: { ...fieldValues(context.fields, input['data']), ...(definition.hasPlace ? { place_id: placeId } : {}), ...planned.data },
    },
    moves: planned.moves,
  };
}
