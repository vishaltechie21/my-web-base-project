/**
 * What products do to stock: customer orders and work orders move nothing, and a
 * production entry moves pieces from one stage to the next.
 *
 * Like `factoryMovementPlanner.ts` it reads and saves nothing. A person enters only
 * what they know: the stage, the worker and how many pieces were good.
 */

import { round2 } from '../utils/serviceHelpers.js';
import { amount, asRow, fail, text, type Row } from './factoryInput.js';
import type { DocumentLine, LineInput, PlanContext, Planned, PlannedMove } from './factoryMovementPlanner.js';
import type { Recipe } from './factoryRecipe.js';

const round3 = (value: number) => Number(value.toFixed(3));
/** Units that are counted one by one. Metres, kilos or boxes can be a part. */
const COUNTED_UNIT = /^(pairs?|pcs?|pieces?|nos?|numbers?|sets?|units?)\.?$/i;

/** Refuses half a pair. */
export function wholePieces(quantity: number, unit: string | undefined, label: string): number {
  return Number.isInteger(quantity) || !COUNTED_UNIT.test((unit ?? '').trim()) ? quantity : fail(`${label} must be whole, without a part of a ${unit}`);
}
const sizeLabel = (size: string) => (size ? ` size ${size}` : '');

/** Lines of products by size. The same size of a product may be there only once. `isNewWork` is an order for pieces still to be made. */
export function articleLines(lines: LineInput[], hasRate: boolean, { mayBeNone = false, isNewWork = false } = {}): DocumentLine[] {
  const seen = new Set<string>();
  return lines.map(({ number, source, item }) => {
    const size = text(source['size'], 20);
    if (!(item.sizes ?? ['']).includes(size)) fail(size ? `${item.name} is not made in size ${size}` : `${item.name}: choose the size`);
    const key = `${item.id}|${size}`;
    if (seen.has(key)) fail(`${item.name}${sizeLabel(size)} is there twice`);
    seen.add(key);
    const qty = amount(source['qty'], `${item.name}${sizeLabel(size)}: quantity`);
    if (qty === 0 && !mayBeNone) fail(`${item.name}${sizeLabel(size)}: enter the quantity`);
    if (isNewWork) wholePieces(qty, item.unit, `${item.name}${sizeLabel(size)}: the quantity`);
    return {
      line: number,
      item_id: item.id,
      qty,
      ...(size ? { size } : {}),
      ...(hasRate ? { rate: amount(source['rate'], `${item.name}: rate`, 4) } : {}),
    };
  });
}

export const namesOf = (lines: LineInput[]) => [...new Set(lines.map(({ item }) => item.name))].join(', ').slice(0, 300);

export const planSalesOrder = (lines: LineInput[]): Planned => ({
  lines: articleLines(lines, true, { isNewWork: true }),
  moves: [],
  data: { articles: namesOf(lines) },
});

/** One product in one colour, with its own copy of the recipe. */
export function planWorkOrder(lines: LineInput[], _placeId: string, { parent, recipes }: PlanContext): Planned {
  const { item } = lines[0]!;
  if (lines.some((line) => line.item.id !== item.id)) fail('A work order is for one product and colour. Make another for the rest.');
  const recipe = recipes?.get(item.id);
  if (!recipe || recipe.route.length === 0) return fail(`${item.name} has no stages yet. Add them under Products.`);
  const planned = articleLines(lines, false, { isNewWork: true }).map((line) => {
    const ordered = parent?.lines.find((entry) => entry.item_id === item.id && (entry.size ?? '') === (line.size ?? ''));
    return ordered ? { ...line, parent_line: ordered.line } : line;
  });
  if (parent && !parent.lines.some(({ item_id }) => item_id === item.id)) fail(`${item.name} is not on ${parent.doc_no}`);
  return { lines: planned, moves: [], data: { article_id: item.id, articles: item.name, recipe } };
}

/**
 * The work done at one stage of a work order.
 *
 *   good      leaves the stage before and waits at this one (or, after the last, goes into the store)
 *   rejected  leaves the stage before and is gone; the good pieces carry its cost
 *   rework    stays where it was, to be done again
 */
