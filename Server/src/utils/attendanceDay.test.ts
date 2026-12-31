import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceDay } from './attendanceDay.js';

test('midnight in India counts for the day the app means', () => {
  assert.deepEqual(attendanceDay('2026-12-30T18:30:00.000Z', '2026-12-31'), { date: '2026-12-31', weekday: 4 });
});

test('an early Monday shift is not taken for Sunday', () => {
  assert.deepEqual(attendanceDay('2027-01-03T23:30:00.000Z', '2027-01-04'), { date: '2027-01-04', weekday: 1 });
});

test('without a day, or with one that does not fit, the time decides', () => {
  const expected = { date: '2026-12-31', weekday: 4 };
  assert.deepEqual(attendanceDay('2026-12-31T04:05:00.000Z'), expected);
  assert.deepEqual(attendanceDay('2026-12-31T04:05:00.000Z', '2026-12-01'), expected);
  assert.deepEqual(attendanceDay('2026-12-31T04:05:00.000Z', 'today'), expected);
});
