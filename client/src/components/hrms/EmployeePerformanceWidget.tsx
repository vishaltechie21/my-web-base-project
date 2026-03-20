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
        <div className="mb-6">
          <h3 className="text-sm font-medium text-neutral-700 mb-3">Performance Distribution</h3>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white p-3 rounded-lg border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-neutral-600">Excellent</span>
                <span className="text-sm font-semibold text-success">
                  {performance.ratingDistribution.excellent}
                </span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-2">
                <div
                  className="bg-success h-2 rounded-full"
                  style={{
                    width: `${(performance.ratingDistribution.excellent / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-neutral-600">Good</span>
                <span className="text-sm font-semibold text-info">
                  {performance.ratingDistribution.good}
                </span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-2">
                <div
                  className="bg-info h-2 rounded-full"
                  style={{
                    width: `${(performance.ratingDistribution.good / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-neutral-600">Average</span>
                <span className="text-sm font-semibold text-warning">
                  {performance.ratingDistribution.average}
                </span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-2">
                <div
                  className="bg-warning h-2 rounded-full"
                  style={{
                    width: `${(performance.ratingDistribution.average / totalRated) * 100}%`
                  }}
                />
              </div>
            </div>
            <div className="bg-white p-3 rounded-lg border">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-neutral-600">Needs Improvement</span>
                <span className="text-sm font-semibold text-error">
                  {performance.ratingDistribution.needsImprovement}
                </span>
              </div>
              <div className="w-full bg-neutral-200 rounded-full h-2">
                <div
                  className="bg-error h-2 rounded-full"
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
        <div className="mb-6">
          <h3 className="text-sm font-medium text-neutral-700 mb-3">Top Performers</h3>
          <div className="space-y-2">
            {performance.topPerformers.slice(0, 5).map((performer, index) => (
              <div
                key={performer.id}
                className="bg-white p-3 rounded-lg border hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => navigate(`/hrms/employees/${performer.id}`)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center flex-1 min-w-0">
                    <div className="w-8 h-8 bg-success/10 rounded-full flex items-center justify-center mr-3 flex-shrink-0">
                      <span className="text-success text-xs font-bold">#{index + 1}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-neutral-900 text-sm truncate">{performer.name}</p>
                      {performer.department && (
                        <p className="text-xs text-neutral-500 truncate">{performer.department}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0 ml-3">
                    {performer.performance_rating > 0 && (
                      <div className="flex items-center gap-1">
                        <i className="fas fa-star text-warning text-xs" />
                        <span className="text-sm font-semibold text-neutral-900">
                          {performer.performance_rating.toFixed(1)}
                        </span>
                      </div>
                    )}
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
          <h3 className="text-sm font-medium text-neutral-700 mb-3">Recent Appraisals</h3>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {performance.recentAppraisals.slice(0, 3).map((appraisal) => (
              <div
                key={appraisal.id}
                className="bg-white p-3 rounded-lg border hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => navigate(`/hrms/performance?userId=${appraisal.user_id}`)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-neutral-900 text-sm truncate">{appraisal.user_name}</p>
                    <p className="text-xs text-neutral-500">{appraisal.appraisal_period}</p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0 ml-3">
                    {appraisal.overall_rating && (
                      <div className="flex items-center gap-1">
                        <i className="fas fa-star text-warning text-xs" />
                        <span className="text-sm font-semibold text-neutral-900">
                          {appraisal.overall_rating.toFixed(1)}
                        </span>
                      </div>
                    )}
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${
                        appraisal.status === 'completed'
                          ? 'bg-success/10 text-success'
                          : appraisal.status === 'in_progress'
                          ? 'bg-info/10 text-info'
                          : 'bg-neutral-100 text-neutral-600'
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

