import { useEffect, useState, useMemo } from 'react'
import { TaskPerformanceService, type OrganizationKpi, type PeriodType } from '../../../services/performanceService'

export default function OrganizationAnalytics() {
  const [period, setPeriod] = useState<PeriodType>('monthly')
  const [data, setData] = useState<OrganizationKpi[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    const load = async () => {
      try {
        setLoading(true)
        const kpis = await TaskPerformanceService.getOrganizationPerformance(period)
        if (isMounted) {
          setData(kpis)
          setError(null)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load organization analytics'
        if (isMounted) {
          setError(message)
          setData([])
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }
    load()
    return () => { isMounted = false }
  }, [period])

  const hrData = useMemo(() => {
    const hrMap = new Map<string, { hrId: string; hrName: string; employees: OrganizationKpi[] }>()
    
    data.forEach((kpi) => {
      if (kpi.user_role === 'hr' && kpi.hr_manager_id) {
        const hrId = kpi.hr_manager_id
        if (!hrMap.has(hrId)) {
          hrMap.set(hrId, { hrId, hrName: kpi.user_name, employees: [] })
        }
        hrMap.get(hrId)?.employees.push(kpi)
      }
    })

    return Array.from(hrMap.values()).map((hr) => ({
      hrId: hr.hrId,
      hrName: hr.hrName,
      avgScore: hr.employees.reduce((sum, e) => sum + e.performance_score, 0) / hr.employees.length || 0,
      totalEmployees: hr.employees.length,
      employees: hr.employees,
    }))
  }, [data])

  const managerData = useMemo(() => {
    const managerMap = new Map<string, { managerId: string; managerName: string; employees: OrganizationKpi[] }>()
    
    data.forEach((kpi) => {
      if (kpi.user_role === 'agent' && kpi.reporting_manager_id) {
        const managerId = kpi.reporting_manager_id
        if (!managerMap.has(managerId)) {
          managerMap.set(managerId, { managerId, managerName: 'Manager', employees: [] })
        }
        managerMap.get(managerId)?.employees.push(kpi)
      }
    })

    const managerIds = Array.from(managerMap.keys())
    const managerNames = new Map<string, string>()
    data.forEach((kpi) => {
      if (managerIds.includes(kpi.user_id)) {
        managerNames.set(kpi.user_id, kpi.user_name)
      }
    })

    return Array.from(managerMap.values()).map((mgr) => ({
      managerId: mgr.managerId,
      managerName: managerNames.get(mgr.managerId) || mgr.managerName,
      avgScore: mgr.employees.reduce((sum, e) => sum + e.performance_score, 0) / mgr.employees.length || 0,
      totalEmployees: mgr.employees.length,
      employees: mgr.employees,
    }))
  }, [data])

  const maxScore = Math.max(...data.map((d) => d.performance_score), 100)

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl" />
          </div>
          <p className="text-neutral-600 text-lg">Loading organization analytics...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="bg-error/10 border border-error rounded-lg p-6 text-center">
          <p className="text-error font-semibold">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-chart-bar text-white text-xl" />
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Organization Performance Analytics</h1>
            <p className="text-neutral-600 text-lg">Company-wide KPI performance comparison</p>
          </div>
        </div>

        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as PeriodType)}
          className="px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </div>

      {data.length === 0 ? (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <p className="text-neutral-600 text-center">No performance data available for this period.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-user-tie w-5 h-5 mr-2 text-neutral-600" />
                HR Performance Comparison
              </h2>
              {hrData.length === 0 ? (
                <p className="text-neutral-600">No HR data available.</p>
              ) : (
                <div className="space-y-4">
                  {hrData
                    .sort((a, b) => b.avgScore - a.avgScore)
                    .map((hr) => (
                      <div key={hr.hrId} className="bg-white p-4 rounded-lg border">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <p className="font-semibold text-neutral-900">{hr.hrName}</p>
                            <p className="text-sm text-neutral-500">{hr.totalEmployees} employees</p>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-primary">{hr.avgScore.toFixed(1)}%</p>
                            <p className="text-xs text-neutral-500">Avg KPI</p>
                          </div>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-3 overflow-hidden">
                          <div
                            className="bg-primary h-3 rounded-full transition-all duration-500"
                            style={{ width: `${(hr.avgScore / maxScore) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
                <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600" />
                Manager Performance Comparison
              </h2>
              {managerData.length === 0 ? (
                <p className="text-neutral-600">No manager data available.</p>
              ) : (
                <div className="space-y-4">
                  {managerData
                    .sort((a, b) => b.avgScore - a.avgScore)
                    .map((mgr) => (
                      <div key={mgr.managerId} className="bg-white p-4 rounded-lg border">
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <p className="font-semibold text-neutral-900">{mgr.managerName}</p>
                            <p className="text-sm text-neutral-500">{mgr.totalEmployees} team members</p>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-primary">{mgr.avgScore.toFixed(1)}%</p>
                            <p className="text-xs text-neutral-500">Avg KPI</p>
                          </div>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-3 overflow-hidden">
                          <div
                            className="bg-success h-3 rounded-full transition-all duration-500"
                            style={{ width: `${(mgr.avgScore / maxScore) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center mb-6">
              <i className="fas fa-table w-5 h-5 mr-2 text-neutral-600" />
              All Employees Performance
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-neutral-200">
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Employee</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Role</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">KPI Score</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Tasks</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Completed</th>
                    <th className="text-left py-3 px-4 font-semibold text-neutral-900">Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {data
                    .sort((a, b) => b.performance_score - a.performance_score)
                    .map((kpi) => (
                      <tr key={kpi.user_id} className="border-b border-neutral-200 hover:bg-neutral-50">
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-medium text-neutral-900">{kpi.user_name}</p>
                            {kpi.user_email && <p className="text-sm text-neutral-500">{kpi.user_email}</p>}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-1 rounded text-sm capitalize bg-info/10 text-info">
                            {kpi.user_role}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center">
                            <span className="text-xl font-bold text-primary mr-2">
                              {kpi.performance_score.toFixed(1)}%
                            </span>
                            <div className="w-24 bg-neutral-200 rounded-full h-2">
                              <div
                                className={`h-2 rounded-full ${
                                  kpi.performance_score >= 80
                                    ? 'bg-success'
                                    : kpi.performance_score >= 60
                                    ? 'bg-warning'
                                    : 'bg-error'
                                }`}
                                style={{ width: `${kpi.performance_score}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-neutral-700">{kpi.total_tasks}</td>
                        <td className="py-3 px-4 text-success font-semibold">{kpi.completed_tasks}</td>
                        <td className="py-3 px-4 text-error font-semibold">{kpi.overdue_tasks}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

