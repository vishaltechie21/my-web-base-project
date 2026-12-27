import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type UpcomingBirthday } from '@hrms/dashboard/api/hrmsDashboardService'
import { useProfile } from '@shared/hooks/useProfile'
import Loader from '@shared/components/Loader'
import { StatusBadge } from '@shared/components/ui/StatusBadge'

export type { UpcomingBirthday }

interface UpcomingBirthdaysWidgetProps {
  days?: number // Number of days to look ahead (default: 30)
  organizationId?: string | null
  userIds?: string[] // Optional: filter by specific user IDs (for HR/Manager roles)
}

export default function UpcomingBirthdaysWidget({
  days = 30,
  organizationId,
  userIds
}: UpcomingBirthdaysWidgetProps) {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const [birthdays, setBirthdays] = useState<UpcomingBirthday[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Only allow administrator, hr, and organization to navigate to profile
  const canNavigateToProfile = profile?.role === 'administrator' || 
                             profile?.role === 'hr' || 
                             profile?.role === 'organization'

  useEffect(() => {
    let isMounted = true

    const loadBirthdays = async () => {
      try {
        setLoading(true)
        setError(null)
        const data = await HrmsDashboardService.getUpcomingBirthdays(days, organizationId, userIds)
        if (isMounted) {
          setBirthdays(data)
        }
      } catch (err) {
        console.error('Error loading upcoming birthdays:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load birthdays')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadBirthdays()

    return () => {
      isMounted = false
    }
  }, [days, organizationId, userIds])

  const thisWeek = birthdays.filter((birthday) => birthday.days_until <= 7).length

  return (
    <section className="flex h-full flex-col rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs sm:p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-900">
          <i className="fas fa-birthday-cake mr-2 text-xs text-primary" aria-hidden />
          Upcoming Birthdays
        </h2>
        {thisWeek > 0 && <StatusBadge tone="success" label={`${thisWeek} this week`} showIcon={false} />}
      </div>

      {loading ? (
        <Loader embedded label="Checking birthdays..." />
      ) : error ? (
        <p className="py-6 text-center text-sm text-error">{error}</p>
      ) : birthdays.length === 0 ? (
        <p className="py-6 text-center text-sm text-neutral-600">No birthdays in the next {days} days</p>
      ) : (
        <ul className="max-h-80 divide-y divide-neutral-100 overflow-y-auto">
          {birthdays.map((birthday) => {
            const role = [birthday.department, birthday.designation].filter(Boolean).join(' • ')
            const when =
              birthday.days_until === 0
                ? 'Today'
                : birthday.days_until === 1
                  ? 'Tomorrow'
                  : `In ${birthday.days_until} days`
            const row = (
              <>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-neutral-900">{birthday.name}</span>
                  {role && <span className="block truncate text-xs text-neutral-500">{role}</span>}
                </span>
                <span className="shrink-0 text-right">
                  <span
                    className={`block text-xs font-semibold ${birthday.days_until <= 7 ? 'text-primary' : 'text-neutral-600'}`}
                  >
                    {when}
                  </span>
                  <span className="block text-xs text-neutral-500">
                    {new Date(birthday.birthday_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                  </span>
                </span>
              </>
            )
            return (
              <li key={birthday.id}>
                {canNavigateToProfile ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/hrms/employees/${birthday.id}`)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-1 py-2 text-left hover:bg-neutral-50"
                  >
                    {row}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 px-1 py-2">{row}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
