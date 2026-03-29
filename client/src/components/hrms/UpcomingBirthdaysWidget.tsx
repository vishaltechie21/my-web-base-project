import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService } from '../../services/hrmsDashboardService'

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
  const [birthdays, setBirthdays] = useState<UpcomingBirthday[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
        <div className="text-center py-12 bg-neutral-50/50 rounded-2xl border border-dashed border-neutral-200">
          <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-sm">
            <i className="fas fa-gift text-neutral-300 text-2xl" />
          </div>
          <p className="text-neutral-500 font-medium">No birthdays in the next {days} days</p>
          <p className="text-neutral-400 text-xs mt-1">We'll notify you when milestones approach!</p>
        </div>
      ) : (
        <div className="space-y-4 max-h-[460px] overflow-y-auto pr-2 custom-scrollbar">
          {birthdays.map((birthday) => {
            const isToday = birthday.days_until === 0
            const isThisWeek = birthday.days_until <= 7

            return (
              <div
                key={birthday.id}
                className={`group relative overflow-hidden rounded-2xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer ${
                  isToday 
                    ? 'border-success/30 bg-gradient-to-br from-success/5 via-white to-white shadow-success/10' 
                    : 'border-neutral-200/80 bg-white hover:border-primary/30'
                }`}
                onClick={() => navigate(`/hrms/employees/${birthday.id}`)}
              >
                <div className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-110 duration-300 ${
                      isToday ? 'bg-success text-white shadow-lg shadow-success/20' : 'bg-primary/10 text-primary'
                    }`}>
                      <i className={`fas ${isToday ? 'fa-cake-candles' : 'fa-birthday-cake'} text-lg`} />
                    </div>
                    <div className="min-w-0">
                      <p className={`font-bold truncate ${isToday ? 'text-success' : 'text-neutral-900 text-lg'}`}>
                        {birthday.name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-xs font-medium text-neutral-500 truncate">
                          {birthday.designation || 'Team Member'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="mb-1">
                      {isToday ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-success text-white text-[10px] font-black uppercase tracking-wider animate-bounce-subtle shadow-sm">
                          Today!
                        </span>
                      ) : isThisWeek ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-warning/10 text-warning text-[10px] font-bold uppercase tracking-wider">
                          {birthday.days_until === 1 ? 'Tomorrow' : `In ${birthday.days_until} days`}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-info/10 text-info text-[10px] font-bold uppercase tracking-wider">
                          {birthday.days_until} days
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-bold text-neutral-400">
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

