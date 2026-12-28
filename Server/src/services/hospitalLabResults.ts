/**
 * The lab's rules, with no database in sight: what an order holds, which normal
 * range fits a patient, whether a value is high or low, and what is kept of it.
 */

import { randomUUID } from 'node:crypto';
import type {
  HmsLabField,
  HmsLabFlag,
  HmsLabParameter,
  HmsLabRange,
  HmsLabResult,
  HmsLabTest,
} from '../types/hospital.js';
import { ServiceError } from '../utils/serviceHelpers.js';

const TYPES = ['number', 'text', 'choice'] as const;
const AGE_UNITS = ['days', 'months', 'years'] as const;
const RANGE_NUMBERS = ['age_from', 'age_to', 'low', 'high', 'critical_low', 'critical_high'] as const;

/** Written when a value could not be measured. */
export const NOT_MEASURED = 'NA';

const refuse = (message: string): never => {
  throw new ServiceError(message, 400);
};

const text = (value: unknown, limit: number): string | undefined =>
  (typeof value === 'string' && value.trim().slice(0, limit)) || undefined;

/** Undefined when blank; refuses anything that is not a number. */
function numeric(value: unknown, label: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : refuse(`${label} must be a number`);
}

/** Drops the keys that were left blank, so they are not stored. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

// ---------------------------------------------------------------------------
// Setting up a test
// ---------------------------------------------------------------------------

function readRange(input: Record<string, unknown>, name: string): HmsLabRange {
  const numbers = Object.fromEntries(
    RANGE_NUMBERS.map((key) => [key, numeric(input[key], `${name}: ${key.replace('_', ' ')}`)])
  ) as Pick<HmsLabRange, (typeof RANGE_NUMBERS)[number]>;
  const { age_from, age_to, low, high } = numbers;
  if (low !== undefined && high !== undefined && low > high) {
    refuse(`${name}: the low end of the range is above the high end`);
  }
  if (age_from !== undefined && age_to !== undefined && age_from > age_to) {
    refuse(`${name}: the age range is the wrong way round`);
  }
  const hasAge = age_from !== undefined || age_to !== undefined;
  return compact<HmsLabRange>({
    ...numbers,
    sex: input['sex'] === 'male' || input['sex'] === 'female' ? input['sex'] : undefined,
    age_unit: hasAge ? (AGE_UNITS.find((unit) => unit === input['age_unit']) ?? 'years') : undefined,
    text: text(input['text'], 400),
  } as HmsLabRange);
}

/** Checks the values of a test as sent by the setup screen. */
export function readParameters(input: unknown): HmsLabParameter[] {
  if (!Array.isArray(input) || input.length > 100) return refuse('Send up to 100 values for a test');
  const ids = new Set<string>();
  const codes = new Set<string>();

  return (input as Array<Record<string, unknown>>).map((row, index) => {
    const name = text(row['name'], 120) ?? refuse(`Value ${index + 1} needs a name`);
    const type = TYPES.find((known) => known === row['type']) ?? 'number';

    const code = text(row['code'], 20)?.toUpperCase();
    if (code && !/^[A-Z][A-Z0-9_]*$/.test(code)) {
      refuse(`${name}: the short name may use letters and digits only, and starts with a letter`);
    }
    if (code && codes.has(code)) refuse(`Two values share the short name ${code}`);
    if (code) codes.add(code);

    const sent = text(row['id'], 64);
    const id = sent && !ids.has(sent) ? sent : randomUUID();
    ids.add(id);

    const decimals = numeric(row['decimals'], `${name}: decimals`);
    const choices = Array.isArray(row['choices'])
      ? row['choices'].flatMap((choice) => text(choice, 80) ?? []).slice(0, 40)
      : [];
    if (type === 'choice' && choices.length === 0) refuse(`${name}: add the answers to choose from`);

    return compact<HmsLabParameter>({
      id,
      name,
      code,
      section: text(row['section'], 80),
      type,
      unit: text(row['unit'], 40),
      decimals: type === 'number' && decimals !== undefined ? Math.min(6, Math.max(0, Math.trunc(decimals))) : undefined,
      method: text(row['method'], 120),
      formula: type === 'number' ? text(row['formula'], 200) : undefined,
      choices: type === 'choice' ? choices : undefined,
      normal: type === 'number' ? undefined : text(row['normal'], 80),
      ranges: Array.isArray(row['ranges'])
        ? row['ranges'].slice(0, 40).map((range) => readRange((range ?? {}) as Record<string, unknown>, name))
        : [],
    } as HmsLabParameter);
  });
}

