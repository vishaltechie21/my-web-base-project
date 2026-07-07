import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate } from "react-router-dom";
import { useProfile } from '../../hooks/useProfile'
import { TaskService } from '../../services/taskService'
import { supabase } from '../../lib/supabase'
import type { TaskWithDetails, TaskStatus } from '../../types/timeline'
import { mapToCrmUserProfile, type CrmUserProfile } from '../../types/user'
import { formatRoleLabel } from '../../utils/permissions'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts'
import TaskWidget from '../../components/TaskWidget'
import CreateTaskModal from '../../components/CreateTaskModal'
import Swal from 'sweetalert2'
import StatCard from '../../components/StatCards'
import { usePermissions } from '../../components/layout/permissions-context'
import { useFeatures } from '../../hooks/useFeatures'
import { canUserViewTaskPerformance } from '../../utils/crmAccess'
import { fetchVisibleTeamUsers, hasTeamVisibility } from '../../utils/teamVisibility'
import { taskBelongsToUser } from '../../utils/taskPerformance'

// Define colors matching the theme
const COLORS = {
  primary: 'var(--color-primary)',
  success: 'var(--color-success)',
  warning: 'var(--color-warning)',
  error: 'var(--color-error)',
  info: 'var(--color-info)',
  neutral: 'var(--color-neutral-400)',
  priorityHigh: 'var(--color-error)',
  priorityNormal: 'var(--color-warning)',
  priorityLow: 'var(--color-info)',
}

type RankingSortOption =
  | 'completion_desc'
  | 'completion_asc'
  | 'total_desc'
  | 'total_asc'
  | 'completed_desc'
  | 'completed_asc'
  | 'name_asc'
  | 'name_desc'

const RANKINGS_PAGE_SIZE_OPTIONS = [5, 10, 20, 50] as const





