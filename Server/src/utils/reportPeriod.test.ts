import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { daysBetween, readPeriod } from './reportPeriod.js';

describe('readPeriod', () => {
  it('takes two real days, up to one year', () => {
    assert.deepEqual(readPeriod({ from: '2026-01-01', to: '2026-12-31' }), { from: '2026-01-01', to: '2026-12-31' });
    assert.throws(() => readPeriod({ from: '2024-01-01', to: '2026-12-31' }), /one year/);
    assert.throws(() => readPeriod({ from: '2026-02-02', to: '2026-02-01' }), /before the first/);
    assert.throws(() => readPeriod({ from: '2026-02-31', to: '2026-03-01' }), /not a date/);
    assert.throws(() => readPeriod({ from: '2026-02-01' }), /not a date/);
    assert.throws(() => readPeriod({ from: ['2026-02-01'], to: '2026-03-01' }), /not a date/);
  });

  it('counts days', () => {
    assert.equal(daysBetween('2026-02-28', '2026-03-01'), 1);
  });
});
