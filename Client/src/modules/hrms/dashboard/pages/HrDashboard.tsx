import React, { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type HrDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { StatCard } from '@shared/components/StatCards'
import { PageHeader } from '@shared/components/ui/PageHeader'
import Loader from '@shared/components/Loader'
import { useProfile } from '@shared/hooks/useProfile'
import UpcomingBirthdaysWidget from '@hrms/dashboard/components/UpcomingBirthdaysWidget'
import EmployeePerformanceWidget from '@hrms/performance/components/EmployeePerformanceWidget'
import AttendanceSummaryWidget from '@hrms/attendance/components/AttendanceSummaryWidget'
import NoticeBoard from '@hrms/notices/components/NoticeBoard'
import { supabase } from '@core/supabase/client'

export default function HrDashboard() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [stats, setStats] = useState<HrDashboardStats | null>(HrmsDashboardService.getCachedHrDashboard)
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryKey, setRetryKey] = useState(0)
  const loadedProfileIdRef = useRef<string | undefined>(undefined)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>([
    'totalEmployee', 'presentToday', 'onLeave', 'pendingLeaveRequests', 
    'upcomingAppraisals', 'activeOnboarding', 'activeOffboarding', 
    'birthdaysThisMonth'
  ])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_hr_dashboard_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = [
            'totalEmployee', 'presentToday', 'onLeave', 'pendingLeaveRequests', 
            'upcomingAppraisals', 'activeOnboarding', 'activeOffboarding', 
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
          console.error('Error loading hrms hr dashboard metrics order:', e)
        }
      }
      setCardOrder([
        'totalEmployee', 'presentToday', 'onLeave', 'pendingLeaveRequests', 
        'upcomingAppraisals', 'activeOnboarding', 'activeOffboarding', 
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
      localStorage.setItem(`hrms_hr_dashboard_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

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
    if (loadedProfileIdRef.current === profile.id && stats !== null && retryKey === 0) {
      return
    }

    let isMounted = true

    const loadData = async () => {
      // Mark as loading only if this is the initial load
      if (loadedProfileIdRef.current === undefined || retryKey > 0) {
        setLoading(true)
      }
      setError(null)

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
            // Include ALL assigned employees regardless of status for accurate total count
            const allIds = employees.map(emp => emp.id);
            setAssignedEmployeeIds(allIds);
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
  }, [profile?.id, profileLoading, profile, stats, retryKey])

  // Show loader only during initial load
  if ((loading || profileLoading) && !stats) {
    return <Loader />
  }

  const safeStats: HrDashboardStats = stats ?? {
    totalAssignedEmployees: 0,
    presentToday: 0,
    onLeave: 0,
    pendingLeaveRequests: 0,
    upcomingAppraisals: 0,
    activeOnboarding: 0,
    activeOffboarding: 0,
    birthdaysThisMonth: 0,
    contractsExpiring: 0,
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3">
      <PageHeader
        title="HR Dashboard"
        subtitle="Monitor only the employees assigned to you"
        icon="fa-solid fa-user-tie"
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

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'totalEmployee':
              return (
                <StatCard
                  minimal
                  key={key}
                  title="Employees"
                  value={safeStats.totalAssignedEmployees}
                  icon="fas fa-users"
                  variant="primary"
                  onClick={() => navigate('/hrms/employees')}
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
                  minimal
                  key={key}
                  title="Present Today"
                  value={safeStats.presentToday}
                  icon="fas fa-check-circle"
                  variant="success"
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
                  minimal
                  key={key}
                  title="On Leave"
                  value={safeStats.onLeave}
                  icon="fas fa-calendar-minus"
                  variant="warning"
                  onClick={() => navigate('/hrms/leaves?mode=control&tab=todayLeaves')}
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
                  minimal
                  key={key}
                  title="Pending Leaves"
                  value={safeStats.pendingLeaveRequests}
                  icon="fas fa-clock"
                  variant="warning"
                  onClick={() => navigate('/hrms/leaves?status=pending')}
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
                  minimal
                  key={key}
                  title="Appraisals"
                  value={safeStats.upcomingAppraisals}
                  icon="fas fa-star"
                  variant="primary"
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
            case 'activeOnboarding':
              return (
                <StatCard
                  minimal
                  key={key}
                  title="Active Onboarding"
                  value={safeStats.activeOnboarding}
                  icon="fas fa-user-plus"
                  variant="success"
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
            case 'activeOffboarding':
              return (
                <StatCard
                  minimal
                  key={key}
                  title="Active Offboarding"
                  value={safeStats.activeOffboarding}
                  icon="fas fa-user-minus"
                  variant="error"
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
                  minimal
                  key={key}
                  title="Birthdays"
                  value={safeStats.birthdaysThisMonth}
                  icon="fas fa-birthday-cake"
                  variant="warning"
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
            default:
              return null
          }
        })}
      </div>

      {/* Widgets Section */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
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

      <AttendanceSummaryWidget userIds={assignedEmployeeIds} />
    </div>
  )
}

