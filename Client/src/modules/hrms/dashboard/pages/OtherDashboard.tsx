import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ProfileType } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import type { AttendanceSummary, HRMSDocument, LeaveBalance } from '@hrms/types'
import type { ManagerDashboardStats } from '@hrms/dashboard/api/hrmsDashboardService'
import { HrmsDashboardService } from '@hrms/dashboard/api/hrmsDashboardService'
import NoticeBoard from '@hrms/notices/components/NoticeBoard'
import UpcomingBirthdaysWidget from '@hrms/dashboard/components/UpcomingBirthdaysWidget'
import Loader from '@shared/components/Loader'
import { hasTeamVisibility } from '@shared/utils/teamVisibility'
import { isHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly'
import { StatCard } from '@hrms/dashboard/components/StatCard'

interface OtherDashboardProps {
  profile: CrmUserProfile
}

interface DashboardStats {
  workHours: number
  leaveBalance: number
  pendingTasks: number
  performanceScore: number
  loading: boolean
}

export default function OtherDashboard({ profile }: OtherDashboardProps) {
  const navigate = useNavigate()
  const [stats, setStats] = useState<DashboardStats>({
    workHours: 0,
    leaveBalance: 0,
    pendingTasks: 0,
    performanceScore: 85, // Placeholder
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
              { label: 'Team Attendance', icon: 'fas fa-users', path: '/hrms/attendance', color: 'bg-primary' },
              { label: 'Team Leaves', icon: 'fas fa-users-cog', path: '/hrms/leaves/team', color: 'bg-indigo-600' },
              { label: 'Performance', icon: 'fas fa-chart-line', path: '/hrms/performance', color: 'bg-blue-600' },
              { label: 'Approvals', icon: 'fas fa-check-double', path: '/hrms/tasks', color: 'bg-teal-600' },
            ]
          : [
              { label: 'Check In', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-primary' },
              { label: 'Team Leaves', icon: 'fas fa-users-cog', path: '/hrms/leaves', color: 'bg-indigo-600' },
              { label: 'Performance', icon: 'fas fa-chart-line', path: '/hrms/performance', color: 'bg-blue-600' },
              { label: 'Approvals', icon: 'fas fa-check-double', path: '/hrms/tasks', color: 'bg-teal-600' },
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
          { label: 'Clock In', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-emerald-600' },
          { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply', color: 'bg-primary' },
          { label: 'My Documents', icon: 'fas fa-folder', path: '/hrms/documents', color: 'bg-slate-600' },
          { label: 'Tasks', icon: 'fas fa-tasks', path: '/hrms/tasks', color: 'bg-amber-600' }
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
            { label: 'Mark Attendance', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-indigo-600' },
            { label: 'Upload Material', icon: 'fas fa-cloud-upload-alt', path: '/hrms/documents', color: 'bg-blue-600' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply', color: 'bg-emerald-600' },
            { label: 'My Performance', icon: 'fas fa-chart-line', path: '/hrms/performance', color: 'bg-amber-600' }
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
            { label: 'Check In', icon: 'fas fa-map-marker-alt', path: '/hrms/attendance', color: 'bg-amber-600' },
            { label: 'Site Docs', icon: 'fas fa-file-contract', path: '/hrms/documents', color: 'bg-slate-600' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply', color: 'bg-emerald-600' },
            { label: 'Performance', icon: 'fas fa-chart-bar', path: '/hrms/performance', color: 'bg-blue-600' }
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
            { label: 'Log Time', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-blue-600' },
            { label: 'Tech Specs', icon: 'fas fa-file-code', path: '/hrms/documents', color: 'bg-slate-600' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply', color: 'bg-emerald-600' },
            { label: 'Performance', icon: 'fas fa-project-diagram', path: '/hrms/performance', color: 'bg-violet-600' }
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
            { label: 'Mark Attendance', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-primary' },
            { label: 'View Documents', icon: 'fas fa-folder-open', path: '/hrms/documents', color: 'bg-blue-600' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply', color: 'bg-emerald-600' },
            { label: 'My Performance', icon: 'fas fa-chart-line', path: '/hrms/performance', color: 'bg-amber-600' }
          ]
        }
    }
  }

  const config = getConfig()

  if (stats.loading) return <Loader />

  return (
    <div className="mx-auto w-full max-w-7xl p-6 space-y-8 animate-fade-in-up">

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col">
          <div className="flex items-center mb-2">
            <div className={`w-14 h-14 ${config.theme === 'indigo' ? 'bg-indigo-600' : config.theme === 'amber' ? 'bg-amber-600' : config.theme === 'emerald' ? 'bg-emerald-600' : 'bg-primary'} rounded-2xl flex items-center justify-center mr-5 shadow-lg shadow-primary/20`}>
              <i className={`${config.primaryIcon} text-white text-2xl`}></i>
            </div>
            <h1 className="text-3xl font-bold text-neutral-800 tracking-tight">{config.title}</h1>
          </div>
          <p className="text-neutral-500 mt-1">Hello, {displayName}. {config.subtitle}</p>
        </div>
        <div className="hidden md:block text-right">
          <p className="text-sm font-semibold text-neutral-800">
            {new Date().toLocaleDateString('en-US', { weekday: 'long' })}
          </p>
          <p className="text-xs text-neutral-500">
            {new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-2 md:gap-6">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'hours':
              return (
                <StatCard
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
                  key={key}
                  title={config.statLabels.tasks}
                  value={stats.pendingTasks}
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
                  key={key}
                  title={config.statLabels.score}
                  value={`${stats.performanceScore} / 100`}
                  icon="fas fa-chart-pie"
                  onClick={() => navigate('/hrms/performance')}
                  variant="primary"
                  subtext="Good Standing"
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


      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">

        <div className="md:col-span-2 space-y-8">


          {isManager && managerStats && (
            <div className="grid grid-cols-2 gap-6">
              <StatCard
                title="Total Team"
                value={managerStats?.totalTeamMembers}
                icon="fas fa-users"
                onClick={() => navigate('/hrms/employees')}
                variant="primary"
                subtext="Manage Team"
              />
              <StatCard
                title="Pending Leaves"
                value={managerStats?.pendingTeamLeaveRequests}
                icon="fas fa-calendar-check"
                onClick={() => navigate('/hrms/leaves')}
                variant="warning"
                subtext="Review Requests"
              />
            </div>
          )}


          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
            <div className="px-6 py-5 border-b border-neutral-100 flex justify-between items-center bg-neutral-50/30">
              <h3 className="font-bold text-neutral-800 flex items-center text-lg">
                <i className="fas fa-bullhorn text-primary mr-3 bg-primary/10 p-2 rounded-lg"></i>
                Notice Board
              </h3>
            </div>
            <div className="p-2">
              <NoticeBoard profile={profile} />
            </div>
          </div>


          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
            <div className="px-6 py-5 border-b border-neutral-100 flex justify-between items-center bg-neutral-50/30">
              <h3 className="font-bold text-neutral-800 flex items-center text-lg">
                <i className="fas fa-folder-open text-blue-500 mr-3 bg-blue-50 p-2 rounded-lg"></i>
                Recently Accessed Materials
              </h3>
              <button onClick={() => navigate('/hrms/documents')} className="text-xs text-primary font-bold hover:underline uppercase tracking-wide">View All</button>
            </div>
            <div className="p-6">
              {docsLoading ? (
                <div className="animate-pulse space-y-3">
                  {[1, 2].map(i => <div key={i} className="h-16 bg-neutral-100 rounded-lg w-full"></div>)}
                </div>
              ) : recentDocs.length > 0 ? (
                <div className="space-y-3">
                  {recentDocs.map(doc => (
                    <div key={doc.id} onClick={() => navigate('/hrms/documents')} className="flex items-center p-4 hover:bg-neutral-50 rounded-xl border border-neutral-100 hover:border-neutral-200 transition-all cursor-pointer group">
                      <div className={`w-12 h-12 ${doc.mime_type?.includes('pdf') ? 'bg-red-50 text-red-500' : 'bg-blue-50 text-blue-500'} rounded-xl flex items-center justify-center text-xl mr-4 group-hover:scale-110 transition-transform duration-300 shadow-sm`}>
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
                <div className="text-center py-10 bg-neutral-50/50 rounded-xl border border-dashed border-neutral-200">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-3">
                    <i className="fas fa-folder-open text-3xl text-neutral-300"></i>
                  </div>
                  <h4 className="text-neutral-900 font-medium">No documents found</h4>
                  <p className="text-xs text-neutral-500 mt-1 mb-4">You haven't uploaded or accessed any documents yet.</p>
                  <button onClick={() => navigate('/hrms/documents')} className="px-4 py-2 bg-white border border-neutral-300 rounded-lg text-sm text-neutral-700 hover:bg-neutral-50 font-medium shadow-sm transition-colors">Browse Documents</button>
                </div>
              )}
            </div>
          </div>
        </div>


        <div className="space-y-8">

          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
            <div className="px-6 py-5 border-b border-neutral-100 bg-neutral-50/30">
              <h3 className="font-bold text-neutral-800 text-lg">Quick Actions</h3>
            </div>
            <div className="p-5 grid grid-cols-2 gap-4">
              {config.quickActions.map((action, idx) => (
                <button
                  key={idx}
                  onClick={() => navigate(action.path)}
                  className="flex flex-col items-center justify-center p-4 rounded-lg border border-neutral-100 bg-neutral-50/30 hover:bg-white hover:border-neutral-200 hover:shadow-md transition-all duration-300 group relative overflow-hidden"
                >
                  <div className={`absolute top-0 left-0 w-full h-1 ${action.color} opacity-0 group-hover:opacity-100 transition-opacity`}></div>
                  <div className={`w-12 h-12 ${action.color} text-white rounded-xl flex items-center justify-center mb-3 shadow-md group-hover:scale-110 group-active:scale-95 transition-transform duration-300`}>
                    <i className={`${action.icon} text-xl`}></i>
                  </div>
                  <span className="text-xs font-bold text-neutral-700 text-center group-hover:text-neutral-900">{action.label}</span>
                </button>
              ))}
            </div>
          </div>


          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
            <div className="px-6 py-5 border-b border-neutral-100 bg-neutral-50/30">
              <h3 className="font-bold text-neutral-800 text-lg">Upcoming Birthdays</h3>
            </div>
            <div className="p-2">
              <UpcomingBirthdaysWidget
                days={30}
                organizationId={organizationId}
              />
            </div>
          </div>


          <div className="bg-gradient-to-br from-neutral-800 to-neutral-900 rounded-lg shadow-lg p-8 text-white text-center relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-10 -mt-10 blur-2xl group-hover:bg-white/10 transition-colors duration-500"></div>

            <div className="relative z-10">
              <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center mx-auto mb-4 backdrop-blur-sm border border-white/10 shadow-inner">
                <i className="fas fa-headset text-2xl"></i>
              </div>
              <h3 className="font-bold text-lg mb-2">Need Assistance?</h3>
              <p className="text-xs text-neutral-400 mb-6 px-4 leading-relaxed">Contact HR or IT support for any issues with your dashboard or access.</p>
              <button
                onClick={() => navigate('/feedback')}
                className="w-full py-3 bg-white text-neutral-900 hover:bg-neutral-100 rounded-xl text-sm font-bold shadow-lg transition-all active:scale-95"
              >
                Contact Support
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
