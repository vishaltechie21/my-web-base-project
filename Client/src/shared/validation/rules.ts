/**
 * Field rules shared by every form. Form values are strings, as inputs hold
 * them, so each rule reads a string and reports one plain sentence.
 *
 * Where the server checks the same thing, the rule here matches it, so a form
 * never accepts what the save would refuse.
 */
import { z } from 'zod';
import { MAX_AGE, earliestBirthDate, todayISO } from './dates';

type Check = (value: string) => string | null;

/** A string field that fails with whatever `check` says about it. */
const field = (check: Check) =>
  z.string().superRefine((value, ctx) => {
    const message = check(value.trim());
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });

/** Blank passes; anything else must satisfy `check`. */
const optional = (check: Check) => field((v) => (v ? check(v) : null));

export const required = (label: string, max = 200) =>
  field((v) => (!v ? `${label} is required` : v.length > max ? `${label} is too long` : null));

export const chosen = (message: string) => field((v) => (v ? null : message));

export const text = (label: string, max = 2000) =>
  field((v) => (v.length > max ? `${label} must be ${max} characters or fewer` : null));

/** Server: at least 2 characters, Latin or Devanagari letters, spaces and . ' - */
export const personName = field((v) => {
  if (!v) return 'Name is required';
  if (v.length < 2) return 'Name must be at least 2 characters';
  if (/\d/.test(v)) return 'Name cannot contain numbers';
  // The server's own pattern, kept identical; the Devanagari range holds combining marks.
  // eslint-disable-next-line no-misleading-character-class
  return /^[a-zA-Z\u0900-\u097F\s.'-]+$/.test(v) ? null : 'Name contains characters that are not allowed';
});

/** 10 digits starting 6-9, optionally written with +91. */
export function isMobile(value: string): boolean {
  if (!/^\+?[\d\s()-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  const local = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(local);
}
const mobileCheck: Check = (v) => (isMobile(v) ? null : 'Enter a valid 10-digit mobile number');
export const mobile = field((v) => (v ? mobileCheck(v) : 'Mobile number is required'));
export const optionalMobile = optional(mobileCheck);

/** Desk phones and extensions, which are not mobile numbers. */
export const optionalPhone = optional((v) =>
  /^\+?[\d\s()-]+$/.test(v) && v.replace(/\D/g, '').length >= 2 && v.replace(/\D/g, '').length <= 15
    ? null
    : 'Enter a valid phone number or extension'
);

const emailCheck: Check = (v) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Enter a valid email address';
export const email = field((v) => (v ? emailCheck(v) : 'Email is required'));
export const optionalEmail = optional(emailCheck);

export const optionalPincode = optional((v) => (/^\d{6}$/.test(v) ? null : 'PIN code must be 6 digits'));

export const optionalCode = optional((v) =>
  /^[A-Za-z0-9_/-]{1,20}$/.test(v) ? null : 'Use up to 20 letters, numbers, - _ or /'
);

export const optionalHsn = optional((v) => (/^\d{4,8}$/.test(v) ? null : 'HSN code is 4 to 8 digits'));

interface NumberOptions {
  min?: number;
  max?: number;
  integer?: boolean;
  /** Blank is allowed. */
  optional?: boolean;
  /** `min` itself is refused. */
  exclusiveMin?: boolean;
}

export const number = (
  label: string,
  { min = 0, max = 100_000_000, integer = false, optional: blankOk = false, exclusiveMin = false }: NumberOptions = {}
) =>
  field((v) => {
    if (!v) return blankOk ? null : `${label} is required`;
    const n = Number(v);
    if (!Number.isFinite(n)) return `${label} must be a number`;
    if (integer && !Number.isInteger(n)) return `${label} must be a whole number`;
    if (exclusiveMin ? n <= min : n < min)
      return exclusiveMin ? `${label} must be more than ${min}` : `${label} cannot be less than ${min}`;
    return n > max ? `${label} cannot be more than ${max}` : null;
  });

/** Rupees: at most two decimals. */
export const money = (label: string, options: NumberOptions = {}) =>
  number(label, options).superRefine((v, ctx) => {
    if (/\.\d{3,}$/.test(v.trim()))
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label} can have at most 2 decimals` });
  });

export const percent = (label: string) => number(label, { min: 0, max: 100, optional: true });

interface DateOptions {
  optional?: boolean;
  notPast?: boolean;
  notFuture?: boolean;
}

export const date = (label: string, { optional: blankOk = false, notPast = false, notFuture = false }: DateOptions = {}) =>
  field((v) => {
    if (!v) return blankOk ? null : `${label} is required`;
    if (!/^\d{4}-\d{2}-\d{2}/.test(v) || Number.isNaN(Date.parse(v))) return `${label} is not a valid date`;
    const day = v.slice(0, 10);
    if (notPast && day < todayISO()) return `${label} cannot be in the past`;
    return notFuture && day > todayISO() ? `${label} cannot be in the future` : null;
  });

export const dateOfBirth = optional((v) => {
  if (Number.isNaN(Date.parse(v))) return 'Date of birth is not a valid date';
  if (v > todayISO()) return 'Date of birth cannot be in the future';
  return v < earliestBirthDate() ? `Date of birth cannot be more than ${MAX_AGE} years ago` : null;
});

export const age = number('Age', { min: 0, max: MAX_AGE, integer: true, optional: true });

/** A rule across two fields: the message lands under `path`. */
export function issue(ctx: z.RefinementCtx, path: string, message: string): void {
  ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
}
