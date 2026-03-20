import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService } from '../../services/hrmsDashboardService'

export interface AttendanceSummaryData {
  presentToday: number
  absentToday: number
  onLeaveToday: number
  lateArrivals: number
  totalEmployees: number
  attendancePercentage: number
  last7DaysTrend: Array<{
    date: string
    present: number
    absent: number
    onLeave: number
  }>
}

interface AttendanceSummaryWidgetProps {
  organizationId?: string | null
  userIds?: string[] // Optional: filter by specific user IDs (for HR/Manager roles)
}

export default function AttendanceSummaryWidget({
  organizationId,
  userIds
}: AttendanceSummaryWidgetProps) {
  const navigate = useNavigate()
  const [attendance, setAttendance] = useState<AttendanceSummaryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true

    const loadAttendance = async () => {
      try {
        setLoading(true)
        setError(null)
        const data = await HrmsDashboardService.getAttendanceSummary(organizationId, userIds)
        if (isMounted) {
          setAttendance(data)
        }
      } catch (err) {
        console.error('Error loading attendance summary:', err)
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load attendance data')
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadAttendance()

    return () => {
      isMounted = false
    }
  }, [organizationId, userIds])

  if (loading) {
    return (
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-calendar-check w-5 h-5 mr-2 text-neutral-600" />
            Attendance Summary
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
            <i className="fas fa-calendar-check w-5 h-5 mr-2 text-neutral-600" />
            Attendance Summary
          </h2>
        </div>
        <div className="text-center py-8">
          <p className="text-error text-sm">{error}</p>
        </div>
      </div>
    )
  }

  if (!attendance) {
    return null
  }

  return (
    <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
          <i className="fas fa-calendar-check w-5 h-5 mr-2 text-neutral-600" />
          Attendance Summary
        </h2>
        <button
          onClick={() => navigate('/hrms/attendance')}
          className="text-sm text-primary hover:text-primary/80 font-medium"
        >
          View All
        </button>
      </div>

      {/* Today's Stats */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white p-4 rounded-lg border text-center">
          <div className="text-2xl font-bold text-success mb-1">{attendance.presentToday}</div>
          <div className="text-xs text-neutral-600">Present</div>
        </div>
        <div className="bg-white p-4 rounded-lg border text-center">
          <div className="text-2xl font-bold text-error mb-1">{attendance.absentToday}</div>
          <div className="text-xs text-neutral-600">Absent</div>
        </div>
        <div className="bg-white p-4 rounded-lg border text-center">
          <div className="text-2xl font-bold text-warning mb-1">{attendance.onLeaveToday}</div>
          <div className="text-xs text-neutral-600">On Leave</div>
        </div>
      </div>

      {/* Attendance Percentage */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-medium text-neutral-700">Attendance Rate</span>
          <span className="text-lg font-bold text-neutral-900">
            {attendance.attendancePercentage.toFixed(1)}%
          </span>
        </div>
        <div className="w-full bg-neutral-200 rounded-full h-3">
          <div
            className={`h-3 rounded-full ${
              attendance.attendancePercentage >= 90
                ? 'bg-success'
                : attendance.attendancePercentage >= 75
                ? 'bg-info'
                : attendance.attendancePercentage >= 60
                ? 'bg-warning'
                : 'bg-error'
            }`}
            style={{ width: `${Math.min(attendance.attendancePercentage, 100)}%` }}
          />
        </div>
        <p className="text-xs text-neutral-500 mt-1">
          {attendance.presentToday} of {attendance.totalEmployees} employees present today
        </p>
      </div>

      {/* Late Arrivals */}
      {attendance.lateArrivals > 0 && (
        <div className="mb-6 bg-warning/10 border border-warning/20 p-3 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <i className="fas fa-clock text-warning mr-2" />
              <span className="text-sm font-medium text-neutral-700">Late Arrivals</span>
            </div>
            <span className="text-lg font-bold text-warning">{attendance.lateArrivals}</span>
          </div>
        </div>
      )}

      {/* Last 7 Days Trend */}
      {attendance.last7DaysTrend.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-neutral-700 mb-3">Last 7 Days Trend</h3>
          <div className="space-y-2">
            {attendance.last7DaysTrend.slice(-7).map((day) => {
              const dayTotal = day.present + day.absent + day.onLeave
              const dayPercentage = dayTotal > 0 ? (day.present / dayTotal) * 100 : 0

              return (
                <div key={day.date} className="bg-white p-3 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-neutral-700">
                      {new Date(day.date).toLocaleDateString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric'
                      })}
                    </span>
                    <span className="text-xs font-semibold text-neutral-900">
                      {dayPercentage.toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-success">
                      <i className="fas fa-check-circle mr-1" />
                      {day.present}
                    </span>
                    <span className="text-error">
                      <i className="fas fa-times-circle mr-1" />
                      {day.absent}
                    </span>
                    <span className="text-warning">
                      <i className="fas fa-calendar-minus mr-1" />
                      {day.onLeave}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {attendance.totalEmployees === 0 && (
        <div className="text-center py-8">
          <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-calendar-check text-neutral-400 text-2xl" />
          </div>
          <p className="text-neutral-600 text-sm">No attendance data available</p>
        </div>
      )}
    </div>
  )
}

