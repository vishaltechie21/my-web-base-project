import { useEffect, useState } from 'react'
import { TaskPerformanceService, type EmployeeKpi, type PeriodType } from '../../../services/performanceService'

export default function MyPerformance() {
  const [period, setPeriod] = useState<PeriodType>('monthly')
  const [data, setData] = useState<EmployeeKpi | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const load = async () => {
      try {
        setLoading(true)
        const kpi = await TaskPerformanceService.getMyPerformance(period)
        if (isMounted) {
          setData(kpi)
          setError(null)
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load performance'
        if (isMounted) {
          setError(message)
          setData(null)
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
  }, [period])

  const score = data?.performance_score ?? 0
  const progressWidth = `${Math.min(100, Math.max(0, score))}%`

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
          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-primary text-2xl" />
            </div>
            <p className="text-neutral-600 text-lg">Calculating your KPI...</p>
          </div>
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


