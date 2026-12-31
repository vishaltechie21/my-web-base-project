import { describe, expect, it } from 'vitest'
import type { Holiday } from '@hrms/types'
import { isOutsideEmployment, makeHolidayLookup, toDateKey } from './attendanceCalendar'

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
