import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { WorkingDayPlanService } from '@hrms/attendance/api/workingDayPlanService'
import { useHolidayLookup } from '@hrms/attendance/hooks/useHolidayLookup'
import { makeWorkCalendar } from '@hrms/attendance/utils/attendanceCalendar'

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
  const calendar = useMemo(() => makeWorkCalendar(plans ?? [], holidayOn), [plans, holidayOn])
  return { ...calendar, calendarLoaded: holidaysLoaded && isSuccess }
}
