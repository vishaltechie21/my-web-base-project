import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService } from '../../services/hrmsDashboardService'
import { useProfile } from '../../hooks/useProfile'

export interface UpcomingBirthday {
  id: string
  name: string
  email: string | null
  department: string | null
  designation: string | null
  date_of_birth: string
  days_until: number
  birthday_date: string // The actual birthday date this year
}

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

  const birthdaysThisWeek = birthdays.filter(b => b.days_until <= 7).length

  if (loading) {
    return (
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-birthday-cake w-5 h-5 mr-2 text-neutral-600" />
            Upcoming Birthdays
          </h2>
        </div>
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-birthday-cake w-5 h-5 mr-2 text-neutral-600" />
            Upcoming Birthdays
          </h2>
        </div>
        <div className="text-center py-8">
          <p className="text-error text-sm">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
          <i className="fas fa-birthday-cake w-5 h-5 mr-2 text-neutral-600" />
          Upcoming Birthdays
        </h2>
        {birthdaysThisWeek > 0 && (
          <span className="px-3 py-1 bg-primary/10 text-primary rounded-full text-sm font-semibold">
            {birthdaysThisWeek} this week
          </span>
        )}
      </div>

      {birthdays.length === 0 ? (
        <div className="text-center py-8">
          <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-birthday-cake text-neutral-400 text-2xl" />
          </div>
          <p className="text-neutral-600 text-sm">No upcoming birthdays in the next {days} days</p>
        </div>
      ) : (
        <div className="space-y-3 max-h-96 overflow-y-auto">
          {birthdays.map((birthday) => {
            const isToday = birthday.days_until === 0
            const isThisWeek = birthday.days_until <= 7

            return (
              <div
                key={birthday.id}
                className={`bg-white p-4 rounded-lg border hover:shadow-md transition-shadow ${canNavigateToProfile ? 'cursor-pointer' : ''}`}
                onClick={() => {
                  if (canNavigateToProfile) {
                    navigate(`/hrms/employees/${birthday.id}`)
                  }
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                      <i className="fas fa-birthday-cake text-primary text-sm" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-neutral-900 truncate">{birthday.name}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {birthday.department && (
                          <span className="text-xs text-neutral-500 truncate">{birthday.department}</span>
                        )}
                        {birthday.designation && (
                          <span className="text-xs text-neutral-400 truncate">• {birthday.designation}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 ml-3">
                    {isToday ? (
                      <span className="px-2 py-1 bg-success/10 text-success rounded text-xs font-semibold">
                        Today!
                      </span>
                    ) : isThisWeek ? (
                      <span className="px-2 py-1 bg-warning/10 text-warning rounded text-xs font-semibold">
                        {birthday.days_until === 1 ? 'Tomorrow' : `In ${birthday.days_until} days`}
                      </span>
                    ) : (
                      <span className="px-2 py-1 bg-info/10 text-info rounded text-xs font-medium">
                        {birthday.days_until} days
                      </span>
                    )}
                    <p className="text-xs text-neutral-500 mt-1">
                      {new Date(birthday.birthday_date).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric'
                      })}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

