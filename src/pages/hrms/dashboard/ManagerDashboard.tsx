import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type ManagerDashboardStats } from '../../../services/hrmsDashboardService'
import { StatCard } from './components/StatCard'
import { useProfile } from '../../../hooks/useProfile'
import { supabase } from '../../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../../../types/user'
import Loader from '../../../components/Loader'
import UpcomingBirthdaysWidget from '../../../components/hrms/UpcomingBirthdaysWidget'
import EmployeePerformanceWidget from '../../../components/hrms/EmployeePerformanceWidget'
import AttendanceSummaryWidget from '../../../components/hrms/AttendanceSummaryWidget'
import NoticeBoard from '../../../components/hrms/NoticeBoard'

export default function ManagerDashboard() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const [stats, setStats] = useState<ManagerDashboardStats | null>(null)
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        setLoading(true)
        const [dashboardData, teamData] = await Promise.all([
          HrmsDashboardService.getManagerDashboard(),
          loadTeamMembers()
        ])

        if (isMounted) {
          setStats(dashboardData)
          setTeamMembers(teamData)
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

    const loadTeamMembers = async (): Promise<CrmUserProfile[]> => {
      if (!profile?.id) return []

      // Get team members using reporting_manager_id (agents who report to this manager)
      // Only show active employees to match dashboard counts
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('reporting_manager_id', profile.id)
        .eq('role', 'agent')
        .eq('status', 'active')
        .order('name', { ascending: true })

      if (error) {
        console.error('Error loading team members:', error)
        return []
      }

      return (data as CrmUserProfile[]) || []
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [profile])

  if (loading) {
    return <Loader />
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

      {profile && <NoticeBoard profile={profile} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        <StatCard
          title="Team Members"
          value={stats.totalTeamMembers}
          icon="fas fa-users"
          variant="primary"
          onClick={() => navigate('/hrms/employees')}
        />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          icon="fas fa-check-circle"
          variant="success"
          onClick={() => navigate('/hrms/attendance?status=present')}
        />
        <StatCard
          title="On Leave"
          value={stats.onLeave}
          icon="fas fa-calendar-minus"
          variant="warning"
          onClick={() => navigate('/hrms/leaves?tab=todayLeaves')}
        />
        <StatCard
          title="Pending Team Leaves"
          value={stats.pendingTeamLeaveRequests}
          icon="fas fa-clock"
          variant="info"
          onClick={() => navigate('/hrms/leaves?tab=requests&status=pending')}
        />
        <StatCard
          title="Upcoming Appraisals"
          value={stats.upcomingAppraisals}
          icon="fas fa-star"
          variant="primary"
          onClick={() => navigate('/hrms/performance')}
        />
        <StatCard
          title="Active Tasks"
          value={stats.totalTasks}
          icon="fas fa-tasks"
          variant="info"
          onClick={() => navigate('/hrms/tasks')}
        />
      </div>

      {/* Widgets Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 mb-8">
        <UpcomingBirthdaysWidget
          days={30}
          organizationId={profile?.organization_id || profile?.id}
        />
        <EmployeePerformanceWidget userIds={teamMembers.map((m) => m.id)} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 mb-8">
        <AttendanceSummaryWidget userIds={teamMembers.map((m) => m.id)} />
      </div>

      {/* Team Members Section */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600" />
            My Team Members
          </h2>
          <button
            onClick={() => navigate('/hrms/leaves')}
            className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm"
          >
            <i className="fas fa-calendar-check mr-2" />
            Manage Team Leaves
          </button>
        </div>

        {teamMembers.length === 0 ? (
          <div className="text-center py-8">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-users text-neutral-400 text-2xl" />
            </div>
            <p className="text-neutral-600 text-lg mb-2">No team members found</p>
            <p className="text-neutral-400 text-sm">Agents assigned to you will appear here</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {teamMembers.map((member) => (
              <div
                key={member.id}
                className="bg-white p-4 rounded-lg border hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => navigate(`/hrms/employees/${member.id}`)}
              >
                <div className="flex items-center mb-3">
                  <div className="w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mr-3">
                    <span className="text-primary text-lg font-bold">
                      {member.name
                        ?.split(' ')
                        .map((n) => n[0])
                        .join('')
                        .toUpperCase()
                        .slice(0, 2) || 'U'}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-neutral-900 truncate">{member.name || 'Unknown'}</p>
                    <p className="text-sm text-neutral-500 truncate">{member.email || 'No email'}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="px-2 py-1 rounded text-xs bg-success/10 text-success font-medium capitalize">
                    {member.status || 'active'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      navigate(`/hrms/leaves?teamMemberId=${member.id}`)
                    }}
                    className="text-sm text-primary hover:text-primary/80 font-medium"
                  >
                    <i className="fas fa-calendar-alt mr-1" />
                    View Leaves
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}


