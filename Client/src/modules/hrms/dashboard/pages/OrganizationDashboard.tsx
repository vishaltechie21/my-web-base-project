import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type OrganizationDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { StatCard } from '@shared/components/StatCards'
import { PageHeader } from '@shared/components/ui/PageHeader'
import Loader from '@shared/components/Loader'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import UpcomingBirthdaysWidget from '@hrms/dashboard/components/UpcomingBirthdaysWidget'
import AttendanceSummaryWidget, { type AttendanceSummaryData } from '@hrms/attendance/components/AttendanceSummaryWidget'
import NoticeBoard from '@hrms/notices/components/NoticeBoard'
import EmployeeDistributionWidget from '@hrms/dashboard/components/EmployeeDistributionWidget'
import LeaveOverviewWidget from '@hrms/dashboard/components/LeaveOverviewWidget'
import AttendanceOverviewWidget from '@hrms/dashboard/components/AttendanceOverviewWidget'
import RecentLeaveRequestsWidget from '@hrms/dashboard/components/RecentLeaveRequestsWidget'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { LeaveRequest } from '@hrms/types'

type CardVariant = React.ComponentProps<typeof StatCard>['variant']

const DEFAULT_METRIC_ORDER = [
  'totalEmployees', 'presentToday', 'onLeave', 'pendingLeaveRequests',
  'upcomingAppraisals', 'activeOnboardings', 'activeOffboardings',
  'birthdaysThisMonth'
]

