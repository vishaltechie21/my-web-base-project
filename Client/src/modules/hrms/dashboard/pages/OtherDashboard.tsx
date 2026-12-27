import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ProfileType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import type { AttendanceSummary, HRMSDocument, LeaveBalance } from '@hrms/types'
import type { ManagerDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { HrmsDashboardService } from '@hrms/dashboard/api/hrmsDashboardService'
import { TaskPerformanceService } from '@hrms/performance/api/performanceService'
import NoticeBoard from '@hrms/notices/components/NoticeBoard'
import UpcomingBirthdaysWidget from '@hrms/dashboard/components/UpcomingBirthdaysWidget'
import Loader from '@shared/components/Loader'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { isHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly'
import { PageHeader } from '@shared/components/ui/PageHeader'
import { Button } from '@shared/components/ui/Button'
import { StatCard } from '@shared/components/StatCards'

interface OtherDashboardProps {
  profile: CrmUserProfile
}

interface DashboardStats {
  workHours: number
  leaveBalance: number
  pendingTasks: number | null
  /** Null until loaded, or when there were no tasks this month to score. */
  performanceScore: number | null
  loading: boolean
}

export default function OtherDashboard({ profile }: OtherDashboardProps) {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats>({
    workHours: 0,
    leaveBalance: 0,
    pendingTasks: null,
    performanceScore: null,
    loading: true
  })
  const [managerStats, setManagerStats] = useState<ManagerDashboardStats | null>(null)
  const [recentDocs, setRecentDocs] = useState<HRMSDocument[]>([])
  const [docsLoading, setDocsLoading] = useState(true)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['hours', 'leaves', 'tasks', 'score'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_other_dashboard_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['hours', 'leaves', 'tasks', 'score']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading hrms other dashboard metrics order:', e)
        }
      }
      setCardOrder(['hours', 'leaves', 'tasks', 'score'])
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
      localStorage.setItem(`hrms_other_dashboard_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const displayName = profile?.name && profile.name.trim().length > 0 ? profile.name : profile?.email ?? 'Team Member'
  const profileType = (profile?.profile_type as ProfileType) || 'other'
  const organizationId = profile?.organization_id || profile?.id
  const isManager = profile.role === 'manager' || hasTeamVisibility(profile)
  const isTeamOnlyHrms = isHrmsTeamOnly(profile)

  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        const today = new Date()
        const currentMonth = today.getMonth() + 1
        const currentYear = today.getFullYear()

        const workspacePromise = isTeamOnlyHrms
          ? Promise.resolve({
              attendanceSummary: { total_work_hours: 0 } as AttendanceSummary,
              leaveBalances: [] as LeaveBalance[],
              documents: [] as HRMSDocument[],
            })
          : HrmsDashboardService.getWorkspaceSummary(currentMonth, currentYear)
          .catch((e) => {
            console.error('Failed to load workspace summary', e)
            return {
              attendanceSummary: { total_work_hours: 0 } as AttendanceSummary,
              leaveBalances: [] as LeaveBalance[],
              documents: [] as HRMSDocument[]
            }
          })

        let managerStatsPromise = Promise.resolve(null as ManagerDashboardStats | null)
        if (isManager) {
          managerStatsPromise = HrmsDashboardService.getManagerDashboard()
            .catch(e => {
              console.error("Failed to load manager stats", e)
              return null
            })
        }

        const [workspace, mgrStats] = await Promise.all([
          workspacePromise,
          managerStatsPromise
        ])

        const attendanceSummary = workspace.attendanceSummary
        const balances = workspace.leaveBalances
        const docs = workspace.documents

        if (isMounted) {
          const totalAvailable = balances.reduce((sum, b) => sum + (b.available_days ?? 0), 0)

          setStats(prev => ({
            ...prev,
            workHours: attendanceSummary.total_work_hours || 0,
            leaveBalance: totalAvailable,
            loading: false
          }))

          setRecentDocs(docs.slice(0, 3))
          setDocsLoading(false)

          if (mgrStats) {
            setManagerStats(mgrStats)
          }
        }

      } catch (error) {
        console.error("Error loading dashboard data", error)
        if (isMounted) {
          setStats(prev => ({ ...prev, loading: false }))
          setDocsLoading(false)
        }
      }
    }

    loadData()

    return () => { isMounted = false }
  }, [profile, isManager, isTeamOnlyHrms])

  useEffect(() => {
    if (isTeamOnlyHrms) return
    let isMounted = true

    TaskPerformanceService.getMyPerformance('monthly')
      .then((kpi) => {
        if (!isMounted || !kpi) return
        const total = kpi.total_tasks || 0
        setStats((prev) => ({
          ...prev,
          pendingTasks: Math.max(0, total - (kpi.completed_tasks || 0)),
          performanceScore: total > 0 ? Math.round(kpi.performance_score || 0) : null,
        }))
      })
      .catch((error) => console.error('Failed to load my performance', error))

    return () => { isMounted = false }
  }, [profile?.id, isTeamOnlyHrms])

  // Helper to get configuration based on profile type & role
  const getConfig = () => {
    // 1. Role-based overrides
    if (profile.role === 'manager' || hasTeamVisibility(profile)) {
      return {
        title: 'Manager Dashboard',
        subtitle: 'Lead your team and manage details',
        theme: 'blue',
        primaryIcon: 'fas fa-user-tie',
        statLabels: {
          hours: isTeamOnlyHrms ? 'Team Hours' : 'My Hours',
          leaves: isTeamOnlyHrms ? 'Team Leaves' : 'My Balance',
          tasks: 'Tasks',
          score: 'Team Pulse'
        },
        quickActions: isTeamOnlyHrms
          ? [
              { label: 'Team Attendance', icon: 'fas fa-users', path: '/hrms/attendance' },
              { label: 'Team Leaves', icon: 'fas fa-users-cog', path: '/hrms/leaves/team' },
              { label: 'Performance', icon: 'fas fa-chart-line', path: '/hrms/performance' },
              { label: 'Approvals', icon: 'fas fa-check-double', path: '/hrms/tasks' },
            ]
          : [
              { label: 'Check In', icon: 'fas fa-clock', path: '/hrms/attendance' },
              { label: 'Team Leaves', icon: 'fas fa-users-cog', path: '/hrms/leaves' },
              { label: 'Performance', icon: 'fas fa-chart-line', path: '/hrms/performance' },
              { label: 'Approvals', icon: 'fas fa-check-double', path: '/hrms/tasks' },
            ],
      }
    }

    if (profile.role === 'agent') {
      return {
        title: 'Agent Workspace',
        subtitle: 'Your daily activities and performance',
        theme: 'emerald',
        primaryIcon: 'fas fa-user',
        statLabels: {
          hours: 'Work Hours',
          leaves: 'Leave Balance',
          tasks: 'Pending Tasks',
          score: 'My Score'
        },
        quickActions: [
          { label: 'Clock In', icon: 'fas fa-clock', path: '/hrms/attendance' },
          { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply' },
          { label: 'My Documents', icon: 'fas fa-folder', path: '/hrms/documents' },
          { label: 'Tasks', icon: 'fas fa-tasks', path: '/hrms/tasks' }
        ]
      }
    }

    // 2. Profile-Type based overrides (for 'other' role)
    switch (profileType) {
      case 'trainer':
        return {
          title: 'Trainer Command Center',
          subtitle: 'Manage training schedules, materials, and sessions',
          theme: 'indigo',
          primaryIcon: 'fas fa-chalkboard-teacher',
          statLabels: {
            hours: 'Training Hours',
            leaves: 'Leave Balance',
            tasks: 'Pending Sessions',
            score: 'Trainer Score'
          },
          quickActions: [
            { label: 'Mark Attendance', icon: 'fas fa-clock', path: '/hrms/attendance' },
            { label: 'Upload Material', icon: 'fas fa-cloud-upload-alt', path: '/hrms/documents' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply' },
            { label: 'My Performance', icon: 'fas fa-chart-line', path: '/hrms/performance' }
          ]
        }
      case 'site_manager':
        return {
          title: 'Site Operations Dashboard',
          subtitle: 'Track your site operations, attendance, and field activities',
          theme: 'amber',
          primaryIcon: 'fas fa-hard-hat',
          statLabels: {
            hours: 'Site Hours',
            leaves: 'Leave Balance',
            tasks: 'Pending Inspections',
            score: 'Site KPI'
          },
          quickActions: [
            { label: 'Check In', icon: 'fas fa-map-marker-alt', path: '/hrms/attendance' },
            { label: 'Site Docs', icon: 'fas fa-file-contract', path: '/hrms/documents' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply' },
            { label: 'Performance', icon: 'fas fa-chart-bar', path: '/hrms/performance' }
          ]
        }
      case 'engineer':
        return {
          title: 'Engineering Hub',
          subtitle: 'Track projects, technical documentation, and engineering tasks',
          theme: 'blue',
          primaryIcon: 'fas fa-cogs',
          statLabels: {
            hours: 'Project Hours',
            leaves: 'Leave Balance',
            tasks: 'Pending Tickets',
            score: 'Dev Score'
          },
          quickActions: [
            { label: 'Log Time', icon: 'fas fa-clock', path: '/hrms/attendance' },
            { label: 'Tech Specs', icon: 'fas fa-file-code', path: '/hrms/documents' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply' },
            { label: 'Performance', icon: 'fas fa-project-diagram', path: '/hrms/performance' }
          ]
        }
      default:
        // Default fallthrough for any other role/type
        return {
          title: 'Employee Dashboard',
          subtitle: 'Welcome back. Manage your activities here.',
          theme: 'primary',
          primaryIcon: 'fas fa-user-circle',
          statLabels: {
            hours: 'Work Hours',
            leaves: 'Leave Balance',
            tasks: 'Pending Tasks',
            score: 'KPI Score'
          },
          quickActions: [
            { label: 'Mark Attendance', icon: 'fas fa-clock', path: '/hrms/attendance' },
            { label: 'View Documents', icon: 'fas fa-folder-open', path: '/hrms/documents' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply' },
            { label: 'My Performance', icon: 'fas fa-chart-line', path: '/hrms/performance' }
          ]
        }
    }
  }

  const config = getConfig()

  if (stats.loading) return <Loader />

  return (
    <div className="mx-auto w-full max-w-7xl space-y-3">
      <PageHeader
        title={config.title}
        subtitle={`Hello, ${displayName}. ${config.subtitle}`}
        icon={config.primaryIcon}
      />

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'hours':
              return (
                <StatCard
                  minimal
                  key={key}
                  title={config.statLabels.hours}
                  value={`${stats.workHours.toFixed(1)} hrs`}
                  icon="fas fa-clock"
                  onClick={() => navigate('/hrms/attendance')}
                  variant="info"
                  subtext="This month's productivity"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'leaves':
              return (
                <StatCard
                  minimal
                  key={key}
                  title={config.statLabels.leaves}
                  value={`${stats.leaveBalance} days`}
                  icon="fas fa-umbrella-beach"
                  onClick={() => navigate('/hrms/leaves?tab=balance')}
                  variant="success"
                  subtext="Available Balance"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'tasks':
              return isManager && managerStats ? (
                <StatCard
                  minimal
                  key={key}
                  title="Team Presence"
                  value={`${managerStats?.presentToday} / ${managerStats?.totalTeamMembers}`}
                  icon="fas fa-users"
                  onClick={() => navigate('/hrms/employees')}
                  variant="warning"
                  subtext="Active Now"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              ) : (
                <StatCard
                  minimal
                  key={key}
                  title={config.statLabels.tasks}
                  value={stats.pendingTasks ?? '—'}
                  icon="fas fa-tasks"
                  onClick={() => navigate('/hrms/tasks')}
                  variant="warning"
                  subtext="Action Required"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'score':
              return (
                <StatCard
                  minimal
                  key={key}
                  title={config.statLabels.score}
                  value={stats.performanceScore === null ? '—' : `${stats.performanceScore} / 100`}
                  icon="fas fa-chart-pie"
                  onClick={() => navigate('/hrms/performance')}
                  variant="primary"
                  subtext={stats.performanceScore === null ? 'No tasks this month' : 'From tasks this month'}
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


      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

        <div className="space-y-3 md:col-span-2">


          {isManager && managerStats && (
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                minimal
                title="Total Team"
                value={managerStats?.totalTeamMembers}
                icon="fas fa-users"
                onClick={() => navigate('/hrms/employees')}
                variant="primary"
                subtext="Manage Team"
              />
              <StatCard
                minimal
                title="Pending Leaves"
                value={managerStats?.pendingTeamLeaveRequests}
                icon="fas fa-calendar-check"
                onClick={() => navigate('/hrms/leaves')}
                variant="warning"
                subtext="Review Requests"
              />
            </div>
          )}


          <NoticeBoard profile={profile} />

          <div className="rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-neutral-900">
                <i className="fas fa-folder-open mr-2 text-xs text-primary" aria-hidden />
                Recent Documents
              </h3>
              <button
                type="button"
                onClick={() => navigate('/hrms/documents')}
                className="cursor-pointer text-xs font-medium text-primary hover:underline"
              >
                View All
              </button>
            </div>
            <div>
              {docsLoading ? (
                <div className="animate-pulse space-y-3">
                  {[1, 2].map(i => <div key={i} className="h-16 bg-neutral-100 rounded-lg w-full"></div>)}
                </div>
              ) : recentDocs.length > 0 ? (
                <div className="space-y-3">
                  {recentDocs.map(doc => (
                    <div key={doc.id} onClick={() => navigate('/hrms/documents')} className="flex items-center px-3 py-2 hover:bg-neutral-50 rounded-lg border border-neutral-100 hover:border-neutral-200 transition-all cursor-pointer group">
                      <div className={`w-9 h-9 ${doc.mime_type?.includes('pdf') ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-blue-500'} rounded-lg flex items-center justify-center text-base mr-3 group-hover:scale-110 transition-transform duration-300 shadow-sm`}>
                        <i className={`fas ${doc.mime_type?.includes('pdf') ? 'fa-file-pdf' : 'fa-file-alt'}`}></i>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-bold text-neutral-800 truncate group-hover:text-primary transition-colors">{doc.title}</h4>
                        <div className="flex items-center mt-1 text-xs text-neutral-500">
                          <span className="bg-neutral-100 px-2 py-0.5 rounded-md mr-2 text-[10px] uppercase font-bold tracking-wider">{doc.mime_type?.split('/')[1] || 'FILE'}</span>
                          <span>Added {new Date(doc.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <i className="fas fa-chevron-right text-neutral-300 group-hover:text-primary transition-colors"></i>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center">
                  <p className="mb-3 text-sm text-neutral-600">You have no documents yet.</p>
                  <Button variant="secondary" size="sm" onClick={() => navigate('/hrms/documents')}>
                    Browse Documents
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>


        <div className="space-y-3">

          <div className="rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs sm:p-4">
            <h3 className="mb-2 text-sm font-semibold text-neutral-900">Quick Actions</h3>
            <div className="grid grid-cols-2 gap-2">
              {config.quickActions.map((action) => (
                <button
                  key={action.path + action.label}
                  type="button"
                  onClick={() => navigate(action.path)}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-200 px-2.5 py-2 text-left text-xs font-medium text-neutral-800 transition-colors hover:border-primary/40 hover:bg-primary-50"
                >
                  <i className={`${action.icon} w-4 text-center text-primary`} aria-hidden />
                  {action.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <UpcomingBirthdaysWidget days={30} organizationId={organizationId} />
          </div>

          <div className="rounded-xl border border-neutral-200 bg-white p-3 shadow-2xs sm:p-4">
            <h3 className="text-sm font-semibold text-neutral-900">
              <i className="fas fa-headset mr-2 text-xs text-primary" aria-hidden />
              Need Assistance?
            </h3>
            <p className="mb-3 mt-1 text-xs text-neutral-600">
              Contact HR or IT support for any issue with your dashboard or access.
            </p>
            <Button variant="secondary" size="sm" className="w-full" onClick={() => navigate('/feedback')}>
              Contact Support
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
