import { describe, expect, it } from 'vitest'
import type { Holiday } from '@hrms/types'
import { computeEmployeeMonthlyAttendance } from '@hrms/payroll/engine/attendanceAggregator'
import { holidaysOfMonth, isOutsideEmployment, isWeeklyOff, makeHolidayLookup, toDateKey } from './attendanceCalendar'

const holiday = (name: string, date: string, is_recurring = false) => ({ name, date, is_recurring }) as Holiday

describe('makeHolidayLookup', () => {
  const lookup = makeHolidayLookup([
    holiday('Holi', '2026-03-04'),
    holiday('Founders Day', '2024-12-10', true),
    holiday('Republic Day (half team)', '2026-01-26'),
  ])

  it('finds a holiday on its own date only', () => {
    expect(lookup('2026-03-04')).toBe('Holi')
    expect(lookup('2027-03-04')).toBeUndefined()
    expect(lookup('2026-03-05')).toBeUndefined()
  })
  it('repeats a yearly holiday, also one entered in an earlier year', () => {
    expect(lookup('2026-12-10')).toBe('Founders Day')
  })
  it('knows the national holidays, and prefers the company name for the day', () => {
    expect(makeHolidayLookup([])('2026-08-15')).toBe('Independence Day')
    expect(lookup('2026-01-26')).toBe('Republic Day (half team)')
  })
})

describe('holidaysOfMonth', () => {
  it('lists a national holiday once, also when the company added it too', () => {
    expect(holidaysOfMonth([], 1, 2026)).toEqual([{ date: '2026-01-26', name: 'Republic Day' }])
    expect(holidaysOfMonth([holiday('Republic Day', '2025-01-26', true)], 1, 2026)).toHaveLength(1)
    expect(holidaysOfMonth([], 3, 2026)).toEqual([])
  })

  it('makes payroll pay the national holidays without attendance', () => {
    // Present on every working day of the month except the national holiday.
    const month = (holidays: { date: string; name: string }[], year: number, m: number, off: string) =>
      computeEmployeeMonthlyAttendance({
        month: m,
        year,
        employee: { id: 'e1' },
        attendanceRecords: Array.from({ length: new Date(year, m, 0).getDate() }, (_, i) => toDateKey(new Date(year, m - 1, i + 1)))
          .filter((date) => date !== off)
          .map((date) => ({ user_id: 'e1', date, status: 'present' })),
        approvedLeaves: [],
        leaveTypesMap: new Map(),
        holidays,
        workingDayPlan: null,
        settings: { include_weekly_off_as_paid: true, lop_from_attendance: true },
        todayDateStr: '2027-06-01',
      })
    for (const [m, off] of [[1, '2026-01-26'], [8, '2026-08-15'], [10, '2026-10-02']] as const) {
      expect(month([], 2026, m, off).lopDays).toBe(1)
      expect(month(holidaysOfMonth([], m, 2026), 2026, m, off).lopDays).toBe(0)
    }
  })
})

describe('isWeeklyOff', () => {
  it("follows the person's plan, and Sunday without one", () => {
    const fridayOff = { working_days: [0, 1, 2, 3, 4, 6] }
    expect(isWeeklyOff(fridayOff, '2026-12-04')).toBe(true) // Friday
    expect(isWeeklyOff(fridayOff, '2026-12-06')).toBe(false) // Sunday
    for (const plan of [undefined, null, { working_days: [] }]) {
      expect(isWeeklyOff(plan, '2026-12-06')).toBe(true)
      expect(isWeeklyOff(plan, '2026-12-05')).toBe(false)
    }
  })
})

describe('isOutsideEmployment', () => {
  const person = { date_of_joining: '2026-12-15T00:00:00Z', date_of_exit: '2026-12-20' }

  it('is true before joining and after the last day, not on those days', () => {
    expect(isOutsideEmployment(person, '2026-12-14')).toBe(true)
    expect(isOutsideEmployment(person, '2026-12-15')).toBe(false)
    expect(isOutsideEmployment(person, '2026-12-20')).toBe(false)
    expect(isOutsideEmployment(person, '2026-12-21')).toBe(true)
  })
  it('is false when the dates are not known', () => {
    expect(isOutsideEmployment({ date_of_joining: null }, '2026-12-14')).toBe(false)
    expect(isOutsideEmployment(null, '2026-12-14')).toBe(false)
  })
})

it('writes a local date without moving it to another day', () => {
  expect(toDateKey(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
})