// ---------------------------------------------------------------------------
// Ordering
// ---------------------------------------------------------------------------

export type OrderableTest = Pick<
  HmsLabTest,
  'id' | 'name' | 'price' | 'is_active' | 'needs_review' | 'package_test_ids' | 'sample_type' | 'method'
>;

export interface OrderLine {
  test: OrderableTest;
  /** The package it came in; the package carries the price. */
  package_name: string | null;
}

/** The tests to run, with every package opened up. `known` holds the packages' tests too. */
export function orderLines(chosen: string[], known: Map<string, OrderableTest>): OrderLine[] {
  const lines: OrderLine[] = [];
  const find = (id: string): OrderableTest => {
    const test = known.get(id) ?? refuse('One of the tests was not found');
    if (!test.is_active) refuse(`${test.name} is not active any more`);
    return test;
  };

  for (const id of chosen) {
    const picked = find(id);
    const isPackage = picked.package_test_ids.length > 0;
    for (const test of isPackage ? picked.package_test_ids.map(find) : [picked]) {
      if (test.needs_review) refuse(`Check the normal ranges of ${test.name} in Lab Tests before it is ordered`);
      const already = lines.find((line) => line.test.id === test.id);
      // Two packages may share a test, which is then done once. A test chosen
      // by itself as well would be charged twice.
      if (already && isPackage && already.package_name) continue;
      if (already) refuse(`${test.name} is on this order twice. Remove the one that is not in a package.`);
      lines.push({ test, package_name: isPackage ? picked.name : null });
    }
  }
  return lines;
}

// ---------------------------------------------------------------------------
// The patient's age, and the range that fits
// ---------------------------------------------------------------------------

export interface PatientFacts {
  gender?: string | null;
  date_of_birth?: string | null;
  age_years?: number | null;
}

type Age = Record<(typeof AGE_UNITS)[number], number>;

/** Completed days, months and years on the given day. */
export function ageOn(patient: PatientFacts, on: Date): Age | null {
  const born = patient.date_of_birth ? new Date(patient.date_of_birth) : null;
  if (born && !Number.isNaN(born.getTime()) && born <= on) {
    const months =
      (on.getUTCFullYear() - born.getUTCFullYear()) * 12 +
      (on.getUTCMonth() - born.getUTCMonth()) -
      (on.getUTCDate() < born.getUTCDate() ? 1 : 0);
    return {
      days: Math.floor((on.getTime() - born.getTime()) / 86_400_000),
      months,
      years: Math.floor(months / 12),
    };
  }
  const years = patient.age_years;
  if (typeof years !== 'number') return null;
  return { days: years * 365, months: years * 12, years };
}

/** "32 Y", "5 M" or "12 D". */
export function ageLabel(age: Age | null): string | null {
  if (!age) return null;
  if (age.years >= 2) return `${age.years} Y`;
  if (age.months >= 1) return `${age.months} M`;
  return `${age.days} D`;
}

/** The most particular range that fits: sex and age before sex, before anyone. */
export function pickRange(ranges: HmsLabRange[], gender: string | null | undefined, age: Age | null): HmsLabRange | null {
  let best: HmsLabRange | null = null;
  let bestScore = -1;
  for (const range of ranges) {
    if (range.sex && range.sex !== gender) continue;
    const byAge = range.age_from !== undefined || range.age_to !== undefined;
    if (byAge) {
      if (!age) continue;
      const value = age[range.age_unit ?? 'years'];
      if (value < (range.age_from ?? 0) || value > (range.age_to ?? Infinity)) continue;
    }
    const score = (range.sex ? 1 : 0) + (byAge ? 2 : 0);
    if (score > bestScore) {
      best = range;
      bestScore = score;
    }
  }
  return best;
}

