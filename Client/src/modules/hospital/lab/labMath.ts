/**
 * What the screen works out while results are typed: calculated values and
 * high/low marks. The server decides the marks again when results are saved
 * (Server/src/services/hospitalLabResults.ts).
 */
import type { HmsLabField, HmsLabFlag, HmsLabParameter } from '@hospital/types';

/** The number in "13.2", "<0.01" or ">1000". */
function measured(value: string): number | null {
  const match = /^[<>]?\s*(-?\d+(?:\.\d+)?)$/.exec(value.trim());
  return match ? Number(match[1]) : null;
}

/** "NA" says a value was not measured. */
const isNotMeasured = (value: string) => value.trim().toUpperCase() === 'NA';

/** True for text in a number field that the server would refuse. */
export function isMistyped(value: string, type: HmsLabField['type']): boolean {
  return type === 'number' && value.trim() !== '' && !isNotMeasured(value) && measured(value) === null;
}

export function flagOf(value: string, field: Pick<HmsLabField, 'type' | 'normal' | 'limits'>): HmsLabFlag | undefined {
  const typed = value.trim();
  if (!typed || isNotMeasured(typed)) return undefined;
  if (field.type !== 'number') {
    return field.normal && field.normal.toLowerCase() !== typed.toLowerCase() ? 'A' : undefined;
  }
  const number = measured(typed);
  const limits = field.limits;
  if (number === null || !limits) return undefined;
  if (limits.critical_low !== undefined && number <= limits.critical_low) return 'LL';
  if (limits.critical_high !== undefined && number >= limits.critical_high) return 'HH';
  if (limits.low !== undefined && number < limits.low) return 'L';
  if (limits.high !== undefined && number > limits.high) return 'H';
  return undefined;
}

// ---------------------------------------------------------------------------
// Formulas such as "TC - HDL - TG / 5"
// ---------------------------------------------------------------------------

const TOKEN = /\s*(\d+(?:\.\d+)?|[A-Za-z][A-Za-z0-9_]*|[-+*/()])/y;

/** The words and signs of a formula, or null if something else is in it. */
function tokensOf(formula: string): string[] | null {
  const tokens: string[] = [];
  const text = formula.trim();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    const match = TOKEN.exec(text);
    if (!match) return null;
    tokens.push(match[1]);
  }
  return tokens;
}

/** Works out a formula. Null when a value is missing or the formula is wrong. */
export function evaluate(formula: string, valueOf: (code: string) => number | null): number | null {
  const tokens = tokensOf(formula);
  if (!tokens?.length) return null;
  let at = 0;

  const factor = (): number => {
    const token = tokens[at++];
    if (token === '-') return -factor();
    if (token === '(') {
      const inside = sum();
      if (tokens[at++] !== ')') throw new Error('bracket');
      return inside;
    }
    const number = /^\d/.test(token ?? '') ? Number(token) : /^[A-Za-z]/.test(token ?? '') ? valueOf(token.toUpperCase()) : null;
    if (number === null) throw new Error('value');
    return number;
  };
  const product = (): number => {
    let total = factor();
    while (tokens[at] === '*' || tokens[at] === '/') total = tokens[at++] === '*' ? total * factor() : total / factor();
    return total;
  };
  const sum = (): number => {
    let total = product();
    while (tokens[at] === '+' || tokens[at] === '-') total = tokens[at++] === '+' ? total + product() : total - product();
    return total;
  };

  try {
    const total = sum();
    return at === tokens.length && Number.isFinite(total) ? total : null;
  } catch {
    return null;
  }
}

/** What is wrong with a formula, in words, or null. */
export function formulaProblem(formula: string, codes: string[]): string | null {
  const tokens = tokensOf(formula);
  if (!tokens) return 'Use short names, numbers and + - * / ( ) only';
  const unknown = tokens.find((token) => /^[A-Za-z]/.test(token) && !codes.includes(token.toUpperCase()));
  if (unknown) return `No value here has the short name ${unknown.toUpperCase()}`;
  // Different numbers, so a sum such as A - B does not divide by zero.
  let next = 1;
  const trial = new Map(codes.map((code) => [code, (next += 1.37)]));
  return evaluate(formula, (code) => trial.get(code) ?? null) === null ? 'This formula is not complete' : null;
}

type Typed = Record<string, string>;

/**
 * Every value of a test: what was typed, or else what its formula gives. A
 * calculated value can be typed over, and comes back when that is cleared.
 */
export function withCalculated(fields: HmsLabField[], typed: Typed): Typed {
  const byCode = new Map(fields.flatMap((field) => (field.code ? [[field.code, field] as const] : [])));
  const done: Typed = {};
  const busy = new Set<string>();

  const valueOf = (field: HmsLabField): string => {
    if (field.id in done) return done[field.id];
    let value = typed[field.id] ?? '';
    if (!value.trim() && field.formula && !busy.has(field.id)) {
      busy.add(field.id);
      const result = evaluate(field.formula, (code) => {
        const source = byCode.get(code);
        // "<5" is not a number to calculate with.
        const number = source ? valueOf(source).trim() : '';
        return number !== '' && Number.isFinite(Number(number)) ? Number(number) : null;
      });
      busy.delete(field.id);
      value = result === null ? '' : result.toFixed(field.decimals ?? 2);
    }
    done[field.id] = value;
    return value;
  };
  fields.forEach(valueOf);
  return done;
}

/** Saved values as typed ones: a value its formula still gives is left to the formula. */
export function typedFrom(fields: HmsLabField[], saved: Typed): Typed {
  const typed = { ...saved };
  for (const field of fields) {
    if (!field.formula || !(field.id in typed)) continue;
    const { [field.id]: value, ...others } = typed;
    if (withCalculated(fields, others)[field.id] === value) delete typed[field.id];
  }
  return typed;
}

/** Short names of the values a formula may use. */
export const codesOf = (parameters: Array<Pick<HmsLabParameter, 'code'>>) =>
  parameters.flatMap((parameter) => (parameter.code?.trim() ? [parameter.code.trim().toUpperCase()] : []));
