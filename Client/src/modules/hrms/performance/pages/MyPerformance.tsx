import { useEffect, useState, useMemo, type ComponentProps, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { type OrganizationKpi, type PeriodType } from '@hrms/performance/api/performanceService'
import { EmployeeService } from '@shared/api/employeeService'
import { HrmsTaskService } from '@hrms/performance/api/hrmsTaskService'
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Cell,
  PieChart,
  Pie,
  Label
} from 'recharts'
import Loader from '@shared/components/Loader'
import { startOfDay, startOfWeek, startOfMonth, isAfter } from 'date-fns'
import { type CrmUserProfile } from '@shared/types/user'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import EmployeePerformancePage from './EmployeePerformancePage'
import { StatCard } from '@shared/components/StatCards'

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

type StatVariant = ComponentProps<typeof StatCard>['variant']
type PipelineTabId = 'excellent' | 'good' | 'average' | 'poor'

const DEFAULT_CARD_ORDER = ['kpi', 'employees', 'completion', 'overdue']
const STORAGE_PREFIX = 'hrms_my_performance_metrics_order'

const COLORS = {
  success: 'rgb(5, 118, 66)',
  primary: 'rgb(45, 101, 188)',
  warning: 'rgb(227, 123, 0)',
  error: 'rgb(211, 50, 47)'
}

const RATING_COLORS: Record<PipelineTabId, string> = {
  excellent: COLORS.success,
  good: COLORS.primary,
  average: COLORS.warning,
  poor: COLORS.error
}

const getBarColor = (score: number) => {
  if (score >= 80) return COLORS.success
  if (score >= 60) return COLORS.primary
  if (score >= 40) return COLORS.warning
  return COLORS.error
}

const getScore = (emp: OrganizationKpi) =>
  typeof emp.performance_score === 'number' ? emp.performance_score : 0

/* ============================================================================
 * Hook: draggable stat card order (persisted per role)
 * ========================================================================== */

function useStatCardOrder(role?: string) {
  const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_CARD_ORDER)
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!role) return
    const saved = localStorage.getItem(`${STORAGE_PREFIX}_${role}`)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (
          Array.isArray(parsed) &&
          parsed.length === DEFAULT_CARD_ORDER.length &&
          parsed.every((k) => DEFAULT_CARD_ORDER.includes(k))
        ) {
          setCardOrder(parsed)
          return
        }
      } catch (e) {
        console.error('Error loading my performance metrics card order:', e)
      }
    }
    setCardOrder(DEFAULT_CARD_ORDER)
  }, [role])

  const getDragProps = (index: number) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      setDraggedIndex(index)
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', index.toString())
    },
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      if (draggedIndex === null || draggedIndex === index) return
      if (dragOverIndex !== index) setDragOverIndex(index)
    },
    onDragEnd: () => {
      setDraggedIndex(null)
      setDragOverIndex(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      if (draggedIndex === null) return
      const next = [...cardOrder]
      const [moved] = next.splice(draggedIndex, 1)
      next.splice(index, 0, moved)
      setCardOrder(next)
      if (role) localStorage.setItem(`${STORAGE_PREFIX}_${role}`, JSON.stringify(next))
      setDraggedIndex(null)
      setDragOverIndex(null)
    },
    isDragging: draggedIndex === index,
    isDragOver: dragOverIndex === index
  })

  return { cardOrder, getDragProps }
}

/* ============================================================================
 * Chart tooltips (defined outside so they are not recreated on every render)
 * ========================================================================== */

type ComboPoint = {
  fullName: string
  email: string
  role: string
  score: number
  completionRate: number
  completed: number
  total: number
  overdue: number
}

