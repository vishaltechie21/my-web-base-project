import React, { useEffect, useState, useCallback, useRef } from 'react'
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

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>([
    'totalEmployees', 'presentToday', 'onLeave', 'pendingLeaveRequests', 
    'upcomingAppraisals', 'activeOnboardings', 'activeOffboardings', 
    'birthdaysThisMonth', 'contractsExpiring'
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
            'birthdaysThisMonth', 'contractsExpiring'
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
        'birthdaysThisMonth', 'contractsExpiring'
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

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-building text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Organization HRMS Dashboard</h1>
          <p className="text-neutral-600 text-lg">Complete visibility across the organization</p>
        </div>
      </div>

      {profile && <NoticeBoard profile={profile} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'totalEmployees':
              return (
                <StatCard
                  key={key}
                  title="Total Employees"
                  value={stats.totalEmployees}
                  icon="fas fa-users"
                  variant="primary"
                  onClick={handleNavigateEmployees}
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
                  key={key}
                  title="Pending Leave Requests"
                  value={stats.pendingLeaveRequests}
                  icon="fas fa-clock"
                  variant="info"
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
            case 'activeOnboardings':
              return (
                <StatCard
                  key={key}
                  title="Active Onboardings"
                  value={stats.activeOnboardings}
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
            case 'activeOffboardings':
              return (
                <StatCard
                  key={key}
                  title="Active Offboardings"
                  value={stats.activeOffboardings}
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
                  variant="info"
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
                  key={key}
                  title="Contracts Expiring"
                  value={stats.contractsExpiring}
                  icon="fas fa-file-contract"
                  variant="warning"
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

