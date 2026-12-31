import { toDateKey } from '@hrms/attendance/utils/attendanceCalendar'

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return (hours ?? 0) * 60 + (minutes ?? 0)
}

const DAY = 24 * 60

/** "09:30" as "9:30 AM". */
export const formatShiftTime = (time: string) => {
  const total = toMinutes(time)
  const hours = Math.floor(total / 60)
  const minutes = String(total % 60).padStart(2, '0')
  return `${hours % 12 || 12}:${minutes} ${hours >= 12 ? 'PM' : 'AM'}`
}

export const shiftDuration = (start: string, end: string) => {
  const total = (toMinutes(end) - toMinutes(start) + DAY) % DAY
  const minutes = total % 60
  return minutes > 0 ? `${Math.floor(total / 60)}h ${minutes}m` : `${Math.floor(total / 60)}h`
}

/** The last minute that still counts as on time. */
export const onTimeUntil = (start: string, graceMinutes: number) => {
  const total = (toMinutes(start) + graceMinutes) % DAY
  return formatShiftTime(`${Math.floor(total / 60)}:${total % 60}`)
}

interface ShiftHours {
  start_time: string
  end_time: string
}

/** A shift that ends the next morning, such as 22:00 to 06:00. */
export const isOvernight = (shift: ShiftHours) => toMinutes(shift.end_time) <= toMinutes(shift.start_time)

/** True when the shift of today is over. Tonight's shift ends tomorrow, so it is never over today. */
export const hasShiftEndedToday = (shift: ShiftHours, now: Date) =>
  !isOvernight(shift) && now.getHours() * 60 + now.getMinutes() >= toMinutes(shift.end_time)

/**
 * The day a check-in now counts for: a night shift belongs to the day it starts. Between two
 * shifts the day changes in the middle of the free time. The server has the same rules in shiftDay.ts.
 */
export const workDate = (now: Date, shift?: ShiftHours | null) => {
  const day = (offset: number) => toDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))
  if (!shift) return day(0)
  const minutes = now.getHours() * 60 + now.getMinutes()
  const start = toMinutes(shift.start_time)
  const end = toMinutes(shift.end_time)
  if (isOvernight(shift)) return day(minutes < (start + end) / 2 ? -1 : 0)
  return day(start < 120 && minutes >= (start + end + DAY) / 2 ? 1 : 0)
}

/** A clock-in stays open this long. After that somebody forgot to clock out. */
const OPEN_MS = 16 * 60 * 60 * 1000

/** The record a check-in or check-out now belongs to: the one still open, else the one of the working day. */
export const currentRecord = <T extends { date: string; check_in_time?: string | null; check_out_time?: string | null }>(
  records: T[],
  now: Date,
  shift?: ShiftHours | null
): T | null =>
  records.find((r) => r.check_in_time && !r.check_out_time && now.getTime() - Date.parse(r.check_in_time) < OPEN_MS) ??
  records.find((r) => r.date.slice(0, 10) === workDate(now, shift)) ??
  null
