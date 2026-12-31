/**
 * What job work does to stock: a challan lends pieces and material to a job worker,
 * and a receipt brings them back with the charge for the work on top.
 *
 * Like the other planners it reads and saves nothing. A job worker is a place, so
 * everything that was sent is stock there until a receipt says what became of it.
 */

import { round2 } from '../utils/serviceHelpers.js';
import { amount, asRow, fail, text, type Row } from './factoryInput.js';
import type { DocumentLine, LineInput, PlanContext, Planned, PlannedMove, PlanParent } from './factoryMovementPlanner.js';
import type { Recipe } from './factoryRecipe.js';

const round3 = (value: number) => Number(value.toFixed(3));
const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.map(asRow) : []);
const namesOf = (names: string[]) => [...new Set(names)].join(', ').slice(0, 300);

/** What the receipt has to know about the work order, kept on the challan. */
interface PiecesOut {
  lines: DocumentLine[];
  moves: PlannedMove[];
  data: Row;
}

/** Pieces of a work order, for one stage. They wait at the stage before; for the first stage they do not exist yet. */
function piecesOut(input: Row, order: PlanParent, jobWorkerId: string): PiecesOut {
  const data = asRow(order.data);
  const { route, bom } = data['recipe'] as Recipe;
  const itemId = String(data['article_id']);
  const index = route.findIndex(({ stage_id }) => stage_id === input['stage_id']);
  const stage = route[index] ?? fail('Choose the work to be done');
  const from = route[index - 1]?.stage_id;
  const isLast = index === route.length - 1;
  const rate = amount(input['piece_rate'], 'Job charge', 4);

  const lines: DocumentLine[] = [];
  const seen = new Set<number>();
  for (const row of rowsOf(input['pieces'])) {
    const ordered = order.lines.find(({ line }) => line === Number(row['parent_line'])) ?? fail(`That size is not on ${order.doc_no}`);
    if (seen.has(ordered.line)) fail(`Size ${ordered.size ?? ''} is there twice`);
    seen.add(ordered.line);
    const qty = amount(row['qty'], ordered.size ? `Size ${ordered.size}` : 'The quantity');
    if (qty === 0) continue;
    lines.push({ line: lines.length + 1, item_id: itemId, qty, ...(ordered.size ? { size: ordered.size } : {}), rate, parent_line: ordered.line });
  }
  if (lines.length === 0) fail('Enter how many pieces');
  return {
    lines,
    moves: from
      ? lines.map(({ size = '', qty }) => ({ item_id: itemId, size, lot: order.doc_no, place_id: from, to_place_id: jobWorkerId, qty: -qty }))
      : [],
    data: {
      order_no: order.doc_no,
      article_id: itemId,
      stage_id: stage.stage_id,
      stage: stage.name,
      to_place_id: isLast ? data['place_id'] : stage.stage_id,
      recipe: { route: [], bom: bom.filter(({ stage_id }) => stage_id === stage.stage_id) },
      ...(from ? {} : { makes: true }),
      ...(isLast ? { is_last: true } : {}),
    },
  };
}

export function planJobWorkOut(input: Row, materials: LineInput[], storeId: string, { parent, jobWorkers }: PlanContext): Planned {
  const jobWorkerId = text(input['job_worker_id']);
  const jobWorker = jobWorkers?.get(jobWorkerId) ?? fail('Choose the job worker');
  const pieces = parent ? piecesOut(input, parent, jobWorkerId) : null;
  if (!pieces && materials.length === 0) fail('Add what you are sending');

  const lines = [...(pieces?.lines ?? [])];
  const moves = [...(pieces?.moves ?? [])];
  for (const line of materials) {
    const lot = text(line.source['lot'], 40);
    const qty = amount(line.source['qty'], `Line ${line.number}: quantity`) || fail(`Line ${line.number}: enter the quantity of ${line.item.name}`);
    lines.push({
      line: lines.length + 1,
      item_id: line.item.id,
      qty,
      ...(lot ? { lot } : {}),
      // With pieces the charge is for each piece, not for the thread.
      ...(pieces ? {} : { rate: amount(line.source['rate'], `Line ${line.number}: job charge`, 4) }),
    });
    moves.push({ item_id: line.item.id, place_id: storeId, to_place_id: jobWorkerId, qty: -qty, ...(lot ? { lot } : { any_lot: true }) });
  }
  return {
    lines,
    moves,
    data: {
      job_worker_id: jobWorkerId,
      job_worker: jobWorker,
      articles: namesOf([...(parent ? [text(asRow(parent.data)['articles'], 200)] : []), ...materials.map(({ item }) => item.name)]),
      ...pieces?.data,
    },
  };
}

/**
 * What became of the things on a challan.
 *
 *   pieces    good ones go to their next place with everything they cost; rejected ones are gone
 *   material  came back to the store, or was used up. Not typed means what the recipe says.
 */
