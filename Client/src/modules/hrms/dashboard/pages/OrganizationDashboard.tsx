import React, { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type OrganizationDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { StatCard } from '@hrms/dashboard/components/StatCard'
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

export default function OrganizationDashboard() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()
  const [stats, setStats] = useState<OrganizationDashboardStats | null>(() => HrmsDashboardService.getCachedOrganizationDashboard(organizationId))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadedOrgIdRef = useRef<string | null | undefined>(stats ? organizationId : undefined)

  // Leave requests for the new widgets
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [leaveLoading, setLeaveLoading] = useState(false)

  // Attendance data for new widget
  const [attendanceData, setAttendanceData] = useState<AttendanceSummaryData | null>(null)
  const [attendanceLoading, setAttendanceLoading] = useState(false)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>([
    'totalEmployees', 'presentToday', 'onLeave', 'pendingLeaveRequests',
    'upcomingAppraisals', 'activeOnboardings', 'activeOffboardings',
    'birthdaysThisMonth'
  ])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_org_dashboard_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = [
            'totalEmployees', 'presentToday', 'onLeave', 'pendingLeaveRequests',
            'upcomingAppraisals', 'activeOnboardings', 'activeOffboardings',
            'birthdaysThisMonth'
          ]
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading hrms organization dashboard metrics order:', e)
        }
      }
      setCardOrder([
        'totalEmployees', 'presentToday', 'onLeave', 'pendingLeaveRequests',
        'upcomingAppraisals', 'activeOnboardings', 'activeOffboardings',
        'birthdaysThisMonth'
      ])
    }
  }, [profile?.role])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]

    newOrder.splice(draggedIndex, 1)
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

  // Memoize navigation handlers to prevent unnecessary re-renders
  const handleNavigateEmployees = useCallback(() => {
    navigate('/hrms/employees')
  }, [navigate])

  const handleNavigateDocuments = useCallback(() => {
    navigate('/hrms/ManageDocuments')
  }, [navigate])

  // Load dashboard stats
  useEffect(() => {
    if (profileLoading || organizationLoading) return
    if (profile?.role === 'administrator' && organizationId === undefined) return
    if (loadedOrgIdRef.current === organizationId && stats !== null) return

    let isMounted = true

    const loadStats = async () => {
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
    return () => { isMounted = false }
  }, [organizationId, profileLoading, organizationLoading, profile?.role, stats])

  // Load leave requests for the new widgets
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

  // Load attendance data for the new widget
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

  // Handle approve / reject from table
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

  // Show loader only during initial load when no stats are available
  const isHooksLoading = !profile && (profileLoading || organizationLoading)
  const shouldShowLoader = !stats && (isHooksLoading || loading)

  if (shouldShowLoader) {
    return <Loader embedded label="Loading organization dashboard..." />
  }

  if (profile?.role === 'administrator' && !organizationId) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-white rounded-2xl shadow-lg border border-neutral-200 p-12 text-center">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <i className="fas fa-building text-primary text-3xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-4">Select an Organization</h2>
          <p className="text-neutral-600 mb-8 max-w-md mx-auto">
            Please select an organization from the header to view its HRMS dashboard and employee insights.
          </p>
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

  const canApprove = profile?.role === 'hr' || profile?.role === 'organization' || profile?.role === 'administrator'

  return (
    <div className="mx-auto w-full max-w-7xl p-6 space-y-6">

      {/* ─── Page header ─── */}
      <div className="flex items-center gap-4">
        <div className="w-11 h-11 bg-primary rounded-xl flex items-center justify-center shadow-md flex-shrink-0">
          <i className="fas fa-building text-white text-lg" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-800 leading-tight">Organization HRMS Dashboard</h1>
          <p className="hrms-section-subtitle">Complete visibility across the organization</p>
        </div>
      </div>

      {/* ─── Notice board ─── */}
      {profile && <NoticeBoard profile={profile} />}

      {/* ─── Metrics grid (draggable StatCards) ─── */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="hrms-section-title flex items-center gap-2">
            <i className="fas fa-th-large text-primary text-sm" />
            Key Metrics
          </h2>
          <span className="text-[11px] text-neutral-400 flex items-center gap-1">
            <i className="fas fa-grip-vertical text-[10px]" /> Drag to reorder
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {cardOrder.map((key, index) => {
            switch (key) {
              case 'totalEmployees':
                return (
                  <StatCard
                    key={key} title="Total Employees" value={stats.totalEmployees}
                    icon="fas fa-users" variant="primary" onClick={handleNavigateEmployees}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'presentToday':
                return (
                  <StatCard
                    key={key} title="Present Today" value={stats.presentToday}
                    icon="fas fa-check-circle" variant="success"
                    onClick={() => navigate('/hrms/attendance?status=present')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'onLeave':
                return (
                  <StatCard
                    key={key} title="On Leave" value={stats.onLeave}
                    icon="fas fa-calendar-minus" variant="warning"
                    onClick={() => navigate('/hrms/leaves?tab=todayLeaves')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'pendingLeaveRequests':
                return (
                  <StatCard
                    key={key} title="Pending Leave Requests" value={stats.pendingLeaveRequests}
                    icon="fas fa-clock" variant="info"
                    onClick={() => navigate('/hrms/leaves?tab=requests&status=pending')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'upcomingAppraisals':
                return (
                  <StatCard
                    key={key} title="Upcoming Appraisals" value={stats.upcomingAppraisals}
                    icon="fas fa-star" variant="primary"
                    onClick={() => navigate('/hrms/performance')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'activeOnboardings':
                return (
                  <StatCard
                    key={key} title="Active Onboardings" value={stats.activeOnboardings}
                    icon="fas fa-user-plus" variant="success"
                    onClick={() => navigate('/hrms/onboarding')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'activeOffboardings':
                return (
                  <StatCard
                    key={key} title="Active Offboardings" value={stats.activeOffboardings}
                    icon="fas fa-user-minus" variant="error"
                    onClick={() => navigate('/hrms/offboarding')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'birthdaysThisMonth':
                return (
                  <StatCard
                    key={key} title="Birthdays This Month" value={stats.birthdaysThisMonth}
                    icon="fas fa-birthday-cake" variant="info"
                    onClick={() => navigate('/hrms/employees?highlight=birthdays')}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              case 'contractsExpiring':
                return (
                  <StatCard
                    key={key} title="Contracts Expiring" value={stats.contractsExpiring}
                    icon="fas fa-file-contract" variant="warning"
                    onClick={handleNavigateDocuments}
                    draggable={true}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    onDrop={(e) => handleDrop(e, index)}
                    isDragging={draggedIndex === index}
                    isDragOver={dragOverIndex === index}
                  />
                )
              default:
                return null
            }
          })}
        </div>
      </section>

      {/* ─── Analytics row: Distribution + Leave + Attendance ─── */}
      <section>
        <h2 className="hrms-section-title flex items-center gap-2 mb-3">
          <i className="fas fa-chart-pie text-primary text-sm" />
          Analytics Overview
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <EmployeeDistributionWidget
            organizationId={organizationId}
            totalEmployees={stats.totalEmployees}
          />
          <LeaveOverviewWidget
            leaveRequests={leaveRequests}
            loading={leaveLoading}
          />
          <AttendanceOverviewWidget
            attendance={attendanceData}
            loading={attendanceLoading}
          />
        </div>
      </section>

      {/* ─── Birthdays & Leave requests table ─── */}
      <section>
        <h2 className="hrms-section-title flex items-center gap-2 mb-3">
          <i className="fas fa-list-alt text-primary text-sm" />
          Recent Activity
        </h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Birthdays – takes 1 col */}
          <div className="lg:col-span-1">
            <UpcomingBirthdaysWidget days={30} organizationId={organizationId} />
          </div>

          {/* Attendance Summary Widget (existing) – visible on lg+ */}
          <div className="lg:col-span-2">
            <AttendanceSummaryWidget organizationId={organizationId} />
          </div>
        </div>
      </section>

      {/* ─── Leave requests table ─── */}
      <section>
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
