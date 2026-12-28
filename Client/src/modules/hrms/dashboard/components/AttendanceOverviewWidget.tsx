import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { getAttendChartColors } from '@hrms/dashboard/utils/cssVars'
import type { AttendanceSummaryData } from '@hrms/attendance/components/AttendanceSummaryWidget'

interface Props {
  attendance: AttendanceSummaryData | null
  loading?: boolean
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="hrms-chart-tooltip">
      <p className="hrms-chart-tooltip-title">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="hrms-chart-tooltip-value" style={{ color: p.color }}>
          {p.name}: {p.value}
        </p>
      ))}
    </div>
  )
}

export default function AttendanceOverviewWidget({ attendance, loading }: Props) {
  const colors = useMemo(() => getAttendChartColors(), [])

  const trendData = useMemo(() => {
    if (!attendance?.last7DaysTrend) return []
    return attendance.last7DaysTrend.slice(-7).map(day => ({
      date: new Date(day.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      Present: day.present,
      Absent: day.absent,
      'On Leave': day.onLeave,
    }))
  }, [attendance])

  if (loading) {
    return (
      <div className="hrms-widget flex-1 flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!attendance) return null

  const pct = attendance.attendancePercentage

  return (
    <div className="hrms-widget flex flex-col h-full">
      <div className="hrms-widget-header">
        <span className="hrms-widget-title">
          <span className="hrms-widget-title-icon"><i className="fas fa-calendar-check" /></span>
          Attendance Overview
        </span>
        <Link to="/hrms/attendance" className="hrms-widget-action">View All</Link>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        <div className="hrms-attend-stat">
          <div className="hrms-attend-stat-value text-success">{attendance.presentToday}</div>
          <div className="hrms-attend-stat-label">Present</div>
        </div>
        <div className="hrms-attend-stat">
          <div className="hrms-attend-stat-value text-warning">{attendance.onLeaveToday}</div>
          <div className="hrms-attend-stat-label">On Leave</div>
        </div>
        <div className="hrms-attend-stat">
          <div className="hrms-attend-stat-value text-info">{attendance.lateArrivals}</div>
          <div className="hrms-attend-stat-label">Half Day</div>
        </div>
        <div className="hrms-attend-stat">
          <div className="hrms-attend-stat-value text-error">{attendance.absentToday}</div>
          <div className="hrms-attend-stat-label">Absent</div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs text-neutral-500 font-medium">Attendance Rate</span>
          <span className="text-xs font-bold text-neutral-800">{pct.toFixed(1)}%</span>
        </div>
        <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${pct >= 90 ? 'bg-success' : pct >= 75 ? 'bg-info' : pct >= 60 ? 'bg-warning' : 'bg-error'}`}
            style={{ width: `${Math.min(pct, 100)}%` }}
          />
        </div>
        <p className="text-xs text-neutral-400 mt-1">
          {attendance.presentToday} of {attendance.totalEmployees} employees present today
        </p>
      </div>

      {/* Trend chart */}
      {trendData.length > 0 && (
        <div className="h-[130px] w-full min-w-0">
          <ResponsiveContainer width="100%" height={130} minWidth={160}>
            <AreaChart data={trendData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
              <defs>
                <linearGradient id="attendGradPresent" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={colors.present} stopOpacity={0.25} />
                  <stop offset="95%" stopColor={colors.present} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-100)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--color-gray-400)' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 10, fill: 'var(--color-gray-400)' }} tickLine={false} axisLine={false} />
              <Tooltip content={<ChartTooltip />} />
              <Area type="monotone" dataKey="Present" stroke={colors.present} strokeWidth={2}
                fill="url(#attendGradPresent)" dot={false} activeDot={{ r: 4 }} />
              <Area type="monotone" dataKey="On Leave" stroke={colors.onLeave} strokeWidth={1.5}
                fill="transparent" dot={false} activeDot={{ r: 3 }} />
              <Area type="monotone" dataKey="Absent" stroke={colors.absent} strokeWidth={1.5}
                fill="transparent" dot={false} activeDot={{ r: 3 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