function ComboTooltip({
  active,
  payload
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; payload: ComboPoint }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const data = payload[0].payload
  return (
    <div className="max-w-[240px] rounded-lg border border-neutral-200 bg-white p-3 shadow-lg">
      <p className="mb-1 font-semibold text-neutral-900">{data.fullName}</p>
      {(data.email || data.role) && (
        <div className="mb-2 border-b border-neutral-100 pb-2 text-xs text-neutral-500">
          {data.email && <p className="mb-0.5 break-all">{data.email}</p>}
          {data.role && (
            <p className="inline-block rounded bg-neutral-100 px-1.5 py-0.5 capitalize">{data.role}</p>
          )}
        </div>
      )}
      {payload.map((entry, index) => (
        <p key={index} className="mb-1 text-sm text-neutral-600">
          <span className="font-semibold">{entry.name}:</span>{' '}
          {entry.name === 'KPI Score' ? `${entry.value} / 100` : `${entry.value}%`}
        </p>
      ))}
      <p className="mb-1 text-sm text-neutral-600">
        <span className="font-semibold">Tasks:</span> {data.completed} / {data.total}
      </p>
      {data.overdue > 0 && (
        <p className="text-sm text-error">
          <span className="font-semibold">Overdue:</span> {data.overdue}
        </p>
      )}
    </div>
  )
}

function PieTooltip({
  active,
  payload
}: {
  active?: boolean
  payload?: Array<{
    name: string
    value: number
    payload: { name: string; value: number; percentage: number; range: string }
  }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const data = payload[0].payload
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-3 shadow-lg">
      <p className="mb-1 font-semibold text-neutral-900">{data.name}</p>
      <p className="text-sm text-neutral-600">
        Score Range: <span className="font-semibold">{data.range}</span>
      </p>
      <p className="text-sm text-neutral-600">
        Employees: <span className="font-semibold">{data.value}</span>
      </p>
      <p className="text-sm text-neutral-600">
        Percentage: <span className="font-semibold">{data.percentage}%</span>
      </p>
    </div>
  )
}

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function Panel({
  title,
  icon,
  children
}: {
  title: string
  icon: string
  children: React.ReactNode
}) {
  return (
    <div className="mb-6 rounded-xl border bg-background-secondary p-4 shadow-lg sm:mb-8 sm:p-6">
      <h2 className="mb-4 flex items-center text-base font-semibold text-neutral-900 sm:text-lg">
        <i className={`fas ${icon} mr-2 w-5 text-neutral-600`} />
        {title}
      </h2>
      {children}
    </div>
  )
}

function ScoreBar({
  score,
  barClass,
  textClass
}: {
  score: number
  barClass: string
  textClass: string
}) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-2.5 flex-1 rounded-full bg-neutral-200">
        <div
          className={`${barClass} h-2.5 rounded-full transition-all duration-500`}
          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
        />
      </div>
      <span className={`whitespace-nowrap text-sm font-bold ${textClass}`}>{score.toFixed(1)}</span>
    </div>
  )
}