export default function PerformanceDashboard() {
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const { hasFeature } = useFeatures()

  const canViewPerformance = canUserViewTaskPerformance(profile ?? null, hasPermission, hasFeature)
  
  const [loading, setLoading] = useState(true)
  const [tasks, setTasks] = useState<TaskWithDetails[]>([])
  const [teamMembers, setTeamMembers] = useState<CrmUserProfile[]>([])
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [selectedStatus, setSelectedStatus] = useState<TaskStatus | 'all'>('all')
  const [rankingSearch, setRankingSearch] = useState('')
  const [rankingSort, setRankingSort] = useState<RankingSortOption>('completion_desc')
  const [rankingPage, setRankingPage] = useState(1)
  const [rankingItemsPerPage, setRankingItemsPerPage] = useState<number>(10)
  const [showCreateTaskModal, setShowCreateTaskModal] = useState(false)
  const navigate = useNavigate();

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['totalTasks', 'completed', 'openTasks', 'completionRate'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`performance_metrics_order_${profile.role}`)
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
          console.error('Error loading performance metrics card order:', e)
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
      localStorage.setItem(`performance_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const loadData = useCallback(async () => {
    if (!profile) return
    setLoading(true)
    try {
      // 1. Fetch relevant tasks
      const allTasks = await TaskService.getTasksForUser(
        profile.id,
        profile.role,
        profile.organization_id || profile.id
      )
      setTasks(allTasks)

      // 2. Fetch team members if Org, or anyone with delegated/structural team visibility
      if (profile.role === 'organization' || profile.role === 'other' || hasTeamVisibility(profile)) {
        let members: Record<string, unknown>[] = []

        if (profile.role === 'organization' || profile.role === 'other') {
          const { data } = await supabase
            .from('users')
            .select('*')
            .eq('organization_id', profile.organization_id || profile.id)
          members = data || []
        } else {
          members = await fetchVisibleTeamUsers(profile, '*')
        }

        const normalizedMembers = members
          .map((member) => mapToCrmUserProfile(member))
          .filter((member): member is CrmUserProfile => member !== null)
        setTeamMembers(normalizedMembers)
      }
    } catch (error) {
      console.error('Error loading performance data:', error)
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Aggregate stats
  const stats = useMemo(() => {
    const filteredTasks = tasks.filter(t => {
      const userMatch = selectedUserId ? taskBelongsToUser(t, selectedUserId) : true
      const statusMatch = selectedStatus === 'all' ? true : t.task_metadata.task_status === selectedStatus
      return userMatch && statusMatch
    })

    const total = filteredTasks.length
    const open = filteredTasks.filter(t => t.task_metadata.task_status === 'open').length
    const closed = filteredTasks.filter(t => t.task_metadata.task_status === 'closed').length
    const completionRate = total > 0 ? (closed / total) * 100 : 0

    const types: Record<string, number> = { call: 0, meeting: 0, email: 0 }
    const priorities: Record<string, number> = { high: 0, normal: 0, low: 0, urgent: 0 }

    // Trend data (last 7 days)
    const trendMap: Record<string, { created: number; completed: number }> = {}
    const now = new Date()
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const dateStr = d.toISOString().split('T')[0]
      trendMap[dateStr] = { created: 0, completed: 0 }
    }

    filteredTasks.forEach(task => {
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
  }, [tasks, selectedUserId, selectedStatus])

  // Aggregate stats per user for leaderboard
  const memberPerformance = useMemo(() => {
    return teamMembers
      .filter(m => m.role !== 'administrator' && m.role !== 'organization' && m.role !== 'other')
      .map(member => {
        const userTasks = tasks.filter(t => taskBelongsToUser(t, member.id))
        const total = userTasks.length
        const closed = userTasks.filter(t => t.task_metadata.task_status === 'closed').length
        const completionRate = total > 0 ? (closed / total) * 100 : 0

        return {
          id: member.id,
          name: member.name || 'Unknown',
          role: member.role,
          total,
          closed,
          completionRate
        }
      })
  }, [teamMembers, tasks])

  const filteredMemberPerformance = useMemo(() => {
    const query = rankingSearch.trim().toLowerCase()
    if (!query) return memberPerformance

    return memberPerformance.filter((member) => {
      const roleLabel = formatRoleLabel(member.role).toLowerCase()
      return (
        member.name.toLowerCase().includes(query) ||
        roleLabel.includes(query)
      )
    })
  }, [memberPerformance, rankingSearch])

  const sortedMemberPerformance = useMemo(() => {
    const rows = [...filteredMemberPerformance]

    rows.sort((a, b) => {
      switch (rankingSort) {
        case 'completion_asc':
          return a.completionRate - b.completionRate
        case 'total_desc':
          return b.total - a.total
        case 'total_asc':
          return a.total - b.total
        case 'completed_desc':
          return b.closed - a.closed
        case 'completed_asc':
          return a.closed - b.closed
        case 'name_asc':
          return a.name.localeCompare(b.name)
        case 'name_desc':
          return b.name.localeCompare(a.name)
        case 'completion_desc':
        default:
          return b.completionRate - a.completionRate
      }
    })

    return rows
  }, [filteredMemberPerformance, rankingSort])

  const rankingTotalPages = Math.max(
    1,
    Math.ceil(sortedMemberPerformance.length / rankingItemsPerPage)
  )

  const paginatedMemberPerformance = useMemo(() => {
    const start = (rankingPage - 1) * rankingItemsPerPage
    return sortedMemberPerformance.slice(start, start + rankingItemsPerPage)
  }, [sortedMemberPerformance, rankingPage, rankingItemsPerPage])

  useEffect(() => {
    setRankingPage(1)
  }, [rankingSearch, rankingSort, rankingItemsPerPage])

  useEffect(() => {
    if (rankingPage > rankingTotalPages) {
      setRankingPage(rankingTotalPages)
    }
  }, [rankingPage, rankingTotalPages])

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl animate-pulse p-6">
        <div className="h-20 bg-neutral-200 rounded-xl mb-8"></div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-32 bg-neutral-200 rounded-xl"></div>)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-neutral-200 rounded-xl"></div>
          <div className="h-80 bg-neutral-200 rounded-xl"></div>
        </div>
      </div>
    )
  }

  const selectedUserName = selectedUserId ? teamMembers.find(m => m.id === selectedUserId)?.name : 'All Team'

  if (!canViewPerformance) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center max-w-md">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-error-light rounded-full mb-4">
            <i className="fas fa-lock text-error text-2xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 mb-2">Access Denied</h3>
          <p className="text-neutral-600 mb-4">
            You don't have permission to view performance metrics. Please contact your administrator for access.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-gradient-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-chart-bar text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Task Performance</h1>
              <p className="text-neutral-600 text-lg">
                Performance metrics for <span className="font-semibold text-primary">{selectedUserName}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {(selectedUserId || selectedStatus !== 'all') && (
              <button
                onClick={() => {
                  setSelectedUserId(null)
                  setSelectedStatus('all')
                }}
                className="px-6 py-2 bg-neutral-100 text-neutral-600 rounded-xl hover:bg-neutral-200 transition-all flex items-center gap-2 font-bold text-sm"
              >
                <i className="fas fa-undo"></i>
                Reset Filters
              </button>
            )}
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
                  onClick={() => setSelectedStatus('all')}
                  variant="primary"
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
                  color="text-success" 
                  onClick={() => navigate("/organization/tasks/closed")}
                  isActive={selectedStatus === 'closed'}
                  variant='success'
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
                  color="text-warning" 
                  onClick={() => navigate("/organization/tasks/open")}
                  isActive={selectedStatus === 'open'}
                  variant='warning'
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
                  color="text-info"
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

        {/* Type Breakdown */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-6 flex items-center">
            <i className="fas fa-chart-pie mr-2 text-neutral-600"></i>
            Breakdown by Type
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 mb-8">
        {/* Priority Breakdown */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <h2 className="text-lg font-semibold text-neutral-900 mb-6 flex items-center">
            <i className="fas fa-flag mr-2 text-neutral-600"></i>
            Breakdown by Priority
          </h2>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.breakdownByPriority}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                  {stats.breakdownByPriority.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={
                        entry.name.toLowerCase() === 'high' ? COLORS.error :
                          entry.name.toLowerCase() === 'urgent' ? COLORS.error :
                            entry.name.toLowerCase() === 'normal' ? COLORS.warning :
                              COLORS.info
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Leaderboard / Team List (Only for Org/Manager/Other) */}
        {(profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'other') && (
          <div className="lg:col-span-2 bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-trophy mr-2 text-neutral-600"></i>
                {(profile.role === 'organization' || profile.role === 'other') ? 'Manager & Agent Rankings' : 'Team Performance'}
              </h2>
            </div>
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="relative w-full md:max-w-sm">
                <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
                <input
                  type="text"
                  value={rankingSearch}
                  onChange={(e) => setRankingSearch(e.target.value)}
                  placeholder="Search by name or role..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-neutral-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                />
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-sm text-neutral-600">Sort</label>
                  <select
                    value={rankingSort}
                    onChange={(e) => setRankingSort(e.target.value as RankingSortOption)}
                    className="text-sm border border-neutral-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="completion_desc">Completion Rate: High to Low</option>
                    <option value="completion_asc">Completion Rate: Low to High</option>
                    <option value="total_desc">Total Tasks: High to Low</option>
                    <option value="total_asc">Total Tasks: Low to High</option>
                    <option value="completed_desc">Completed: High to Low</option>
                    <option value="completed_asc">Completed: Low to High</option>
                    <option value="name_asc">Name: A to Z</option>
                    <option value="name_desc">Name: Z to A</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-neutral-600">Show</label>
                  <select
                    value={rankingItemsPerPage}
                    onChange={(e) => setRankingItemsPerPage(Number(e.target.value))}
                    className="text-sm border border-neutral-300 rounded-lg px-2 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {RANKINGS_PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto overflow-y-auto max-h-[500px] pr-2 custom-scrollbar">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-neutral-500 text-sm border-b overflow-hidden border-neutral-100">
                    <th className="pb-4 font-medium">Name</th>
                    <th className="pb-4 font-medium">Role</th>
                    <th className="pb-4 font-medium">Total Tasks</th>
                    <th className="pb-4 font-medium">Completed</th>
                    <th className="pb-4 font-medium">Rate</th>
                    <th className="pb-4 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {paginatedMemberPerformance.map((member) => (
                    <tr key={member.id} className={`group hover:bg-neutral-50 transition-colors ${selectedUserId === member.id ? 'bg-primary/5' : ''}`}>
                      <td className="py-4">
                        <div className="font-medium text-neutral-900">{member.name}</div>
                      </td>
                      <td className="py-4">
                        <span className="px-3 py-1 bg-neutral-100 rounded-full text-xs font-semibold text-neutral-600 whitespace-nowrap">
                          {formatRoleLabel(member.role)}
                        </span>
                      </td>
                      <td className="py-4 text-neutral-600">{member.total}</td>
                      <td className="py-4 text-neutral-600">{member.closed}</td>
                      <td className="py-4">
                        <div className="flex items-center">
                          <div className="w-24 bg-neutral-100 rounded-full h-2 mr-2 overflow-hidden">
                            <div
                              className="bg-primary h-full transition-all duration-500"
                              style={{ width: `${member.completionRate}%` }}
                            ></div>
                          </div>
                          <span className="text-sm font-medium">{member.completionRate.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="py-4 text-right pr-6">
                        <button 
                          onClick={() => navigate(`/performance/agent/${member.id}`)}
                          className="px-4 py-2 bg-primary/10 text-primary rounded-lg font-bold text-xs hover:bg-primary/10 hover:text-primary transition-all transform hover:scale-109"
                        >
                          View Full Report
                        </button>
                      </td>
                    </tr>
                  ))}
                  {paginatedMemberPerformance.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-neutral-500">
                        {rankingSearch.trim() ? 'No matching team members found.' : 'No team members found.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            {sortedMemberPerformance.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-neutral-600">
                  Showing{' '}
                  <span className="font-semibold text-neutral-800">
                    {(rankingPage - 1) * rankingItemsPerPage + 1}
                  </span>{' '}
                  to{' '}
                  <span className="font-semibold text-neutral-800">
                    {Math.min(rankingPage * rankingItemsPerPage, sortedMemberPerformance.length)}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-neutral-800">
                    {sortedMemberPerformance.length}
                  </span>{' '}
                  members
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setRankingPage(1)}
                    disabled={rankingPage === 1}
                    className="px-3 py-1.5 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    First
                  </button>
                  <button
                    onClick={() => setRankingPage((prev) => Math.max(1, prev - 1))}
                    disabled={rankingPage === 1}
                    className="px-3 py-1.5 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  <span className="text-sm text-neutral-600">
                    Page {rankingPage} of {rankingTotalPages}
                  </span>
                  <button
                    onClick={() => setRankingPage((prev) => Math.min(rankingTotalPages, prev + 1))}
                    disabled={rankingPage === rankingTotalPages}
                    className="px-3 py-1.5 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                  <button
                    onClick={() => setRankingPage(rankingTotalPages)}
                    disabled={rankingPage === rankingTotalPages}
                    className="px-3 py-1.5 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Last
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Personal Agent Message if no team */}
        {profile?.role === 'agent' && (
          <div className="lg:col-span-2 bg-background-secondary p-6 rounded-lg shadow-lg border flex items-center justify-center">
            <div className="text-center p-8">
              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="fas fa-award text-2xl text-primary"></i>
              </div>
              <h3 className="text-xl font-bold text-neutral-900 mb-2">Great job, {profile.name}!</h3>
              <p className="text-neutral-600 mb-6">
                You've completed {stats.closed} tasks this period. Keep up the momentum to hit your targets!
              </p>
              <button 
                onClick={() => navigate(`/performance/agent/${profile.id}`)}
                className="px-8 py-3 bg-primary text-white rounded-xl font-bold hover:bg-primary-dark transition-all shadow-lg transform hover:scale-105"
              >
                View My Full Report
              </button>
            </div>
          </div>
        )}
      </div>

      <TaskWidget user={profile} />

      {/* Create Task Modal */}
      {showCreateTaskModal && (
        <CreateTaskModal
          isOpen={showCreateTaskModal}
          onClose={() => setShowCreateTaskModal(false)}
          onTaskCreated={() => {
            setShowCreateTaskModal(false)
            loadData()
            Swal.fire({
              title: 'Success!',
              text: 'Task has been created successfully.',
              icon: 'success',
              toast: true,
              position: 'top-end',
              showConfirmButton: false,
              timer: 3000
            })
          }}
          leadId="" // Optional, can be empty for general tasks if supported
        />
      )}
    </div>
  )
}

