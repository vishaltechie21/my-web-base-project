import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { WorkingDayPlanService } from '@hrms/attendance/api/workingDayPlanService'
import { useHolidayLookup } from '@hrms/attendance/hooks/useHolidayLookup'
import { isOutsideEmployment, isWeeklyOff, type EmploymentDates } from '@hrms/attendance/utils/attendanceCalendar'

type CalendarPerson = (EmploymentDates & { working_day_plan_id?: string | null }) | null | undefined

/**
 * Which days a person has to work: their own weekly off, the holidays and their joining
 * and exit dates. The plans are one request for the company, shared by every screen.
 */
export function useWorkCalendar() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const { holidayOn, holidaysLoaded } = useHolidayLookup()
  const { data: plans, isSuccess } = useQuery({
    // Starts like the key of the Working Schedules page, so saving a plan there refreshes this too.
    queryKey: ['hrms', 'working-day-plans', organizationId, 'days'],
    queryFn: () => new WorkingDayPlanService(profile!).getPlans(organizationId!),
    enabled: Boolean(profile && organizationId),
  })
  const planById = useMemo(() => new Map(plans?.map((plan) => [plan.id, plan])), [plans])

  const isWeeklyOffFor = useCallback(
    (person: CalendarPerson, date: string) => isWeeklyOff(planById.get(person?.working_day_plan_id ?? ''), date),
    [planById]
  )
  /** True when nobody can be absent: a weekly off, a holiday, or not employed on that day. */
  const isDayOff = useCallback(
    (person: CalendarPerson, date: string) =>
      Boolean(holidayOn(date)) || isOutsideEmployment(person, date) || isWeeklyOffFor(person, date),
    [holidayOn, isWeeklyOffFor]
  )
  return { holidayOn, isWeeklyOffFor, isDayOff, calendarLoaded: holidaysLoaded && isSuccess }
}