function PagerButton({
  onClick,
  disabled,
  children,
  hideOnMobile = false
}: {
  onClick: () => void
  disabled: boolean
  children: React.ReactNode
  hideOnMobile?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${
        hideOnMobile ? 'hidden sm:inline-flex' : 'inline-flex'
      } items-center justify-center gap-1 rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer`}
    >
      {children}
    </button>
  )
}

function Pagination({
  currentPage,
  totalPages,
  onChange
}: {
  currentPage: number
  totalPages: number
  onChange: (page: number) => void
}) {
  const atStart = currentPage === 1
  const atEnd = currentPage === totalPages

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <PagerButton hideOnMobile onClick={() => onChange(1)} disabled={atStart}>
          <i className="fas fa-angle-double-left"></i>
          First
        </PagerButton>
        <PagerButton onClick={() => onChange(Math.max(1, currentPage - 1))} disabled={atStart}>
          <i className="fas fa-angle-left"></i>
          <span className="hidden sm:inline">Previous</span>
          <span className="sm:hidden">Prev</span>
        </PagerButton>
      </div>

      <span className="whitespace-nowrap text-sm text-neutral-600">
        Page {currentPage} of {totalPages}
      </span>

      <div className="flex items-center gap-2">
        <PagerButton onClick={() => onChange(Math.min(totalPages, currentPage + 1))} disabled={atEnd}>
          Next
          <i className="fas fa-angle-right"></i>
        </PagerButton>
        <PagerButton hideOnMobile onClick={() => onChange(totalPages)} disabled={atEnd}>
          Last
          <i className="fas fa-angle-double-right"></i>
        </PagerButton>
      </div>
    </div>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function MyPerformance() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const { organizationId, loading: orgLoading } = useHRMSOrganization()
  const [period, setPeriod] = useState<PeriodType>('monthly')
  const [employeeData, setEmployeeData] = useState<OrganizationKpi[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [pipelineTab, setPipelineTab] = useState<PipelineTabId>('excellent')
  const [pipelineItemsPerPage, setPipelineItemsPerPage] = useState(5)
  const [pipelineCurrentPage, setPipelineCurrentPage] = useState(1)

  const isOrganizationOrHr =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    profile?.role === 'manager'

  const { cardOrder, getDragProps } = useStatCardOrder(profile?.role)

  /* ----------------------------- Data loading ----------------------------- */

  useEffect(() => {
    let isMounted = true

    const load = async () => {
      if (!profile) return

      try {
        setLoading(true)
        if (isOrganizationOrHr) {
          if (!organizationId) {
            if (isMounted) {
              setEmployeeData([])
              setLoading(false)
            }
            return
          }

          const employeeService = new EmployeeService(profile)
          const taskService = new HrmsTaskService(profile)

          try {
            // 1. Employees - matching HR Directory and Dashboard roles
            const employees: CrmUserProfile[] = await employeeService.getEmployeesByOrganization(
              organizationId,
              {
                roles: ['manager', 'agent', 'hr', 'other', 'sub_admin', 'user'],
                employment_status: 'active'
              }
            )

            // 2. All tasks for the organization (filtered in memory)
            const tasks = await taskService.getTasks({ organizationId })

            // 3. Date range
            const now = new Date()
            let startDate = startOfMonth(now)
            if (period === 'weekly') startDate = startOfWeek(now)
            if (period === 'daily') startDate = startOfDay(now)

            // 4. Per-employee data
            const processedData: OrganizationKpi[] = employees.map((emp) => {
              const userTasks = tasks.filter((t) => {
                const taskDate = new Date(t.created_at)
                return t.assigned_to === emp.id && isAfter(taskDate, startDate)
              })

              const total = userTasks.length
              const completed = userTasks.filter((t) => t.status === 'completed').length

              const overdue = userTasks.filter((t) => {
                if (t.status === 'overdue') return true
                if (t.status === 'completed' || t.status === 'cancelled') return false
                return new Date(t.due_date) < now
              }).length

              // Score:
              // - On-time completion: 1.0
              // - Late <= 3h: 0.7
              // - Late > 3h and <= 12h: 0.5
              // - Late > 12h: 0.3
              let weightedPoints = 0
              userTasks.forEach((t) => {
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

              const score = total > 0 ? (weightedPoints / total) * 100 : 0

              return {
                user_id: emp.id,
                user_name: emp.name,
                user_email: emp.email,
                user_role: emp.role,
                hr_manager_id: emp.hr_manager_id ?? null,
                reporting_manager_id: emp.reporting_manager_id ?? null,
                period_type: period,
                period_value: startDate.toISOString(),
                total_tasks: total,
                completed_tasks: completed,
                overdue_tasks: overdue,
                performance_score: Number(score.toFixed(1))
              }
            })

            processedData.sort((a, b) => b.performance_score - a.performance_score)

            if (isMounted) {
              setEmployeeData(processedData)
              setError(null)
            }
          } catch (err) {
            console.error('Error calculating organization performance:', err)
            if (isMounted) {
              setEmployeeData([])
              setError('Failed to load employee data')
            }
          }
        } else if (isMounted) {
          setError(null)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load performance'
        if (isMounted) {
          setError(message)
          setEmployeeData([])
        }
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    load()

    return () => {
      isMounted = false
    }
  }, [period, isOrganizationOrHr, profile, organizationId])

  /* ----------------------------- Derived data ----------------------------- */

  const chartData = useMemo(() => {
    if (!isOrganizationOrHr || employeeData.length === 0) return []

    // Copy before sorting so React state is never mutated
    return [...employeeData]
      .sort((a, b) => b.performance_score - a.performance_score)
      .map((emp) => {
        const userName = emp.user_name && emp.user_name.trim().length > 0 ? emp.user_name : 'Unknown'
        const completed = emp.completed_tasks ?? 0
        const total = emp.total_tasks ?? 0
        const overdue = emp.overdue_tasks ?? 0
        const completionRate = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0

        return {
          id: emp.user_id,
          name: userName.length > 12 ? `${userName.substring(0, 12)}...` : userName,
          fullName: userName,
          email: emp.user_email || '',
          role: emp.user_role || '',
          score: Number(getScore(emp).toFixed(1)),
          completionRate,
          completed,
          total,
          overdue
        }
      })
  }, [employeeData, isOrganizationOrHr])

  const pipelineColumns = useMemo(() => {
    if (!isOrganizationOrHr || employeeData.length === 0) return []

    const withTasks = employeeData.filter((emp) => (emp.total_tasks ?? 0) > 0)

    return [
      {
        id: 'excellent' as const,
        title: 'Excellent',
        range: '80-100',
        employees: withTasks.filter((e) => getScore(e) >= 80),
        color: 'bg-success',
        textColor: 'text-success',
        borderColor: 'border-success'
      },
      {
        id: 'good' as const,
        title: 'Good',
        range: '60-79',
        employees: withTasks.filter((e) => getScore(e) >= 60 && getScore(e) < 80),
        color: 'bg-primary',
        textColor: 'text-primary',
        borderColor: 'border-primary'
      },
      {
        id: 'average' as const,
        title: 'Average',
        range: '40-59',
        employees: withTasks.filter((e) => getScore(e) >= 40 && getScore(e) < 60),
        color: 'bg-warning',
        textColor: 'text-warning',
        borderColor: 'border-warning'
      },
      {
        id: 'poor' as const,
        title: 'Poor',
        range: '0-39',
        employees: withTasks.filter((e) => getScore(e) < 40),
        color: 'bg-error',
        textColor: 'text-error',
        borderColor: 'border-error'
      }
    ]
  }, [employeeData, isOrganizationOrHr])

  const pieChartData = useMemo(() => {
    if (pipelineColumns.length === 0) return []
    const totalTracked = pipelineColumns.reduce((sum, col) => sum + col.employees.length, 0)

    return pipelineColumns.map((col) => ({
      name: col.title,
      value: col.employees.length,
      percentage:
        totalTracked > 0 ? Number(((col.employees.length / totalTracked) * 100).toFixed(1)) : 0,
      fill: RATING_COLORS[col.id],
      range: col.range
    }))
  }, [pipelineColumns])

  const overallMetrics = useMemo(() => {
    if (!isOrganizationOrHr || employeeData.length === 0) {
      return {
        averageKpiScore: 0,
        totalEmployees: 0,
        totalOverdueTasks: 0,
        overallCompletionRate: 0
      }
    }

    const totalTasks = employeeData.reduce((s, e) => s + (e.total_tasks ?? 0), 0)
    const totalCompleted = employeeData.reduce((s, e) => s + (e.completed_tasks ?? 0), 0)
    const totalOverdue = employeeData.reduce((s, e) => s + (e.overdue_tasks ?? 0), 0)
    const sumScores = employeeData.reduce((s, e) => s + getScore(e), 0)

    return {
      averageKpiScore: Number((sumScores / employeeData.length).toFixed(1)),
      totalEmployees: employeeData.length,
      totalOverdueTasks: totalOverdue,
      overallCompletionRate: Number(
        (totalTasks > 0 ? (totalCompleted / totalTasks) * 100 : 0).toFixed(1)
      )
    }
  }, [employeeData, isOrganizationOrHr])

  const statCards: Record<
    string,
    { title: string; value: string | number; icon: string; variant: StatVariant; to: string }
  > = {
    kpi: {
      title: 'Overall KPI Score',
      value: `${overallMetrics.averageKpiScore} / 100`,
      icon: 'fas fa-chart-line',
      variant: 'primary',
      to: '/hrms/performance/analytics'
    },
    employees: {
      title: 'Total Employees',
      value: overallMetrics.totalEmployees,
      icon: 'fas fa-users',
      variant: 'success',
      to: '/hrms/employees'
    },
    completion: {
      title: 'Completion Rate',
      value: `${overallMetrics.overallCompletionRate}%`,
      icon: 'fas fa-tasks',
      variant: 'warning',
      to: '/hrms/tasks'
    },
    overdue: {
      title: 'Overdue Tasks',
      value: overallMetrics.totalOverdueTasks,
      icon: 'fas fa-exclamation-triangle',
      variant: 'error',
      to: '/hrms/performance'
    }
  }

  const handlePipelineTabChange = (tabId: PipelineTabId) => {
    setPipelineTab(tabId)
    setPipelineCurrentPage(1)
  }

  /* ----------------------------- Employee (agent/other) view ----------------------------- */

  if (!isOrganizationOrHr) {
    return <EmployeePerformancePage />
  }

  /* ----------------------------- Pipeline pagination ----------------------------- */

  const activeCol = pipelineColumns.find((c) => c.id === pipelineTab)
  const activeEmployees = activeCol?.employees ?? []
  const totalPages = Math.max(1, Math.ceil(activeEmployees.length / pipelineItemsPerPage))
  const safePage = Math.min(pipelineCurrentPage, totalPages)
  const paginatedEmployees = activeEmployees.slice(
    (safePage - 1) * pipelineItemsPerPage,
    safePage * pipelineItemsPerPage
  )

  // Give each bar room on small screens; the chart scrolls sideways instead of squashing
  const comboMinWidth = Math.max(320, chartData.length * 56)
  const trackedTotal = pieChartData.reduce((sum, entry) => sum + entry.value, 0)

  const title = ['administrator', 'organization', 'hr'].includes(profile?.role || '')
    ? 'Employees Performance'
    : 'My Employees Performance'

  /* ----------------------------- Render ----------------------------- */

  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-3 sm:p-4 md:p-6">
      {/* Header */}
      <div className="mb-5 sm:mb-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
              <i className="fas fa-chart-line text-lg text-white sm:text-xl" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl md:text-4xl">
                {title}
              </h1>
              <p className="mt-0.5 text-sm text-neutral-600 sm:text-base md:text-lg">
                Employee performance pipeline based on HRMS task completion
              </p>
            </div>
          </div>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodType)}
            className="w-full cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-700 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:text-sm md:w-auto"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>
      </div>

      {loading || orgLoading ? (
        <Loader embedded />
      ) : error ? (
        <div className="rounded-lg border border-error bg-error/10 p-4 text-center">
          <p className="font-semibold text-error">{error}</p>
        </div>
      ) : employeeData.length === 0 ? (
        <div className="rounded-xl border bg-background-secondary p-6 text-center shadow-lg sm:p-8">
          <p className="text-sm text-neutral-600 sm:text-base md:text-lg">
            No employee performance data found for this period.
          </p>
        </div>
      ) : (
        <>
          {/* ======================= Summary cards ======================= */}
          <div className="mb-6 grid grid-cols-2 gap-3 sm:mb-8 md:gap-6 lg:grid-cols-4">
            {cardOrder.map((key, index) => {
              const card = statCards[key]
              if (!card) return null
              return (
                <StatCard
                  key={key}
                  title={card.title}
                  value={card.value}
                  icon={card.icon}
                  variant={card.variant}
                  minimal={true}
                  onClick={() => navigate(card.to)}
                  {...getDragProps(index)}
                />
              )
            })}
          </div>

          {/* ======================= Charts ======================= */}
          <Panel title="Employee Performance Overview" icon="fa-chart-bar">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-0">
              {/* Combo chart: scrolls sideways on phones */}
              <div className="min-w-0 lg:col-span-2">
                <div className="overflow-x-auto pb-2">
                  <div className="h-[320px] sm:h-[350px]" style={{ minWidth: comboMinWidth }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={chartData}
                        margin={{ top: 20, right: 10, left: 0, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
                        <XAxis
                          dataKey="id"
                          tickFormatter={(value) => {
                            const item = chartData.find((d) => d.id === value)
                            return item ? item.name : value
                          }}
                          angle={-45}
                          textAnchor="end"
                          height={80}
                          interval={0}
                          stroke="var(--color-gray-500)"
                          style={{ fontSize: '11px' }}
                        />
                        <YAxis
                          yAxisId="left"
                          domain={[0, 100]}
                          stroke="var(--color-gray-500)"
                          style={{ fontSize: '11px' }}
                          width={40}
                        />
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          domain={[0, 100]}
                          stroke={COLORS.warning}
                          style={{ fontSize: '11px' }}
                          width={40}
                        />
                        <Tooltip content={<ComboTooltip />} />
                        <Legend wrapperStyle={{ paddingTop: '10px' }} iconType="rect" />
                        <Bar
                          yAxisId="left"
                          dataKey="score"
                          name="KPI Score"
                          radius={[4, 4, 0, 0]}
                          barSize={28}
                        >
                          {chartData.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={getBarColor(entry.score)} />
                          ))}
                        </Bar>
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="completionRate"
                          name="Completion %"
                          stroke={COLORS.warning}
                          strokeWidth={2}
                          dot={{ fill: COLORS.warning, strokeWidth: 2, r: 3, stroke: 'rgb(255, 255, 255)' }}
                          activeDot={{ r: 5 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>
                <p className="mt-1 text-center text-xs text-neutral-400 lg:hidden">
                  <i className="fas fa-arrows-alt-h mr-1"></i>
                  Swipe the chart sideways to see all employees
                </p>
              </div>

              {/* Donut + legend */}
              <div className="flex flex-col items-center border-t border-neutral-200 pt-6 lg:border-l lg:border-t-0 lg:pt-0">
                <div className="h-[240px] w-full sm:h-[260px] lg:h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius="85%"
                        innerRadius="50%"
                        paddingAngle={0}
                        labelLine={false}
                      >
                        {pieChartData.map((entry, index) => (
                          <Cell key={`pie-cell-${index}`} fill={entry.fill} stroke="none" />
                        ))}
                        <Label
                          content={({ viewBox }) => {
                            const { cx, cy } = viewBox as { cx: number; cy: number }
                            return (
                              <text
                                x={cx}
                                y={cy}
                                fill="#4b5563"
                                textAnchor="middle"
                                dominantBaseline="central"
                              >
                                <tspan x={cx} dy="-8" fontSize="12" fontWeight="bold">
                                  Tracked Employees
                                </tspan>
                                <tspan x={cx} dy="22" fontSize="24" fontWeight="bold">
                                  {trackedTotal}
                                </tspan>
                              </text>
                            )
                          }}
                        />
                      </Pie>
                      <Tooltip content={<PieTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2">
                  {pieChartData.map((entry) => (
                    <div key={entry.name} className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 flex-shrink-0 rounded-full"
                        style={{ backgroundColor: entry.fill }}
                      />
                      <span className="text-sm text-neutral-700">
                        {entry.name} <span className="font-semibold">({entry.percentage}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Panel>

          {/* ======================= Pipeline ======================= */}
          <div className="mb-6 sm:mb-8">
            <h2 className="mb-4 flex items-center text-base font-semibold text-neutral-900 sm:mb-6 sm:text-lg">
              <i className="fas fa-columns mr-2 w-5 text-neutral-600" />
              Performance Pipeline
            </h2>

            {/* Tabs + page size */}
            <div className="mb-5 flex flex-col gap-3 border-b border-neutral-200 sm:mb-6 md:flex-row md:items-center md:justify-between">
              <div className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
                <div className="flex min-w-max space-x-1">
                  {pipelineColumns.map((col) => (
                    <button
                      key={col.id}
                      onClick={() => handlePipelineTabChange(col.id)}
                      className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors cursor-pointer sm:px-4 ${
                        pipelineTab === col.id
                          ? `${col.borderColor} ${col.textColor}`
                          : 'border-transparent text-neutral-600 hover:text-neutral-900'
                      }`}
                    >
                      <span>{col.title}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs font-bold ${
                          pipelineTab === col.id
                            ? `${col.color} text-white`
                            : 'bg-neutral-200 text-neutral-600'
                        }`}
                      >
                        {col.employees.length}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 pb-3 md:pb-1">
                <span className="text-sm text-neutral-600">Show</span>
                <select
                  value={pipelineItemsPerPage}
                  onChange={(e) => {
                    setPipelineItemsPerPage(Number(e.target.value))
                    setPipelineCurrentPage(1)
                  }}
                  className="cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value={5}>5 items</option>
                  <option value={10}>10 items</option>
                  <option value={20}>20 items</option>
                  <option value={50}>50 items</option>
                </select>
              </div>
            </div>

            {!activeCol ? null : activeEmployees.length === 0 ? (
              <div className="rounded-xl border bg-background-secondary p-8 text-center shadow-lg">
                <p className="text-neutral-500">
                  No employees in the <span className="font-semibold">{activeCol.title}</span> category
                </p>
              </div>
            ) : (
              <>
                <div className="overflow-hidden rounded-xl border bg-background-secondary shadow-lg">
                  {/* Desktop header */}
                  <div className="hidden grid-cols-12 items-center gap-4 border-b border-neutral-200 bg-neutral-50 px-6 py-3 md:grid">
                    <div className="col-span-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">Employee</div>
                    <div className="col-span-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">Role</div>
                    <div className="col-span-3 text-xs font-semibold uppercase tracking-wider text-neutral-500">KPI Progress</div>
                    <div className="col-span-2 text-xs font-semibold uppercase tracking-wider text-neutral-500">Tasks</div>
                    <div className="col-span-2 text-center text-xs font-semibold uppercase tracking-wider text-neutral-500">Action</div>
                  </div>

                  <div className="divide-y divide-neutral-100">
                    {paginatedEmployees.map((emp) => {
                      const userName =
                        emp.user_name && emp.user_name.trim().length > 0 ? emp.user_name : 'Unknown'
                      const score = getScore(emp)
                      const completed = emp.completed_tasks ?? 0
                      const total = emp.total_tasks ?? 0
                      const open = () => navigate(`/hrms/performance/employee/${emp.user_id}`)

                      return (
                        <div
                          key={emp.user_id}
                          onClick={open}
                          className="cursor-pointer transition-colors hover:bg-neutral-50 active:bg-neutral-50"
                        >
                          {/* Mobile: card */}
                          <div className="space-y-3 p-4 md:hidden">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-neutral-900">{userName}</p>
                                {emp.user_email && (
                                  <p className="truncate text-xs text-neutral-500">{emp.user_email}</p>
                                )}
                              </div>
                              <span className="flex-shrink-0 rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-medium capitalize text-neutral-700">
                                {emp.user_role || 'Employee'}
                              </span>
                            </div>

                            <div>
                              <p className="mb-1 text-xs text-neutral-500">KPI Progress</p>
                              <ScoreBar
                                score={score}
                                barClass={activeCol.color}
                                textClass={activeCol.textColor}
                              />
                            </div>

                            <div className="flex items-center justify-between gap-3">
                              <p className="text-sm">
                                <span className="text-neutral-500">Tasks: </span>
                                <span className="font-semibold text-neutral-800">{completed}</span>
                                <span className="text-neutral-400"> / {total}</span>
                              </p>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  open()
                                }}
                                className="rounded-lg bg-primary px-3 py-2 text-sm text-white transition-colors hover:bg-primary/90 cursor-pointer"
                              >
                                <i className="fas fa-eye mr-1"></i> View Report
                              </button>
                            </div>
                          </div>

                          {/* Desktop: row */}
                          <div className="hidden grid-cols-12 items-center gap-4 px-6 py-4 md:grid">
                            <div className="col-span-3 min-w-0">
                              <p className="truncate text-sm font-semibold text-neutral-900">{userName}</p>
                              {emp.user_email && (
                                <p className="mt-0.5 truncate text-xs text-neutral-500">{emp.user_email}</p>
                              )}
                            </div>
                            <div className="col-span-2">
                              <span className="inline-block rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-medium capitalize text-neutral-700">
                                {emp.user_role || 'Employee'}
                              </span>
                            </div>
                            <div className="col-span-3">
                              <ScoreBar
                                score={score}
                                barClass={activeCol.color}
                                textClass={activeCol.textColor}
                              />
                            </div>
                            <div className="col-span-2">
                              <span className="text-sm font-semibold text-neutral-800">{completed}</span>
                              <span className="text-sm text-neutral-400"> / {total}</span>
                            </div>
                            <div className="col-span-2 text-center">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  open()
                                }}
                                className="rounded-lg bg-primary px-3 py-1.5 text-sm text-white transition-colors hover:bg-primary/90 cursor-pointer"
                              >
                                <i className="fas fa-eye mr-1"></i> View Report
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>

                <div className="mt-4 rounded-xl border bg-background-secondary px-4 py-3 shadow-sm sm:mt-6 sm:px-6 sm:py-4">
                  <Pagination
                    currentPage={safePage}
                    totalPages={totalPages}
                    onChange={setPipelineCurrentPage}
                  />
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}