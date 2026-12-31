import { describe, expect, it } from 'vitest';
import type { OpenWages, WageWorker } from './factoryTypes';
import { wageLines, wageOf, wageProblem, wageTotals } from './wageSheet';

const worker = (id: string, more: Partial<WageWorker> = {}): WageWorker =>
  ({ id, code: id, name: id, day_rate: 0, pieces: 0, piece_pay: 0, has_login: false, salary_month: null, ...more });
const wages = {
  workers: [
    worker('Asha', { pieces: 70, piece_pay: 1400 }),
    worker('Bina', { day_rate: 400 }),
    worker('Chand', { pieces: 30, piece_pay: 600, has_login: true, salary_month: '2026-11-01' }),
    worker('Idle'),
  ],
} as OpenWages;
const entries = { Asha: { deduction: '300' }, Bina: { days: '5.5' }, Chand: { extra: '50' } };

describe('wage sheet', () => {
  it('adds pieces, days and extras, less the advance', () => {
    expect(wages.workers.map((one) => wageOf(one, entries[one.id as 'Asha']).net)).toEqual([1100, 2200, 650, 0]);
    expect(wageOf(worker('x', { day_rate: 333.33 }), { days: '1.5' }).dayPay).toBe(500);
  });

  it('keeps apart what is paid now and what goes into a salary', () => {
    expect(wageTotals(wages, entries)).toEqual({ count: 3, net: 3950, paidNow: 3300, inSalary: 650 });
  });

  it('sends only who has wages, with what was on the screen', () => {
    expect(wageLines(wages, entries)).toEqual([
      { worker_id: 'Asha', name: 'Asha', seen_pay: 1400, deduction: '300' },
      { worker_id: 'Bina', name: 'Bina', seen_pay: 0, days: '5.5' },
      { worker_id: 'Chand', name: 'Chand', seen_pay: 600, extra: '50' },
    ]);
  });

  it('refuses an advance larger than the wages, and an empty sheet', () => {
    expect(wageProblem(wages, entries)).toBeNull();
    expect(wageProblem(wages, { Asha: { deduction: '1400.01' } })).toMatch(/Asha/);
    expect(wageProblem(wages, { Idle: { deduction: '5' } })).toMatch(/Idle/);
    expect(wageProblem({ ...wages, workers: [worker('Idle')] }, {})).toMatch(/no wages/);
  });
});
