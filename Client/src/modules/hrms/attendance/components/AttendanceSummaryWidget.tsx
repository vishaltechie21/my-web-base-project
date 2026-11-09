import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { HrmsDashboardService } from '@hrms/dashboard/api/hrmsDashboardService'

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
  userIds?: string[]
}

function MiniBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0
  return (
    <div className="w-full h-1 bg-neutral-100 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-500 ${color}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export default function AttendanceSummaryWidget({ organizationId, userIds }: AttendanceSummaryWidgetProps) {
  const navigate = useNavigate()
  const [attendance, setAttendance] = useState<AttendanceSummaryData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    const load = async () => {
      try {
        setLoading(true)
        setError(null)
        const data = await HrmsDashboardService.getAttendanceSummary(organizationId, userIds)
        if (isMounted) setAttendance(data)
      } catch (err) {
        if (isMounted) setError(err instanceof Error ? err.message : 'Failed to load')
      } finally {
        if (isMounted) setLoading(false)
      }
    }
    load()
    return () => { isMounted = false }
  }, [organizationId, userIds])

  /* ── shell ── */
  const shell = (children: React.ReactNode) => (
    <div className="bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden">
      {children}
    </div>
  )

  if (loading) return shell(
    <div className="p-5 flex items-center justify-center gap-3 min-h-[120px]">
      <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      <span className="text-xs text-neutral-400 font-medium">Loading attendance…</span>
    </div>
  )

  if (error) return shell(
    <div className="p-5 flex items-center gap-2 text-error text-xs">
      <i className="fas fa-circle-exclamation" />
      {error}
    </div>
  )

  if (!attendance) return null

  const pct = attendance.attendancePercentage
  const rateColor =
    pct >= 90 ? 'bg-[var(--color-success)]' :
    pct >= 75 ? 'bg-[var(--color-info)]' :
    pct >= 60 ? 'bg-[var(--color-warning)]' :
                'bg-[var(--color-error)]'

  const rateText =
    pct >= 90 ? 'text-[var(--color-success)]' :
    pct >= 75 ? 'text-[var(--color-info)]' :
    pct >= 60 ? 'text-[var(--color-warning)]' :
                'text-[var(--color-error)]'

  const trend = attendance.last7DaysTrend.slice(-7)
  const trendMax = Math.max(...trend.map(d => d.present + d.absent + d.onLeave), 1)

  return shell(
    <>
      {/* ── Header ── */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-neutral-50">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
            <i className="fas fa-calendar-check text-primary text-xs" />
          </span>
          <span className="text-sm font-semibold text-neutral-800">Attendance Summary</span>
        </div>
        <button
          onClick={() => navigate('/hrms/attendance')}
          className="text-[11px] text-primary hover:text-primary-dark font-semibold flex items-center gap-1 transition-colors"
        >
          View All <i className="fas fa-arrow-right text-[9px]" />
        </button>
      </div>

      <div className="px-5 py-4 space-y-4">

        {/* ── Today stat pills ── */}
        <div className="grid grid-cols-3 gap-2">
          {/* Present */}
          <div className="rounded-xl bg-[var(--color-status-approved-bg)] px-3 py-2.5 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-[var(--color-status-approved-text)] uppercase tracking-wide">Present</span>
              <i className="fas fa-user-check text-[var(--color-status-approved-text)] text-[10px]" />
            </div>
            <span className="text-xl font-bold text-[var(--color-status-approved-text)] leading-none">
              {attendance.presentToday}
            </span>
          </div>

          {/* Absent */}
          <div className="rounded-xl bg-[var(--color-status-rejected-bg)] px-3 py-2.5 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-[var(--color-status-rejected-text)] uppercase tracking-wide">Absent</span>
              <i className="fas fa-user-xmark text-[var(--color-status-rejected-text)] text-[10px]" />
            </div>
            <span className="text-xl font-bold text-[var(--color-status-rejected-text)] leading-none">
              {attendance.absentToday}
            </span>
          </div>

          {/* On Leave */}
          <div className="rounded-xl bg-[var(--color-status-pending-bg)] px-3 py-2.5 flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-[var(--color-status-pending-text)] uppercase tracking-wide">On Leave</span>
              <i className="fas fa-umbrella-beach text-[var(--color-status-pending-text)] text-[10px]" />
            </div>
            <span className="text-xl font-bold text-[var(--color-status-pending-text)] leading-none">
              {attendance.onLeaveToday}
            </span>
          </div>
        </div>

        {/* ── Attendance rate bar ── */}
        <div className="bg-neutral-50 rounded-xl px-3 py-2.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-medium text-neutral-500">Today's Rate</span>
            <span className={`text-sm font-bold ${rateText}`}>{pct.toFixed(1)}%</span>
          </div>
          <div className="w-full h-2 bg-neutral-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${rateColor}`}
              style={{ width: `${Math.min(pct, 100)}%` }}
            />
          </div>
          <p className="text-[10px] text-neutral-400 mt-1.5">
            {attendance.presentToday} of {attendance.totalEmployees} employees present
          </p>
        </div>

        {/* ── Late arrivals pill (only if > 0) ── */}
        {attendance.lateArrivals > 0 && (
          <div className="flex items-center justify-between bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
            <div className="flex items-center gap-2">
              <i className="fas fa-clock text-amber-500 text-xs" />
              <span className="text-[11px] font-medium text-amber-700">Late arrivals today</span>
            </div>
            <span className="text-sm font-bold text-amber-600">{attendance.lateArrivals}</span>
          </div>
        )}

        {/* ── Last 7 days trend — compact bar chart ── */}
        {trend.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold text-neutral-400 uppercase tracking-wide mb-2">7-Day Trend</p>
            <div className="grid grid-cols-7 gap-1 items-end">
              {trend.map((day) => {
                const dayTotal = day.present + day.absent + day.onLeave
                const dayPct = dayTotal > 0 ? (day.present / dayTotal) * 100 : 0
                const barColor =
                  dayPct >= 90 ? 'bg-[var(--color-success)]' :
                  dayPct >= 75 ? 'bg-[var(--color-info)]' :
                  dayPct >= 60 ? 'bg-[var(--color-warning)]' :
                                  'bg-[var(--color-error)]'
                const label = new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2)
                const barHeight = trendMax > 0 ? Math.max((dayTotal / trendMax) * 48, 6) : 6

                return (
                  <div key={day.date} className="flex flex-col items-center gap-1 group relative">
                    {/* tooltip */}
                    <div className="absolute bottom-full mb-1.5 left-1/2 -translate-x-1/2 hidden group-hover:flex flex-col items-center z-10 pointer-events-none">
                      <div className="bg-neutral-800 text-white text-[10px] rounded-lg px-2 py-1.5 whitespace-nowrap shadow-lg">
                        <div className="font-semibold mb-0.5">
                          {new Date(day.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-green-300">✓ {day.present} present</span>
                          <span className="text-red-300">✗ {day.absent} absent</span>
                          <span className="text-amber-300">◷ {day.onLeave} on leave</span>
                        </div>
                      </div>
                      <div className="w-1.5 h-1.5 bg-neutral-800 rotate-45 -mt-0.5" />
                    </div>

                    {/* bar */}
                    <div
                      className={`w-full rounded-t-md transition-all duration-500 ${barColor} opacity-80 group-hover:opacity-100`}
                      style={{ height: `${barHeight}px` }}
                    />

                    {/* day label */}
                    <span className="text-[9px] font-medium text-neutral-400 group-hover:text-neutral-600 transition-colors">
                      {label}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>
    </>
  )
}
