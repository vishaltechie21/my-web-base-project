import { useDashboardData } from '../../hooks/useDashboardData'
import { formatRoleLabel } from '../../utils/permissions'
import type { CrmUserProfile } from '../../types/user'
import type { DashboardMetrics } from '../../services/dashboardService'
import { useNavigate } from 'react-router-dom'

export default function Dashboard() {
  const { data: dashboardData, loading, error, user } = useDashboardData()

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          {/* Header Skeleton */}
          <div className="mb-8">
            <div className="bg-gray-200 rounded-lg p-6 h-24"></div>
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
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="bg-gray-100 px-6 py-4 h-16"></div>
                <div className="p-6">
                  <div className="h-48 rounded-xl bg-slate-100"></div>
                </div>
              </div>
            </div>
            <div>
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="bg-gray-100 px-6 py-4 h-16"></div>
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
        <h1 className="text-xl font-semibold text-gray-900 sm:text-2xl">Dashboard</h1>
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
        <h1 className="text-xl font-semibold text-gray-900 sm:text-2xl">Dashboard</h1>
        <div className="mt-4 rounded-lg bg-slate-50 p-4">
          <p className="text-sm text-gray-600">No dashboard data available</p>
        </div>
      </div>
    )
  }

  const { metrics, pipelineStages, recentTasks, recentLeads, teamMembers, systemAnalytics, systemActivity } = dashboardData

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-chart-line text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-gray-800 mb-2">Dashboard</h1>
            <p className="text-gray-600 text-lg">
              Welcome back, <span className="font-medium">{user?.name}</span> - {formatRoleLabel(user?.role || null)}
            </p>
          </div>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className={`grid grid-cols-1 gap-6 mb-8 ${
        user?.role === 'administrator' 
          ? 'sm:grid-cols-2 lg:grid-cols-4' 
          : 'sm:grid-cols-2 xl:grid-cols-4'
      }`}>
        {getMetricsCards(user?.role, metrics)}
      </div>

      {/* Main Content Grid */}
      {user?.role === 'administrator' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
          {/* System Analytics */}
          <div className="lg:col-span-2 h-full">
            <div className="bg-white p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  System Analytics
                </h2>
              </div>
              <div className="flex-1">
                <SystemAnalyticsChart data={systemAnalytics} />
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="h-full">
            <div className="bg-white p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Quick Actions
                </h2>
              </div>
              <div className="flex-1">
                <QuickActionsPanel />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
          {/* Pipeline Overview */}
          <div className="lg:col-span-2 h-full">
            <div className="bg-white p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  Pipeline Overview
                </h2>
              </div>
              <div className="flex-1">
                <PipelineChart stages={pipelineStages} />
              </div>
            </div>
          </div>

          {/* Tasks */}
          <div className="h-full">
            <div className="bg-white p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                  </svg>
                  Recent Tasks
                </h2>
              </div>
              <div className="flex-1 overflow-y-auto">
                <TasksList tasks={recentTasks} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recent System Activity - Only for Administrators */}
      {user?.role === 'administrator' && (
        <div className="mb-8">
          <div className="bg-white p-6 rounded-lg shadow-lg border">
            <div className="mb-6">
              <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Recent System Activity
              </h2>
            </div>
            <div>
              <RecentSystemActivity data={systemActivity} />
            </div>
          </div>
        </div>
      )}

      {/* Role-specific sections */}
      {getRoleSpecificSections(user?.role, teamMembers, recentLeads)}
    </div>
  )
}

function StatCard({ title, value, icon, gradient }: { 
  title: string
  value: string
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
    <div className="bg-white p-6 rounded-lg shadow-lg border">
      <div className="flex items-center">
        <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mr-4">
          <div className="text-xl text-primary">{icon}</div>
        </div>
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
        </div>
      </div>
    </div>
  )
}