export function planJobWorkIn(input: Row, { parent, items }: PlanContext): Planned {
  const challan = parent ?? fail('Choose the challan');
  const sent = asRow(challan.data);
  const jobWorkerId = String(sent['job_worker_id']);
  const articleId = sent['article_id'];
  const { bom = [] } = asRow(sent['recipe']) as Partial<Recipe>;
  const nameOf = (id: string) => items.get(id)?.name ?? 'This item';
  const typed = new Map(rowsOf(input['lines']).map((row) => [Number(row['parent_line']), row]));
  for (const number of typed.keys()) if (!challan.lines.some(({ line }) => line === number)) fail(`Line ${number} is not on ${challan.doc_no}`);

  const lines: DocumentLine[] = [];
  const moves: PlannedMove[] = [];
  const finishes: Array<{ line: number; qty: number }> = [];
  const orderFinishes: Array<{ line: number; qty: number }> = [];
  let worked = 0;

  /** Notes one line, and refuses more than the job worker still has. */
  const settle = (from: PlanParent['lines'][number], label: string, settled: number, line: Omit<DocumentLine, 'line' | 'item_id' | 'parent_line'>) => {
    const left = round3(from.qty - (from.done ?? 0));
    if (settled > left) fail(`${label}: only ${left} still with ${String(sent['job_worker'])}`);
    if (settled === 0) return false;
    lines.push({ line: lines.length + 1, item_id: from.item_id, ...line, parent_line: from.line });
    finishes.push({ line: from.line, qty: settled });
    return true;
  };

  for (const from of challan.lines.filter(({ item_id }) => item_id === articleId)) {
    const row = typed.get(from.line) ?? {};
    const label = from.size ? `Size ${from.size}` : 'The quantity';
    const [good, rejected] = [amount(row['qty'], label), amount(row['rejected'], label)];
    const reason = text(row['reject_reason'], 60);
    const rate = text(input['piece_rate']) ? amount(input['piece_rate'], 'Job charge', 4) : Number(from.rate ?? 0);
    const gone = round3(good + rejected);
    const isKept = settle(from, label, gone, {
      qty: good,
      ...(from.size ? { size: from.size } : {}),
      rate,
      ...(rejected > 0 ? { rejected, ...(reason ? { reject_reason: reason } : {}) } : {}),
    });
    if (!isKept) continue;
    worked = round3(worked + gone);
    const piece = { item_id: from.item_id, size: from.size ?? '', lot: String(sent['order_no']) };
    if (sent['makes'] !== true) moves.push({ ...piece, place_id: jobWorkerId, qty: -gone });
    if (good === 0) continue;
    moves.push({ ...piece, place_id: String(sent['to_place_id']), qty: good, absorb: true, extra_cost: round2(good * rate) });
    if (sent['is_last'] === true) orderFinishes.push({ line: from.parent_line!, qty: good });
  }

  // The recipe's share of each material, taken from its lines one after another.
  const standard = new Map(bom.map(({ item_id, qty }) => [item_id, round3(qty * worked)]));
  for (const from of challan.lines.filter(({ item_id }) => item_id !== articleId)) {
    const row = typed.get(from.line) ?? {};
    const name = nameOf(from.item_id);
    const returned = amount(row['qty'], `${name}: came back`);
    const left = round3(Math.max(0, from.qty - (from.done ?? 0) - returned));
    const expected = Math.min(left, standard.get(from.item_id) ?? 0);
    const used = text(row['used']) ? amount(row['used'], `${name}: used`) : expected;
    standard.set(from.item_id, round3(Math.max(0, (standard.get(from.item_id) ?? 0) - used)));
    const rate = text(row['rate']) ? amount(row['rate'], `${name}: job charge`, 4) : Number(from.rate ?? 0);
    if (!settle(from, name, round3(returned + used), { qty: returned, rate, ...(from.lot ? { lot: from.lot } : {}), ...(used > 0 ? { used } : {}) })) continue;
    const held = { item_id: from.item_id, place_id: jobWorkerId, ...(from.lot ? { lot: from.lot } : { any_lot: true }) };
    if (returned > 0) moves.push({ ...held, to_place_id: String(sent['place_id']), qty: -returned, unit_charge: rate });
    if (used > 0) moves.push({ ...held, qty: -used });
  }
  if (lines.length === 0) fail('Enter what came back');

  // Material that was only used up is not worth naming, unless there is nothing else.
  const cameBack = lines.filter(({ qty }) => qty > 0);
  const rejected = round3(lines.reduce((sum, line) => sum + (line.rejected ?? 0), 0));
  const pick = Object.fromEntries(['order_no', 'article_id', 'stage_id', 'stage', 'job_worker'].filter((key) => sent[key] !== undefined).map((key) => [key, sent[key]]));
  return {
    lines,
    moves,
    finishes,
    data: {
      ...pick,
      job_worker_id: jobWorkerId,
      sent_no: challan.doc_no,
      articles: namesOf((cameBack.length > 0 ? cameBack : lines).map(({ item_id }) => nameOf(item_id))),
      ...(rejected > 0 ? { rejected } : {}),
      ...(orderFinishes.length > 0 ? { order_finishes: orderFinishes } : {}),
    },
  };
}
