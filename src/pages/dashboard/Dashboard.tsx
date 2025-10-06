import { useDashboardData } from '../../hooks/useDashboardData'
import { formatRoleLabel } from '../../utils/permissions'
import { SuperAdminsList } from '../../components/SuperAdminsList'
import type { CrmUserProfile } from '../../types/user'
import type { DashboardMetrics } from '../../services/dashboardService'

export default function Dashboard() {
  const { data: dashboardData, loading, error, user } = useDashboardData()

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="bg-gradient-to-r from-purple-200 to-purple-300 rounded-2xl p-6 h-24"></div>
          </div>
          
          {/* Metrics Cards Skeleton */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4 mb-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-slate-200 to-slate-300 p-6 h-32"></div>
              </div>
            ))}
          </div>
          
          {/* Main Content Skeleton */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
            <div className="lg:col-span-2">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-100 to-purple-200 px-6 py-4 h-16"></div>
                <div className="p-6">
                  <div className="h-48 rounded-xl bg-slate-100"></div>
                </div>
              </div>
            </div>
            <div>
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-100 to-purple-200 px-6 py-4 h-16"></div>
                <div className="p-6 space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-16 bg-slate-100 rounded-xl"></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Dashboard</h1>
        <div className="mt-4 rounded-lg bg-red-50 p-4">
          <div className="flex">
            <div className="ml-3">
              <h3 className="text-sm font-medium text-red-800">Error loading dashboard</h3>
              <div className="mt-2 text-sm text-red-700">{error}</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!dashboardData) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">Dashboard</h1>
        <div className="mt-4 rounded-lg bg-slate-50 p-4">
          <p className="text-sm text-slate-600">No dashboard data available</p>
        </div>
      </div>
    )
  }

  const { metrics, pipelineStages, recentTasks, recentLeads, teamMembers } = dashboardData

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="bg-gradient-primary-header p-8 relative">
            {/* Background Pattern */}
            <div className="absolute inset-0 opacity-10">
              <div className="absolute top-0 right-0 w-64 h-64 bg-white rounded-full -translate-y-32 translate-x-32"></div>
              <div className="absolute bottom-0 left-0 w-48 h-48 bg-white rounded-full translate-y-24 -translate-x-24"></div>
              <div className="absolute top-1/2 left-1/2 w-32 h-32 bg-white rounded-full -translate-x-16 -translate-y-16"></div>
            </div>
            
            <div className="relative z-10 flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold text-white mb-2">Dashboard</h1>
                {user && (
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
                      <span className="text-white text-sm font-semibold">
                        {user.name.split(' ').map(n => n[0]).join('').toUpperCase()}
                      </span>
                    </div>
                <p className="text-white/80 text-lg">
                  Welcome back, <span className="font-semibold text-white">{user.name}</span>
                </p>
                <div className="px-3 py-1 bg-white/20 rounded-full">
                  <span className="text-white text-sm font-medium">{formatRoleLabel(user.role)}</span>
                </div>
                  </div>
                )}
              </div>
              
              <div className="hidden sm:flex items-center space-x-4">
                <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center backdrop-blur-sm">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className={`grid grid-cols-1 gap-6 mb-8 ${
        user?.role === 'administrator' 
          ? 'sm:grid-cols-2 lg:grid-cols-3' 
          : 'sm:grid-cols-2 xl:grid-cols-4'
      }`}>
        {getMetricsCards(user?.role, metrics)}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        {/* Pipeline Overview */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
              <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                Pipeline Overview
              </h2>
            </div>
            <div className="p-6">
              <PipelineChart stages={pipelineStages} />
            </div>
          </div>
        </div>

        {/* Tasks */}
        <div>
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
              <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
                Recent Tasks
              </h2>
            </div>
            <div className="p-6">
              <TasksList tasks={recentTasks} />
            </div>
          </div>
        </div>
      </div>

      {/* Role-specific sections */}
      {getRoleSpecificSections(user?.role, teamMembers, recentLeads)}
    </div>
  )
}

function StatCard({ title, value, trend, trendColor, icon, gradient }: { 
  title: string
  value: string
  trend: string
  trendColor: string
  icon: string
  gradient: string
}) {
  const getGradientClass = (gradient: string) => {
    switch (gradient) {
      case 'primary': return 'bg-gradient-primary'
      case 'primary-light': return 'bg-gradient-primary-light'
      case 'success': return 'bg-gradient-to-r from-emerald-500 to-emerald-600'
      case 'info': return 'bg-gradient-to-r from-blue-500 to-blue-600'
      case 'warning': return 'bg-gradient-to-r from-orange-500 to-orange-600'
      default: return 'bg-gradient-primary'
    }
  }

  return (
    <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden hover:shadow-xl transition-all duration-300 group">
      <div className={`${getGradientClass(gradient)} p-6 text-white relative overflow-hidden`}>
        <div className="absolute top-0 right-0 w-20 h-20 bg-white/10 rounded-full -translate-y-10 translate-x-10"></div>
        <div className="absolute bottom-0 left-0 w-16 h-16 bg-white/10 rounded-full translate-y-8 -translate-x-8"></div>
        
        <div className="relative z-10">
          <div className="flex items-center justify-between mb-4">
            <div className="text-2xl">{icon}</div>
            <div className={`text-sm font-medium px-2 py-1 rounded-full bg-white/20 ${trendColor === 'text-emerald-600' ? 'text-emerald-100' : trendColor === 'text-red-500' ? 'text-red-100' : 'text-slate-100'}`}>
              {trend}
            </div>
          </div>
          
          <div className="text-3xl font-bold mb-1">{value}</div>
          <div className="text-white/90 text-sm font-medium">{title}</div>
        </div>
      </div>
    </div>
  )
}

function PipelineChart({ stages }: { stages: Array<{ stage: string; count: number; percentage: number; color: string }> }) {
  const total = stages.reduce((sum, stage) => sum + stage.count, 0)
  
  if (total === 0) {
    return (
      <div className="h-64 rounded-xl bg-gradient-to-br from-purple-50 to-purple-100 flex items-center justify-center border-2 border-dashed border-purple-200">
        <div className="text-center">
          <svg className="w-12 h-12 text-purple-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
          <p className="text-purple-600 font-medium">No pipeline data available</p>
          <p className="text-purple-400 text-sm mt-1">Start adding leads to see your pipeline</p>
        </div>
      </div>
    )
  }

  const stageColors = {
    'Not Contacted': 'from-slate-400 to-slate-500',
    'Attempted to Contact': 'from-yellow-400 to-yellow-500',
    'Contacted': 'from-blue-400 to-blue-500',
    'Qualified': 'from-emerald-400 to-emerald-500',
    'Unqualified': 'from-red-400 to-red-500',
    'Lost Lead': 'from-gray-400 to-gray-500'
  }

  return (
    <div>
      {/* Bar Chart */}
      <div className="h-48 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 p-6 flex items-end space-x-3 border border-slate-200">
        {stages.map((stage) => {
          const height = Math.max((stage.count / total) * 100, 8)
          const colorClass = stageColors[stage.stage as keyof typeof stageColors] || 'from-slate-400 to-slate-500'
          
          return (
            <div key={stage.stage} className="flex-1 flex flex-col items-center group">
              <div 
                className={`w-full rounded-t-lg bg-gradient-to-t ${colorClass} transition-all duration-500 hover:scale-105 cursor-pointer shadow-lg hover:shadow-xl`}
                style={{ height: `${height}%` }}
                title={`${stage.stage}: ${stage.count} leads (${stage.percentage}%)`}
              >
                <div className="h-full flex items-end justify-center p-2">
                  <span className="text-white text-xs font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                    {stage.count}
                  </span>
                </div>
              </div>
              <div className="mt-3 text-center">
                <div className="text-lg font-bold text-slate-800">{stage.count}</div>
                <div className="text-xs text-slate-500 font-medium">{stage.percentage}%</div>
              </div>
            </div>
          )
        })}
      </div>
      
      {/* Legend */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stages.map((stage) => {
          const colorClass = stageColors[stage.stage as keyof typeof stageColors] || 'from-slate-400 to-slate-500'
          return (
            <div key={stage.stage} className="flex items-center space-x-3 p-2 rounded-lg hover:bg-slate-50 transition-colors">
              <div className={`w-4 h-4 rounded-full bg-gradient-to-r ${colorClass} shadow-sm`} />
              <span className="text-sm text-slate-700 font-medium truncate">{stage.stage}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TasksList({ tasks }: { tasks: Array<{ id: string; title: string; priority: string; dueDate: string | null; status: string }> }) {
  if (tasks.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </div>
        <p className="text-purple-600 font-medium">No tasks available</p>
        <p className="text-purple-400 text-sm mt-1">Tasks will appear here as leads are processed</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {tasks.map((task) => (
        <div key={task.id} className="bg-gradient-to-r from-slate-50 to-slate-100 rounded-xl p-4 hover:from-purple-50 hover:to-purple-100 transition-all duration-300 border border-slate-200 hover:border-purple-200 group">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="font-semibold text-slate-800 group-hover:text-purple-800 transition-colors">{task.title}</div>
              <div className="flex items-center mt-2 space-x-3">
                <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                  task.priority === 'High' ? 'bg-orange-100 text-orange-700' : 
                  task.priority === 'Urgent' ? 'bg-red-100 text-red-700' : 
                  'bg-slate-100 text-slate-600'
                }`}>
                  <div className={`w-2 h-2 rounded-full mr-1 ${
                    task.priority === 'High' ? 'bg-orange-500' : 
                    task.priority === 'Urgent' ? 'bg-red-500' : 
                    'bg-slate-400'
                  }`}></div>
                  {task.priority}
                </div>
                {task.dueDate && (
                  <div className="text-xs text-slate-500">
                    Due: {new Date(task.dueDate).toLocaleDateString()}
                  </div>
                )}
              </div>
            </div>
            <div className={`px-3 py-1 rounded-full text-xs font-semibold ${
              task.status === 'completed' ? 'bg-emerald-100 text-emerald-700' :
              task.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
              'bg-purple-100 text-purple-700'
            }`}>
              {task.status.replace('_', ' ')}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function TeamMembersList({ members }: { members: Array<{ id: string; name: string; email: string; role: string; status: string }> }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {members.map((member) => (
        <div key={member.id} className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-xl p-4 hover:from-purple-50 hover:to-purple-100 transition-all duration-300 border border-slate-200 hover:border-purple-200 group">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-purple-600 rounded-full flex items-center justify-center shadow-lg group-hover:shadow-xl transition-shadow">
              <span className="text-white font-bold text-lg">
                {member.name.split(' ').map(n => n[0]).join('').toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-800 group-hover:text-purple-800 transition-colors truncate">{member.name}</div>
              <div className="text-xs text-slate-500 truncate">{member.email}</div>
              <div className="flex items-center mt-1 space-x-2">
                <span className="text-xs text-purple-600 font-medium">
                  {formatRoleLabel(member.role as CrmUserProfile['role'])}
                </span>
                <div className={`w-2 h-2 rounded-full ${
                  member.status === 'active' ? 'bg-emerald-500' : 
                  member.status === 'inactive' ? 'bg-slate-400' : 
                  'bg-red-500'
                }`}></div>
                <span className="text-xs text-slate-500 capitalize">{member.status}</span>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function RecentLeadsList({ leads }: { leads: Array<{ id: string; full_name: string | null; company: string | null; email: string | null; status: string | null; created_at: string }> }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-gradient-to-r from-purple-50 to-purple-100">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-semibold text-purple-700 uppercase tracking-wider">Name</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-purple-700 uppercase tracking-wider">Company</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-purple-700 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-purple-700 uppercase tracking-wider">Created</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {leads.map((lead, index) => (
              <tr key={lead.id} className={`hover:bg-gradient-to-r hover:from-purple-50 hover:to-purple-100 transition-all duration-200 ${index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}`}>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="w-8 h-8 bg-gradient-to-br from-purple-400 to-purple-500 rounded-full flex items-center justify-center mr-3">
                      <span className="text-white text-xs font-bold">
                        {(lead.full_name || 'N/A').split(' ').map(n => n[0]).join('').toUpperCase()}
                      </span>
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-800">{lead.full_name || 'N/A'}</div>
                      {lead.email && (
                        <div className="text-xs text-slate-500">{lead.email}</div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 font-medium">
                  {lead.company || 'N/A'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${
                    lead.status === 'Qualified' ? 'bg-emerald-100 text-emerald-800' :
                    lead.status === 'Contacted' ? 'bg-blue-100 text-blue-800' :
                    lead.status === 'Unqualified' ? 'bg-red-100 text-red-800' :
                    lead.status === 'Lost Lead' ? 'bg-gray-100 text-gray-800' :
                    'bg-purple-100 text-purple-800'
                  }`}>
                    {lead.status || 'Not Contacted'}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                  {new Date(lead.created_at).toLocaleDateString()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function getMetricsCards(userRole: string | null | undefined, metrics: DashboardMetrics) {
  switch (userRole) {
    case 'administrator':
      return (
        <>
          <StatCard 
            title="Total Organizations" 
            value={metrics.leads.total.toLocaleString()} 
            trend={`${metrics.leads.trendDirection === 'up' ? '▲' : metrics.leads.trendDirection === 'down' ? '▼' : '—'} ${metrics.leads.trend}%`}
            trendColor={metrics.leads.trendDirection === 'up' ? 'text-emerald-600' : metrics.leads.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="🏢"
            gradient="info"
          />
          <StatCard 
            title="Total Sub Admins" 
            value={metrics.deals.total.toLocaleString()} 
            trend={`${metrics.deals.trendDirection === 'up' ? '▲' : metrics.deals.trendDirection === 'down' ? '▼' : '—'} ${metrics.deals.trend}%`}
            trendColor={metrics.deals.trendDirection === 'up' ? 'text-emerald-600' : metrics.deals.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="👨‍💼"
            gradient="success"
          />
          <StatCard 
            title="Total Users" 
            value={metrics.revenue.total.toLocaleString()} 
            trend={`${metrics.revenue.trendDirection === 'up' ? '▲' : metrics.revenue.trendDirection === 'down' ? '▼' : '—'} ${metrics.revenue.trend}%`}
            trendColor={metrics.revenue.trendDirection === 'up' ? 'text-emerald-600' : metrics.revenue.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="👥"
            gradient="primary"
          />
        </>
      )
    
    case 'super_admin':
      return (
        <>
          <StatCard 
            title="Leads" 
            value={metrics.leads.total.toLocaleString()} 
            trend={`${metrics.leads.trendDirection === 'up' ? '▲' : metrics.leads.trendDirection === 'down' ? '▼' : '—'} ${metrics.leads.trend}%`}
            trendColor={metrics.leads.trendDirection === 'up' ? 'text-emerald-600' : metrics.leads.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="👥"
            gradient="info"
          />
          <StatCard 
            title="Deals" 
            value={metrics.deals.total.toLocaleString()} 
            trend={`${metrics.deals.trendDirection === 'up' ? '▲' : metrics.deals.trendDirection === 'down' ? '▼' : '—'} ${metrics.deals.trend}%`}
            trendColor={metrics.deals.trendDirection === 'up' ? 'text-emerald-600' : metrics.deals.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="🤝"
            gradient="success"
          />
          <StatCard 
            title="Revenue" 
            value={`$${(metrics.revenue.total / 1000).toFixed(1)}k`} 
            trend={`${metrics.revenue.trendDirection === 'up' ? '▲' : metrics.revenue.trendDirection === 'down' ? '▼' : '—'} ${metrics.revenue.trend}%`}
            trendColor={metrics.revenue.trendDirection === 'up' ? 'text-emerald-600' : metrics.revenue.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="💰"
            gradient="primary"
          />
          <StatCard 
            title="Activities" 
            value={metrics.activities.total.toLocaleString()} 
            trend={`${metrics.activities.trendDirection === 'up' ? '▲' : metrics.activities.trendDirection === 'down' ? '▼' : '—'} ${metrics.activities.trend}%`}
            trendColor={metrics.activities.trendDirection === 'up' ? 'text-emerald-600' : metrics.activities.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="⚡"
            gradient="warning"
          />
        </>
      )
    
    case 'sub_admin':
      return (
        <>
          <StatCard 
            title="Team Leads" 
            value={metrics.leads.total.toLocaleString()} 
            trend={`${metrics.leads.trendDirection === 'up' ? '▲' : metrics.leads.trendDirection === 'down' ? '▼' : '—'} ${metrics.leads.trend}%`}
            trendColor={metrics.leads.trendDirection === 'up' ? 'text-emerald-600' : metrics.leads.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="👥"
            gradient="info"
          />
          <StatCard 
            title="Team Deals" 
            value={metrics.deals.total.toLocaleString()} 
            trend={`${metrics.deals.trendDirection === 'up' ? '▲' : metrics.deals.trendDirection === 'down' ? '▼' : '—'} ${metrics.deals.trend}%`}
            trendColor={metrics.deals.trendDirection === 'up' ? 'text-emerald-600' : metrics.deals.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="🤝"
            gradient="success"
          />
          <StatCard 
            title="Team Revenue" 
            value={`$${(metrics.revenue.total / 1000).toFixed(1)}k`} 
            trend={`${metrics.revenue.trendDirection === 'up' ? '▲' : metrics.revenue.trendDirection === 'down' ? '▼' : '—'} ${metrics.revenue.trend}%`}
            trendColor={metrics.revenue.trendDirection === 'up' ? 'text-emerald-600' : metrics.revenue.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="💰"
            gradient="primary"
          />
          <StatCard 
            title="Team Activities" 
            value={metrics.activities.total.toLocaleString()} 
            trend={`${metrics.activities.trendDirection === 'up' ? '▲' : metrics.activities.trendDirection === 'down' ? '▼' : '—'} ${metrics.activities.trend}%`}
            trendColor={metrics.activities.trendDirection === 'up' ? 'text-emerald-600' : metrics.activities.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="⚡"
            gradient="warning"
          />
        </>
      )
    
    case 'user':
    default:
      return (
        <>
          <StatCard 
            title="My Leads" 
            value={metrics.leads.total.toLocaleString()} 
            trend={`${metrics.leads.trendDirection === 'up' ? '▲' : metrics.leads.trendDirection === 'down' ? '▼' : '—'} ${metrics.leads.trend}%`}
            trendColor={metrics.leads.trendDirection === 'up' ? 'text-emerald-600' : metrics.leads.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="👥"
            gradient="info"
          />
          <StatCard 
            title="My Deals" 
            value={metrics.deals.total.toLocaleString()} 
            trend={`${metrics.deals.trendDirection === 'up' ? '▲' : metrics.deals.trendDirection === 'down' ? '▼' : '—'} ${metrics.deals.trend}%`}
            trendColor={metrics.deals.trendDirection === 'up' ? 'text-emerald-600' : metrics.deals.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="🤝"
            gradient="success"
          />
          <StatCard 
            title="My Revenue" 
            value={`$${(metrics.revenue.total / 1000).toFixed(1)}k`} 
            trend={`${metrics.revenue.trendDirection === 'up' ? '▲' : metrics.revenue.trendDirection === 'down' ? '▼' : '—'} ${metrics.revenue.trend}%`}
            trendColor={metrics.revenue.trendDirection === 'up' ? 'text-emerald-600' : metrics.revenue.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="💰"
            gradient="primary"
          />
          <StatCard 
            title="My Activities" 
            value={metrics.activities.total.toLocaleString()} 
            trend={`${metrics.activities.trendDirection === 'up' ? '▲' : metrics.activities.trendDirection === 'down' ? '▼' : '—'} ${metrics.activities.trend}%`}
            trendColor={metrics.activities.trendDirection === 'up' ? 'text-emerald-600' : metrics.activities.trendDirection === 'down' ? 'text-red-500' : 'text-slate-500'}
            icon="⚡"
            gradient="warning"
          />
        </>
      )
  }
}

function getRoleSpecificSections(userRole: string | null | undefined, teamMembers: any, recentLeads: any) {
  switch (userRole) {
    case 'administrator':
      return (
        <>
          {/* Super Admins (Organizations) for Administrator */}
          {teamMembers && teamMembers.length > 0 && (
            <div className="mb-8">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
                  <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                    </svg>
                    Super Admins (Organizations)
                  </h2>
                </div>
                <div className="p-6">
                  <SuperAdminsList members={teamMembers} />
                </div>
              </div>
            </div>
          )}
        </>
      )
    
    case 'super_admin':
      return (
        <>
          {/* Team Overview for Super Admin */}
          {teamMembers && teamMembers.length > 0 && (
            <div className="mb-8">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
                  <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    Team Overview
                  </h2>
                </div>
                <div className="p-6">
                  <TeamMembersList members={teamMembers} />
                </div>
              </div>
            </div>
          )}
          
          {/* Recent Leads for Super Admin */}
          {recentLeads.length > 0 && (
            <div className="mb-8">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
                  <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                    </svg>
                    Recent Leads
                  </h2>
                </div>
                <div className="p-6">
                  <RecentLeadsList leads={recentLeads} />
                </div>
              </div>
            </div>
          )}
        </>
      )
    
    case 'sub_admin':
      return (
        <>
          {/* Team Members for Sub Admin */}
          {teamMembers && teamMembers.length > 0 && (
            <div className="mb-8">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
                  <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                    My Team
                  </h2>
                </div>
                <div className="p-6">
                  <TeamMembersList members={teamMembers} />
                </div>
              </div>
            </div>
          )}
          
          {/* Recent Leads for Sub Admin */}
          {recentLeads.length > 0 && (
            <div className="mb-8">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
                  <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                    </svg>
                    Team Leads
                  </h2>
                </div>
                <div className="p-6">
                  <RecentLeadsList leads={recentLeads} />
                </div>
              </div>
            </div>
          )}
        </>
      )
    
    case 'user':
    default:
      return (
        <>
          {/* Recent Leads for User */}
          {recentLeads.length > 0 && (
            <div className="mb-8">
              <div className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
                <div className="bg-gradient-to-r from-purple-50 to-purple-100 px-6 py-4 border-b border-purple-200">
                  <h2 className="text-lg font-semibold text-purple-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
                    </svg>
                    My Leads
                  </h2>
                </div>
                <div className="p-6">
                  <RecentLeadsList leads={recentLeads} />
                </div>
              </div>
            </div>
          )}
        </>
      )
  }
}

