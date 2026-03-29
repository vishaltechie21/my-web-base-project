import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService } from '../../services/hrmsDashboardService'

export interface EmployeePerformanceSummary {
  topPerformers: Array<{
    id: string
    name: string
    email: string | null
    department: string | null
    performance_rating: number
    kpi_score: number | null
    task_completion_rate: number | null
  }>
  ratingDistribution: {
    excellent: number // 4.5-5.0
    good: number // 3.5-4.5
    average: number // 2.5-3.5
    needsImprovement: number // 1.0-2.5
  }
  recentAppraisals: Array<{
    id: string
    user_id: string
    user_name: string
    appraisal_period: string
    overall_rating: number | null
    status: string
    end_date: string
  }>
  totalEmployees: number
}

interface EmployeePerformanceWidgetProps {
  organizationId?: string | null
  userIds?: string[] // Optional: filter by specific user IDs (for HR/Manager roles)
}

export default function EmployeePerformanceWidget({
  organizationId,
  userIds
}: EmployeePerformanceWidgetProps) {
  const navigate = useNavigate()
  const [performance, setPerformance] = useState<EmployeePerformanceSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadPerformance = async () => {
      try {
        setLoading(true)
        setError(null)
        const data = await HrmsDashboardService.getEmployeePerformanceSummary(organizationId, userIds)
        if (isMounted) {
          setPerformance(data)
        }
      } catch (err) {
        console.error('Error loading performance data:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load performance data')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadPerformance()

    return () => {
      isMounted = false
    }
  }, [organizationId, userIds])

  if (loading) {
    return (
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-star w-5 h-5 mr-2 text-neutral-600" />
            Employee Performance
          </h2>
        </div>
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-star w-5 h-5 mr-2 text-neutral-600" />
            Employee Performance
          </h2>
        </div>
        <div className="text-center py-8">
          <p className="text-error text-sm">{error}</p>
        </div>
      </div>
    )
  }

  if (!performance) {
    return null
  }

  const totalRated = performance.ratingDistribution.excellent +
    performance.ratingDistribution.good +
    performance.ratingDistribution.average +
    performance.ratingDistribution.needsImprovement

  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
          <i className="fas fa-star w-5 h-5 mr-2 text-neutral-600" />
          Employee Performance
        </h2>
        <button
          onClick={() => navigate('/hrms/performance')}
          className="text-sm text-primary hover:text-primary/80 font-medium"
        >
          View All
        </button>
      </div>

      {/* Rating Distribution */}
      {totalRated > 0 && (
        <div className="mb-8 p-5 rounded-2xl bg-neutral-50/50 border border-neutral-100">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-4 flex items-center">
            <i className="fas fa-chart-pie mr-2 text-neutral-400" />
            Performance Distribution
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white p-4 rounded-xl border border-neutral-100 shadow-sm transition-all hover:shadow-md">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-neutral-700">Excellent</span>
                <span className="px-2 py-0.5 rounded-full bg-success/10 text-success text-[10px] font-black">
                  {performance.ratingDistribution.excellent}
                </span>
              </div>
              <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-success h-2 rounded-full transition-all duration-1000 ease-out"
                  style={{
                    width: `${(performance.ratingDistribution.excellent / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-neutral-100 shadow-sm transition-all hover:shadow-md">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-neutral-700">Good</span>
                <span className="px-2 py-0.5 rounded-full bg-info/10 text-info text-[10px] font-black">
                  {performance.ratingDistribution.good}
                </span>
              </div>
              <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-info h-2 rounded-full transition-all duration-1000 ease-out"
                  style={{
                    width: `${(performance.ratingDistribution.good / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-neutral-100 shadow-sm transition-all hover:shadow-md">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-neutral-700">Average</span>
                <span className="px-2 py-0.5 rounded-full bg-warning/10 text-warning text-[10px] font-black">
                  {performance.ratingDistribution.average}
                </span>
              </div>
              <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-warning h-2 rounded-full transition-all duration-1000 ease-out"
                  style={{
                    width: `${(performance.ratingDistribution.average / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-neutral-100 shadow-sm transition-all hover:shadow-md">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold text-neutral-700">Needs Help</span>
                <span className="px-2 py-0.5 rounded-full bg-error/10 text-error text-[10px] font-black">
                  {performance.ratingDistribution.needsImprovement}
                </span>
              </div>
              <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-error h-2 rounded-full transition-all duration-1000 ease-out"
                  style={{
                    width: `${(performance.ratingDistribution.needsImprovement / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Top Performers */}
      {performance.topPerformers.length > 0 && (
        <div className="mb-8">
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-4 flex items-center">
            <i className="fas fa-trophy mr-2 text-warning" />
            Top Performers
          </h3>
          <div className="space-y-3">
            {performance.topPerformers.slice(0, 5).map((performer, index) => (
              <div
                key={performer.id}
                className="group relative overflow-hidden bg-white p-4 rounded-2xl border border-neutral-200/80 hover:border-success/30 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 cursor-pointer"
                onClick={() => navigate(`/hrms/employees/${performer.id}`)}
              >
                <div className="flex items-center justify-between relative z-10">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm group-hover:scale-110 duration-300 ${
                      index === 0 ? 'bg-amber-500 text-white shadow-amber-200' : 
                      index === 1 ? 'bg-neutral-400 text-white shadow-neutral-200' : 
                      index === 2 ? 'bg-orange-400 text-white shadow-orange-200' : 
                      'bg-neutral-50 text-neutral-400'
                    }`}>
                      {index <= 2 ? <i className="fas fa-medal text-sm" /> : <span className="text-xs font-black">{index + 1}</span>}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-900 truncate group-hover:text-primary transition-colors">
                        {performer.name}
                      </p>
                      <p className="text-[10px] font-medium text-neutral-400 uppercase tracking-wider truncate">
                        {performer.department || 'General'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-neutral-50 px-3 py-1.5 rounded-full shrink-0 ml-3">
                    <i className="fas fa-star text-warning text-[10px]" />
                    <span className="text-sm font-black text-neutral-900">
                      {performer.performance_rating.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Appraisals */}
      {performance.recentAppraisals.length > 0 && (
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-4 flex items-center">
            <i className="fas fa-history mr-2 text-neutral-400" />
            Recent Appraisals
          </h3>
          <div className="grid grid-cols-1 gap-3 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
            {performance.recentAppraisals.slice(0, 3).map((appraisal) => (
              <div
                key={appraisal.id}
                className="bg-neutral-50/50 p-4 rounded-xl border border-neutral-100 hover:bg-white hover:border-primary/20 hover:shadow-sm transition-all duration-200 cursor-pointer"
                onClick={() => navigate(`/hrms/performance?userId=${appraisal.user_id}`)}
              >
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="font-bold text-neutral-800 text-sm truncate">{appraisal.user_name}</p>
                    <p className="text-[10px] font-medium text-neutral-400 uppercase tracking-tighter mt-0.5">{appraisal.appraisal_period}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-3">
                    {appraisal.overall_rating && (
                      <div className="flex items-center gap-1.5">
                        <i className="fas fa-star text-warning text-[10px]" />
                        <span className="text-[11px] font-black text-neutral-700">
                          {appraisal.overall_rating.toFixed(1)}
                        </span>
                      </div>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest ${
                        appraisal.status === 'completed'
                          ? 'bg-success/10 text-success'
                          : appraisal.status === 'in_progress'
                          ? 'bg-info/10 text-info'
                          : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {appraisal.status}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {performance.topPerformers.length === 0 &&
        performance.recentAppraisals.length === 0 &&
        totalRated === 0 && (
          <div className="text-center py-8">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-star text-neutral-400 text-2xl" />
            </div>
            <p className="text-neutral-600 text-sm">No performance data available</p>
          </div>
        )}
    </div>
  )
}

