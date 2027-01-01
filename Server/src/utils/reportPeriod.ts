/** The dates of a report, checked before they reach a query. */
import { ServiceError } from './serviceHelpers.js';

const DAY_MS = 86_400_000;
const MAX_DAYS = 366;

export interface ReportPeriod {
  /** `yyyy-MM-dd` */
  from: string;
  to: string;
}

export function readDay(value: unknown, label: string): string {
  const day = typeof value === 'string' ? value.trim() : '';
  const time = Date.parse(`${day}T00:00:00Z`);
  // A day such as 31 February is moved to March, so it is compared with what was asked.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day) {
    throw new ServiceError(`${label} is not a date`);
  }
  return day;
}

export function readPeriod(query: Record<string, unknown>): ReportPeriod {
  const from = readDay(query['from'], 'The first day');
  const to = readDay(query['to'], 'The last day');
  if (to < from) throw new ServiceError('The last day is before the first day');
  if (Date.parse(to) - Date.parse(from) > MAX_DAYS * DAY_MS) throw new ServiceError('Choose at most one year');
  return { from, to };
}

/** The same days as moments in India, for columns that keep a time. */
export const indianDayStart = (day: string): string => `${day}T00:00:00+05:30`;
export const indianDayEnd = (day: string): string => `${day}T23:59:59.999+05:30`;

export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