export default function OrganizationDashboard() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const [stats, setStats] = useState<OrganizationDashboardStats | null>(() => HrmsDashboardService.getCachedOrganizationDashboard(organizationId))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const loadedOrgIdRef = useRef<string | null | undefined>(stats ? organizationId : undefined)

  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveLoading, setLeaveLoading] = useState(false)

  const [attendanceData, setAttendanceData] = useState<AttendanceSummaryData | null>(null)
  const [attendanceLoading, setAttendanceLoading] = useState(false)

  // Drag and drop state for metric cards
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_METRIC_ORDER)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load saved card order for the user's role
  useEffect(() => {
    if (!profile?.role) return
    const storageKey = `hrms_org_dashboard_metrics_order_${profile.role}`
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        const isValid =
          Array.isArray(parsed) &&
          parsed.length === DEFAULT_METRIC_ORDER.length &&
          parsed.every((key: string) => DEFAULT_METRIC_ORDER.includes(key))
        if (isValid) {
          setCardOrder(parsed)
          return
        }
      }
    } catch (e) {
      console.error('Error loading hrms organization dashboard metrics order:', e)
    }
    setCardOrder(DEFAULT_METRIC_ORDER)
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) setDragOverIndex(index)
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const [draggedKey] = newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    if (profile?.role) {
      localStorage.setItem(`hrms_org_dashboard_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleNavigateEmployees = useCallback(() => navigate('/hrms/employees'), [navigate])
  const handleNavigateDocuments = useCallback(() => navigate('/hrms/ManageDocuments'), [navigate])

  // Load dashboard stats
  useEffect(() => {
    if (profileLoading || organizationLoading) return
    if (profile?.role === 'administrator' && organizationId === undefined) return
    if (loadedOrgIdRef.current === organizationId && stats !== null && retryKey === 0) return

    let isMounted = true

    const loadStats = async () => {
      if (loadedOrgIdRef.current === undefined || retryKey > 0) setLoading(true)
      setError(null)
      try {
        const data = await HrmsDashboardService.getOrganizationDashboard(organizationId || undefined)
        if (isMounted) {
          setStats(data)
          loadedOrgIdRef.current = organizationId
        }
      } catch (err) {
        console.error('Error loading dashboard:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard')
          loadedOrgIdRef.current = organizationId
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    loadStats()
    return () => { isMounted = false }
  }, [organizationId, profileLoading, organizationLoading, profile?.role, stats, retryKey])

  // Load leave requests
  useEffect(() => {
    if (!organizationId || organizationLoading) return
    let isMounted = true
    const load = async () => {
      try {
        setLeaveLoading(true)
        const params = new URLSearchParams({ organizationId, limit: '50' })
        const res = await fetch(`${API_BASE_URL}/api/leaves/requests?${params}`, { headers: getAuthHeaders() })
        if (!res.ok) throw new Error('Failed')
        const json = await res.json()
        if (isMounted) setLeaveRequests(json.data || [])
      } catch {
        if (isMounted) setLeaveRequests([])
      } finally {
        if (isMounted) setLeaveLoading(false)
      }
    }
    load()
    return () => { isMounted = false }
  }, [organizationId, organizationLoading])

  // Load attendance summary
  useEffect(() => {
    if (!organizationId || organizationLoading) return
    let isMounted = true
    const load = async () => {
      try {
        setAttendanceLoading(true)
        const data = await HrmsDashboardService.getAttendanceSummary(organizationId)
        if (isMounted) setAttendanceData(data)
      } catch {
        if (isMounted) setAttendanceData(null)
      } finally {
        if (isMounted) setAttendanceLoading(false)
      }
    }
    load()
    return () => { isMounted = false }
  }, [organizationId, organizationLoading])

  const handleApproveLeave = useCallback(async (id: string) => {
    try {
      await fetch(`${API_BASE_URL}/api/leaves/approve`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ requestId: id })
      })
      setLeaveRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'approved' } : r))
    } catch (err) {
      console.error('Error approving leave:', err)
    }
  }, [])

  const handleRejectLeave = useCallback(async (id: string) => {
    try {
      await fetch(`${API_BASE_URL}/api/leaves/reject`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ requestId: id, reason: 'Rejected from dashboard' })
      })
      setLeaveRequests(prev => prev.map(r => r.id === id ? { ...r, status: 'rejected' } : r))
    } catch (err) {
      console.error('Error rejecting leave:', err)
    }
  }, [])

  const isHooksLoading = !profile && (profileLoading || organizationLoading)
  const shouldShowLoader = !stats && (isHooksLoading || loading)

  if (shouldShowLoader) {
    return <Loader embedded label="Loading organization dashboard..." />
  }

  if (profile?.role === 'administrator' && !organizationId) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center shadow-2xs">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <i className="fas fa-building text-primary text-3xl" />
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-4">Select an Organization</h2>
          <p className="text-neutral-600 mb-8 max-w-md mx-auto">
            Please select an organization from the header to view its HRMS dashboard and employee insights.
          </p>
        </div>
      </div>
    )
  }

  const safeStats: OrganizationDashboardStats = stats ?? {
    totalEmployees: 0,
    presentToday: 0,
    onLeave: 0,
    pendingLeaveRequests: 0,
    upcomingAppraisals: 0,
    activeOnboardings: 0,
    activeOffboardings: 0,
    birthdaysThisMonth: 0,
    contractsExpiring: 0,
  }

  const canApprove = profile?.role === 'hr' || profile?.role === 'organization' || profile?.role === 'administrator'

  // Metric card definitions. Add or change a card here only.
  const metricCards: Record<string, {
    title: string
    value: number
    icon: string
    variant: CardVariant
    onClick?: () => void
  }> = {
    totalEmployees: { title: 'Employees', value: safeStats.totalEmployees, icon: 'fas fa-users', variant: 'primary', onClick: handleNavigateEmployees },
    presentToday: { title: 'Present', value: safeStats.presentToday, icon: 'fas fa-check-circle', variant: 'success', onClick: () => navigate('/hrms/attendance?status=present') },
    onLeave: { title: 'On Leave', value: safeStats.onLeave, icon: 'fas fa-calendar-minus', variant: 'warning', onClick: () => navigate('/hrms/leaves?tab=todayLeaves') },
    pendingLeaveRequests: { title: 'Pending Leaves', value: safeStats.pendingLeaveRequests, icon: 'fas fa-clock', variant: 'info', onClick: () => navigate('/hrms/leaves?tab=requests&status=pending') },
    upcomingAppraisals: { title: 'Appraisals', value: safeStats.upcomingAppraisals, icon: 'fas fa-star', variant: 'primary', onClick: () => navigate('/hrms/performance') },
    activeOnboardings: { title: 'Onboarding', value: safeStats.activeOnboardings, icon: 'fas fa-user-plus', variant: 'success', onClick: () => navigate('/hrms/onboarding') },
    activeOffboardings: { title: 'Offboarding', value: safeStats.activeOffboardings, icon: 'fas fa-user-minus', variant: 'error', onClick: () => navigate('/hrms/offboarding') },
    birthdaysThisMonth: { title: 'Birthdays', value: safeStats.birthdaysThisMonth, icon: 'fas fa-birthday-cake', variant: 'info', onClick: () => navigate('/hrms/employees?highlight=birthdays') },
    contractsExpiring: { title: 'Expiring Docs', value: safeStats.contractsExpiring, icon: 'fas fa-file-contract', variant: 'warning', onClick: handleNavigateDocuments },
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3.5 sm:space-y-4">

      {/* Page header */}
      <PageHeader
        title="HRMS Overview"
        subtitle="Workforce snapshot across your organization"
        icon="fa-solid fa-building"
      />

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <div className="flex items-center gap-2 min-w-0">
            <i className="fa-solid fa-triangle-exclamation text-amber-600 shrink-0" aria-hidden />
            <span className="truncate">
              Could not reach the backend server ({error}). Showing dashboard layout with placeholder values.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            disabled={loading}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            <i className={`fa-solid fa-rotate-right text-[10px] ${loading ? 'animate-spin' : ''}`} aria-hidden />
            Retry
          </button>
        </div>
      )}

      {profile && <NoticeBoard profile={profile} />}

      {/* Key metrics — even 2x4 on mobile, 4x2 on desktop */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
            <i className="fas fa-th-large text-primary text-[11px]" />
            Key Metrics
          </h2>
          <span className="hidden sm:inline-flex text-[11px] text-neutral-400 items-center gap-1">
            <i className="fas fa-grip-vertical text-[10px]" /> Drag to reorder
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 items-stretch">
          {cardOrder.map((key, index) => {
            const card = metricCards[key]
            if (!card) return null
            return (
              <div key={key} className="h-full min-w-0">
                <StatCard
                  minimal
                  title={card.title}
                  value={card.value}
                  icon={card.icon}
                  variant={card.variant}
                  onClick={card.onClick}
                  draggable
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              </div>
            )
          })}
        </div>
      </section>

      {/* Analytics */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
          <i className="fas fa-chart-pie text-primary text-[11px]" />
          Analytics Overview
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:gap-3.5 md:grid-cols-2 xl:grid-cols-3 items-stretch">
          <div className="h-full min-w-0">
            <EmployeeDistributionWidget organizationId={organizationId} totalEmployees={safeStats.totalEmployees} />
          </div>
          <div className="h-full min-w-0">
            <LeaveOverviewWidget leaveRequests={leaveRequests} loading={leaveLoading} />
          </div>
          <div className="h-full min-w-0 md:col-span-2 xl:col-span-1">
            <AttendanceOverviewWidget attendance={attendanceData} loading={attendanceLoading} />
          </div>
        </div>
      </section>

      {/* Recent activity */}
      <section className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
          <i className="fas fa-list-alt text-primary text-[11px]" />
          Recent Activity
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:gap-3.5 lg:grid-cols-3 items-stretch">
          <div className="h-full min-w-0 lg:col-span-1">
            <UpcomingBirthdaysWidget days={30} organizationId={organizationId} />
          </div>
          <div className="h-full min-w-0 lg:col-span-2">
            <AttendanceSummaryWidget organizationId={organizationId} />
          </div>
        </div>
      </section>

      {/* Leave requests */}
      <section className="space-y-2">
        <RecentLeaveRequestsWidget
          leaveRequests={leaveRequests}
          loading={leaveLoading}
          canApprove={canApprove}
          onApprove={handleApproveLeave}
          onReject={handleRejectLeave}
        />
      </section>
    </div>
  )
}