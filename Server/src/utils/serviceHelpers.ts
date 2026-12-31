/**
 * Helpers every service layer needs, in one place.
 *
 * Each of these existed as several byte-identical copies across the accounts
 * and hospital services. Copies do not stay identical: they drift, and the
 * drift is silent. Two of these were already wrong in exactly that way when
 * they were collected here — see `sanitizeSearchTerm` and `round2` below.
 */

/** Page size defaults. Every service had its own pair, all with these values. */
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

/**
 * The base for every service-layer error, carrying the HTTP status the
 * controller should answer with.
 *
 * The nine classes that existed before (`AccountsServiceError`,
 * `HospitalPatientError`, `PharmacyServiceError`, and so on) now extend this
 * rather than `Error`, which is deliberate: there are 288 `throw new …` sites
 * across them but only 7 `instanceof` checks, so collapsing them into one name
 * would be 288 edits to delete information — the class name is what tells you
 * which service failed in a log. Extending instead keeps all of that and still
 * lets a controller catch everything with one `instanceof ServiceError`.
 *
 * It carries BOTH `status` and `statusCode` because the old classes disagreed:
 * `HospitalPatientError` and `HospitalAppointmentError` exposed `status`, the
 * other seven exposed `statusCode`. Anything reading either name keeps working,
 * and new code can settle on `status`.
 */
export class ServiceError extends Error {
  readonly status: number;
  readonly statusCode: number;
  readonly details: unknown;

  constructor(message: string, status = 400, details?: unknown) {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.statusCode = status;
    this.details = details ?? null;
    // Without this, `instanceof` is false for subclasses when the build targets
    // ES5-era output.
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** True for anything thrown by a service that carries an HTTP status. */
export function isServiceError(error: unknown): error is ServiceError {
  return error instanceof ServiceError;
}

/**
 * The status to answer with for any thrown value: the error's own when it is a
 * ServiceError, 500 otherwise. Lets a controller's catch block be one line.
 */
export function statusOf(error: unknown, fallback = 500): number {
  return isServiceError(error) ? error.status : fallback;
}

/**
 * Strip the characters that are metacharacters to PostgREST filters and SQL
 * `LIKE` patterns, so a user's search text cannot change the query's meaning.
 *
 * This is the union of the three different character classes that were in use:
 *
 *   `[%_,()\*]`      accounts, billing, pharmacy
 *   `[,()*\]`        departments, doctors, lab
 *   `[,()"'\%*]`     patients
 *
 * The second set strips neither `%` nor `_`, so a search for `a%` on the
 * departments, doctors or lab endpoints reached the database as a wildcard.
 * Stripping the union closes that and costs nothing: every one of these
 * characters is punctuation no one searches for deliberately.
 */
export function sanitizeSearchTerm(term: string): string {
  return term.replace(/[%_,()"'\\*]/g, ' ').trim();
}

/** The same, for callers holding an unvalidated value. Empty becomes null. */
export function sanitizeSearch(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = sanitizeSearchTerm(value);
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Round to two decimal places for money.
 *
 * The `Number.EPSILON` nudge is what stops 1.005 rounding down. Four of the
 * five copies took `unknown` and guarded against a non-finite result; the
 * pharmacy copy took `number` and did not, so a `NaN` quantity propagated
 * into a stored total instead of becoming 0. This keeps the guard.
 */
export function round2(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Round a price per tablet, which needs four decimals: a strip of 10 at
 * Rs 21.55 is Rs 2.155 each, and two decimals would bill it above its MRP.
 */
export function roundRate(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 10000) / 10000 : 0;
}

export interface PageInput {
  page?: unknown;
  limit?: unknown;
}

export interface ResolvedPage {
  page: number;
  limit: number;
  /** Inclusive row offsets, for PostgREST's `.range(from, to)`. */
  from: number;
  to: number;
}

/** Clamp untrusted page/limit input into a range the database can serve. */
export function resolvePage(input: PageInput, maxLimit = MAX_PAGE_SIZE): ResolvedPage {
  const rawPage = Number(input.page);
  const rawLimit = Number(input.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : DEFAULT_PAGE_SIZE;
  const from = (page - 1) * limit;
  return { page, limit, from, to: from + limit - 1 };
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Wrap rows in the envelope the list endpoints return. */
export function paginate<T>(
  rows: T[],
  total: number,
  page: { page: number; limit: number }
): PaginatedResult<T> {
  return {
    data: rows,
    total,
    page: page.page,
    limit: page.limit,
    totalPages: page.limit > 0 ? Math.ceil(total / page.limit) : 0,
  };
}

/** True when `object` itself has `key`, never for inherited names like `constructor`. */
export const hasOwn = (object: object, key: PropertyKey): boolean =>
  Object.prototype.hasOwnProperty.call(object, key);

const READ_CHUNK = 1000;
const MAX_READ_ROWS = 20_000;

/**
 * Every row of a query. The database sends at most 1000 at a time and says
 * nothing about the rest, so a report read in one go would be short without
 * anybody noticing. `query` needs a fixed order, or rows can repeat.
 */
export async function readAllRows<T>(
  query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += READ_CHUNK) {
    const { data, error } = await query(from, from + READ_CHUNK - 1);
    if (error) throw new ServiceError(error.message, 500);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < READ_CHUNK) return rows;
    if (rows.length >= MAX_READ_ROWS) throw new ServiceError('There is too much for one report. Choose a shorter period.');
  }
}
