import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amount, clockTime, date, instant, isEmail, wholeNumber } from './inputChecks.js';

const refused = (check: () => unknown) => assert.throws(check, { status: 400 });

test('a day must be in the calendar', () => {
  assert.equal(date('2028-02-29', 'The date'), '2028-02-29');
  assert.equal(date('', 'The date'), null);
  for (const wrong of ['2027-02-30', '2027-02-45', '2027-13-01', '1/2/2027', 20270101]) refused(() => date(wrong, 'The date'));
});

test('a moment must be real', () => {
  assert.equal(instant('2027-01-02T09:30:00+05:30', 'The time')?.toISOString(), '2027-01-02T04:00:00.000Z');
  assert.equal(instant(undefined, 'The time'), null);
  for (const wrong of ['nine', '2027-02-30T10:00:00Z', 5]) refused(() => instant(wrong, 'The time'));
});

test('a time on the clock has 24 hours', () => {
  assert.equal(clockTime('23:59', 'The start'), '23:59');
  for (const wrong of ['25:99', '9:30', '', null]) refused(() => clockTime(wrong, 'The start'));
});

test('numbers are 0 or more, and a blank is 0', () => {
  assert.equal(amount('', 'The price', 2), 0);
  assert.equal(amount('12.345', 'The price', 2), 12.35);
  for (const wrong of [-1, 'five hundred', NaN]) refused(() => amount(wrong, 'The price'));
  assert.equal(wholeNumber('7', 'Age', 130), 7);
  for (const wrong of [-1, 1.5, 131]) refused(() => wholeNumber(wrong, 'Age', 130));
});

test('an email has a name and a domain', () => {
  assert.ok(isEmail('asha@example.in'));
  for (const wrong of ['asha', 'asha@', 'asha@example', 'a b@example.in']) assert.ok(!isEmail(wrong));
});
