import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HmsLabField, HmsLabRange } from '../types/hospital.js';
import {
  ageLabel,
  ageOn,
  fieldsFor,
  flagOf,
  orderLines,
  pickRange,
  rangeText,
  readParameters,
  readResults,
  type OrderableTest,
} from './hospitalLabResults.js';

const ON = new Date('2026-12-27T10:00:00Z');

test('age is counted in completed units', () => {
  assert.equal(ageLabel(ageOn({ date_of_birth: '1994-12-28' }, ON)), '31 Y');
  assert.equal(ageLabel(ageOn({ date_of_birth: '1994-12-27' }, ON)), '32 Y');
  assert.equal(ageLabel(ageOn({ date_of_birth: '2025-10-01' }, ON)), '14 M');
  assert.equal(ageLabel(ageOn({ date_of_birth: '2026-12-20' }, ON)), '7 D');
  assert.equal(ageLabel(ageOn({ age_years: 40 }, ON)), '40 Y');
  assert.equal(ageOn({}, ON), null);
});

test('the most particular range that fits the patient is used', () => {
  const anyone: HmsLabRange = { low: 1, high: 2 };
  const women: HmsLabRange = { sex: 'female', low: 12, high: 15 };
  const babies: HmsLabRange = { age_unit: 'days', age_from: 0, age_to: 28, low: 14, high: 22 };
  const ranges = [anyone, women, babies];
  assert.equal(pickRange(ranges, 'female', ageOn({ age_years: 30 }, ON)), women);
  assert.equal(pickRange(ranges, 'male', ageOn({ age_years: 30 }, ON)), anyone);
  assert.equal(pickRange(ranges, 'female', ageOn({ date_of_birth: '2026-12-01' }, ON)), babies);
  // Without an age, a range for one age group must not be guessed at.
  assert.equal(pickRange([babies], 'male', null), null);
});

test('ranges are written the way a report prints them', () => {
  assert.equal(rangeText({ low: 13, high: 17 }, 1), '13.0 - 17.0');
  assert.equal(rangeText({ high: 200 }), 'Up to 200');
  assert.equal(rangeText({ low: 40 }), '40 or more');
  assert.equal(rangeText({ high: 200, text: 'Desirable: below 200' }), 'Desirable: below 200');
  assert.equal(rangeText(null), undefined);
});

test('values are flagged against their range', () => {
  const field: Pick<HmsLabField, 'type' | 'limits'> = {
    type: 'number',
    limits: { low: 13, high: 17, critical_low: 7, critical_high: 20 },
  };
  const flags = { '13': undefined, '17': undefined, '12.9': 'L', '17.1': 'H', '7': 'LL', '20': 'HH', NA: undefined, '<5': 'LL' };
  for (const [value, flag] of Object.entries(flags)) assert.equal(flagOf(value, field), flag, value);

  const words: Pick<HmsLabField, 'type' | 'normal' | 'limits'> = { type: 'choice', normal: 'Negative', limits: null };
  assert.equal(flagOf('Positive', words), 'A');
  assert.equal(flagOf('negative', words), undefined);
});

test('results keep their own unit and range, and say when a test is finished', () => {
  const fields = fieldsFor(
    readParameters([
      { id: 'hb', name: 'Haemoglobin', unit: 'g/dL', decimals: 1, ranges: [{ low: 13, high: 17 }] },
      { id: 'note', name: 'Smear', type: 'text' },
    ]),
    [],
    { gender: 'male', age_years: 30 },
    ON
  );
  const part = readResults(fields, { hb: '9' }, '');
  assert.deepEqual(part.results, [
    { id: 'hb', name: 'Haemoglobin', value: '9.0', unit: 'g/dL', range: '13.0 - 17.0', flag: 'L' },
  ]);
  assert.equal(part.is_abnormal, true);
  assert.equal(part.is_complete, false);
  // A typed remark must NOT mark an incomplete test as complete.
  assert.equal(readResults(fields, { hb: '9' }, 'Sample clotted').is_complete, false);
  assert.equal(readResults(fields, { hb: 'na', note: 'Normal' }, '').is_complete, true);
  assert.equal(readResults(fields, { hb: 0 }, '').results[0]?.value, '0.0');
  assert.throws(() => readResults(fields, { hb: '1o' }, ''), /not a number/);
});

test('a value stays when the test is changed after it was entered', () => {
  const saved = [{ id: 'old', name: 'Old value', value: '5', unit: 'x' }];
  const fields = fieldsFor(readParameters([{ id: 'new', name: 'New value' }]), saved, {}, ON);
  assert.deepEqual(fields.map((field) => field.name), ['New value', 'Old value']);
});

test('a test that is set up wrongly is refused in words', () => {
  assert.throws(() => readParameters([{ name: '' }]), /needs a name/);
  assert.throws(() => readParameters([{ name: 'Hb', ranges: [{ low: 5, high: 2 }] }]), /low end/);
  assert.throws(() => readParameters([{ name: 'A', code: 'X' }, { name: 'B', code: 'x' }]), /share the short name X/);
  assert.throws(() => readParameters([{ name: 'Group', type: 'choice' }]), /answers to choose from/);
});

test('packages are opened up, and nothing is done or charged twice', () => {
  const make = (id: string, extra: Partial<OrderableTest> = {}): OrderableTest => ({
    id, name: id, price: 100, is_active: true, needs_review: false, package_test_ids: [], sample_type: null, method: null, ...extra,
  });
  const known = new Map(
    [
      make('hb'),
      make('sugar'),
      make('new', { needs_review: true }),
      make('old', { is_active: false }),
      make('full', { package_test_ids: ['hb', 'sugar'] }),
      make('basic', { package_test_ids: ['hb'] }),
      make('stale', { package_test_ids: ['old'] }),
    ].map((entry) => [entry.id, entry])
  );
  const lines = (...ids: string[]) => orderLines(ids, known).map((line) => [line.test.id, line.package_name]);
  assert.deepEqual(lines('full', 'basic'), [['hb', 'full'], ['sugar', 'full']]);
  assert.deepEqual(lines('basic', 'sugar'), [['hb', 'basic'], ['sugar', null]]);
  assert.throws(() => lines('full', 'hb'), /on this order twice/);
  assert.throws(() => lines('hb', 'basic'), /on this order twice/);
  assert.throws(() => lines('new'), /Check the normal ranges of new/);
  assert.throws(() => lines('stale'), /old is not active/);
  assert.throws(() => lines('missing'), /not found/);
});
