import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { HolidayService } from '@hrms/leaves/api/holidayService'
import { makeHolidayLookup } from '@hrms/attendance/utils/attendanceCalendar'

/**
 * The company's holidays, for any date. One request for the whole list, shared by
 * every attendance screen, so changing the month asks the server nothing.
 */
export function useHolidayLookup() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const { data, isSuccess } = useQuery({
    queryKey: ['hrms', 'holidays', organizationId],
    queryFn: () => new HolidayService(profile!).getHolidays(organizationId!),
    enabled: Boolean(profile && organizationId),
  })
  const holidayOn = useMemo(() => makeHolidayLookup(data ?? []), [data])
  return { holidayOn, holidaysLoaded: isSuccess }
}
