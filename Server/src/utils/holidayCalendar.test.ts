import assert from 'node:assert/strict';
import test from 'node:test';
import { countWorkingDays, holidaysBetween } from './holidayCalendar.js';

test('national holidays come without being entered, over the new year too', () => {
  assert.deepEqual(
    holidaysBetween([], '2026-10-01', '2027-01-31').map((h) => `${h.date} ${h.name}`),
    ['2026-10-02 Gandhi Jayanti', '2027-01-26 Republic Day']
  );
});

test('a day is listed once and keeps the name the company gave it', () => {
  const own = [{ id: 'a', name: 'Our Republic Day', date: '2024-01-26', is_recurring: true }];
  assert.deepEqual(holidaysBetween(own, '2027-01-01', '2027-01-31'), [
    { id: 'a', name: 'Our Republic Day', date: '2027-01-26' },
  ]);
});

test('a yearly holiday returns every year, a one-time holiday does not', () => {
  const own = [
    { id: 'y', name: 'Founder Day', date: '2025-03-10', is_recurring: true },
    { id: 'o', name: 'Election', date: '2025-03-12', is_recurring: false },
  ];
  assert.deepEqual(holidaysBetween(own, '2026-03-01', '2026-03-31').map((h) => h.name), ['Founder Day']);
  assert.deepEqual(holidaysBetween(own, '2025-03-12', '2025-03-12').map((h) => h.name), ['Election']);
});

test('working days follow the plan, the holidays and the joining date', () => {
  const october = { start: '2026-10-01', end: '2026-10-31' }; // 31 days, 4 Sundays, 5 Fridays
  assert.equal(countWorkingDays([], october), 26); // Gandhi Jayanti is a Friday
  assert.equal(countWorkingDays([], { ...october, workingDays: [0, 1, 2, 3, 4, 6] }), 26); // the holiday is on the weekly off
  assert.equal(countWorkingDays([], { ...october, workingDays: [1, 2, 3, 4, 5] }), 21);
  assert.equal(countWorkingDays([], { ...october, joined: '2026-10-26' }), 6);
  assert.equal(countWorkingDays([], { ...october, joined: '2026-11-02' }), 0);
});
