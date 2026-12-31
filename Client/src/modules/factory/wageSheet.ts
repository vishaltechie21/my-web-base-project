/** Sums for the wage sheet while it is being filled. The database works them out again. */

import { toNumber } from '@shared/utils/formatters';
import type { OpenWages, WageWorker } from './factoryTypes';

/** What a person types for one worker. */
export interface WageEntry {
  days?: string;
  extra?: string;
  deduction?: string;
  note?: string;
}
export type WageEntries = Record<string, WageEntry | undefined>;

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

export function wageOf({ piece_pay, day_rate }: WageWorker, { days, extra, deduction }: WageEntry = {}) {
  const dayPay = round2(toNumber(days) * day_rate);
  const gross = round2(piece_pay + dayPay + toNumber(extra));
  return { dayPay, gross, net: round2(gross - toNumber(deduction)) };
}

/** Workers the sheet will have: who earned something, or has something typed. */
export const isOnSheet = (worker: WageWorker, entry: WageEntry = {}) =>
  worker.pieces !== 0 || worker.piece_pay !== 0 || [entry.days, entry.extra, entry.deduction].some((value) => toNumber(value) !== 0);

export function wageTotals({ workers }: OpenWages, entries: WageEntries) {
  const totals = { count: 0, net: 0, paidNow: 0, inSalary: 0 };
  for (const worker of workers) {
    if (!isOnSheet(worker, entries[worker.id])) continue;
    const { net } = wageOf(worker, entries[worker.id]);
    totals.count += 1;
    totals.net = round2(totals.net + net);
    if (worker.salary_month) totals.inSalary = round2(totals.inSalary + net);
    else totals.paidNow = round2(totals.paidNow + net);
  }
  return totals;
}

/** The first thing wrong, in the words of the form. */
export function wageProblem({ workers }: OpenWages, entries: WageEntries): string | null {
  if (!workers.some((worker) => isOnSheet(worker, entries[worker.id]))) return 'There are no wages in this period';
  const short = workers.find((worker) => wageOf(worker, entries[worker.id]).net < 0);
  return short ? `${short.name}: the advance taken back is more than the wages` : null;
}

/** `seen_pay` lets the server refuse a sheet whose work has changed meanwhile. */
export const wageLines = ({ workers }: OpenWages, entries: WageEntries) =>
  workers
    .filter((worker) => isOnSheet(worker, entries[worker.id]))
    .map(({ id, name, piece_pay }) => ({ worker_id: id, name, seen_pay: piece_pay, ...entries[id] }));
