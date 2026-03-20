import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type OrganizationDashboardStats } from '../../../services/hrmsDashboardService'
import { StatCard } from './components/StatCard'
import Loader from '../../../components/Loader'
import { useProfile } from '../../../hooks/useProfile'
import { useHRMSOrganization } from '../../../hooks/useHRMSOrganization'
import UpcomingBirthdaysWidget from '../../../components/hrms/UpcomingBirthdaysWidget'
import EmployeePerformanceWidget from '../../../components/hrms/EmployeePerformanceWidget'
import AttendanceSummaryWidget from '../../../components/hrms/AttendanceSummaryWidget'
import NoticeBoard from '../../../components/hrms/NoticeBoard'

export default function OrganizationDashboard() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const [stats, setStats] = useState<OrganizationDashboardStats | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadedOrgIdRef = useRef<string | null | undefined>(undefined)

  // Memoize navigation handlers to prevent unnecessary re-renders
  const handleNavigateEmployees = useCallback(() => {
    navigate('/hrms/employees')
  }, [navigate])

  const handleNavigateDocuments = useCallback(() => {
    navigate('/hrms/ManageDocuments')
  }, [navigate])

  useEffect(() => {
    // Wait for hooks to finish loading
    if (profileLoading || organizationLoading) {
      return
    }

    // For administrators, organizationId might be undefined initially
    // Wait until it's resolved (even if null)
    if (profile?.role === 'administrator' && organizationId === undefined) {
      return
    }

    // If we've already loaded for this organizationId, skip
    if (loadedOrgIdRef.current === organizationId && stats !== null) {
      return
    }

    let isMounted = true

    const loadStats = async () => {
      // Mark as loading only if this is the initial load
      if (loadedOrgIdRef.current === undefined) {
        setLoading(true)
      }
      setError(null)

      try {
        const data = await HrmsDashboardService.getOrganizationDashboard(organizationId || undefined)
        if (isMounted) {
          setStats(data)
          loadedOrgIdRef.current = organizationId
        }
      } catch (err) {
        console.error('Error loading dashboard:', err)
        const message = err instanceof Error ? err.message : 'Failed to load dashboard'
        if (isMounted) {
          setError(message)
          loadedOrgIdRef.current = organizationId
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
  }, [organizationId, profileLoading, organizationLoading, profile?.role, stats])

  // Show loader during hooks loading OR during initial data fetch
  // Don't show if we've already loaded (even if stats is null due to error)
  const isHooksLoading = profileLoading || organizationLoading
  const shouldShowLoader = isHooksLoading || (loading && loadedOrgIdRef.current === undefined)

  if (shouldShowLoader) {
    return <Loader />
  }

  if (!stats) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-7xl p-4 sm:p-6">
        <div className="bg-error/10 border border-error rounded-lg p-6 text-center">
          <p className="text-error font-semibold">{error || 'Unable to load dashboard data'}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl p-4 sm:p-6">
      <div className="mb-8 flex min-w-0 items-center">
        <div className="mr-4 flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg">
          <i className="fas fa-building text-white text-xl"></i>
        </div>
        <div className="min-w-0">
          <h1 className="mb-2 text-4xl font-bold text-neutral-800 break-words">Organization HRMS Dashboard</h1>
          <p className="text-lg text-neutral-600 break-words">Complete visibility across the organization</p>
        </div>
      </div>

      {profile && <NoticeBoard profile={profile} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        <StatCard
          title="Total Employees"
          value={stats.totalEmployees}
          icon="fas fa-users"
          variant="primary"
          onClick={handleNavigateEmployees}
        />
        <StatCard
          title="Present Today"
          value={stats.presentToday}
          icon="fas fa-check-circle"
          variant="success"
          onClick={() => navigate('/hrms/attendance')}
        />
        <StatCard
          title="On Leave"
          value={stats.onLeave}
          icon="fas fa-calendar-minus"
          variant="warning"
          onClick={() => navigate('/hrms/leaves')}
        />
        <StatCard
          title="Pending Leave Requests"
          value={stats.pendingLeaveRequests}
          icon="fas fa-clock"
          variant="info"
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
          title="Active Onboardings"
          value={stats.activeOnboardings}
          icon="fas fa-user-plus"
          variant="success"
          onClick={() => navigate('/hrms/onboarding')}
        />
        <StatCard
          title="Active Offboardings"
          value={stats.activeOffboardings}
          icon="fas fa-user-minus"
          variant="error"
          onClick={() => navigate('/hrms/offboarding')}
        />
        <StatCard
          title="Birthdays This Month"
          value={stats.birthdaysThisMonth}
          icon="fas fa-birthday-cake"
          variant="info"
          onClick={() => navigate('/hrms/employees?highlight=birthdays')}
        />
        <StatCard
          title="Contracts Expiring"
          value={stats.contractsExpiring}
          icon="fas fa-file-contract"
          variant="warning"
          onClick={handleNavigateDocuments}
        />
      </div>

      {/* Widgets Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 mb-8">
        <UpcomingBirthdaysWidget days={30} organizationId={organizationId} />
        <EmployeePerformanceWidget organizationId={organizationId} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 mb-8">
        <AttendanceSummaryWidget organizationId={organizationId} />
      </div>
    </div>
  )
}


