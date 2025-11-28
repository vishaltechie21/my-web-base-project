import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type ManagerDashboardStats } from '../../../services/hrmsDashboardService'
import { StatCard } from './components/StatCard'

export default function ManagerDashboard() {
  const navigate = useNavigate()
  const [stats, setStats] = useState<ManagerDashboardStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadStats = async () => {
      try {
        setLoading(true)
        const data = await HrmsDashboardService.getManagerDashboard()
        if (isMounted) {
          setStats(data)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load manager dashboard'
        if (isMounted) {
          setError(message)
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadStats()

    return () => {
      isMounted = false
    }
  }, [])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading manager dashboard...</p>
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-error/10 border border-error rounded-lg p-6 text-center">
          <p className="text-error font-semibold">{error || 'Unable to load dashboard data'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user-check text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Manager Dashboard</h1>
          <p className="text-neutral-600 text-lg">Track your team’s attendance, leaves, and milestones</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        <StatCard title="Team Members" value={stats.totalTeamMembers} icon="fas fa-users" variant="primary" />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          icon="fas fa-check-circle"
          variant="success"
          onClick={() => navigate('/hrms/attendance')}
        />
        <StatCard title="On Leave" value={stats.onLeave} icon="fas fa-calendar-minus" variant="warning" />
        <StatCard
          title="Pending Team Leaves"
          value={stats.pendingTeamLeaveRequests}
          icon="fas fa-clock"
          variant="info"
          onClick={() => navigate('/hrms/leaves')}
        />
        <StatCard
          title="Upcoming Appraisals"
          value={stats.upcomingAppraisals}
          icon="fas fa-star"
          variant="primary"
          onClick={() => navigate('/hrms/performance')}
        />
        <StatCard
          title="Birthdays This Month"
          value={stats.birthdaysThisMonth}
          icon="fas fa-birthday-cake"
          variant="info"
        />
      </div>
    </div>
  )
}


