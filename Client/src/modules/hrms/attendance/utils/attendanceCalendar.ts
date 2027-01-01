import type { Holiday } from '@hrms/types'
import { HolidayService } from '@hrms/leaves/api/holidayService'

/** The name of the holiday on a date (YYYY-MM-DD), or undefined on an ordinary day. */
export type HolidayLookup = (date: string) => string | undefined

/** The dates that decide whether somebody was employed on a day. */
export interface EmploymentDates {
  date_of_joining?: string | null
  date_of_exit?: string | null
}

export const toDateKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

type HolidayDay = Pick<Holiday, 'name' | 'date'> & { is_recurring?: boolean | null }

/** The company's holidays plus the fixed national ones. A yearly holiday counts in every year. */
export function makeHolidayLookup(companyHolidays: HolidayDay[]): HolidayLookup {
  const exact = new Map<string, string>()
  const yearly = new Map<string, string>()
  for (const holiday of [...HolidayService.buildFixedHolidaysForYear(2000, ''), ...companyHolidays]) {
    const date = holiday.date.slice(0, 10)
    if (holiday.is_recurring) yearly.set(date.slice(5), holiday.name)
    else exact.set(date, holiday.name)
  }
  return (date) => exact.get(date) ?? yearly.get(date.slice(5))
}

/** Every holiday of one month, each day once. Attendance and payroll must count the same days. */
export function holidaysOfMonth(companyHolidays: HolidayDay[], month: number, year: number): { date: string; name: string }[] {
  const holidayOn = makeHolidayLookup(companyHolidays)
  return Array.from({ length: new Date(year, month, 0).getDate() }, (_, i) => toDateKey(new Date(year, month - 1, i + 1)))
    .map((date) => ({ date, name: holidayOn(date) ?? '' }))
    .filter((holiday) => holiday.name)
}

/** The week of somebody without a plan: Monday to Saturday. */
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5, 6]

/** The weekdays (0 = Sunday) a plan works on. Attendance and payroll must use the same week. */
export const workingDaysOf = (plan: { working_days?: number[] | null } | null | undefined): number[] =>
  plan?.working_days?.length ? plan.working_days : DEFAULT_WORKING_DAYS

/** True when the date (YYYY-MM-DD) is a weekly off in this plan. */
export const isWeeklyOff = (plan: { working_days?: number[] | null } | null | undefined, date: string): boolean =>
  !workingDaysOf(plan).includes(new Date(`${date.slice(0, 10)}T00:00:00`).getDay())

/** True before the joining date and after the last working day: such a day is never an absence. */
export function isOutsideEmployment(employee: EmploymentDates | null | undefined, date: string): boolean {
  const joined = employee?.date_of_joining?.slice(0, 10)
  const left = employee?.date_of_exit?.slice(0, 10)
  return Boolean((joined && date < joined) || (left && date > left))
}

export type CalendarPerson = (EmploymentDates & { working_day_plan_id?: string | null }) | null | undefined

export interface WorkCalendar {
  holidayOn: HolidayLookup
  isWeeklyOffFor: (person: CalendarPerson, date: string) => boolean
  /** True when nobody can be absent: a weekly off, a holiday, or not employed on that day. */
  isDayOff: (person: CalendarPerson, date: string) => boolean
}

/** Which days a person has to work: their own weekly off, the holidays and their joining and exit dates. */
export function makeWorkCalendar(plans: { id: string; working_days?: number[] | null }[], holidayOn: HolidayLookup): WorkCalendar {
  const planById = new Map(plans.map((plan) => [plan.id, plan]))
  const isWeeklyOffFor: WorkCalendar['isWeeklyOffFor'] = (person, date) => isWeeklyOff(planById.get(person?.working_day_plan_id ?? ''), date)
  return {
    holidayOn,
    isWeeklyOffFor,
    isDayOff: (person, date) => Boolean(holidayOn(date)) || isOutsideEmployment(person, date) || isWeeklyOffFor(person, date),
  }
}
