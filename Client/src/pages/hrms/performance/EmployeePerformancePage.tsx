import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { HrmsTaskService } from '../../../services/hrmsTaskService'
import type { HrmsTask } from '../../../types/hrms'
import type { CrmUserProfile } from '../../../types/user'
import { supabase } from '../../../lib/supabase'
import Loader from '../../../components/Loader'
import { StatCard } from '../dashboard/components/StatCard'
import InfoTooltip from '../../../components/Tooltip'
import { format, parseISO, subDays, startOfDay } from 'date-fns'
import {
  LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Label
} from 'recharts'


const PIE_COLORS = {
  completed: 'rgb(5, 118, 66)',   // success
  open: 'rgb(45, 101, 188)',      // primary
  overdue: 'rgb(211, 50, 47)',    // error
}

type CardFilterType = 'all' | 'completed' | 'open' | 'overdue'

export default function EmployeePerformancePage() {
  const { employeeId: paramEmployeeId } = useParams<{ employeeId: string }>()
  const navigate = useNavigate()
  const { data: profile } = useProfile()

  const isViewingOwn = !paramEmployeeId

  const [employee, setEmployee] = useState<CrmUserProfile | null>(null)
  const [tasks, setTasks] = useState<HrmsTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'completed', 'open', 'overdue', 'kpi', 'completion'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage or default on user role load
  useEffect(() => {
    if (profile?.role) {
      const savedOrder = localStorage.getItem(`hrms_employee_performance_metrics_order_${profile.role}`)
      if (savedOrder) {
        try {
          const parsed = JSON.parse(savedOrder)
          const defaultOrder = ['total', 'completed', 'open', 'overdue', 'kpi', 'completion']
          if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
            const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
            if (hasSameKeys) {
              setCardOrder(parsed)
              return
            }
          }
        } catch (e) {
          console.error('Error loading employee performance metrics card order:', e)
        }
      }
      setCardOrder(['total', 'completed', 'open', 'overdue', 'kpi', 'completion'])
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
      localStorage.setItem(`hrms_employee_performance_metrics_order_${profile.role}`, JSON.stringify(newOrder))
    }

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  // Card filter
  const [cardFilter, setCardFilter] = useState<CardFilterType>('all')

  // Tabs & filters
  const [activeTab, setActiveTab] = useState<'current' | 'completed'>('current')
  const [currentStatusFilter, setCurrentStatusFilter] = useState<string>('all')

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(5)

  // Task detail modal
  const [selectedTask, setSelectedTask] = useState<HrmsTask | null>(null)
  const [showTaskModal, setShowTaskModal] = useState(false)

  // Fetch data
  useEffect(() => {
    if (!profile) return
    let isMounted = true

    const load = async () => {
      try {
        setLoading(true)

        const targetId = paramEmployeeId || profile.id

        // Fetch employee profile
        const { data: empData, error: empError } = await supabase
          .from('users')
          .select('*')
          .eq('id', targetId)
          .single()

        if (empError || !empData) {
          throw new Error('Employee not found')
        }

        // Fetch tasks for this employee
        const taskService = new HrmsTaskService(profile)
        const allTasks = await taskService.getTasks({ assignedTo: targetId })

        if (isMounted) {
          setEmployee(empData as unknown as CrmUserProfile)
          setTasks(allTasks)
          setError(null)
        }
      } catch (err) {
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load data')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    load()
    return () => { isMounted = false }
  }, [profile, paramEmployeeId])

  // Task metrics
  const metrics = useMemo(() => {
    const total = tasks.length
    const completed = tasks.filter(t => t.status === 'completed').length
    const open = tasks.filter(t => ['pending', 'in_progress'].includes(t.status)).length
    const overdue = tasks.filter(t => {
      if (t.status === 'overdue') return true
      if (t.status === 'completed' || t.status === 'cancelled') return false
      return new Date(t.due_date) < new Date()
    }).length
    const completionPct = total > 0 ? (completed / total) * 100 : 0

    // KPI score (same weighted formula as MyPerformance)
    let weightedPoints = 0
    tasks.forEach(t => {
      if (t.status === 'completed') {
        if (t.completed_at && t.due_date) {
          const completedAt = new Date(t.completed_at).getTime()
          const dueDate = new Date(t.due_date).getTime()
          if (completedAt <= dueDate) {
            weightedPoints += 1.0
          } else {
            const diffInHours = (completedAt - dueDate) / (1000 * 60 * 60)
            if (diffInHours <= 3) weightedPoints += 0.7
            else if (diffInHours <= 12) weightedPoints += 0.5
            else weightedPoints += 0.3
          }
        } else {
          weightedPoints += 1.0
        }
      }
    })
    const kpiScore = total > 0 ? (weightedPoints / total) * 100 : 0

    return { total, completed, open, overdue, completionPct, kpiScore }
  }, [tasks])

  // Weekly trend data for this employee
  const weeklyTrendData = useMemo(() => {
    const today = startOfDay(new Date())
    const days: { date: string; assigned: number; completed: number }[] = []

    for (let i = 6; i >= 0; i--) {
      const day = subDays(today, i)
      const dayStr = format(day, 'yyyy-MM-dd')
      const assigned = tasks.filter(t => t.created_at.split('T')[0] === dayStr).length
      const completed = tasks.filter(t => t.completed_at && t.completed_at.split('T')[0] === dayStr).length
      days.push({ date: dayStr, assigned, completed })
    }
    return days
  }, [tasks])

  // Pie chart data
  const pieData = useMemo(() => [
    { name: 'Completed', value: metrics.completed, fill: PIE_COLORS.completed },
    { name: 'Open', value: metrics.open, fill: PIE_COLORS.open },
    { name: 'Overdue', value: metrics.overdue, fill: PIE_COLORS.overdue },
  ], [metrics])

  // Card click handler
  const handleCardClick = (filter: CardFilterType) => {
    if (filter === cardFilter) {
      // Toggle off
      setCardFilter('all')
      setActiveTab('current')
      setCurrentStatusFilter('all')
    } else {
      setCardFilter(filter)
      if (filter === 'completed') {
        setActiveTab('completed')
        setCurrentStatusFilter('all')
      } else if (filter === 'open') {
        setActiveTab('current')
        setCurrentStatusFilter('open')
      } else if (filter === 'overdue') {
        setActiveTab('current')
        setCurrentStatusFilter('overdue')
      } else {
        setActiveTab('current')
        setCurrentStatusFilter('all')
      }
    }
    setCurrentPage(1)
  }

  // Filtered tasks based on tab + status filter
  const filteredTasks = useMemo(() => {
    let result = [...tasks]

    if (activeTab === 'current') {
      result = result.filter(t => ['pending', 'in_progress', 'overdue'].includes(t.status))
      if (currentStatusFilter === 'open') {
        result = result.filter(t => ['pending', 'in_progress'].includes(t.status))
      } else if (currentStatusFilter === 'overdue') {
        result = result.filter(t => {
          if (t.status === 'overdue') return true
          if (t.status === 'completed' || t.status === 'cancelled') return false
          return new Date(t.due_date) < new Date()
        })
      }
    } else {
      result = result.filter(t => ['completed', 'cancelled'].includes(t.status))
    }

    return result
  }, [tasks, activeTab, currentStatusFilter])

  // Pagination
  const totalPages = Math.ceil(filteredTasks.length / itemsPerPage)
  const paginatedTasks = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage
    return filteredTasks.slice(start, start + itemsPerPage)
  }, [filteredTasks, currentPage, itemsPerPage])

  // Reset page on filter change
  useEffect(() => {
    setCurrentPage(1)
  }, [activeTab, currentStatusFilter])

  // Helper functions
  const getPriorityColor = (priority: string): string => {
    switch (priority) {
      case 'urgent': return 'bg-error/10 text-error'
      case 'high': return 'bg-warning/10 text-warning'
      case 'normal': return 'bg-primary/10 text-primary'
      case 'low': return 'bg-info/10 text-info'
      default: return 'bg-neutral-100 text-neutral-600'
    }
  }

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'completed': return 'bg-success/10 text-success'
      case 'overdue': return 'bg-error/10 text-error'
      case 'in_progress': return 'bg-primary/10 text-primary'
      case 'pending': return 'bg-warning/10 text-warning'
      case 'cancelled': return 'bg-neutral-100 text-neutral-600'
      default: return 'bg-neutral-100 text-neutral-600'
    }
  }

  const formatDateTime = (dateStr: string): string => {
    try {
      return format(parseISO(dateStr), 'dd/MM/yyyy hh:mm a')
    } catch {
      return dateStr
    }
  }

  if (loading) return <Loader />

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-error/10 border border-error rounded-lg p-8 text-center">
          <i className="fas fa-exclamation-triangle text-error text-3xl mb-4"></i>
          <p className="text-error font-semibold text-lg">{error}</p>
          {!isViewingOwn && (
            <button onClick={() => navigate('/hrms/performance')} className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors">
              Back to Performance
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center">
          {!isViewingOwn && (
            <button
              onClick={() => navigate('/hrms/performance')}
              className="mr-4 p-2 rounded-lg transition-colors cursor-pointer"
              title="Back to Performance"
            >
              <i className="fas fa-arrow-left text-neutral-600"></i>
            </button>
          )}
          <div>
            <h1 className="text-3xl font-bold text-neutral-800">{employee?.name || 'Employee'}</h1>
            <p className="text-neutral-500 text-sm capitalize">{employee?.role || 'Employee'} • {employee?.email}</p>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-4 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'total':
              return (
                <StatCard
                  key={key}
                  title="Total Tasks"
                  value={metrics.total}
                  icon="fas fa-tasks"
                  onClick={() => handleCardClick('all')}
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
                  value={metrics.completed}
                  icon="fas fa-check-circle"
                  onClick={() => handleCardClick('completed')}
                  isActive={cardFilter === 'completed'}
                  variant="success"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'open':
              return (
                <StatCard
                  key={key}
                  title="Open Tasks"
                  value={metrics.open}
                  icon="fas fa-folder-open"
                  onClick={() => handleCardClick('open')}
                  isActive={cardFilter === 'open'}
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
            case 'overdue':
              return (
                <StatCard
                  key={key}
                  title="Overdue"
                  value={metrics.overdue}
                  icon="fas fa-exclamation-triangle"
                  onClick={() => handleCardClick('overdue')}
                  isActive={cardFilter === 'overdue'}
                  variant="error"
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'kpi':
              return (
                <StatCard
                  key={key}
                  title={
                    <div className="flex items-center gap-1.5">
                      KPI/100
                      <InfoTooltip 
                        content="Key Performance Indicator (KPI). A score based on task completion and punctuality." 
                        maxLength={0}
                      >
                        <i className="fas fa-info-circle text-neutral-400 group-hover:text-primary transition-colors cursor-help text-xs"></i>
                      </InfoTooltip>
                    </div>
                  }
                  value={metrics.kpiScore.toFixed(1)}
                  icon="fas fa-chart-line"
                  variant="warning"
                  hoverEffect={false}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                  subtext={
                    <div className="w-full bg-neutral-200 rounded-full overflow-hidden">
                      <div className="bg-warning h-1.5 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, metrics.kpiScore)}%` }} />
                    </div>
                  }
                />
              )
            case 'completion':
              return (
                <StatCard
                  key={key}
                  title="Completion"
                  value={`${metrics.completionPct.toFixed(0)}%`}
                  icon="fas fa-percentage"
                  variant="success"
                  hoverEffect={false}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                  subtext={
                    <div className="w-full bg-neutral-200 rounded-full h-1.5 mt-2 overflow-hidden">
                      <div className="bg-success h-1.5 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, metrics.completionPct)}%` }} />
                    </div>
                  }
                />
              )
            default:
              return null
          }
        })}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {/* Weekly Performance Trend */}
        <div className="lg:col-span-2 bg-background-secondary p-6 rounded-lg shadow-lg border" style={{ height: '420px' }}>
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
            <i className="fas fa-chart-line w-5 h-5 mr-2 text-neutral-600" />
            Weekly Performance Trend
          </h2>
          <ResponsiveContainer width="100%" height={310}>
            <LineChart data={weeklyTrendData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
              <XAxis dataKey="date" stroke="var(--color-gray-500)" style={{ fontSize: '11px' }} />
              <YAxis domain={[0, 15]} stroke="var(--color-gray-500)" style={{ fontSize: '11px' }} allowDecimals={false} />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const d = payload[0].payload
                    return (
                      <div className="bg-white border border-neutral-200 rounded-lg p-3 shadow-lg">
                        <p className="font-semibold text-neutral-900 mb-1">{d.date}</p>
                        <p className="text-sm text-success">Completed: {d.completed}</p>
                        <p className="text-sm text-info">Assigned: {d.assigned}</p>
                      </div>
                    )
                  }
                  return null
                }}
              />
              <Line type="monotone" dataKey="completed" name="Tasks Completed" stroke="rgb(5, 118, 66)" strokeWidth={2} dot={{ fill: 'rgb(5, 118, 66)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="assigned" name="Tasks Assigned" stroke="rgb(14, 165, 233)" strokeWidth={2} dot={{ fill: 'rgb(14, 165, 233)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6 }} />
            </LineChart>
          </ResponsiveContainer>
          <div className="flex items-center justify-center gap-6 mt-2">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-success" />
              <span className="text-xs text-neutral-600">Tasks Completed</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-info" />
              <span className="text-xs text-neutral-600">Tasks Assigned</span>
            </div>
          </div>
        </div>

        {/* Task Status Pie Chart */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border" style={{ height: '420px' }}>
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
            <i className="fas fa-chart-pie w-5 h-5 mr-2 text-neutral-600" />
            Task Distribution
          </h2>
          <ResponsiveContainer width="100%" height={270}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={115}
                dataKey="value"
                stroke="none"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`pie-cell-${index}`} fill={entry.fill} />
                ))}
                <Label
                  content={({ viewBox }) => {
                    const vc = viewBox as { cx?: number; cy?: number } | undefined
                    if (vc && typeof vc.cx === 'number' && typeof vc.cy === 'number') {
                      return (
                        <text x={vc.cx} y={vc.cy} textAnchor="middle" dominantBaseline="central">
                          <tspan x={vc.cx} dy="-8" fontSize="24" fontWeight="700" fill="#1a1a1a">
                            {metrics.total}
                          </tspan>
                          <tspan x={vc.cx} dy="20" fontSize="11" fill="#6b7280">
                            Total Tasks
                          </tspan>
                        </text>
                      )
                    }
                    return null
                  }}
                />
              </Pie>
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const d = payload[0].payload
                    return (
                      <div className="bg-white border border-neutral-200 rounded-lg p-3 shadow-lg">
                        <p className="font-semibold text-neutral-900">{d.name}</p>
                        <p className="text-sm text-neutral-600">Count: <span className="font-semibold">{d.value}</span></p>
                      </div>
                    )
                  }
                  return null
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex items-center justify-center gap-4 mt-2">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: PIE_COLORS.completed }} />
              <span className="text-xs text-neutral-600">Completed</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: PIE_COLORS.open }} />
              <span className="text-xs text-neutral-600">Open</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ backgroundColor: PIE_COLORS.overdue }} />
              <span className="text-xs text-neutral-600">Overdue</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tasks Table Section */}
      <div className="mb-4">
        <div className="flex items-center justify-between border-b border-neutral-200">
          <nav className="-mb-px flex space-x-8" aria-label="Tabs">
            <button
              onClick={() => { setActiveTab('current'); setCurrentStatusFilter('all'); setCardFilter('all'); setCurrentPage(1) }}
              className={`${activeTab === 'current' ? 'border-primary text-primary' : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center cursor-pointer`}
            >
              Current Tasks
              <span className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium ${activeTab === 'current' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                {tasks.filter(t => ['pending', 'in_progress', 'overdue'].includes(t.status)).length}
              </span>
            </button>
            <button
              onClick={() => { setActiveTab('completed'); setCurrentStatusFilter('all'); setCardFilter('completed'); setCurrentPage(1) }}
              className={`${activeTab === 'completed' ? 'border-primary text-primary' : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300'} whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center cursor-pointer`}
            >
              Completed Tasks
              <span className={`ml-2 py-0.5 px-2.5 rounded-full text-xs font-medium ${activeTab === 'completed' ? 'bg-primary/10 text-primary' : 'bg-neutral-100 text-neutral-600'}`}>
                {tasks.filter(t => ['completed', 'cancelled'].includes(t.status)).length}
              </span>
            </button>
          </nav>
        </div>
      </div>

      {/* Table card */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-neutral-900">Tasks</h2>
            {/* Status filter — only for current tab */}
            {activeTab === 'current' && (
              <select
                value={currentStatusFilter}
                onChange={(e) => { setCurrentStatusFilter(e.target.value); setCurrentPage(1) }}
                className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm bg-white text-neutral-800 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="all">All</option>
                <option value="open">Open</option>
                <option value="overdue">Overdue</option>
              </select>
            )}
          </div>
          <div className="flex items-center gap-3">
            <select
              value={itemsPerPage}
              onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1) }}
              className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
            >
              <option value={5}>Show: 5</option>
              <option value={10}>Show: 10</option>
              <option value={20}>Show: 20</option>
              <option value={50}>Show: 50</option>
            </select>
            <span className="text-sm text-neutral-600">
              {filteredTasks.length} task{filteredTasks.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-neutral-200">
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Title</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Priority</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Status</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Due Date</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Performance</th>
                <th className="text-left py-3 px-4 font-semibold text-neutral-900">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <i className="fas fa-tasks text-neutral-400 text-2xl"></i>
                    </div>
                    <p className="text-neutral-600 text-lg mb-2">No tasks found</p>
                    <p className="text-neutral-400 text-sm">Try adjusting your filters</p>
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((task) => {
                  const isOverdue = task.status === 'overdue' || (task.status !== 'completed' && task.status !== 'cancelled' && new Date(task.due_date) < new Date())
                  const hasPerformanceImpact = task.performance_impacted || isOverdue

                  return (
                    <tr
                      key={task.id}
                      className={`border-b border-neutral-200 hover:bg-neutral-50 transition-colors cursor-pointer ${hasPerformanceImpact ? 'bg-error/5' : ''}`}
                      onClick={() => { setSelectedTask(task); setShowTaskModal(true) }}
                    >
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-neutral-900 truncate" title={task.title} style={{ maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {task.title}
                        </div>
                        {task.description && (
                          <div className="text-sm text-neutral-500 truncate mt-0.5" title={task.description} style={{ maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {task.description}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-sm capitalize ${getPriorityColor(task.priority)}`}>
                          {task.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-1 rounded text-sm capitalize ${getStatusColor(task.status)}`}>
                          {task.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-sm text-neutral-700">{format(parseISO(task.due_date), 'dd/MM/yyyy')}</div>
                        {isOverdue && (
                          <div className="text-xs text-error mt-0.5">
                            <i className="fas fa-exclamation-circle mr-1"></i>Overdue
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {hasPerformanceImpact ? (
                          <div className="flex items-center text-error">
                            <i className="fas fa-exclamation-triangle mr-1"></i>
                            <span className="text-sm font-medium">Impacted</span>
                          </div>
                        ) : (
                          <div className="flex items-center text-success">
                            <i className="fas fa-check-circle mr-1"></i>
                            <span className="text-sm">Good</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={(e) => { e.stopPropagation(); setSelectedTask(task); setShowTaskModal(true) }}
                          className="px-3 py-1.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors text-sm cursor-pointer"
                        >
                          <i className="fas fa-eye mr-1"></i> View
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {filteredTasks.length > 0 && (
          <div className="mt-6 flex items-center justify-between border-t border-neutral-200 pt-4">
            <div className="flex items-center gap-2">
              <button onClick={() => setCurrentPage(1)} disabled={currentPage === 1} className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer">
                <i className="fas fa-angle-double-left mr-1"></i> First
              </button>
              <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer">
                <i className="fas fa-angle-left mr-1"></i> Previous
              </button>
            </div>
            <span className="text-sm text-neutral-600">Page {currentPage} of {totalPages || 1}</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages || totalPages === 0} className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer">
                Next <i className="fas fa-angle-right ml-1"></i>
              </button>
              <button onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages || totalPages === 0} className="px-3 py-1.5 border border-neutral-300 rounded text-sm hover:bg-neutral-50 disabled:opacity-50 transition-colors cursor-pointer">
                Last <i className="fas fa-angle-double-right ml-1"></i>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Task Detail Modal */}
      {showTaskModal && selectedTask && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => { setShowTaskModal(false); setSelectedTask(null) }}>
          <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto relative" onClick={e => e.stopPropagation()}>
            <button onClick={() => { setShowTaskModal(false); setSelectedTask(null) }} className="absolute top-4 right-4 text-neutral-500 hover:text-neutral-700 cursor-pointer" aria-label="Close">
              <i className="fas fa-times text-lg"></i>
            </button>
            <div className="flex items-start gap-3 mb-4 pr-8">
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-lg">
                <i className="fas fa-tasks text-white text-xl"></i>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-bold text-neutral-900 break-words">{selectedTask.title}</h2>
                <p className="text-neutral-600 text-sm mt-1">Task details overview</p>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                  <i className="fas fa-align-left text-neutral-500"></i> Description
                </label>
                <p className="text-neutral-600 break-words">{selectedTask.description || 'No description'}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-user-check text-neutral-500"></i> Assigned To
                  </label>
                  <p className="text-neutral-600">{selectedTask.assigned_to_user?.name || 'Unknown'} ({selectedTask.assigned_to_user?.role || 'Unknown'})</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-user-tie text-neutral-500"></i> Assigned By
                  </label>
                  <p className="text-neutral-600">{selectedTask.assigned_by_user?.name || 'Unknown'} ({selectedTask.assigned_by_user?.role || 'Unknown'})</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-info-circle text-neutral-500"></i> Status
                  </label>
                  <span className={`py-1 rounded text-sm capitalize ${getStatusColor(selectedTask.status)}`}>
                    {selectedTask.status.replace('_', ' ')}
                  </span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                    <i className="fas fa-flag text-neutral-500"></i> Priority
                  </label>
                  <span className={`py-1 rounded text-sm capitalize ${getPriorityColor(selectedTask.priority)}`}>
                    {selectedTask.priority}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1 flex items-center gap-2">
                  <i className="fas fa-calendar-alt text-neutral-500"></i> Due Date
                </label>
                <p className="text-neutral-600">{formatDateTime(selectedTask.due_date)}</p>
              </div>

              {selectedTask.completed_at && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Completed</label>
                  <p className="text-neutral-600">{formatDateTime(selectedTask.completed_at)} by {selectedTask.completed_by_user?.name || 'Unknown'}</p>
                </div>
              )}

              {selectedTask.last_updated_at && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Last Updated</label>
                  <p className="text-neutral-600">{formatDateTime(selectedTask.last_updated_at)} by {selectedTask.last_updated_by_user?.name || 'Unknown'}</p>
                </div>
              )}

              {selectedTask.performance_impacted && (
                <div className="bg-error/10 border border-error/20 rounded-lg p-4">
                  <div className="flex items-center text-error">
                    <i className="fas fa-exclamation-triangle mr-2"></i>
                    <span className="font-medium">This task has impacted employee performance rating</span>
                  </div>
                </div>
              )}

              {selectedTask.notes && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Notes</label>
                  <p className="text-neutral-600">{selectedTask.notes}</p>
                </div>
              )}

              {selectedTask.status_update_note && (
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Latest Status Note</label>
                  <p className="text-neutral-600">{selectedTask.status_update_note}</p>
                </div>
              )}

              <div className="flex justify-end pt-4 border-t border-neutral-200">
                <button onClick={() => { setShowTaskModal(false); setSelectedTask(null) }} className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 cursor-pointer">
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}