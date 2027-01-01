import { describe, expect, it } from 'vitest'
import type { AttendanceRecord, LeaveRequest } from '@hrms/types'
import { makeHolidayLookup, makeWorkCalendar } from '@hrms/attendance/utils/attendanceCalendar'
import type { CrmUserProfile } from '@shared/types/user'
import { attendanceSummary } from './hrmsReports'

const record = (date: string, status: string, remarks: string | null = null) => ({ user_id: 'a', date, status, remarks }) as AttendanceRecord
const person = (extra: object = {}) => ({ id: 'a', name: 'Asha', employee_id: 'E1', department: 'Sales', ...extra }) as CrmUserProfile
const calendar = makeWorkCalendar([], makeHolidayLookup([{ name: 'Founders day', date: '2026-06-05' }]))

describe('attendance summary', () => {
  it('counts a month the way the monthly sheet does', () => {
    // June 2026 begins on a Monday: 7, 14, 21 and 28 are Sundays.
    const content = attendanceSummary(
      {
        employees: [person()],
        records: [record('2026-06-01', 'present'), record('2026-06-02', 'present', 'Late by 10 minutes'), record('2026-06-03', 'half_day'), record('2026-06-07', 'absent')],
        leaves: [{ user_id: 'a', status: 'approved', start_date: '2026-05-30', end_date: '2026-06-04' } as LeaveRequest],
        calendar,
      },
      '2026-06-01',
      '2026-06-30',
      '2026-06-10',
    )
    expect(content.tables[0].rows[0]).toMatchObject({
      name: 'Asha', number: 'E1', present: 2, late: 1, halfDay: 1, leave: 1,
      // The founders day and the four Sundays.
      weeklyOff: 5,
      // 6, 8 and 9 June. The 10th is not over yet.
      absent: 3,
      totalPaidDays: 8.5,
    })
  })

  it('does not count days before joining', () => {
    const content = attendanceSummary({ employees: [person({ date_of_joining: '2026-06-09' })], records: [], leaves: [], calendar }, '2026-06-01', '2026-06-30', '2026-06-10')
    expect(content.tables[0].rows[0]).toMatchObject({ absent: 1, present: 0 })
  })
})
