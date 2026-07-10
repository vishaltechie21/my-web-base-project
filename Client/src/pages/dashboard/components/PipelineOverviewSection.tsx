import { useState } from 'react'
import {
  AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import type { CrmUserProfile } from '../../../types/user'
import type { PipelineAnalyticsData } from '../../../services/dashboardService'
import VLogoLoader from '../../../components/VLogoLoader'
import MissedCallNotifications from '../../../components/MissedCallNotifications'

/* ─── Tooltip ─── */
function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white/90 backdrop-blur-sm border border-neutral-100 rounded-xl shadow-lg px-3 py-2.5 text-xs min-w-[120px]">
      <p className="font-bold text-neutral-600 uppercase tracking-wide text-[10px] mb-1.5">{label}</p>
      <div className="space-y-1">
        {payload.map((item: any, i: number) => (
          <div key={i} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full" style={{ background: item.stroke ?? item.fill }} />
              <span className="text-neutral-500 font-medium">{item.name}</span>
            </div>
            <span className="font-bold text-neutral-800">{Number(item.value ?? 0).toLocaleString()}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─── Date range controls ─── */
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function DateRangePicker({
  dateRange,
  onChange,
  loading,
}: {
  dateRange: { startYear: number; startMonth: number; endYear: number; endMonth: number }
  onChange: (r: typeof dateRange) => void
  loading: boolean
}) {
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i)

  const clamp = (r: typeof dateRange) => {
    const s = new Date(r.startYear, r.startMonth, 1).getTime()
    const e = new Date(r.endYear,   r.endMonth,   1).getTime()
    return e < s ? { ...r, endYear: r.startYear, endMonth: r.startMonth } : r
  }

  const sel = (field: keyof typeof dateRange) => (v: number) =>
    onChange(clamp({ ...dateRange, [field]: v }))

  const selectCls =
    'rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[11px] font-semibold text-neutral-700 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-40 cursor-pointer'

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide">From</span>
      <select disabled={loading} value={dateRange.startYear}  onChange={e => sel('startYear')(+e.target.value)}  className={selectCls}>
        {years.map(y => <option key={y} value={y}>{y}</option>)}
      </select>
      <select disabled={loading} value={dateRange.startMonth} onChange={e => sel('startMonth')(+e.target.value)} className={selectCls}>
        {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
      </select>

      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wide">To</span>
      <select disabled={loading} value={dateRange.endYear}  onChange={e => sel('endYear')(+e.target.value)}  className={selectCls}>
        {years.filter(y => y >= dateRange.startYear).map(y => <option key={y} value={y}>{y}</option>)}
      </select>
      <select disabled={loading} value={dateRange.endMonth} onChange={e => sel('endMonth')(+e.target.value)} className={selectCls}>
        {MONTHS.map((m, i) => (
          <option
            key={i} value={i}
            disabled={dateRange.endYear === dateRange.startYear && i < dateRange.startMonth}
          >{m}</option>
        ))}
      </select>
    </div>
  )
}

/* ─── Chart ─── */
function PipelineChart({ data, loading, userRole }: {
  data?: PipelineAnalyticsData[]
  loading?: boolean
  userRole?: string | null
}) {
  const [type, setType] = useState<'area' | 'bar'>('area')

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-[240px] gap-3">
      <VLogoLoader size="md" animate />
      <span className="text-xs text-neutral-400 font-medium">Loading pipeline data…</span>
    </div>
  )

  if (!data?.length) return (
    <div className="flex flex-col items-center justify-center h-[240px] gap-2 text-center">
      <i className="fas fa-chart-area text-3xl text-neutral-200" />
      <p className="text-xs font-semibold text-neutral-400">No pipeline data yet</p>
      <p className="text-[11px] text-neutral-300">
        {userRole === 'agent' ? 'Data appears as leads are updated' : 'Data appears as agents and leads are created'}
      </p>
    </div>
  )

  /* series config */
  const agentSeries = [
    { key: 'notContacted',       name: 'Not Contacted',        color: '#94a3b8' },
    { key: 'attemptedToContact', name: 'Attempted',            color: '#f59e0b' },
    { key: 'contacted',          name: 'Contacted',            color: '#0ea5e9' },
    { key: 'qualified',          name: 'Qualified',            color: '#10b981' },
    { key: 'unqualified',        name: 'Unqualified',          color: '#ef4444' },
    { key: 'junkLead',           name: 'Junk',                 color: '#64748b' },
    { key: 'lostLead',           name: 'Lost',                 color: '#8b5cf6' },
  ]
  const orgSeries = [
    ...(userRole !== 'manager' ? [{ key: 'managers',   name: 'Managers',     color: '#ef4444' }] : []),
    { key: 'agents',             name: 'Agents',               color: '#f59e0b' },
    { key: 'totalLeads',         name: 'Total Leads',          color: '#8b5cf6' },
  ]
  const series = userRole === 'agent' ? agentSeries : orgSeries

  const commonXY = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} dy={6} />
      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} dx={-4} width={36} />
      <Tooltip content={<ChartTooltip />} />
    </>
  )

  return (
    <div className="flex flex-col h-full">
      {/* chart type toggle */}
      <div className="flex items-center justify-end mb-2">
        <div className="flex items-center gap-0.5 bg-neutral-100 rounded-lg p-0.5">
          {(['area','bar'] as const).map(t => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[10px] font-bold transition-all ${
                type === t ? 'bg-white text-primary shadow-sm' : 'text-neutral-400 hover:text-neutral-600'
              }`}
            >
              <i className={`fas fa-chart-${t}`} />
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          {type === 'area' ? (
            <AreaChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <defs>
                {series.map(s => (
                  <linearGradient key={s.key} id={`pg-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor={s.color} stopOpacity={0.25} />
                    <stop offset="95%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              {commonXY}
              {series.map(s => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color}
                  strokeWidth={2}
                  fill={`url(#pg-${s.key})`}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
              ))}
            </AreaChart>
          ) : (
            <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              {commonXY}
              {series.map(s => (
                <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3,3,0,0]} maxBarSize={16} />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>

      {/* compact legend */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 justify-center">
        {series.map(s => (
          <span key={s.key} className="inline-flex items-center gap-1.5 text-[10px] font-medium text-neutral-500">
            <span className="w-2 h-2 rounded-full" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  )
}

/* ─── Section ─── */
interface PipelineOverviewSectionProps {
  pipelineDateRange: { startYear: number; startMonth: number; endYear: number; endMonth: number }
  setPipelineDateRange: (r: typeof pipelineDateRange) => void
  pipelineLoading: boolean
  pipelineAnalyticsData: PipelineAnalyticsData[] | undefined
  dashboardUser: CrmUserProfile | null
  showMissedCalls: boolean
  showPipelineOverview: boolean
}

export default function PipelineOverviewSection({
  pipelineDateRange,
  setPipelineDateRange,
  pipelineLoading,
  pipelineAnalyticsData,
  dashboardUser,
  showMissedCalls,
  showPipelineOverview,
}: PipelineOverviewSectionProps) {
  return (
    <div className={`grid grid-cols-1 gap-4 ${showPipelineOverview && showMissedCalls ? 'lg:grid-cols-3' : ''}`}>
      {/* Pipeline chart */}
      {showPipelineOverview && (
        <div className={`${showMissedCalls ? 'lg:col-span-2' : ''} bg-white rounded-2xl border border-neutral-100 shadow-sm overflow-hidden`}>
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-3 border-b border-neutral-50 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-purple-50 flex items-center justify-center">
                <i className="fas fa-chart-line text-purple-500 text-xs" />
              </span>
              <span className="text-sm font-semibold text-neutral-800">Pipeline Overview</span>
            </div>
            <DateRangePicker
              dateRange={pipelineDateRange}
              onChange={setPipelineDateRange}
              loading={pipelineLoading}
            />
          </div>

          {/* Chart — reduced height */}
          <div className="px-4 pt-3 pb-4" style={{ height: 280 }}>
            <PipelineChart
              data={pipelineAnalyticsData}
              loading={pipelineLoading}
              userRole={dashboardUser?.role}
            />
          </div>
        </div>
      )}

      {/* Missed calls */}
      {showMissedCalls && (
        <div className="lg:col-span-1">
          <MissedCallNotifications />
        </div>
      )}
    </div>
  )
}
