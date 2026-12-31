import { describe, expect, it } from 'vitest'
import { currentRecord, hasShiftEndedToday, shiftDuration, workDate } from '@hrms/attendance/utils/shiftTime'

const night = { start_time: '22:00:00', end_time: '06:00:00' }
const day = { start_time: '09:00', end_time: '18:00' }
const at = (date: string, time: string) => new Date(`${date}T${time}:00`)

describe('night shifts', () => {
  it('are never over on the day they start, day shifts are', () => {
    expect(hasShiftEndedToday(night, at('2026-12-10', '07:00'))).toBe(false)
    expect(hasShiftEndedToday(night, at('2026-12-10', '23:00'))).toBe(false)
    expect(hasShiftEndedToday(day, at('2026-12-10', '17:59'))).toBe(false)
    expect(hasShiftEndedToday(day, at('2026-12-10', '18:00'))).toBe(true)
    expect(shiftDuration('22:00', '06:00')).toBe('8h')
  })

  it('belong to the day they start', () => {
    expect(workDate(at('2026-12-11', '00:30'), night)).toBe('2026-12-10')
    expect(workDate(at('2026-12-11', '21:45'), night)).toBe('2026-12-11')
    expect(workDate(at('2026-12-11', '00:30'), day)).toBe('2026-12-11')
    expect(workDate(at('2026-12-10', '23:50'), { start_time: '00:00', end_time: '08:00' })).toBe('2026-12-11')
  })

  it('find the check-in of last night for the check-out', () => {
    const last = { date: '2026-12-10', check_in_time: at('2026-12-10', '21:55').toISOString(), check_out_time: null }
    expect(currentRecord([last], at('2026-12-11', '06:10'), night)).toBe(last)
    expect(currentRecord([last], at('2026-12-11', '21:55'), night)).toBeNull()
  })
})
