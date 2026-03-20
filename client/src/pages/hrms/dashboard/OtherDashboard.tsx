import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ProfileType } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import type { AttendanceSummary, HRMSDocument } from '../../../types/hrms'
import type { ManagerDashboardStats } from '../../../services/hrmsDashboardService'
import { HrmsDashboardService } from '../../../services/hrmsDashboardService'
import NoticeBoard from '../../../components/hrms/NoticeBoard'
import UpcomingBirthdaysWidget from '../../../components/hrms/UpcomingBirthdaysWidget'
import { AttendanceService } from '../../../services/attendanceService'
import { LeaveService } from '../../../services/leaveService'
import { DocumentService } from '../../../services/documentService'
import Loader from '../../../components/Loader'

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

  const displayName = profile?.name && profile.name.trim().length > 0 ? profile.name : profile?.email ?? 'Team Member'
  const profileType = (profile?.profile_type as ProfileType) || 'other'
  const organizationId = profile?.organization_id || profile?.id
  const isManager = profile.role === 'manager'

  useEffect(() => {
    let isMounted = true

    const loadData = async () => {
      try {
        const attendanceService = new AttendanceService(profile)
        const leaveService = new LeaveService(profile)
        const docService = new DocumentService(profile)

        const today = new Date()
        const currentMonth = today.getMonth() + 1
        const currentYear = today.getFullYear()

        // 1. Fetch Personal Stats (Common for all roles)
        const attendancePromise = attendanceService.getAttendanceSummary(profile.id, currentMonth, currentYear)
          .catch(e => {
            console.error("Failed to load attendance", e)
            return { total_work_hours: 0 } as AttendanceSummary
          })

        const leavePromise = leaveService.getAllLeaveBalances(profile.id, currentYear)
          .catch(e => {
            console.error("Failed to load leaves", e)
            return []
          })

        const docPromise = docService.getDocuments(profile.id)
          .catch(e => {
            console.error("Failed to load documents", e)
            return []
          })

        // 2. Fetch Manager Stats (Only for Managers)
        let managerStatsPromise = Promise.resolve(null as ManagerDashboardStats | null)
        if (isManager) {
          managerStatsPromise = HrmsDashboardService.getManagerDashboard()
            .catch(e => {
              console.error("Failed to load manager stats", e)
              return null
            })
        }

        const [attendanceSummary, balances, docs, mgrStats] = await Promise.all([
          attendancePromise,
          leavePromise,
          docPromise,
          managerStatsPromise
        ])

        if (isMounted) {
          const totalAvailable = balances.reduce((sum, b) => sum + b.available_days, 0)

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
  }, [profile, isManager])


  // Helper to get configuration based on profile type & role
  const getConfig = () => {
    // 1. Role-based overrides
    if (profile.role === 'manager') {
      return {
        title: 'Manager Dashboard',
        subtitle: 'Lead your team and manage details',
        theme: 'blue',
        primaryIcon: 'fas fa-user-tie',
        statLabels: {
          hours: 'My Hours',
          leaves: 'My Balance',
          tasks: 'Tasks',
          score: 'Team Pulse'
        },
        quickActions: [
          { label: 'Check In', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-primary' },
          { label: 'Team Leaves', icon: 'fas fa-users-cog', path: '/hrms/leaves', color: 'bg-indigo-600' },
          { label: 'Performance', icon: 'fas fa-chart-line', path: '/hrms/performance', color: 'bg-primary' },
          { label: 'Approvals', icon: 'fas fa-check-double', path: '/hrms/tasks', color: 'bg-teal-600' }
        ]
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
            { label: 'Upload Material', icon: 'fas fa-cloud-upload-alt', path: '/hrms/documents', color: 'bg-primary' },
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
            { label: 'Performance', icon: 'fas fa-chart-bar', path: '/hrms/performance', color: 'bg-primary' }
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
            { label: 'Log Time', icon: 'fas fa-clock', path: '/hrms/attendance', color: 'bg-primary' },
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
            { label: 'View Documents', icon: 'fas fa-folder-open', path: '/hrms/documents', color: 'bg-primary' },
            { label: 'Apply Leave', icon: 'fas fa-calendar-plus', path: '/hrms/leaves/apply', color: 'bg-emerald-600' },
            { label: 'My Performance', icon: 'fas fa-chart-line', path: '/hrms/performance', color: 'bg-amber-600' }
          ]
        }
    }
  }

  const config = getConfig()

  if (stats.loading) return <Loader />

  return (
    <div className="mx-auto w-full min-w-0 max-w-7xl space-y-8 p-4 sm:p-6 animate-fade-in-up">
      {/* Header */}
      <div className="flex min-w-0 flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="flex min-w-0 items-center">
          <div className={`mr-4 flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-lg shadow-primary/20 md:mr-5 ${config.theme === 'indigo' ? 'bg-indigo-600' : config.theme === 'amber' ? 'bg-amber-600' : config.theme === 'emerald' ? 'bg-emerald-600' : 'bg-primary'}`}>
            <i className={`${config.primaryIcon} text-white text-2xl`}></i>
          </div>
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight text-neutral-800 break-words">{config.title}</h1>
            <p className="mt-1 text-neutral-500 break-words">Hello, {displayName}. {config.subtitle}</p>
          </div>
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

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Work Hours Card */}
        <div
          onClick={() => navigate('/hrms/attendance')}
          className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 cursor-pointer hover:shadow-xl transition-shadow"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">{config.statLabels.hours}</p>
              <div className="flex items-baseline gap-1">
                <p className="text-3xl font-bold text-primary">{stats.workHours.toFixed(1)}</p>
                <span className="text-sm font-medium text-neutral-400">hrs</span>
              </div>
            </div>
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
              <i className="fas fa-clock text-primary text-xl"></i>
            </div>
          </div>
          <p className="text-xs text-neutral-500 mt-2">
            This month's productivity
          </p>
        </div>

        {/* Leave Balance Card */}
        <div
          onClick={() => navigate('/hrms/leaves')}
          className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 cursor-pointer hover:shadow-xl transition-shadow"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">{config.statLabels.leaves}</p>
              <div className="flex items-baseline gap-1">
                <p className="text-3xl font-bold text-emerald-600">{stats.leaveBalance}</p>
                <span className="text-sm font-medium text-neutral-400">days</span>
              </div>
            </div>
            <div className="w-12 h-12 bg-emerald-50 rounded-xl flex items-center justify-center">
              <i className="fas fa-umbrella-beach text-emerald-600 text-xl"></i>
            </div>
          </div>
          <p className="text-xs text-neutral-500 mt-2">Available Balance</p>
        </div>

        {/* Pending Tasks / Team Stats Card */}
        {isManager && managerStats ? (
          <div
            onClick={() => navigate('/hrms/employees')}
            className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 cursor-pointer hover:shadow-xl transition-shadow"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-neutral-600 mb-1">Team Presence</p>
                <div className="flex items-baseline gap-1">
                  <p className="text-3xl font-bold text-amber-600">{managerStats?.presentToday}</p>
                  <span className="text-sm font-medium text-neutral-400">/ {managerStats?.totalTeamMembers}</span>
                </div>
              </div>
              <div className="w-12 h-12 bg-amber-50 rounded-xl flex items-center justify-center">
                <i className="fas fa-users text-amber-600 text-xl"></i>
              </div>
            </div>
            <p className="text-xs text-neutral-500 mt-2">Active Now</p>
          </div>
        ) : (
          <div
            onClick={() => navigate('/hrms/tasks')}
            className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 cursor-pointer hover:shadow-xl transition-shadow"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-neutral-600 mb-1">{config.statLabels.tasks}</p>
                <p className="text-3xl font-bold text-amber-600">{stats.pendingTasks}</p>
              </div>
              <div className="w-12 h-12 bg-amber-50 rounded-xl flex items-center justify-center">
                <i className="fas fa-tasks text-amber-600 text-xl"></i>
              </div>
            </div>
            <p className="text-xs text-neutral-500 mt-2">Action Required</p>
          </div>
        )}

        {/* KPI Score Card */}
        <div
          onClick={() => navigate('/hrms/performance')}
          className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 cursor-pointer hover:shadow-xl transition-shadow"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-neutral-600 mb-1">{config.statLabels.score}</p>
              <div className="flex items-baseline gap-1">
                <p className="text-3xl font-bold text-purple-600">{stats.performanceScore}</p>
                <span className="text-sm font-medium text-neutral-400">/ 100</span>
              </div>
            </div>
            <div className="w-12 h-12 bg-purple-50 rounded-xl flex items-center justify-center">
              <i className="fas fa-chart-pie text-purple-600 text-xl"></i>
            </div>
          </div>
          <p className="text-xs text-neutral-500 mt-2">Good Standing</p>
        </div>
      </div>

      {/* Main Layout Split */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Left Column (Main Feed - 2/3 width) */}
        <div className="md:col-span-2 space-y-8">

          {/* Manager Specific: Team Overview */}
          {isManager && managerStats && (
            <div className="grid grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 text-center hover:shadow-xl transition-shadow cursor-pointer" onClick={() => navigate('/hrms/employees')}>
                <div className="text-neutral-600 text-sm font-medium mb-1">Total Team</div>
                <div className="text-3xl font-bold text-primary">{managerStats?.totalTeamMembers}</div>
                <div className="text-xs text-neutral-500 mt-2">Manage Team</div>
              </div>
              <div className="bg-white p-6 rounded-lg shadow-lg border border-neutral-200 text-center hover:shadow-xl transition-shadow cursor-pointer" onClick={() => navigate('/hrms/leaves')}>
                <div className="text-neutral-600 text-sm font-medium mb-1">Pending Leaves</div>
                <div className="text-3xl font-bold text-warning">{managerStats?.pendingTeamLeaveRequests}</div>
                <div className="text-xs text-neutral-500 mt-2">Review Requests</div>
              </div>
            </div>
          )}

          {/* Notice Board */}
          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
            <div className="flex flex-col gap-3 border-b border-neutral-100 bg-neutral-50/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
              <h3 className="flex min-w-0 items-center text-lg font-bold text-neutral-800">
                <i className="fas fa-bullhorn mr-3 rounded-lg bg-primary/10 p-2 text-primary"></i>
                Notice Board
              </h3>
            </div>
            <div className="p-2">
              <NoticeBoard profile={profile} />
            </div>
          </div>

          {/* Recent Resources / Documents */}
          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 overflow-hidden hover:shadow-xl transition-shadow duration-300">
            <div className="flex flex-col gap-3 border-b border-neutral-100 bg-neutral-50/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
              <h3 className="flex min-w-0 items-center text-lg font-bold text-neutral-800">
                <i className="fas fa-folder-open mr-3 rounded-lg bg-primary/10 p-2 text-primary"></i>
                Recently Accessed Materials
              </h3>
              <button type="button" onClick={() => navigate('/hrms/documents')} className="shrink-0 text-left text-xs font-bold uppercase tracking-wide text-primary hover:underline sm:text-right">View All</button>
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
                      <div className={`w-12 h-12 ${doc.mime_type?.includes('pdf') ? 'bg-red-50 text-red-500' : 'bg-primary/10 text-primary'} rounded-xl flex items-center justify-center text-xl mr-4 group-hover:scale-110 transition-transform duration-300 shadow-sm`}>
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

        {/* Right Column (Sidebar - 1/3 width) */}
        <div className="space-y-8">
          {/* Quick Actions */}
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

          {/* Birthdays Widget */}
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

          {/* Support / Help Card */}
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
