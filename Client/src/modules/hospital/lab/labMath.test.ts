import { describe, expect, it } from 'vitest';
import type { HmsLabField } from '@hospital/types';
import readyTests from './data/readyTests.json';
import { codesOf, evaluate, flagOf, formulaProblem, isMistyped, typedFrom, withCalculated } from './labMath';

const field = (id: string, extra: Partial<HmsLabField> = {}): HmsLabField => ({
  id, name: id, code: id.toUpperCase(), type: 'number', decimals: 0, limits: null, ...extra,
});

describe('formulas', () => {
  const values: Record<string, number> = { A: 10, B: 4, ZERO: 0 };
  const run = (formula: string) => evaluate(formula, (code) => values[code] ?? null);

  it('follows the usual order of sums', () => {
    expect(run('A - B - 1')).toBe(5);
    expect(run('A + B * 2')).toBe(18);
    expect(run('(A + B) * 2')).toBe(28);
    expect(run('A / B / 2')).toBe(1.25);
    expect(run('-A + 2.5')).toBe(-7.5);
    expect(run('a*b')).toBe(40);
  });

  it('gives nothing rather than a wrong answer', () => {
    for (const formula of ['', 'A +', 'A B', '(A', 'A / ZERO', 'A + C', 'alert(1)', 'A ; B', '2 ^ 3']) {
      expect(run(formula)).toBeNull();
    }
  });

  it('says what is wrong in the setup form', () => {
    expect(formulaProblem('A - B / 5', ['A', 'B'])).toBeNull();
    expect(formulaProblem('A - C', ['A', 'B'])).toMatch(/short name C/);
    expect(formulaProblem('A -', ['A'])).toMatch(/not complete/);
    expect(formulaProblem('A ^ 2', ['A'])).toMatch(/Use short names/);
  });
});

describe('calculated values', () => {
  const fields = [
    field('tc'), field('hdl'), field('tg'),
    field('ldl', { formula: 'TC - HDL - TG / 5' }),
    field('ratio', { formula: 'LDL / HDL', decimals: 1 }),
  ];

  it('fills them in as soon as every part is known, one from another', () => {
    expect(withCalculated(fields, { tc: '200', hdl: '50' }).ldl).toBe('');
    expect(withCalculated(fields, { tc: '200', hdl: '50', tg: '100' })).toMatchObject({ ldl: '130', ratio: '2.6' });
    expect(withCalculated(fields, { tc: '200', hdl: '<5', tg: '100' }).ldl).toBe('');
  });

  it('lets a measured value replace the sum', () => {
    expect(withCalculated(fields, { tc: '200', hdl: '50', tg: '100', ldl: '125' }).ldl).toBe('125');
  });

  it('knows a saved sum from a value typed over it', () => {
    const saved = { tc: '200', hdl: '50', tg: '100', ldl: '130', ratio: '2.6' };
    expect(typedFrom(fields, saved)).toEqual({ tc: '200', hdl: '50', tg: '100' });
    expect(typedFrom(fields, { ...saved, ldl: '125', ratio: '2.5' })).toEqual({ tc: '200', hdl: '50', tg: '100', ldl: '125' });
  });

  it('does not run for ever when two formulas need each other', () => {
    expect(withCalculated([field('a', { formula: 'B + 1' }), field('b', { formula: 'A + 1' })], {})).toEqual({ a: '', b: '' });
  });
});

describe('marks', () => {
  it('are the same as the server gives', () => {
    const limits = { low: 13, high: 17, critical_low: 7, critical_high: 20 };
    const marks = ['13', '17', '12.9', '17.1', '7', '20', 'NA', '<5', ''].map((value) => flagOf(value, { type: 'number', limits }));
    expect(marks).toEqual([undefined, undefined, 'L', 'H', 'LL', 'HH', undefined, 'LL', undefined]);
    expect(flagOf('Positive', { type: 'choice', normal: 'Negative', limits: null })).toBe('A');
  });

  it('catch a slip of the finger in a number', () => {
    expect(isMistyped('1o', 'number')).toBe(true);
    expect(isMistyped('1.2.3', 'number')).toBe(true);
    expect(['', 'na', '<0.01', '12'].some((value) => isMistyped(value, 'number'))).toBe(false);
    expect(isMistyped('Clear', 'text')).toBe(false);
  });
});

describe('the ready list', () => {
  type Entry = { name: string; code: string; tests?: string[]; parameters?: Array<{ name: string; code?: string; formula?: string; ranges: Array<{ low?: number; high?: number }> }> };
  const entries = readyTests as Entry[];

  it('has no name or code twice, and packages made of its own tests', () => {
    expect(new Set(entries.map((entry) => entry.name.toLowerCase())).size).toBe(entries.length);
    expect(new Set(entries.map((entry) => entry.code)).size).toBe(entries.length);
    const names = new Set(entries.filter((entry) => !entry.tests).map((entry) => entry.name));
    for (const entry of entries) for (const test of entry.tests ?? []) expect(names, entry.name).toContain(test);
  });

  it('has formulas that work and ranges the right way round', () => {
    for (const { name, parameters = [] } of entries) {
      for (const parameter of parameters) {
        if (parameter.formula) expect(formulaProblem(parameter.formula, codesOf(parameters)), `${name}: ${parameter.name}`).toBeNull();
        for (const range of parameter.ranges) {
          if (range.low !== undefined && range.high !== undefined) expect(range.low).toBeLessThan(range.high);
        }
      }
    }
  });
});
