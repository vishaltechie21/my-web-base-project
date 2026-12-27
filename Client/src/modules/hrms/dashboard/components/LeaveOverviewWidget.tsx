import { useMemo } from 'react'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'
import { getLeaveChartColors } from '@hrms/dashboard/utils/cssVars'
import type { LeaveRequest } from '@hrms/types'

interface Props {
  leaveRequests: LeaveRequest[]
  loading?: boolean
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ name: string; value: number }> }) {
  if (!active || !payload?.length) return null
  return (
    <div className="hrms-chart-tooltip">
      <p className="hrms-chart-tooltip-title">{payload[0].name}</p>
      <p className="hrms-chart-tooltip-value">{payload[0].value} leave days</p>
    </div>
  )
}

const LEAVE_TYPE_COLOR_MAP: Record<string, string> = {
  'casual leave': 'casual',
  'sick leave': 'sick',
  'earned leave': 'earned',
  'maternity leave': 'maternity',
}

export default function LeaveOverviewWidget({ leaveRequests, loading }: Props) {
  const leaveColors = useMemo(() => getLeaveChartColors(), [])

  const data = useMemo(() => {
    const map: Record<string, { name: string; value: number; colorKey: string }> = {}
    leaveRequests
      .filter(r => r.status === 'approved')
      .forEach(r => {
        const rawName = (r.leave_type?.name || 'Others').trim()
        const colorKey = LEAVE_TYPE_COLOR_MAP[rawName.toLowerCase()] || 'others'
        if (!map[rawName]) map[rawName] = { name: rawName, value: 0, colorKey }
        map[rawName].value += r.total_days || 1
      })
    return Object.values(map).sort((a, b) => b.value - a.value)
  }, [leaveRequests])

  const total = data.reduce((s, d) => s + d.value, 0)

  return (
    <div className="hrms-widget flex flex-col h-full">
      <div className="hrms-widget-header">
        <span className="hrms-widget-title">
          <span className="hrms-widget-title-icon"><i className="fas fa-calendar-minus" /></span>
          Leave Overview
        </span>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : data.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-neutral-400 text-sm">
          No approved leaves
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-3.5 flex-1 min-h-0">
          {/* Donut */}
          <div className="w-[136px] h-[136px] sm:w-[144px] sm:h-[144px] mx-auto sm:mx-0 flex-shrink-0 relative">
            <ResponsiveContainer width="100%" height={136} minWidth={120}>
              <PieChart>
                <Pie data={data} cx="50%" cy="50%" innerRadius={44} outerRadius={62}
                  paddingAngle={2} dataKey="value" nameKey="name" strokeWidth={0}>
                  {data.map((entry, i) => (
                    <Cell key={i} fill={leaveColors[entry.colorKey] || leaveColors.others} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="hrms-donut-center">
              <span className="hrms-donut-center-value">{total}</span>
              <span className="hrms-donut-center-label">Total</span>
            </div>
          </div>

          {/* Legend */}
          <div className="flex-1 w-full space-y-2 overflow-auto max-h-[180px]">
            {data.map((entry) => {
              const pct = total > 0 ? ((entry.value / total) * 100).toFixed(0) : '0'
              const color = leaveColors[entry.colorKey] || leaveColors.others
              return (
                <div key={entry.name} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color }} />
                  <span className="text-xs text-neutral-600 flex-1 truncate">{entry.name}</span>
                  <span className="text-xs font-bold text-neutral-800">{entry.value}</span>
                  <span className="text-neutral-400 text-xs w-10 text-right">({pct}%)</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
