import { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type HrDashboardStats } from '../../../services/hrmsDashboardService'
import { StatCard } from './components/StatCard'
import Loader from '../../../components/Loader'
import { useProfile } from '../../../hooks/useProfile'
import UpcomingBirthdaysWidget from '../../../components/hrms/UpcomingBirthdaysWidget'
import EmployeePerformanceWidget from '../../../components/hrms/EmployeePerformanceWidget'
import AttendanceSummaryWidget from '../../../components/hrms/AttendanceSummaryWidget'
import NoticeBoard from '../../../components/hrms/NoticeBoard'
import { supabase } from '../../../lib/supabase'

export default function HrDashboard() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [stats, setStats] = useState<HrDashboardStats | null>(null)
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadedProfileIdRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    // Wait for profile to finish loading
    if (profileLoading) {
      return
    }

    // If no profile or not HR, don't load
    if (!profile || profile.role !== 'hr') {
      return
    }

    // If we've already loaded for this profile ID, skip
    if (loadedProfileIdRef.current === profile.id && stats !== null) {
      return
    }

    let isMounted = true

    const loadData = async () => {
      // Mark as loading only if this is the initial load
      if (loadedProfileIdRef.current === undefined) {
        setLoading(true)
      }

      try {
        // Load assigned employee IDs for HR (server-validated)
        if (profile?.id && profile.role === 'hr') {
          // Fetch employees assigned to this HR manager
          const { data: employees, error: empError } = await supabase
            .from('users')
            .select('id, status')
            .eq('hr_manager_id', profile.id)
            .in('role', ['manager', 'agent', 'hr', 'other'])

          if (!empError && employees) {
            // Include those with 'active' status or NULL status (treated as active)
            const activeIds = employees
              .filter(emp => !emp.status || emp.status === 'active')
              .map(emp => emp.id);
            setAssignedEmployeeIds(activeIds);
          }
        }

        const data = await HrmsDashboardService.getHrDashboard()
        if (isMounted) {
          setStats(data)
          loadedProfileIdRef.current = profile.id
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load HR dashboard'
        if (isMounted) {
          setError(message)
          loadedProfileIdRef.current = profile.id
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadData()

    return () => {
      isMounted = false
    }
  }, [profile?.id, profileLoading, profile, stats])

  // Show loader only during initial load
  if ((loading || profileLoading) && !stats) {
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
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-tie text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">HR Dashboard</h1>
            <p className="text-neutral-600 text-lg">Monitor all your employees at a glance</p>
          </div>
        </div>
        <p className="text-neutral-600 text-lg">Monitor only the employees assigned to you</p>
      </div>

      {profile && <NoticeBoard profile={profile} />}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard
          title="Total Employee"
          value={stats.totalAssignedEmployees}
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
          onClick={() => navigate('/hrms/leaves?mode=control&tab=todayLeaves')}
        />
        <StatCard
          title="Pending Leave Requests"
          value={stats.pendingLeaveRequests}
          icon="fas fa-clock"
          variant="warning"
          onClick={() => navigate('/hrms/leaves?status=pending')}
        />
        <StatCard
          title="Upcoming Appraisals"
          value={stats.upcomingAppraisals}
          icon="fas fa-star"
          variant="primary"
          onClick={() => navigate('/hrms/performance')}
        />
        <StatCard
          title="Active Onboarding"
          value={stats.activeOnboarding}
          icon="fas fa-user-plus"
          variant="success"
          onClick={() => navigate('/hrms/onboarding')}
        />
        <StatCard
          title="Active Offboarding"
          value={stats.activeOffboarding}
          icon="fas fa-user-minus"
          variant="error"
          onClick={() => navigate('/hrms/offboarding')}
        />
        <StatCard
          title="Birthdays This Month"
          value={stats.birthdaysThisMonth}
          icon="fas fa-birthday-cake"
          variant="warning"
          onClick={() => navigate('/hrms/employees?highlight=birthdays')}
        />
      </div>

      {/* Widgets Section */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 mb-8">
        <div className="flex flex-col h-full">
          <UpcomingBirthdaysWidget
            days={30}
            organizationId={profile?.organization_id || profile?.id}
          />
        </div>
        <div className="flex flex-col h-full">
          <EmployeePerformanceWidget userIds={assignedEmployeeIds} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 mb-8">
        <AttendanceSummaryWidget userIds={assignedEmployeeIds} />
      </div>
    </div>
  )
}

