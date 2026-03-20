import { useEffect, useState, useMemo } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { type EmployeeKpi, type OrganizationKpi, type PeriodType } from '../../../services/performanceService'
import { EmployeeService } from '../../../services/employeeService'
import { HrmsTaskService } from '../../../services/hrmsTaskService'
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell } from 'recharts'
import Loader from '../../../components/Loader'
import { startOfDay, startOfWeek, startOfMonth, isAfter } from 'date-fns'
import { type CrmUserProfile } from '../../../types/user'
import { useHRMSOrganization } from '../../../hooks/useHRMSOrganization'

export default function MyPerformance() {
  const { data: profile } = useProfile()
  const { organizationId, loading: orgLoading } = useHRMSOrganization()
  const [period, setPeriod] = useState<PeriodType>('monthly')
  const [data, setData] = useState<EmployeeKpi | null>(null)
  const [employeeData, setEmployeeData] = useState<OrganizationKpi[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const isOrganizationOrHr = profile?.role === 'administrator' || profile?.role === 'organization' || profile?.role === 'hr'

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

          // Load employee performance data for Organization or HR directly from Supabase
          // instead of the failing API
          const employeeService = new EmployeeService(profile)
          const taskService = new HrmsTaskService(profile)

          try {
            // 1. Get Employees
            const employees: CrmUserProfile[] = await employeeService.getEmployeesByOrganization(organizationId)

            // 2. Get All Tasks for Organization
            // We fetch all tasks and filter in memory for efficiency
            const tasks = await taskService.getTasks({ organizationId })

            // 3. Calculate Date Range
            const now = new Date()
            let startDate = startOfMonth(now)
            if (period === 'weekly') startDate = startOfWeek(now)
            if (period === 'daily') startDate = startOfDay(now)

            // 4. Process Data per Employee
            const processedData: OrganizationKpi[] = employees.map(emp => {
              // Filter tasks for this employee and period
              const userTasks = tasks.filter(t => {
                const taskDate = new Date(t.created_at)
                return t.assigned_to === emp.id && isAfter(taskDate, startDate)
              })

              const total = userTasks.length
              const completed = userTasks.filter(t => t.status === 'completed').length

              // Calculate overdue (status is overdue, OR due date passed and not completed)
              const overdue = userTasks.filter(t => {
                if (t.status === 'overdue') return true
                if (t.status === 'completed' || t.status === 'cancelled') return false
                return new Date(t.due_date) < now
              }).length

              // Score Calculation:
              // - On-time completion: 1.0 points
              // - Late completion <= 3 hours: 0.7 points (Good category)
              // - Late completion > 3 hours and <= 12 hours: 0.5 points (Needs Improvement category)
              // - Late completion > 12 hours: 0.3 points (Poor category)
              let weightedPoints = 0
              userTasks.forEach(t => {
                if (t.status === 'completed') {
                  if (t.completed_at && t.due_date) {
                    const completedAt = new Date(t.completed_at).getTime()
                    const dueDate = new Date(t.due_date).getTime()

                    if (completedAt <= dueDate) {
                      weightedPoints += 1.0
                    } else {
                      const diffInHours = (completedAt - dueDate) / (1000 * 60 * 60)
                      if (diffInHours <= 3) {
                        weightedPoints += 0.7
                      } else if (diffInHours <= 12) {
                        weightedPoints += 0.5
                      } else {
                        weightedPoints += 0.3
                      }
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

            // Sort by score descending
            processedData.sort((a, b) => b.performance_score - a.performance_score)

            if (isMounted) {
              setEmployeeData(processedData)
              setError(null)
            }

          } catch (err) {
            console.error("Error calculating organization performance:", err)
            // Fallback to empty
            if (isMounted) {
              setEmployeeData([])
              setError("Failed to load employee data")
            }
          }

        } else {
          // Load personal performance data
          // Reuse the same logic for consistency, or keep API if it works?
          // Let's switch to direct calculation for consistency.
          const taskService = new HrmsTaskService(profile)
          const tasks = await taskService.getTasks({ assignedTo: profile.id })

          const now = new Date()
          let startDate = startOfMonth(now)
          if (period === 'weekly') startDate = startOfWeek(now)
          if (period === 'daily') startDate = startOfDay(now)

          const userTasks = tasks.filter(t => {
            const taskDate = new Date(t.created_at)
            return isAfter(taskDate, startDate)
          })

          const total = userTasks.length
          const completed = userTasks.filter(t => t.status === 'completed').length
          const overdue = userTasks.filter(t => {
            if (t.status === 'overdue') return true
            if (t.status === 'completed' || t.status === 'cancelled') return false
            return new Date(t.due_date) < now
          }).length
          // Score Calculation:
          // - On-time completion: 1.0 points
          // - Late completion <= 3 hours: 0.7 points (Good category)
          // - Late completion > 3 hours and <= 12 hours: 0.5 points (Needs Improvement category)
          // - Late completion > 12 hours: 0.3 points (Poor category)
          let weightedPoints = 0
          userTasks.forEach(t => {
            if (t.status === 'completed') {
              if (t.completed_at && t.due_date) {
                const completedAt = new Date(t.completed_at).getTime()
                const dueDate = new Date(t.due_date).getTime()

                if (completedAt <= dueDate) {
                  weightedPoints += 1.0
                } else {
                  const diffInHours = (completedAt - dueDate) / (1000 * 60 * 60)
                  if (diffInHours <= 3) {
                    weightedPoints += 0.7
                  } else if (diffInHours <= 12) {
                    weightedPoints += 0.5
                  } else {
                    weightedPoints += 0.3
                  }
                }
              } else {
                weightedPoints += 1.0
              }
            }
          })

          const score = total > 0 ? (weightedPoints / total) * 100 : 0

          if (isMounted) {
            setData({
              user_id: profile.id,
              period_type: period,
              period_value: startDate.toISOString(),
              total_tasks: total,
              completed_tasks: completed,
              overdue_tasks: overdue,
              performance_score: Number(score.toFixed(1))
            })
            setError(null)
          }
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load performance'
        if (isMounted) {
          setError(message)
          setData(null)
          setEmployeeData([])
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    load()

    return () => {
      isMounted = false
    }
  }, [period, isOrganizationOrHr, profile, organizationId])

  // Prepare chart data for combo chart
  const chartData = useMemo(() => {
    if (!isOrganizationOrHr || employeeData.length === 0) return []

    return employeeData
      .sort((a, b) => b.performance_score - a.performance_score)
      .map((emp) => {
        const userName = emp.user_name && emp.user_name.trim().length > 0 ? emp.user_name : 'Unknown'
        const userEmail = emp.user_email || ''
        const userRole = emp.user_role || ''
        const completed = emp.completed_tasks ?? 0
        const total = emp.total_tasks ?? 0
        const overdue = emp.overdue_tasks ?? 0
        const rawScore = typeof emp.performance_score === 'number' ? emp.performance_score : 0

        const completionRate =
          total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0

        return {
          id: emp.user_id,
          name: userName.length > 15 ? `${userName.substring(0, 15)}...` : userName,
          fullName: userName,
          email: userEmail,
          role: userRole,
          score: Number(rawScore.toFixed(1)),
          completionRate,
          completed,
          total,
          overdue,
        }
      })
  }, [employeeData, isOrganizationOrHr])

  // Group employees by performance score for pipeline view
  const pipelineColumns = useMemo(() => {
    if (!isOrganizationOrHr || employeeData.length === 0) return []

    const excellent = employeeData.filter(emp => (typeof emp.performance_score === 'number' ? emp.performance_score : 0) >= 80)
    const good = employeeData.filter(emp => {
      const score = typeof emp.performance_score === 'number' ? emp.performance_score : 0
      return score >= 60 && score < 80
    })
    const needsImprovement = employeeData.filter(emp => {
      const score = typeof emp.performance_score === 'number' ? emp.performance_score : 0
      return score >= 40 && score < 60
    })
    const poor = employeeData.filter(emp => (typeof emp.performance_score === 'number' ? emp.performance_score : 0) < 40)

    return [
      { title: 'Excellent (80-100)', employees: excellent, color: 'bg-success', textColor: 'text-success', borderColor: 'border-success' },
      { title: 'Good (60-79)', employees: good, color: 'bg-primary', textColor: 'text-primary', borderColor: 'border-primary' },
      { title: 'Needs Improvement (40-59)', employees: needsImprovement, color: 'bg-warning', textColor: 'text-warning', borderColor: 'border-warning' },
      { title: 'Poor (0-39)', employees: poor, color: 'bg-error', textColor: 'text-error', borderColor: 'border-error' },
    ]
  }, [employeeData, isOrganizationOrHr])

  // Custom tooltip for combo chart
  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ name: string; value: number; payload: { fullName: string; email: string; role: string; score: number; completionRate: number; completed: number; total: number; overdue: number } }> }) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload
      return (
        <div className="bg-white border border-neutral-200 rounded-lg p-3 shadow-lg">
          <p className="font-semibold text-neutral-900 mb-1">{data.fullName}</p>
          {(data.email || data.role) && (
            <div className="text-xs text-neutral-500 mb-2 pb-2 border-b border-neutral-100">
              {data.email && <p className="mb-0.5">{data.email}</p>}
              {data.role && <p className="capitalize px-1.5 py-0.5 bg-neutral-100 rounded inline-block">{data.role}</p>}
            </div>
          )}
          {payload.map((entry, index) => (
            <p key={index} className="text-sm text-neutral-600 mb-1">
              <span className="font-semibold">{entry.name}:</span>{' '}
              {entry.name === 'KPI Score' ? `${entry.value} / 100` : `${entry.value}%`}
            </p>
          ))}
          <p className="text-sm text-neutral-600 mb-1">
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
    return null
  }

  // Get bar color based on score
  const getBarColor = (score: number) => {
    if (score >= 80) return 'rgb(5, 118, 66)' // success
    if (score >= 60) return 'rgb(45, 101, 188)' // primary
    if (score >= 40) return 'rgb(227, 123, 0)' // warning
    return 'rgb(211, 50, 47)' // error
  }

  // Calculate overall performance metrics for HR/Organization
  const overallMetrics = useMemo(() => {
    if (!isOrganizationOrHr || employeeData.length === 0) {
      return {
        averageKpiScore: 0,
        totalEmployees: 0,
        totalTasks: 0,
        totalCompletedTasks: 0,
        totalOverdueTasks: 0,
        overallCompletionRate: 0,
      }
    }

    const totalTasks = employeeData.reduce((sum, emp) => sum + (emp.total_tasks ?? 0), 0)
    const totalCompleted = employeeData.reduce((sum, emp) => sum + (emp.completed_tasks ?? 0), 0)
    const totalOverdue = employeeData.reduce((sum, emp) => sum + (emp.overdue_tasks ?? 0), 0)
    const sumScores = employeeData.reduce((sum, emp) => sum + (typeof emp.performance_score === 'number' ? emp.performance_score : 0), 0)
    const averageScore = employeeData.length > 0 ? sumScores / employeeData.length : 0
    const completionRate = totalTasks > 0 ? (totalCompleted / totalTasks) * 100 : 0

    return {
      averageKpiScore: Number(averageScore.toFixed(1)),
      totalEmployees: employeeData.length,
      totalTasks,
      totalCompletedTasks: totalCompleted,
      totalOverdueTasks: totalOverdue,
      overallCompletionRate: Number(completionRate.toFixed(1)),
    }
  }, [employeeData, isOrganizationOrHr])

  const score = data?.performance_score ?? 0
  const progressWidth = `${Math.min(100, Math.max(0, score))}%`

  // Show pipeline view for Organization and HR roles
  if (isOrganizationOrHr) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-chart-line text-white text-xl" />
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Employees Performance</h1>
              <p className="text-neutral-600 text-lg">Employee performance pipeline based on HRMS task completion</p>
            </div>
          </div>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as PeriodType)}
            className="border border-neutral-300 rounded-lg px-3 py-2 text-sm text-neutral-700 bg-white"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </div>

        {loading || orgLoading ? (
          <Loader embedded />
        ) : error ? (
          <div className="bg-error/10 border border-error rounded-lg p-4 text-center">
            <p className="text-error font-semibold">{error}</p>
          </div>
        ) : employeeData.length === 0 ? (
          <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
            <p className="text-neutral-600 text-lg">No employee performance data found for this period.</p>
          </div>
        ) : (
          <>
            {/* Overall Performance Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-4 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <i className="fas fa-chart-line text-primary text-xl"></i>
                  </div>
                </div>
                <h3 className="text-sm font-medium text-neutral-600 mb-1">Overall KPI Score</h3>
                <p className="text-3xl font-bold text-primary">{overallMetrics.averageKpiScore} / 100</p>
                <div className="mt-3 w-full bg-neutral-200 rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, overallMetrics.averageKpiScore))}%` }}
                  />
                </div>
              </div>

              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-4 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="w-12 h-12 bg-success/10 rounded-xl flex items-center justify-center">
                    <i className="fas fa-users text-success text-xl"></i>
                  </div>
                </div>
                <h3 className="text-sm font-medium text-neutral-600 mb-1">Total Employees</h3>
                <p className="text-3xl font-bold text-success">{overallMetrics.totalEmployees}</p>
                <p className="text-xs text-neutral-500 mt-2">Active employees tracked</p>
              </div>

              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-4 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="w-12 h-12 bg-warning/10 rounded-xl flex items-center justify-center">
                    <i className="fas fa-tasks text-warning text-xl"></i>
                  </div>
                </div>
                <h3 className="text-sm font-medium text-neutral-600 mb-1">Completion Rate</h3>
                <p className="text-3xl font-bold text-warning">{overallMetrics.overallCompletionRate}%</p>
                <p className="text-xs text-neutral-500 mt-2">
                  {overallMetrics.totalCompletedTasks} / {overallMetrics.totalTasks} tasks
                </p>
              </div>

              <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
                <div className="mb-4 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="w-12 h-12 bg-error/10 rounded-xl flex items-center justify-center">
                    <i className="fas fa-exclamation-triangle text-error text-xl"></i>
                  </div>
                </div>
                <h3 className="text-sm font-medium text-neutral-600 mb-1">Overdue Tasks</h3>
                <p className="text-3xl font-bold text-error">{overallMetrics.totalOverdueTasks}</p>
                <p className="text-xs text-neutral-500 mt-2">Requires attention</p>
              </div>
            </div>

            {/* Bar Chart Section */}
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-4">
                <i className="fas fa-chart-bar w-5 h-5 mr-2 text-neutral-600" />
                Employee Performance Overview
              </h2>
              <div className="h-[600px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={chartData}
                    margin={{ top: 20, right: 50, left: 20, bottom: 60 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" />
                    <XAxis
                      dataKey="id"
                      tickFormatter={(value) => {
                        const item = chartData.find(d => d.id === value)
                        return item ? item.name : value
                      }}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                      stroke="var(--color-gray-500)"
                      style={{ fontSize: '11px' }}
                    />
                    <YAxis
                      yAxisId="left"
                      domain={[0, 100]}
                      stroke="var(--color-gray-500)"
                      style={{ fontSize: '11px' }}
                      width={40}
                      label={{ value: 'KPI Score', angle: -90, position: 'insideLeft', style: { fontSize: '11px' } }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 100]}
                      stroke="rgb(227, 123, 0)"
                      style={{ fontSize: '11px' }}
                      width={50}
                      label={{ value: 'Completion %', angle: 90, position: 'insideRight', style: { fontSize: '11px' } }}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      wrapperStyle={{ paddingTop: '10px' }}
                      iconType="rect"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="score"
                      name="KPI Score"
                      radius={[4, 4, 0, 0]}
                      barSize={30}
                    >
                      {chartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={getBarColor(entry.score)}
                        />
                      ))}
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="completionRate"
                      name="Completion %"
                      stroke="rgb(227, 123, 0)"
                      strokeWidth={2}
                      dot={{ fill: 'rgb(227, 123, 0)', strokeWidth: 2, r: 3, stroke: 'rgb(255, 255, 255)' }}
                      activeDot={{ r: 5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Pipeline Cards Section */}
            <div className="mb-8">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-columns w-5 h-5 mr-2 text-neutral-600" />
                Performance Pipeline
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {pipelineColumns.map((column) => (
                  <div key={column.title} className="bg-background-secondary rounded-lg shadow-lg border">
                    <div className={`${column.color} text-white p-4 rounded-t-lg`}>
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-semibold">{column.title}</h2>
                        <span className="bg-white/20 px-2 py-1 rounded text-sm font-bold">
                          {column.employees.length}
                        </span>
                      </div>
                    </div>
                    <div className="p-4 space-y-3 max-h-[600px] overflow-y-auto">
                      {column.employees.length === 0 ? (
                        <p className="text-neutral-500 text-sm text-center py-4">No employees in this category</p>
                      ) : (
                        column.employees.map((employee) => {
                          const userName = employee.user_name && employee.user_name.trim().length > 0 ? employee.user_name : 'Unknown'
                          return (
                            <div
                              key={employee.user_id}
                              className="bg-white border border-neutral-200 rounded-lg p-4 hover:shadow-md transition-shadow"
                            >
                              <div className="flex items-start justify-between mb-2">
                                <div className="flex-1">
                                  <h3 className="font-semibold text-neutral-900 text-sm">{userName}</h3>
                                  {employee.user_email && (
                                    <p className="text-xs text-neutral-500 mt-1">{employee.user_email}</p>
                                  )}
                                  {employee.user_role && (
                                    <span className="inline-block mt-1 px-2 py-0.5 bg-neutral-100 text-neutral-600 text-xs rounded">
                                      {employee.user_role}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="mt-3 space-y-2">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-neutral-600">KPI Score</span>
                                  <span className={`text-sm font-bold ${column.textColor}`}>
                                    {(typeof employee.performance_score === 'number' ? employee.performance_score : 0).toFixed(1)} / 100
                                  </span>
                                </div>
                                <div className="w-full bg-neutral-200 rounded-full h-2">
                                  <div
                                    className={`${column.color} h-2 rounded-full transition-all`}
                                    style={{ width: `${Math.min(100, Math.max(0, typeof employee.performance_score === 'number' ? employee.performance_score : 0))}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-xs text-neutral-600 mt-2">
                                  <span>Tasks: {employee.completed_tasks ?? 0}/{employee.total_tasks ?? 0}</span>
                                  {(employee.overdue_tasks ?? 0) > 0 && (
                                    <span className="text-error font-semibold">
                                      Overdue: {employee.overdue_tasks ?? 0}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    )
  }

  // Show personal performance view for other roles
  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-chart-line text-white text-xl" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">My Task Performance</h1>
            <p className="text-neutral-600 text-lg">KPI score based on HRMS task completion</p>
          </div>
        </div>

        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as PeriodType)}
          className="border border-neutral-300 rounded-lg px-3 py-2 text-sm text-neutral-700 bg-white"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>

      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-8">
        {loading ? (
          <Loader embedded />
        ) : error ? (
          <div className="bg-error/10 border border-error rounded-lg p-4 text-center">
            <p className="text-error font-semibold">{error}</p>
          </div>
        ) : !data ? (
          <p className="text-neutral-600">No tasks found for this period.</p>
        ) : (
          <>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6">
              <div>
                <p className="text-sm text-neutral-500 uppercase tracking-wide mb-1">KPI Score</p>
                <p className="text-4xl font-bold text-primary">
                  {score.toFixed(1)}
                  <span className="text-lg text-neutral-500 ml-1">/ 100</span>
                </p>
              </div>
              <div className="mt-4 md:mt-0">
                <p className="text-sm text-neutral-500 mb-1">
                  Tasks Completed: <span className="font-semibold text-neutral-900">{data.completed_tasks}</span> /
                  <span className="font-semibold text-neutral-900"> {data.total_tasks}</span>
                </p>
                <p className="text-sm text-error">
                  Overdue Tasks:{' '}
                  <span className="font-semibold">
                    {data.overdue_tasks}
                  </span>
                </p>
              </div>
            </div>

            <div className="w-full bg-neutral-200 rounded-full h-4 overflow-hidden mb-4">
              <div className="bg-success h-4 rounded-full transition-all duration-500" style={{ width: progressWidth }} />
            </div>

            <p className="text-sm text-neutral-500">
              KPI is calculated from your HRMS tasks considering on-time completion, delays, overdue items, and task
              priority weightage.
            </p>
          </>
        )}
      </div>
    </div>
  )
}


