/** Checks for what a form sends. Each one gives back the clean value, or says what is wrong. */

import { ServiceError } from './serviceHelpers.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The largest number the quantity columns hold. */
const MAX_NUMBER = 99_999_999_999;

export const fail = (message: string): never => {
  throw new ServiceError(message, 400);
};

const isBlank = (value: unknown): value is undefined | null | '' => value === undefined || value === null || value === '';

export function text(value: unknown, max = 200): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '';
}

export const isUuid = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);

export function uuid(value: unknown, message: string): string {
  return isUuid(value) ? value : fail(message);
}

/** A number of at most `decimals` places. Blank is 0. */
export function amount(value: unknown, label: string, decimals = 3): number {
  const number = isBlank(value) ? 0 : Number(value);
  if (!Number.isFinite(number) || number < 0 || number > MAX_NUMBER) return fail(`${label} must be a number, 0 or more`);
  return Number(number.toFixed(decimals));
}

/** A whole number from 0 to `max`. Blank is 0. */
export function wholeNumber(value: unknown, label: string, max = 1_000_000): number {
  const number = isBlank(value) ? 0 : Number(value);
  return Number.isInteger(number) && number >= 0 && number <= max ? number : fail(`${label} must be a whole number from 0 to ${max}`);
}

/** True for a day that is in the calendar, so not for 30 February. */
export function isRealDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}

/** A day as YYYY-MM-DD. Blank is `null`. */
export function date(value: unknown, label: string): string | null {
  if (isBlank(value)) return null;
  return isRealDate(value) ? value : fail(`${label} is not a valid date`);
}

/** A moment, such as a check-in. Blank is `null`. */
export function instant(value: unknown, label: string): Date | null {
  if (isBlank(value)) return null;
  const moment = typeof value === 'string' ? new Date(value) : new Date(NaN);
  // Some days that do not exist are read as a day of the next month.
  const isWrong = Number.isNaN(moment.getTime()) || !isRealDate(String(value).slice(0, 10));
  return isWrong ? fail(`${label} is not a valid time`) : moment;
}

/** A time on the clock, such as 09:30. */
export function clockTime(value: unknown, label: string): string {
  return typeof value === 'string' && TIME.test(value) ? value : fail(`${label} is not a valid time`);
}

export const isEmail = (value: string): boolean => EMAIL.test(value);
