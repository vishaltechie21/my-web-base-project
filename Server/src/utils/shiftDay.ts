/**
 * Which working day a punch belongs to. A night shift (22:00 to 06:00) belongs to the
 * day it starts, so its clock-out the next morning is not a new day. Times are Indian.
 * The client has the same rules in attendance/utils/shiftTime.ts.
 */
export interface ShiftHours {
  start_time: string;
  end_time: string;
}

const DAY_MINUTES = 24 * 60;
const INDIA_OFFSET_MS = 330 * 60 * 1000;
/** A clock-in stays open this long. After that somebody forgot to clock out. */
const OPEN_HOURS = 16;

export const toMinutes = (time: string): number => {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

/** The Indian date and the minutes since midnight there. */
export function indiaClock(at: Date): { date: string; minutes: number } {
  const local = new Date(at.getTime() + INDIA_OFFSET_MS);
  return { date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() };
}

/** An Indian date and time as an instant. */
export const indiaInstant = (date: string, time: string): Date =>
  new Date(Date.parse(`${date}T00:00:00Z`) + toMinutes(time) * 60000 - INDIA_OFFSET_MS);

export const addDays = (date: string, days: number): string =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MINUTES * 60000).toISOString().slice(0, 10);

export const isOvernight = (shift: ShiftHours): boolean => toMinutes(shift.end_time) <= toMinutes(shift.start_time);

/** Start and end of the shift that belongs to `date`. */
export function shiftWindow(date: string, shift: ShiftHours): { start: Date; end: Date } {
  return {
    start: indiaInstant(date, shift.start_time),
    end: indiaInstant(isOvernight(shift) ? addDays(date, 1) : date, shift.end_time),
  };
}

/** The working day of a moment. Between two shifts the day changes in the middle of the free time. */
export function workDate(at: Date, shift?: ShiftHours | null): string {
  const { date, minutes } = indiaClock(at);
  if (!shift) return date;
  const start = toMinutes(shift.start_time);
  const end = toMinutes(shift.end_time);
  if (isOvernight(shift)) return minutes < (start + end) / 2 ? addDays(date, -1) : date;
  // A shift from midnight: who comes at 23:50 comes for tomorrow.
  if (start < 120 && minutes >= (end + start + DAY_MINUTES) / 2) return addDays(date, 1);
  return date;
}

interface PunchedRecord {
  date: string;
  check_in_time: string | null;
  check_out_time: string | null;
}

/** The record a punch now belongs to: the clock-in that is still open, else the one of the working day. */
export function currentRecord<T extends PunchedRecord>(records: T[], at: Date, shift?: ShiftHours | null): T | null {
  const open = records
    .filter((r) => r.check_in_time && !r.check_out_time && at.getTime() - Date.parse(r.check_in_time) < OPEN_HOURS * 3600000)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const day = workDate(at, shift);
  return open ?? records.find((r) => String(r.date).slice(0, 10) === day) ?? null;
}

/** The end of work on a date. A time not later than the start is on the next morning. */
export function clockOutInstant(date: string, clockIn: Date, time: string): Date {
  const sameDay = indiaInstant(date, time);
  return sameDay > clockIn ? sameDay : indiaInstant(addDays(date, 1), time);
}

/** Minutes from `time` to the end of the shift; 0 or less when the shift is over. */
export function minutesLeftInShift(shift: ShiftHours, time: string): number {
  const start = toMinutes(shift.start_time);
  const end = toMinutes(shift.end_time);
  const at = toMinutes(time);
  if (!isOvernight(shift)) return end - at;
  return end + DAY_MINUTES - (at >= start ? at : at + DAY_MINUTES);
}

/** Minutes after the start of the shift; negative when early. Midnight in between is no problem. */
export function minutesAfterStart(at: Date, startTime: string): number {
  const difference = indiaClock(at).minutes - toMinutes(startTime);
  if (difference < -DAY_MINUTES / 2) return difference + DAY_MINUTES;
  if (difference > DAY_MINUTES * 0.75) return difference - DAY_MINUTES;
  return difference;
}