export function rangeText(range: HmsLabRange | null, decimals?: number): string | undefined {
  if (!range) return undefined;
  if (range.text) return range.text;
  const show = (value: number) => (decimals === undefined ? String(value) : value.toFixed(decimals));
  if (range.low !== undefined && range.high !== undefined) return `${show(range.low)} - ${show(range.high)}`;
  if (range.high !== undefined) return `Up to ${show(range.high)}`;
  if (range.low !== undefined) return `${show(range.low)} or more`;
  return undefined;
}

// ---------------------------------------------------------------------------
// Filling in a result
// ---------------------------------------------------------------------------

/** What to fill in for one patient. Values already saved are never dropped. */
export function fieldsFor(
  parameters: HmsLabParameter[],
  saved: HmsLabResult[],
  patient: PatientFacts,
  on: Date
): HmsLabField[] {
  const age = ageOn(patient, on);
  const fields: HmsLabField[] = parameters.map(({ ranges, ...parameter }) => {
    const limits = pickRange(ranges, patient.gender, age);
    const range = rangeText(limits, parameter.decimals) ?? parameter.normal;
    return { ...parameter, limits, ...(range && { range }) };
  });
  // The test was changed after this was entered: keep the value as it stands.
  for (const { value: _value, flag: _flag, ...old } of saved) {
    if (!fields.some((field) => field.id === old.id)) fields.push({ ...old, type: 'text', limits: null });
  }
  return fields;
}

/** The number in "13.2", "<0.01" or ">1000". */
function measured(value: string): number | null {
  const match = /^[<>]?\s*(-?\d+(?:\.\d+)?)$/.exec(value);
  return match ? Number(match[1]) : null;
}

export function flagOf(value: string, field: Pick<HmsLabField, 'type' | 'normal' | 'limits'>): HmsLabFlag | undefined {
  if (!value || value === NOT_MEASURED) return undefined;
  if (field.type !== 'number') {
    return field.normal && field.normal.toLowerCase() !== value.toLowerCase() ? 'A' : undefined;
  }
  const number = measured(value);
  const limits = field.limits;
  if (number === null || !limits) return undefined;
  if (limits.critical_low !== undefined && number <= limits.critical_low) return 'LL';
  if (limits.critical_high !== undefined && number >= limits.critical_high) return 'HH';
  if (limits.low !== undefined && number < limits.low) return 'L';
  if (limits.high !== undefined && number > limits.high) return 'H';
  return undefined;
}

/** "13" becomes "13.0" when the test reports one decimal. Digits are never cut. */
function tidy(value: string, field: HmsLabField): string {
  if (field.type !== 'number') return value;
  if (value.toUpperCase() === NOT_MEASURED) return NOT_MEASURED;
  const number = measured(value);
  if (number === null) return refuse(`${field.name}: "${value}" is not a number. Write NA if it was not measured.`);
  const digits = value.split('.')[1]?.length ?? 0;
  return field.decimals !== undefined && digits < field.decimals && /^-?\d/.test(value)
    ? number.toFixed(field.decimals)
    : value;
}

export interface ReadResults {
  results: HmsLabResult[];
  is_abnormal: boolean;
  /** Every value is filled (use NA if a value could not be measured). Remarks never mark blank tests complete. */
  is_complete: boolean;
}

/** Turns what was typed, by field id, into the results to keep. */
export function readResults(fields: HmsLabField[], values: Record<string, unknown>, _notes: string): ReadResults {
  const results = fields.flatMap((field): HmsLabResult[] => {
    const typed = text(values[field.id] === undefined ? '' : String(values[field.id]), 500);
    if (!typed) return [];
    const value = tidy(typed, field);
    return [
      compact<HmsLabResult>({
        id: field.id,
        name: field.name,
        section: field.section,
        value,
        unit: field.unit,
        range: field.range,
        method: field.method,
        flag: flagOf(value, field),
      } as HmsLabResult),
    ];
  });
  return {
    results,
    is_abnormal: results.some((result) => result.flag),
    is_complete: results.length > 0 && results.length === fields.length,
  };
}
