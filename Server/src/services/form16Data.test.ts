import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanForm16Data, issueProblem, summarizePayroll } from './form16Data.js';

const line = (component_code: string, type: string, amount: number) => ({ component_code, type, amount });

test('adds up a year, by quarter, without reimbursements or unpaid leave', () => {
  const lines = [line('BASIC', 'income', 50000), line('FUEL', 'income', 2000), line('TDS', 'deduction', 3000), line('PT', 'deduction', 200), line('PF_EE', 'deduction', 1800)];
  const year = summarizePayroll(
    [
      { gross: '52000', lines, run: { month: 4, year: 2025 } },
      { gross: 52000, lines: [...lines, line('LOP', 'deduction', 1000)], run: { month: 12, year: 2025 } },
      { gross: 52000, lines, run: { month: 3, year: 2026 } },
    ],
    new Set(['FUEL'])
  );
  assert.equal(year.salary, 149000);
  assert.equal(year.professionalTax, 600);
  assert.equal(year.providentFund, 5400);
  assert.deepEqual(year.quarters, [
    { paid: 50000, tds: 3000 },
    { paid: 0, tds: 0 },
    { paid: 49000, tds: 3000 },
    { paid: 50000, tds: 3000 },
  ]);
});

test('keeps known fields only, and no negative amount but a house property loss', () => {
  const data = cleanForm16Data({ regime: 'x', extra: 1, employee: { pan: ' abcde1234f ' }, amounts: { salary: '10.456', tax: -5, houseProperty: -200000, bad: 9 } });
  assert.equal(data.regime, 'new');
  assert.equal(data.employee.pan, 'ABCDE1234F');
  assert.equal(data.amounts.salary, 10.46);
  assert.equal(data.amounts.tax, 0);
  assert.equal(data.amounts.houseProperty, -200000);
  assert.equal('bad' in data.amounts, false);
  assert.equal(data.quarters.length, 4);
});

test('is issued only when the year is over and PAN and TAN are right', () => {
  const ready = cleanForm16Data({
    employer: { name: 'City Hospital', address: 'Pune', pan: 'AAACC1234D', tan: 'PNEC12345B', signatory: 'A Rao' },
    employee: { name: 'Sana', pan: 'ABCDE1234F' },
    amounts: { salary: 600000 },
  });
  const june = new Date(2026, 5, 10);
  assert.equal(issueProblem(ready, 2025, june), null);
  assert.match(issueProblem(ready, 2026, june)!, /not over/);
  assert.match(issueProblem({ ...ready, employer: { ...ready.employer, tan: '123' } }, 2025, june)!, /TAN/);
  assert.match(issueProblem({ ...ready, employee: { ...ready.employee, pan: '' } }, 2025, june)!, /employee PAN/);
});
