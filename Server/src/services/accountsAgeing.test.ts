import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ageParty } from './accountsAgeing.js';

const TODAY = '2026-12-31';

describe('ageParty', () => {
  it('puts each unpaid bill in the bucket of its age', () => {
    const age = ageParty(
      [
        { date: '2026-12-31', amount: 100 },
        { date: '2026-12-01', amount: 10 },
        { date: '2026-11-30', amount: 20 },
        { date: '2026-10-02', amount: 30 },
        { date: '2026-10-01', amount: 40 },
      ],
      TODAY
    );
    assert.deepEqual(age, { d30: 110, d60: 20, d90: 30, older: 40, advance: 0, balance: 200 });
  });

  it('clears the oldest bill first, starting with the opening balance', () => {
    const age = ageParty(
      [
        { date: '2026-12-20', amount: 500 },
        { date: null, amount: 300 },
        { date: '2026-11-10', amount: 200 },
        { date: '2026-12-25', amount: -350.5 },
      ],
      TODAY
    );
    assert.deepEqual(age, { d30: 500, d60: 149.5, d90: 0, older: 0, advance: 0, balance: 649.5 });
  });

  it('keeps what was paid too much as an advance', () => {
    assert.deepEqual(ageParty([{ date: '2026-12-20', amount: 100 }, { date: '2026-12-21', amount: -130 }], TODAY), {
      d30: 0, d60: 0, d90: 0, older: 0, advance: 30, balance: -30,
    });
  });
});
