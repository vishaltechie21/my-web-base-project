/** What one day was for one person. The monthly sheet and the attendance report must count the same. */
import type { AttendanceRecord, LeaveRequest } from '@hrms/types'
import type { WorkCalendar, CalendarPerson } from './attendanceCalendar'
import { isOutsideEmployment, toDateKey } from './attendanceCalendar'

export type DayBadge = 'P' | 'A' | 'L' | 'HD' | 'LT' | 'WO' | 'H' | '-'

export interface DayStatus {
  badge: DayBadge
  tooltip: string
  workHours?: number | null
}

/** user id, then date (YYYY-MM-DD) */
export type AttendanceByDay = Map<string, Map<string, AttendanceRecord>>
export type LeaveDays = Map<string, Set<string>>

export function attendanceByDay(records: AttendanceRecord[]): AttendanceByDay {
  const people: AttendanceByDay = new Map()
  for (const record of records) {
    if (!record.date || !record.user_id) continue
    const days = people.get(record.user_id) ?? new Map<string, AttendanceRecord>()
    days.set(record.date.slice(0, 10), record)
    people.set(record.user_id, days)
  }
  return people
}

export function approvedLeaveDays(leaves: LeaveRequest[]): LeaveDays {
  const people: LeaveDays = new Map()
  for (const leave of leaves) {
    if (leave.status !== 'approved' || !leave.user_id) continue
    const days = people.get(leave.user_id) ?? new Set<string>()
    if (leave.is_short_leave && leave.sl_date) {
      days.add(leave.sl_date.slice(0, 10))
    } else if (leave.start_date && leave.end_date) {
      const last = leave.end_date.slice(0, 10)
      const day = new Date(`${leave.start_date.slice(0, 10)}T00:00:00`)
      for (; toDateKey(day) <= last; day.setDate(day.getDate() + 1)) days.add(toDateKey(day))
    }
    people.set(leave.user_id, days)
  }
  return people
}

const clock = (value: string) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export function dayStatusOf(
  person: { id: string } & NonNullable<CalendarPerson>,
  date: string,
  { attendance, leaves, calendar, today }: { attendance: AttendanceByDay; leaves: LeaveDays; calendar: WorkCalendar; today: string }
): DayStatus {
  const holiday = calendar.holidayOn(date)
  // An "absent" on a day off or before joining was put there by the auto-marking: it is no absence.
  const saved = attendance.get(person.id)?.get(date)
  const record = saved?.status === 'absent' && calendar.isDayOff(person, date) ? undefined : saved

  switch (record?.status?.toLowerCase()) {
    case 'present': {
      const isLate = record!.remarks?.toLowerCase().includes('late')
      const { check_in_time: start, check_out_time: end, total_work_hours: workHours } = record!
      return isLate
        ? { badge: 'LT', tooltip: `Late Check-in${start ? ` at ${clock(start)}` : ''}`, workHours }
        : { badge: 'P', tooltip: `Present${start ? ` (${clock(start)} - ${end ? clock(end) : 'Ongoing'})` : ''}`, workHours }
    }
    case 'half_day': {
      const workHours = record!.total_work_hours
      return { badge: 'HD', tooltip: `Half Day${workHours ? ` (${workHours} hrs)` : ''}`, workHours }
    }
    case 'on_leave':
      return { badge: 'L', tooltip: `On Leave: ${record!.remarks || 'Approved'}` }
    case 'weekly_off':
      return { badge: 'WO', tooltip: 'Weekly Off' }
    case 'holiday':
      return { badge: 'H', tooltip: holiday || 'Holiday' }
    case 'absent':
      return { badge: 'A', tooltip: `Absent${record!.remarks ? `: ${record!.remarks}` : ''}` }
  }

  if (isOutsideEmployment(person, date)) return { badge: '-', tooltip: 'Not employed on this day' }
  if (holiday) return { badge: 'H', tooltip: `Holiday: ${holiday}` }
  if (leaves.get(person.id)?.has(date)) return { badge: 'L', tooltip: 'Approved Leave' }
  if (calendar.isWeeklyOffFor(person, date)) return { badge: 'WO', tooltip: 'Weekly Off' }
  if (date > today) return { badge: '-', tooltip: 'Upcoming date' }
  // The shift may still start: a night shift begins late in the evening.
  if (date === today) return { badge: '-', tooltip: 'No check-in yet today' }
  return { badge: 'A', tooltip: 'Absent (No Record)' }
}

/** The days of one person, counted. A late day is a present day too. */
export function countDays(badges: DayBadge[]) {
  const days = { present: 0, late: 0, halfDay: 0, leave: 0, weeklyOff: 0, absent: 0, totalPaidDays: 0 }
  for (const badge of badges) {
    if (badge === 'P' || badge === 'LT') days.present++
    if (badge === 'LT') days.late++
    else if (badge === 'HD') days.halfDay++
    else if (badge === 'L') days.leave++
    else if (badge === 'WO' || badge === 'H') days.weeklyOff++
    else if (badge === 'A') days.absent++
  }
  days.totalPaidDays = days.present + days.leave + days.halfDay * 0.5 + days.weeklyOff
  return days
}
