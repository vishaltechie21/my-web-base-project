import { format, isValid, parseISO } from 'date-fns'

/**
 * Display formatting for the whole app.
 *
 * These existed as copies in seven hospital files, plus inline helpers in
 * Accounts and CRM. The copies had already drifted in ways a user could see,
 * which is the argument for this file rather than tidiness:
 *
 *  - `formatMoney` rendered a refund of -500 as `-₹500.00` on billing, lab and
 *    pharmacy screens but `₹-500.00` on the dashboard, departments and doctors.
 *  - `formatDate` fell back to `--` in billing and lab, and `—` elsewhere.
 *  - `formatDate`'s second parameter meant `pattern` in six files and
 *    `fallback` in one, so the same call would have done two different things.
 *    No call site passed one, so that collision was latent — it is resolved
 *    here before it could bite.
 *
 * The versions below take the most tolerant input and the most conventional
 * output of each group.
 */

/** The placeholder for "no value". An em dash, as most of the app already used. */
export const DASH = '—'

/** Parse an ISO string into a Date, or null when it is absent or malformed. */
export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : null
}

/** Coerce anything to a finite number, falling back rather than yielding NaN. */
export function toNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Indian rupees, two decimals.
 *
 * The sign goes before the symbol — `-₹500.00`, not `₹-500.00` — which is how
 * the billing screens already rendered it and how an accountant expects to read
 * it. Strings are accepted because several APIs return numeric columns as text.
 */
export function formatMoney(value: number | string | null | undefined): string {
  const amount = toNumber(value, 0)
  const sign = amount < 0 ? '-' : ''
  return `${sign}₹${Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/** A whole number with Indian digit grouping. */
export function formatCount(value: number | string | null | undefined): string {
  return toNumber(value, 0).toLocaleString('en-IN')
}

/** A date, `dd MMM yyyy` by default. */
export function formatDate(
  value: string | null | undefined,
  pattern = 'dd MMM yyyy',
  fallback: string = DASH
): string {
  const parsed = toDate(value)
  return parsed ? format(parsed, pattern) : fallback
}

/** A time of day, `hh:mm a` by default. */
export function formatTime(
  value: string | null | undefined,
  pattern = 'hh:mm a',
  fallback: string = DASH
): string {
  const parsed = toDate(value)
  return parsed ? format(parsed, pattern) : fallback
}

/** A date and time together. */
export function formatDateTime(
  value: string | null | undefined,
  pattern = 'dd MMM yyyy, hh:mm a',
  fallback: string = DASH
): string {
  const parsed = toDate(value)
  return parsed ? format(parsed, pattern) : fallback
}

/** `yyyy-MM-dd`, the value an `<input type="date">` expects. */
export function toDateInputValue(value: string | null | undefined): string {
  const parsed = toDate(value)
  return parsed ? format(parsed, 'yyyy-MM-dd') : ''
}

/** Today, as an `<input type="date">` value. */
export function todayInputValue(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

/**
 * The message to show for a thrown value.
 *
 * Everything that is not an Error gets a generic line rather than `[object
 * Object]`, which is what string-coercing a rejected fetch tends to produce.
 */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}
