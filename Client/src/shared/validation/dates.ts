/** Calendar-date helpers on `YYYY-MM-DD` strings, which sort and compare as text. */
import { format, subYears } from 'date-fns';

export const MAX_AGE = 130;

export const todayISO = (now: Date = new Date()): string => format(now, 'yyyy-MM-dd');

/** The earliest date of birth a living patient can have. */
export const earliestBirthDate = (now: Date = new Date()): string =>
  format(subYears(now, MAX_AGE), 'yyyy-MM-dd');

/** Completed years on `now`, or null for a blank, malformed or future date. */
export function ageFromDob(dob: string, now: Date = new Date()): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dob);
  if (!match || dob.slice(0, 10) > todayISO(now)) return null;
  const [, year, month, day] = match.map(Number);
  const beforeBirthday =
    now.getMonth() + 1 < month! || (now.getMonth() + 1 === month && now.getDate() < day!);
  return now.getFullYear() - year! - (beforeBirthday ? 1 : 0);
}
