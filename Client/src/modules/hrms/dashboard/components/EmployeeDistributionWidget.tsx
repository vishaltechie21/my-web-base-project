import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { getChartColors } from '@hrms/dashboard/utils/cssVars'

interface DeptEntry {
  name: string
  count: number
}

interface Props {
  organizationId?: string | null
  totalEmployees?: number
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ name: string; value: number }> }) {
  if (!active || !payload?.length) return null
  return (
    <div className="hrms-chart-tooltip">
      <p className="hrms-chart-tooltip-title">{payload[0].name}</p>
      <p className="hrms-chart-tooltip-value">{payload[0].value} employees</p>
    </div>
  )
}

export default function EmployeeDistributionWidget({ organizationId, totalEmployees = 0 }: Props) {
  const navigate = useNavigate()
  const [data, setData] = useState<DeptEntry[]>([])
  const [loading, setLoading] = useState(true)
  const chartColors = useMemo(() => getChartColors(), [])

  useEffect(() => {
    if (!organizationId) { setLoading(false); return }
    let mounted = true
    const load = async () => {
      try {
        setLoading(true)
        const res = await fetch(
          `${API_BASE_URL}/api/users?organizationId=${organizationId}&for_hrms_roster=true`,
          { headers: getAuthHeaders() }
        )
        if (!res.ok) throw new Error('Failed')
        const json = await res.json()
        const employees: Array<{ department?: string | null }> = json.data || []
        const deptMap: Record<string, number> = {}
        for (const emp of employees) {
          const dept = emp.department?.trim() || 'Others'
          deptMap[dept] = (deptMap[dept] || 0) + 1
        }
        const entries: DeptEntry[] = Object.entries(deptMap)
          .sort((a, b) => b[1] - a[1])
          .map(([name, count]) => ({ name, count }))
        if (mounted) setData(entries)
      } catch {
        if (mounted) setData([])
      } finally {
        if (mounted) setLoading(false)
      }
    }
    load()
    return () => { mounted = false }
  }, [organizationId])

  const total = data.reduce((s, d) => s + d.count, 0) || totalEmployees

  return (
    <div className="hrms-widget flex flex-col h-full">
      <div className="hrms-widget-header">
        <span className="hrms-widget-title">
          <span className="hrms-widget-title-icon"><i className="fas fa-users" /></span>
          Employee Distribution
        </span>
        <button type="button" className="hrms-widget-action" onClick={() => navigate('/hrms/employees')}>
          View All
        </button>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : data.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-neutral-400 text-sm">
          No data available
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-3.5 flex-1 min-h-0">
          {/* Donut */}
          <div className="w-[136px] h-[136px] sm:w-[144px] sm:h-[144px] mx-auto sm:mx-0 flex-shrink-0 relative">
            <ResponsiveContainer width="100%" height={136} minWidth={120}>
              <PieChart>
                <Pie data={data} cx="50%" cy="50%" innerRadius={44} outerRadius={62}
                  paddingAngle={2} dataKey="count" nameKey="name" strokeWidth={0}>
                  {data.map((_, i) => (
                    <Cell key={i} fill={chartColors[i % chartColors.length]} />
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
          <div className="flex-1 w-full space-y-2 overflow-auto max-h-[200px]">
            {data.map((entry, i) => {
              const pct = total > 0 ? ((entry.count / total) * 100).toFixed(0) : '0'
              return (
                <div key={entry.name} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                    style={{ background: chartColors[i % chartColors.length] }} />
                  <span className="text-xs text-neutral-600 flex-1 truncate">{entry.name}</span>
                  <span className="text-xs font-bold text-neutral-800">{entry.count}</span>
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