export function planProduction(input: Row, context: PlanContext): Planned {
  const order = context.parent ?? fail('Choose the work order');
  const data = asRow(order.data);
  const { route, bom } = data['recipe'] as Recipe;
  const itemId = String(data['article_id']);
  const storeId = String(data['place_id']);
  const unit = context.items.get(itemId)?.unit;

  const index = route.findIndex(({ stage_id }) => stage_id === input['stage_id']);
  const stage = route[index] ?? fail('Choose the stage');
  const isLast = index === route.length - 1;
  const from = route[index - 1]?.stage_id;
  const workerId = text(input['worker_id']);
  const worker = workerId ? (context.workers?.get(workerId) ?? fail('Choose the worker')) : null;

  const rows = Array.isArray(input['lines']) ? input['lines'].map(asRow) : [];
  const seen = new Set<number>();
  const lines: DocumentLine[] = [];
  for (const row of rows) {
    const ordered = order.lines.find(({ line }) => line === Number(row['parent_line'])) ?? fail(`That size is not on ${order.doc_no}`);
    if (seen.has(ordered.line)) fail(`Size ${ordered.size ?? ''} is there twice`);
    seen.add(ordered.line);
    const label = ordered.size ? `Size ${ordered.size}` : 'The quantity';
    const [good, rejected, rework] = ['qty', 'rejected', 'rework'].map((key) => wholePieces(amount(row[key], label), unit, label)) as [number, number, number];
    if (good + rejected + rework === 0) continue;
    const reason = text(row['reject_reason'], 60);
    lines.push({
      line: lines.length + 1,
      item_id: itemId,
      qty: good,
      ...(ordered.size ? { size: ordered.size } : {}),
      ...(rejected > 0 ? { rejected } : {}),
      ...(rework > 0 ? { rework } : {}),
      ...(rejected + rework > 0 && reason ? { reject_reason: reason } : {}),
      parent_line: ordered.line,
    });
  }
  if (lines.length === 0) fail('Enter how many were done');

  const sum = (key: 'qty' | 'rejected' | 'rework') => round3(lines.reduce((total, line) => total + (line[key] ?? 0), 0));
  const good = sum('qty');
  const rejected = sum('rejected');
  const piece = { item_id: itemId, lot: order.doc_no };
  const moves: PlannedMove[] = [];

  for (const { size = '', qty, rejected: bad = 0 } of lines) {
    if (from && qty + bad > 0) moves.push({ ...piece, size, place_id: from, qty: -round3(qty + bad) });
    if (qty === 0) continue;
    const pay = worker ? round2(qty * stage.rate) : 0;
    moves.push({
      ...piece,
      size,
      place_id: isLast ? storeId : stage.stage_id,
      qty,
      // Takes over the cost of what went in: the pieces before, material and wages.
      absorb: true,
      ...(worker ? { worker_id: workerId, pay_amount: pay } : {}),
    });
  }

  // What the recipe says, unless somebody measured what was really used.
  const measured = new Map(
    (Array.isArray(input['materials']) ? input['materials'].map(asRow) : [])
      .filter((row) => text(row['qty']) !== '')
      .map((row) => [String(row['item_id']), row['qty']])
  );
  const materials = bom
    .filter(({ stage_id }) => stage_id === stage.stage_id)
    .map(({ item_id, name, unit, qty: each }) => {
      const standard = round3(each * (good + rejected));
      return { item_id, name, unit, standard, qty: measured.has(item_id) ? amount(measured.get(item_id), `${name}: used`) : standard };
    });
  for (const { item_id, qty } of materials) {
    if (qty > 0) moves.push({ item_id, place_id: storeId, qty: -qty, any_lot: true });
  }

  return {
    lines,
    moves,
    finishes: isLast ? lines.filter(({ qty }) => qty > 0).map(({ parent_line, qty }) => ({ line: parent_line!, qty })) : [],
    data: {
      order_no: order.doc_no,
      articles: data['articles'],
      stage_id: stage.stage_id,
      stage: stage.name,
      ...(worker ? { worker_id: workerId, worker, pay_amount: round2(moves.reduce((total, { pay_amount = 0 }) => total + pay_amount, 0)) } : {}),
      ...(rejected > 0 ? { rejected } : {}),
      ...(materials.length > 0 ? { materials } : {}),
    },
  };
}
