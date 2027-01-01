/**
 * What selling does to stock: goods go to the customer, come back, or are counted.
 *
 * Like `factoryMovementPlanner.ts` it reads and saves nothing. The bill is a step of
 * its own, in `factoryBillPlanner.ts`.
 */

import { round2 } from '../utils/serviceHelpers.js';
import { amount, asRow, fail, text, type Row } from './factoryInput.js';
import type { DocumentLine, LineInput, PlanContext, Planned, PlannedMove } from './factoryMovementPlanner.js';
import { articleLines, namesOf } from './factoryProductionPlanner.js';

const isBlank = (value: unknown) => value === undefined || value === null || value === '';

/** Finished goods leave the store, the oldest first. Against an order, the prices are the ones on it. */
export function planDispatch(inputs: LineInput[], placeId: string, { parent }: PlanContext): Planned {
  const ordered = inputs.map(({ item, source }) => {
    const line = parent?.lines.find((entry) => entry.item_id === item.id && (entry.size ?? '') === text(source['size'], 20));
    return parent && !line ? fail(`${item.name}${source['size'] ? ` size ${text(source['size'], 20)}` : ''} is not on ${parent.doc_no}`) : line;
  });
  const priced = inputs.map((input, index) => (isBlank(input.source['rate']) ? { ...input, source: { ...input.source, rate: ordered[index]?.rate } } : input));
  const lines = articleLines(priced, true).map((line, index) => (ordered[index] ? { ...line, parent_line: ordered[index].line } : line));
  return {
    lines,
    moves: lines.map(({ item_id, size, qty }) => ({ item_id, ...(size ? { size } : {}), place_id: placeId, qty: -qty, any_lot: true })),
    finishes: lines.flatMap(({ parent_line, qty }) => (parent_line ? [{ line: parent_line, qty }] : [])),
    data: { articles: namesOf(inputs), ...(parent ? { order_no: parent.doc_no } : {}) },
  };
}

/**
 * Good pieces go back into the store at the cost they left with. Damaged ones do not,
 * but the customer is not charged for them either.
 */
export function planSalesReturn(input: Row, placeId: string, { parent, items }: PlanContext): Planned {
  const sent = parent ?? fail('Choose the dispatch');
  const seen = new Set<number>();
  const lines: DocumentLine[] = [];
  const moves: PlannedMove[] = [];
  for (const raw of Array.isArray(input['lines']) ? input['lines'] : []) {
    const row = asRow(raw);
    const line = sent.lines.find((entry) => entry.line === Number(row['parent_line'])) ?? fail(`That is not on ${sent.doc_no}`);
    if (seen.has(line.line)) fail(`Line ${line.line} is there twice`);
    seen.add(line.line);
    const label = `${items.get(line.item_id)?.name ?? 'Product'}${line.size ? ` size ${line.size}` : ''}`;
    const [good, damaged] = [amount(row['qty'], label), amount(row['rejected'], label)];
    if (good + damaged === 0) continue;
    const left = round2(line.qty - (line.done ?? 0));
    if (good + damaged > left) fail(`${label}: only ${left} can still come back`);
    const size = line.size ? { size: line.size } : {};
    lines.push({ line: lines.length + 1, item_id: line.item_id, qty: good, ...size, rate: line.rate ?? 0, ...(damaged > 0 ? { rejected: damaged } : {}), parent_line: line.line });
    if (good > 0) moves.push({ item_id: line.item_id, ...size, place_id: placeId, qty: good, return_of: sent.id });
  }
  if (lines.length === 0) fail('Enter how many came back');
  const all = lines.map(({ qty, rejected = 0, rate = 0, parent_line }) => ({ line: parent_line!, qty: qty + rejected, rate }));
  const damaged = lines.reduce((sum, { rejected = 0 }) => sum + rejected, 0);
  return {
    lines,
    moves,
    finishes: all.map(({ line, qty }) => ({ line, qty })),
    total: round2(all.reduce((sum, { qty, rate }) => sum + qty * rate, 0)),
    data: {
      sent_no: sent.doc_no,
      articles: [...new Set(lines.map(({ item_id }) => items.get(item_id)?.name))].filter(Boolean).join(', ').slice(0, 300),
      ...(damaged > 0 ? { rejected: damaged } : {}),
    },
  };
}

/** The shelf is right. Pieces found are valued like the others of the product, unless a cost is given. */
export function planProductCount(inputs: LineInput[], placeId: string): Planned {
  for (const { item, source } of inputs) if (isBlank(source['counted'])) fail(`${item.name}: enter how many you counted`);
  const lines = articleLines(inputs.map((input) => ({ ...input, source: { ...input.source, qty: input.source['counted'] } })), true, { mayBeNone: true });
  return {
    lines,
    moves: lines.map(({ item_id, size, qty, rate = 0 }) => ({
      item_id,
      ...(size ? { size } : {}),
      place_id: placeId,
      set_qty: qty,
      any_lot: true,
      ...(rate > 0 ? { unit_cost: rate } : {}),
      reason: 'Product count',
    })),
    data: { articles: namesOf(inputs) },
  };
}
