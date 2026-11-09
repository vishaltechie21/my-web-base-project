import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '@core/supabase/client'
import { TaskService } from '@crm/activities/api/taskService'
import type { TaskWithDetails } from '@crm/activities/types'
import type { CrmUserProfile } from '@shared/types/user'
import { mapToCrmUserProfile } from '@shared/types/user'
import { formatRoleLabel } from '@shared/utils/permissions'
import { formatDate } from '@shared/utils/dateFormat'
import { 
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts'
import { StatCard } from '@shared/components/StatCards'
import Loader from '@shared/components/Loader'
import { useProfile } from '@shared/hooks/useProfile'
import { taskBelongsToUser } from '@crm/dashboard/utils/taskPerformance'

const COLORS = {
  primary: 'var(--color-primary)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning)',
  error: 'var(--color-error)',
  info: 'var(--color-info)',
  neutral: 'var(--color-neutral-400)',
}

export default function AgentPerformanceReport() {
  const { agentId } = useParams<{ agentId: string }>()
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [agent, setAgent] = useState<CrmUserProfile | null>(null)
  const [tasks, setTasks] = useState<TaskWithDetails[]>([])
  const [activeTab, setActiveTab] = useState<'all' | 'open' | 'closed'>('open')

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['totalTasks', 'completed', 'openTasks', 'completionRate'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`agent_report_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['totalTasks', 'completed', 'openTasks', 'completionRate']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading agent report metrics card order:', e)
        }
      }
      setCardOrder(['totalTasks', 'completed', 'openTasks', 'completionRate'])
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
      localStorage.setItem(`agent_report_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Security Check: Agents can only see their own reports
  const isAuthorized = useMemo(() => {
    if (!profile) return true // Let loading handle it
    if (profile.role === 'agent' && profile.id !== agentId) return false
    return true
  }, [profile, agentId])

  const loadData = useCallback(async () => {
    if (!agentId || !profile) return
    setLoading(true)
    try {
      // 1. Fetch agent profile
      const { data: agentData, error: agentError } = await supabase
        .from('users')
        .select('*')
        .eq('id', agentId)
        .single()

      if (agentError) throw agentError
      setAgent(mapToCrmUserProfile(agentData))

      // 2. Fetch tasks visible to the viewer, then scope to this agent
      const organizationId =
        profile.role === 'organization' ? profile.id : profile.organization_id || undefined
      const scopedTasks = await TaskService.getTasksForUser(
        profile.id,
        profile.role,
        organizationId
      )
      setTasks(scopedTasks.filter((task) => taskBelongsToUser(task, agentId)))
    } catch (error) {
      console.error('Error loading agent report:', error)
    } finally {
      setLoading(false)
    }
  }, [agentId, profile])

  useEffect(() => {
    loadData()
  }, [loadData])

  const stats = useMemo(() => {
    const total = tasks.length
    const open = tasks.filter(t => t.task_metadata.task_status === 'open').length
    const closed = tasks.filter(t => t.task_metadata.task_status === 'closed').length
    const completionRate = total > 0 ? (closed / total) * 100 : 0

    const types: Record<string, number> = { call: 0, meeting: 0, email: 0 }
    const priorities: Record<string, number> = { high: 0, normal: 0, low: 0, urgent: 0 }
    
    const trendMap: Record<string, { created: number; completed: number }> = {}
    const now = new Date()
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dateStr = d.toISOString().split('T')[0]
      trendMap[dateStr] = { created: 0, completed: 0 }
    }

    tasks.forEach(task => {
      const m = task.task_metadata
      if (m.task_type) types[m.task_type] = (types[m.task_type] || 0) + 1
      if (m.task_priority) priorities[m.task_priority] = (priorities[m.task_priority] || 0) + 1
      
      const createdDate = task.created_at.split('T')[0]
      if (trendMap[createdDate]) trendMap[createdDate].created++
      
      if (m.task_status === 'closed' && m.completed_at) {
        const completedDate = m.completed_at.split('T')[0]
        if (trendMap[completedDate]) trendMap[completedDate].completed++
      }
    })

    return {
      total,
      open,
      closed,
      completionRate,
      breakdownByType: Object.entries(types).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value })),
      breakdownByPriority: Object.entries(priorities).map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value })),
      trend: Object.entries(trendMap).map(([date, counts]) => ({ date, ...counts }))
    }
  }, [tasks])

  const filteredTasks = useMemo(() => {
    if (activeTab === 'all') return tasks
    return tasks.filter(t => t.task_metadata.task_status === (activeTab === 'open' ? 'open' : 'closed'))
  }, [tasks, activeTab])

  const paginatedTasks = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize
    return filteredTasks.slice(startIndex, startIndex + pageSize)
  }, [filteredTasks, currentPage, pageSize])

  const totalPages = Math.ceil(filteredTasks.length / pageSize)

  const handleTabChange = (tab: 'all' | 'open' | 'closed') => {
    setActiveTab(tab)
    setCurrentPage(1)
  }

  if (loading) return <Loader embedded />

  if (!isAuthorized) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <div className="w-20 h-20 bg-error/10 rounded-full flex items-center justify-center mb-6">
          <i className="fas fa-lock text-3xl text-error"></i>
        </div>
        <h2 className="text-2xl font-bold text-neutral-800 mb-2">Access Denied</h2>
        <p className="text-neutral-600 text-center max-w-md">
          You do not have permission to view this agent's performance report. For security reasons, agents can only access their own reports.
        </p>
        <button 
          onClick={() => navigate('/performance')}
          className="mt-8 px-6 py-2 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark transition-all"
        >
          Return to Dashboard
        </button>
      </div>
    )
  }

  if (!agent) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <i className="fas fa-user-slash text-4xl text-neutral-300 mb-4"></i>
        <h2 className="text-xl font-bold text-neutral-800">Agent not found</h2>
        <button onClick={() => navigate(-1)} className="mt-4 text-primary font-semibold hover:underline">
          Go Back
        </button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <button 
              onClick={() => navigate(-1)}
              className="w-10 h-10 bg-white border border-neutral-200 rounded-xl flex items-center justify-center mr-4 text-neutral-600 hover:bg-neutral-50 transition-all shadow-sm"
            >
              <i className="fas fa-arrow-left"></i>
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-user text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">{agent.name}'s Report</h1>
              <p className="text-neutral-600 text-lg">
                Performance analysis for <span className="font-semibold text-primary">{formatRoleLabel(agent.role)}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'totalTasks':
              return (
                <StatCard 
                  key={key}
                  title="Total Tasks" 
                  value={stats.total.toLocaleString()} 
                  icon="fas fa-tasks" 
                  variant="primary"
                  onClick={() => handleTabChange('all')}
                  isActive={activeTab === 'all'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'completed':
              return (
                <StatCard 
                  key={key}
                  title="Completed" 
                  value={stats.closed.toLocaleString()} 
                  icon="fas fa-check-circle" 
                  variant='success'
                  onClick={() => handleTabChange('closed')}
                  isActive={activeTab === 'closed'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'openTasks':
              return (
                <StatCard 
                  key={key}
                  title="Open Tasks" 
                  value={stats.open.toLocaleString()} 
                  icon="fas fa-clock" 
                  variant='warning'
                  onClick={() => handleTabChange('open')}
                  isActive={activeTab === 'open'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'completionRate':
              return (
                <StatCard 
                  key={key}
                  title="Completion Rate" 
                  value={`${stats.completionRate.toFixed(1)}%`} 
                  icon="fas fa-percentage" 
                  variant='info'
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
        {/* Trend Chart */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-6 flex items-center">
            <i className="fas fa-chart-line mr-2 text-neutral-600"></i>
            Weekly Performance Trend
          </h2>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.trend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="created" stroke={COLORS.primary} strokeWidth={3} name="Tasks Created" />
                <Line type="monotone" dataKey="completed" stroke={COLORS.success} strokeWidth={3} name="Tasks Completed" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Breakdown */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-6 flex items-center">
            <i className="fas fa-chart-pie mr-2 text-neutral-600"></i>
            Task Breakdown
          </h2>
          <div className="h-[300px] flex items-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.breakdownByType}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                >
                  <Cell fill={COLORS.primary} />
                  <Cell fill={COLORS.warning} />
                  <Cell fill={COLORS.info} />
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tasks Table */}
      <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden mb-8">
        <div className="border-b px-6 py-4 bg-neutral-50/50">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
              <i className="fas fa-list-ul mr-2 text-neutral-600"></i>
              Agent Tasks
            </h2>
            <div className="flex bg-neutral-100 p-1 rounded-xl">
              <button 
                onClick={() => handleTabChange('all')}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'all' ? 'bg-white text-primary shadow-sm' : 'text-neutral-500 hover:text-neutral-700'}`}
              >
                All ({stats.total})
              </button>
              <button 
                onClick={() => handleTabChange('open')}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'open' ? 'bg-white text-primary shadow-sm' : 'text-neutral-500 hover:text-neutral-700'}`}
              >
                Open ({stats.open})
              </button>
              <button 
                onClick={() => handleTabChange('closed')}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${activeTab === 'closed' ? 'bg-white text-primary shadow-sm' : 'text-neutral-500 hover:text-neutral-700'}`}
              >
                Completed ({stats.closed})
              </button>
            </div>
          </div>
        </div>
        
        <div className="overflow-x-auto overflow-y-auto max-h-[600px] custom-scrollbar">
          <table className="w-full text-left">
            <thead>
              <tr className="text-neutral-500 text-sm border-b border-neutral-100">
                <th className="px-6 py-4 font-medium">Subject</th>
                <th className="px-6 py-4 font-medium">Type</th>
                <th className="px-6 py-4 font-medium">Priority</th>
                <th className="px-6 py-4 font-medium">Lead</th>
                <th className="px-6 py-4 font-medium">Date</th>
                <th className="px-6 py-4 font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {paginatedTasks.map((task) => (
                <tr key={task.id} className="hover:bg-neutral-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-medium text-neutral-900">{task.task_metadata.task_subject}</div>
                    {task.description && <div className="text-xs text-neutral-400 truncate max-w-[200px]">{task.description}</div>}
                  </td>
                  <td className="px-6 py-4">
                    <span className="capitalize text-sm text-neutral-600">
                      {task.task_metadata.task_type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-tight ${
                      task.task_metadata.task_priority === 'urgent' ? 'text-error bg-error/10' :
                      task.task_metadata.task_priority === 'high' ? 'text-warning-dark bg-warning/10' :
                      task.task_metadata.task_priority === 'normal' ? 'text-info-dark bg-info/10' :
                      'text-neutral-500 bg-neutral-100'
                    }`}>
                      {task.task_metadata.task_priority}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-sm text-neutral-600">{task.lead_name || 'N/A'}</div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="text-xs text-neutral-500">
                      {task.task_metadata.due_date ? formatDate(task.task_metadata.due_date) : formatDate(task.created_at)}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <button 
                      onClick={() => navigate(task.lead_id ? `/activities/${task.id}?leadId=${task.lead_id}` : `/activities/${task.id}`)}
                      className="text-primary font-semibold text-sm hover:underline"
                    >
                      View Details
                    </button>
                  </td>
                </tr>
              ))}
              {paginatedTasks.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    <div className="flex flex-col items-center">
                      <i className="fas fa-clipboard-list text-3xl text-neutral-200 mb-2"></i>
                      <p>No {activeTab} tasks found for this agent.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Section */}
        <div className="px-6 py-4 border-t border-neutral-100 bg-neutral-50/30 flex items-center justify-between">
          <div className="text-sm text-neutral-500">
            Showing <span className="font-semibold text-neutral-800">{filteredTasks.length > 0 ? (currentPage - 1) * pageSize + 1 : 0}</span> to <span className="font-semibold text-neutral-800">{Math.min(currentPage * pageSize, filteredTasks.length)}</span> of <span className="font-semibold text-neutral-800">{filteredTasks.length}</span> results
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-neutral-500">Rows:</span>
              <select 
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="text-sm border border-neutral-300 rounded-lg px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>
            
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-neutral-50 transition-colors"
                aria-label="Previous page"
              >
                <i className="fas fa-chevron-left"></i>
              </button>
              <div className="text-sm font-semibold text-neutral-700">
                Page {currentPage} of {totalPages || 1}
              </div>
              <button 
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages || totalPages === 0}
                className="w-10 h-10 flex items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-600 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-neutral-50 transition-colors"
                aria-label="Next page"
              >
                <i className="fas fa-chevron-right"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
