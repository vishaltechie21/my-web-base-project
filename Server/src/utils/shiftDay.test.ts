import assert from 'node:assert/strict';
import test from 'node:test';
import { AttendanceService } from '../services/attendanceService.js';
import { clockOutInstant, currentRecord, indiaInstant, minutesLeftInShift, shiftWindow, workDate } from './shiftDay.js';

const night = { start_time: '22:00:00', end_time: '06:00:00' };
const day = { start_time: '09:00', end_time: '18:00' };
const at = (date: string, time: string) => indiaInstant(date, time);

test('a night shift belongs to the day it starts', () => {
  assert.equal(workDate(at('2026-12-10', '21:40'), night), '2026-12-10');
  assert.equal(workDate(at('2026-12-11', '00:30'), night), '2026-12-10');
  assert.equal(workDate(at('2026-12-11', '06:20'), night), '2026-12-10');
  assert.equal(workDate(at('2026-12-11', '15:00'), night), '2026-12-11');
  assert.equal(shiftWindow('2026-12-10', night).end.toISOString(), '2026-12-11T00:30:00.000Z');
});

test('a day shift and no shift keep the Indian date, also before 5:30', () => {
  for (const shift of [day, null]) {
    assert.equal(workDate(at('2026-12-11', '05:00'), shift), '2026-12-11');
    assert.equal(workDate(at('2026-12-11', '23:30'), shift), '2026-12-11');
  }
});

test('the second and third of three shifts', () => {
  const evening = { start_time: '16:00', end_time: '00:00' };
  const early = { start_time: '00:00', end_time: '08:00' };
  assert.equal(workDate(at('2026-12-11', '00:10'), evening), '2026-12-10');
  assert.equal(workDate(at('2026-12-10', '23:50'), early), '2026-12-11');
  assert.equal(workDate(at('2026-12-11', '08:10'), early), '2026-12-11');
});

test('the clock-out in the morning finds the clock-in of last night', () => {
  const last = { id: 'a', date: '2026-12-10', check_in_time: at('2026-12-10', '21:55').toISOString(), check_out_time: null };
  const older = { ...last, id: 'b', date: '2026-12-09', check_in_time: at('2026-12-09', '21:55').toISOString() };
  assert.equal(currentRecord([older, last], at('2026-12-11', '06:05'), night)?.id, 'a');
  assert.equal(currentRecord([last], at('2026-12-11', '00:40'), null)?.id, 'a'); // overtime past midnight
  const forgotten = { ...last, check_in_time: at('2026-12-10', '09:00').toISOString() };
  assert.equal(currentRecord([forgotten], at('2026-12-11', '09:00'), day), null);
});

test('arriving after midnight for a night shift is late, before it is early', () => {
  const remark = (date: string, time: string, start: string) =>
    AttendanceService.calculateAttendanceRemark(at(date, time), { start_time: start, grace_minutes: 10 });
  assert.equal(remark('2026-12-11', '00:30', '22:00'), 'Arrived Late');
  assert.equal(remark('2026-12-10', '21:50', '22:00'), 'Arrived Early');
  assert.equal(remark('2026-12-10', '22:05', '22:00'), 'Arrived On Time');
  assert.equal(remark('2026-12-10', '23:50', '00:00'), 'Arrived Early');
  assert.equal(remark('2026-12-10', '09:11', '09:00'), 'Arrived Late');
  assert.equal(remark('2026-12-10', '22:00', '09:00'), 'Arrived Late');
});

test('clock-out times and what is left of a shift go over midnight', () => {
  const clockIn = at('2026-12-10', '22:00');
  assert.equal(clockOutInstant('2026-12-10', clockIn, '06:00').toISOString(), '2026-12-11T00:30:00.000Z');
  assert.equal(clockOutInstant('2026-12-10', at('2026-12-10', '09:30'), '18:30').toISOString(), '2026-12-10T13:00:00.000Z');
  assert.equal(minutesLeftInShift(night, '23:00'), 420);
  assert.equal(minutesLeftInShift(night, '04:00'), 120);
  assert.equal(minutesLeftInShift(day, '19:00'), -60);
});
