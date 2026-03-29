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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="group relative overflow-hidden rounded-2xl border border-success/20 bg-gradient-to-br from-success/5 via-white to-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-success/70">Present</span>
            <div className="w-8 h-8 rounded-lg bg-success/10 flex items-center justify-center">
              <i className="fas fa-user-check text-success text-xs" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-success">{attendance.presentToday}</div>
        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-error/20 bg-gradient-to-br from-error/5 via-white to-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-error/70">Absent</span>
            <div className="w-8 h-8 rounded-lg bg-error/10 flex items-center justify-center">
              <i className="fas fa-user-times text-error text-xs" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-error">{attendance.absentToday}</div>
        </div>

        <div className="group relative overflow-hidden rounded-2xl border border-warning/20 bg-gradient-to-br from-warning/5 via-white to-white p-5 shadow-sm transition-all duration-300 hover:shadow-md">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-warning/70">On Leave</span>
            <div className="w-8 h-8 rounded-lg bg-warning/10 flex items-center justify-center">
              <i className="fas fa-calendar-minus text-warning text-xs" />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight text-warning">{attendance.onLeaveToday}</div>
        </div>
      </div>

      {/* Attendance Percentage */}
      <div className="mb-8 p-5 rounded-2xl bg-neutral-50/50 border border-neutral-100">
        <div className="flex items-center justify-between mb-3">
          <div className="flex flex-col">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-500">Attendance Rate</span>
            <p className="text-xs text-neutral-400 mt-0.5">{attendance.presentToday} of {attendance.totalEmployees} employees</p>
          </div>
          <span className="text-2xl font-black tracking-tight text-neutral-900">
            {attendance.attendancePercentage.toFixed(1)}%
          </span>
        </div>
        <div className="w-full bg-neutral-200 rounded-full h-2.5 overflow-hidden">
          <div
            className={`h-2.5 rounded-full transition-all duration-1000 ease-out shadow-[0_0_10px_rgba(34,197,94,0.3)] ${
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
      </div>

      {/* Late Arrivals */}
      {attendance.lateArrivals > 0 && (
        <div className="mb-8 p-4 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-between animate-pulse-subtle">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center">
              <i className="fas fa-clock text-orange-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-orange-800">Late Arrivals Detected</p>
              <p className="text-xs text-orange-600/80">{attendance.lateArrivals} employees checking in late</p>
            </div>
          </div>
          <i className="fas fa-chevron-right text-orange-300 text-xs" />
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

