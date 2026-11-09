import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService } from '@hrms/dashboard/api/hrmsDashboardService'
import { useProfile } from '@shared/hooks/useProfile'
import Loader from '@shared/components/Loader'
import '../../../../components/layout/GlobalBirthdayBanner.css'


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
      <div className="p-6 rounded-xl shadow-xl premium-birthday-widget border border-neutral-200">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-birthday-cake w-5 h-5 mr-2 text-neutral-600" />
            Upcoming Birthdays
          </h2>
        </div>
        <Loader embedded label="Checking birthdays..." />
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-6 rounded-xl shadow-xl premium-birthday-widget border border-neutral-200">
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
    <div className={`p-6 rounded-xl shadow-xl premium-birthday-widget ${birthdaysThisWeek > 0 ? 'premium-birthday-widget-festive' : ''}`}>
      <div className="widget-decoration-corner" />
      {/* Background Decorations */}
      <div className="widget-confetti-particle" style={{ top: '10%', left: '5%' }}>✨</div>
      <div className="widget-confetti-particle" style={{ bottom: '15%', right: '10%', animationDelay: '2s' }}>🎊</div>
      <div className="widget-confetti-particle" style={{ top: '40%', right: '5%', animationDelay: '4s' }}>🎈</div>
      <div className="widget-confetti-particle" style={{ bottom: '30%', left: '10%', animationDelay: '1s' }}>✨</div>

      <div className="mb-6 flex items-center justify-between relative z-10">
        <h2 className="text-lg font-bold text-neutral-900 flex items-center">
          <div className="birthday-header-icon-container">
            <i className="fas fa-birthday-cake text-sm" />
          </div>
          Upcoming Birthdays
        </h2>
        {birthdaysThisWeek > 0 && (
          <span className="px-3 py-1 birthday-count-badge rounded-full text-xs font-bold uppercase tracking-wider">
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
                className={`p-4 rounded-lg border birthday-card-premium ${
                  canNavigateToProfile ? 'cursor-pointer' : ''
                } ${
                  isToday 
                    ? 'gold-vibrant-border birthday-card-premium-festive scale-[1.03] z-20' 
                    : isThisWeek 
                      ? 'blue-vibrant-border birthday-card-premium-week' 
                      : 'bg-white hover:shadow-md'
                }`}
                onClick={() => {
                  if (canNavigateToProfile) {
                    navigate(`/hrms/employees/${birthday.id}`)
                  }
                }}
              >
                {(isToday || isThisWeek) && (
                  <>
                    <div className="festive-shimmer-overlay" />
                    <div className="background-stars-twinkle" />
                    <div className="festive-corner-ribbon" />
                    <div className="party-popper-pop">🥳</div>
                  </>
                )}
                
                {isToday && (
                  <>
                    <div className="floating-ornament text-xl" style={{ top: '10%', left: '15%' }}>🎈</div>
                    <div className="floating-ornament text-xl" style={{ bottom: '15%', right: '20%', animationDelay: '1s' }}>🎁</div>
                    <div className="birthday-sparkle" style={{ top: '25%', right: '10%', fontSize: '1.5rem' }}>✨</div>
                  </>
                )}
                
                {isThisWeek && !isToday && (
                  <>
                    <div className="floating-ornament text-lg" style={{ top: '15%', right: '25%' }}>🎂</div>
                    <div className="birthday-sparkle text-sm" style={{ bottom: '20%', left: '15%' }}>✨</div>
                  </>
                )}

                <div className="flex items-center justify-between relative z-10">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className="rotating-ring-container">
                      {isToday && <div className="rotating-ring" />}
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center relative z-10 birthday-icon-container ${isToday ? '' : 'bg-primary/10'}`}>
                        <i className={`fas fa-birthday-cake text-sm ${isToday ? '' : 'text-primary'}`} />
                      </div>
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