function PipelineChart({ stages }: { stages: Array<{ stage: string; count: number; percentage: number; color: string }> }) {
  const total = stages.reduce((sum, stage) => sum + stage.count, 0)
  
  if (total === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-gray-50 flex items-center justify-center border border-gray-200 rounded-lg">
          <div className="text-center">
            <svg className="w-12 h-12 text-slate-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p className="text-gray-600 font-medium">No pipeline data available</p>
            <p className="text-slate-400 text-sm mt-1">Start adding leads to see your pipeline</p>
          </div>
        </div>
      </div>
    )
  }

  const stageColors = {
    'Not Contacted': 'bg-gray-400',
    'Attempted to Contact': 'bg-yellow-400',
    'Contacted': 'bg-blue-400',
    'Qualified': 'bg-green-400',
    'Unqualified': 'bg-red-400',
    'Lost Lead': 'bg-gray-500'
  }

  return (
    <div className="h-full flex flex-col">
      {/* Bar Chart */}
      <div className="flex-1 bg-gray-50 p-6 flex items-end space-x-3 border border-gray-200 rounded-lg">
        {stages.map((stage) => {
          const height = Math.max((stage.count / total) * 100, 8)
          const colorClass = stageColors[stage.stage as keyof typeof stageColors] || 'bg-gray-400'
          
          return (
            <div key={stage.stage} className="flex-1 flex flex-col items-center">
              <div 
                className={`w-full rounded-t ${colorClass}`}
                style={{ height: `${height}%` }}
                title={`${stage.stage}: ${stage.count} leads (${stage.percentage}%)`}
              >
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
          const colorClass = stageColors[stage.stage as keyof typeof stageColors] || 'bg-gray-400'
          return (
            <div key={stage.stage} className="flex items-center space-x-3 p-2">
              <div className={`w-4 h-4 rounded-full ${colorClass}`} />
              <span className="text-sm text-gray-700 font-medium truncate">{stage.stage}</span>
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
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
        </div>
        <p className="text-gray-600 font-medium">No tasks available</p>
        <p className="text-slate-400 text-sm mt-1">Tasks will appear here as leads are processed</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {tasks.map((task) => (
        <div key={task.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="font-semibold text-gray-800">{task.title}</div>
              <div className="flex items-center mt-2 space-x-3">
                <div className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                  task.priority === 'High' ? 'bg-orange-100 text-orange-700' : 
                  task.priority === 'Urgent' ? 'bg-red-100 text-red-700' : 
                  'bg-slate-100 text-gray-600'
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
              'bg-slate-100 text-slate-700'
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
        <div key={member.id} className="bg-gray-50 rounded-lg p-4 border border-gray-200">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 bg-gray-500 rounded-full flex items-center justify-center">
              <span className="text-white font-bold text-lg">
                {member.name.split(' ').map(n => n[0]).join('').toUpperCase()}
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-gray-800 truncate">{member.name}</div>
              <div className="text-xs text-gray-500 truncate">{member.email}</div>
              <div className="flex items-center mt-1 space-x-2">
                <span className="text-xs text-gray-600 font-medium">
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
    <div className="overflow-hidden rounded-lg border border-gray-200">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Name</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Company</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Status</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-slate-700 uppercase tracking-wider">Created</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-slate-100">
            {leads.map((lead, index) => (
              <tr key={lead.id} className={`${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="w-8 h-8 bg-gray-400 rounded-full flex items-center justify-center mr-3">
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
                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600 font-medium">
                  {lead.company || 'N/A'}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full ${
                    lead.status === 'Qualified' ? 'bg-emerald-100 text-emerald-800' :
                    lead.status === 'Contacted' ? 'bg-blue-100 text-blue-800' :
                    lead.status === 'Unqualified' ? 'bg-red-100 text-red-800' :
                    lead.status === 'Lost Lead' ? 'bg-gray-100 text-gray-800' :
                    'bg-slate-100 text-slate-800'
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
            value={metrics.deals.total.toLocaleString()} 
            icon="🏢"
            gradient="info"
          />
          <StatCard 
            title="Total Sub Admins" 
            value={metrics.revenue.total.toLocaleString()} 
            icon="👨‍💼"
            gradient="success"
          />
          <StatCard 
            title="Total Users" 
            value={metrics.activities.total.toLocaleString()} 
            icon="👥"
            gradient="primary"
          />
          <StatCard 
            title="Total Leads" 
            value={metrics.leads.total.toLocaleString()} 
            icon="📊"
            gradient="warning"
          />
        </>
      )
    
    case 'super_admin':
      return (
        <>
          <StatCard 
            title="Leads" 
            value={metrics.leads.total.toLocaleString()} 
            icon="👥"
            gradient="info"
          />
          <StatCard 
            title="Deals" 
            value={metrics.deals.total.toLocaleString()} 
            icon="🤝"
            gradient="success"
          />
          <StatCard 
            title="Revenue" 
            value={`$${(metrics.revenue.total / 1000).toFixed(1)}k`} 
            icon="💰"
            gradient="primary"
          />
          <StatCard 
            title="Activities" 
            value={metrics.activities.total.toLocaleString()} 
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
            icon="👥"
            gradient="info"
          />
          <StatCard 
            title="Team Deals" 
            value={metrics.deals.total.toLocaleString()} 
            icon="🤝"
            gradient="success"
          />
          <StatCard 
            title="Team Revenue" 
            value={`$${(metrics.revenue.total / 1000).toFixed(1)}k`} 
            icon="💰"
            gradient="primary"
          />
          <StatCard 
            title="Team Activities" 
            value={metrics.activities.total.toLocaleString()} 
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
            icon="👥"
            gradient="info"
          />
          <StatCard 
            title="My Deals" 
            value={metrics.deals.total.toLocaleString()} 
            icon="🤝"
            gradient="success"
          />
          <StatCard 
            title="My Revenue" 
            value={`$${(metrics.revenue.total / 1000).toFixed(1)}k`} 
            icon="💰"
            gradient="primary"
          />
          <StatCard 
            title="My Activities" 
            value={metrics.activities.total.toLocaleString()} 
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
      return null
    
    case 'super_admin':
      return (
        <>
          {/* Team Overview for Super Admin */}
          {teamMembers && teamMembers.length > 0 && (
            <div className="mb-8">
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
              <div className="bg-white p-6 rounded-lg shadow-lg border">
                <div className="mb-6">
                  <h2 className="text-lg font-semibold text-gray-900 flex items-center">
                    <svg className="w-5 h-5 mr-2 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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

// System Analytics Chart Component
function SystemAnalyticsChart({ data }: { data?: Array<{ month: string; organizations: number; subAdmins: number; users: number; leads: number }> }) {
  // Use real data if available, otherwise show empty state
  if (!data || data.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-gray-50 p-6 border border-gray-200 rounded-lg min-h-[300px] flex items-center justify-center">
          <div className="text-center">
            <svg className="w-12 h-12 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p className="text-gray-600 font-medium">No analytics data available</p>
            <p className="text-gray-400 text-sm mt-1">Data will appear as organizations and users are created</p>
          </div>
        </div>
      </div>
    )
  }

  const maxValue = Math.max(...data.map(d => Math.max(d.organizations, d.subAdmins, d.users, d.leads)))

  return (
    <div className="h-full flex flex-col">
      {/* Chart */}
      <div className="flex-1 bg-gray-50 p-6 border border-gray-200 rounded-lg min-h-[300px]">
        <div className="h-full flex items-end space-x-3">
          {data.map((item, index) => (
            <div key={item.month} className="flex-1 flex flex-col items-center h-full">
              <div className="w-full flex flex-col space-y-1 mb-2 h-full justify-end">
                <div 
                  className="w-full bg-blue-400 rounded-t min-h-[4px]"
                  style={{ height: `${Math.max((item.organizations / maxValue) * 200, 8)}px` }}
                  title={`Organizations: ${item.organizations}`}
                ></div>
                <div 
                  className="w-full bg-orange-400 rounded-t min-h-[4px]"
                  style={{ height: `${Math.max((item.subAdmins / maxValue) * 200, 8)}px` }}
                  title={`Sub Admins: ${item.subAdmins}`}
                ></div>
                <div 
                  className="w-full bg-green-400 rounded-t min-h-[4px]"
                  style={{ height: `${Math.max((item.users / maxValue) * 200, 8)}px` }}
                  title={`Users: ${item.users}`}
                ></div>
                <div 
                  className="w-full bg-purple-400 rounded-t min-h-[4px]"
                  style={{ height: `${Math.max((item.leads / maxValue) * 200, 8)}px` }}
                  title={`Leads: ${item.leads}`}
                ></div>
              </div>
              <div className="text-xs text-gray-600 font-medium mt-2">{item.month}</div>
            </div>
          ))}
        </div>
      </div>
      
      {/* Legend */}
      <div className="mt-4 flex justify-center space-x-4">
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 bg-blue-400 rounded"></div>
          <span className="text-sm text-gray-600">Organizations</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 bg-orange-400 rounded"></div>
          <span className="text-sm text-gray-600">Sub Admins</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 bg-green-400 rounded"></div>
          <span className="text-sm text-gray-600">Users</span>
        </div>
        <div className="flex items-center space-x-2">
          <div className="w-3 h-3 bg-purple-400 rounded"></div>
          <span className="text-sm text-gray-600">Leads</span>
        </div>
      </div>
    </div>
  )
}

// Quick Actions Panel Component
function QuickActionsPanel() {
  const navigate = useNavigate()

  const actions = [
    {
      title: 'Create Organization',
      description: 'Add a new organization',
      icon: '🏢',
      onClick: () => navigate('/organizations/new'),
      color: 'bg-blue-50 hover:bg-blue-100 border-blue-200'
    },
    {
      title: 'Manage Organizations',
      description: 'View all organizations',
      icon: '📋',
      onClick: () => navigate('/organizations'),
      color: 'bg-green-50 hover:bg-green-100 border-green-200'
    },
    {
      title: 'User Management',
      description: 'Manage system users',
      icon: '👥',
      onClick: () => navigate('/user-management/sub-admins'),
      color: 'bg-purple-50 hover:bg-purple-100 border-purple-200'
    }
  ]

  return (
    <div className="space-y-3">
      {actions.map((action, index) => (
        <button
          key={index}
          onClick={action.onClick}
          className={`w-full p-4 rounded-lg border transition-colors duration-200 ${action.color}`}
        >
          <div className="flex items-center space-x-3">
            <div className="text-2xl">{action.icon}</div>
            <div className="text-left">
              <div className="font-semibold text-gray-800">{action.title}</div>
              <div className="text-sm text-gray-600">{action.description}</div>
            </div>
          </div>
        </button>
      ))}
    </div>
  )
}

// Recent System Activity Component
function RecentSystemActivity({ data }: { data?: Array<{ id: string; message: string; timestamp: string; icon: string; color: string }> }) {
  // Use real data if available, otherwise show empty state
  if (!data || data.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-8 h-8 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <p className="text-gray-600 font-medium">No recent activity</p>
        <p className="text-gray-400 text-sm mt-1">Activity will appear as leads are imported</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {data.map((activity) => (
        <div key={activity.id} className="flex items-start space-x-3 p-3 bg-gray-50 rounded-lg">
          <div className={`text-lg ${activity.color}`}>{activity.icon}</div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-800">{activity.message}</p>
            <p className="text-xs text-gray-500">{activity.timestamp}</p>
          </div>
        </div>
      ))}
    </div>
  )
}