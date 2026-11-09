import React, { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService, type HrDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { StatCard } from '@hrms/dashboard/components/StatCard'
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
            <p className="text-neutral-600 text-lg">Monitor only the employees assigned to you</p>
          </div>
        </div>
      </div>

      {profile && <NoticeBoard profile={profile} />}

      <div className="grid grid-cols-2 gap-2 sm:gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'totalEmployee':
              return (
                <StatCard
                  key={key}
                  title="Total Employee"
                  value={stats.totalAssignedEmployees}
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
                  key={key}
                  title="Present Today"
                  value={stats.presentToday}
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
                  key={key}
                  title="On Leave"
                  value={stats.onLeave}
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
                  key={key}
                  title="Pending Leave Requests"
                  value={stats.pendingLeaveRequests}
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
                  key={key}
                  title="Upcoming Appraisals"
                  value={stats.upcomingAppraisals}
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
                  key={key}
                  title="Active Onboarding"
                  value={stats.activeOnboarding}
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
                  key={key}
                  title="Active Offboarding"
                  value={stats.activeOffboarding}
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
                  key={key}
                  title="Birthdays This Month"
                  value={stats.birthdaysThisMonth}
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

