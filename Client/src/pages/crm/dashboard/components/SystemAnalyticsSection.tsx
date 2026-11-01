import { useState } from 'react'
import { AreaChart, Area, BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import type { CrmUserProfile } from '../../../../types/user'
import type { DashboardMetrics, SystemAnalyticsData } from '../../../../services/dashboardService'
import { getRoleBasedRoute } from '../../../../utils/roleBasedRoutes'
import StatCard from '../../../../components/StatCards'
import Loader from '../../../../components/Loader'
import MissedCallNotifications from '../../../../components/MissedCallNotifications'

interface TooltipPayloadItem {
  name: string
  value: number | string
  stroke?: string
  fill?: string
}

interface CustomTooltipProps {
  active?: boolean
  payload?: TooltipPayloadItem[]
  label?: string
}

function CustomFrostedTooltip({ active, payload, label }: CustomTooltipProps) {
  if (active && payload && payload.length) {
    return (
      <div className="backdrop-blur-md bg-white/75 border border-white/40 p-4 rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.08)] transition-all duration-200 max-w-xs">
        <p className="font-extrabold text-neutral-800 mb-2.5 text-xs tracking-wider uppercase">{label}</p>
        <div className="space-y-2">
          {payload.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between gap-6 text-xs font-semibold text-neutral-600">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: item.stroke || item.fill || 'var(--color-primary)' }}></span>
                <span>{item.name}:</span>
              </div>
              <span className="font-bold text-neutral-800">{(item.value || 0).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return null
}

function SystemAnalyticsControls({
  dateRange,
  onDateRangeChange,
  loading
}: {
  dateRange: { startYear: number; startMonth: number; endYear: number; endMonth: number }
  onDateRangeChange: (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => void
  loading: boolean
}) {
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i) // Last 5 years
  const endYears = years.filter(year => year >= dateRange.startYear)
  const months = [
    { value: 0, label: 'Jan' },
    { value: 1, label: 'Feb' },
    { value: 2, label: 'Mar' },
    { value: 3, label: 'Apr' },
    { value: 4, label: 'May' },
    { value: 5, label: 'Jun' },
    { value: 6, label: 'Jul' },
    { value: 7, label: 'Aug' },
    { value: 8, label: 'Sep' },
    { value: 9, label: 'Oct' },
    { value: 10, label: 'Nov' },
    { value: 11, label: 'Dec' }
  ]

  const isEndMonthDisabled = (monthValue: number) =>
    dateRange.endYear === dateRange.startYear && monthValue < dateRange.startMonth

  const ensureEndNotBeforeStart = (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => {
    const start = new Date(range.startYear, range.startMonth, 1).getTime()
    const end = new Date(range.endYear, range.endMonth, 1).getTime()

    if (end < start) {
      return { ...range, endYear: range.startYear, endMonth: range.startMonth }
    }

    return range
  }

  const handleStartYearChange = (year: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, startYear: year }))
  }

  const handleStartMonthChange = (month: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, startMonth: month }))
  }

  const handleEndYearChange = (year: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, endYear: year }))
  }

  const handleEndMonthChange = (month: number) => {
    onDateRangeChange(ensureEndNotBeforeStart({ ...dateRange, endMonth: month }))
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-neutral-600 font-medium">From:</span>
      <select
        value={dateRange.startYear}
        onChange={(e) => handleStartYearChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {years.map(year => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
      <select
        value={dateRange.startMonth}
        onChange={(e) => handleStartMonthChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {months.map(month => (
          <option key={month.value} value={month.value}>{month.label}</option>
        ))}
      </select>

      <span className="text-neutral-600 font-medium">To:</span>
      <select
        value={dateRange.endYear}
        onChange={(e) => handleEndYearChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {endYears.map(year => (
          <option key={year} value={year}>{year}</option>
        ))}
      </select>
      <select
        value={dateRange.endMonth}
        onChange={(e) => handleEndMonthChange(Number(e.target.value))}
        disabled={loading}
        className="px-2 py-1 border border-neutral-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50"
      >
        {months.map(month => (
          <option key={month.value} value={month.value} disabled={isEndMonthDisabled(month.value)}>
            {month.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function SystemAnalyticsChart({ data, loading }: { data?: SystemAnalyticsData[], loading?: boolean }) {
  const [chartType, setChartType] = useState<'area' | 'bar'>('area')

  if (loading) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-neutral-600 font-medium">Loading analytics data...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="h-full flex flex-col">
        <div className="flex-1 bg-neutral-50 p-6 border border-neutral-200 rounded-lg min-h-[350px] flex items-center justify-center">
          <div className="text-center">
            <svg className="w-12 h-12 text-neutral-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <p className="text-neutral-600 font-medium">No analytics data available</p>
            <p className="text-neutral-400 text-sm mt-1">Data will appear as organizations and agents are created</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col">
      <div className="flex justify-end mb-4 px-2">
        <div className="bg-neutral-100 p-1 rounded-lg flex items-center shadow-inner">
          <button
            onClick={() => setChartType('area')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'area'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-area"></i>
            Area
          </button>
          <button
            onClick={() => setChartType('bar')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 flex items-center gap-2 ${chartType === 'bar'
              ? 'bg-white text-primary shadow-sm'
              : 'text-neutral-500 hover:text-neutral-700'
              }`}
          >
            <i className="fas fa-chart-bar"></i>
            Bar
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-[350px]">
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'area' ? (
            <AreaChart
              data={data}
              margin={{ top: 5, right: 30, left: 10, bottom: 20 }}
            >
              <defs>
                <linearGradient id="gradient-sys-organizations" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-chart-green-light)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-chart-green-light)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-sys-managers" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-error)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-error)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-sys-agents" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0.0}/>
                </linearGradient>
                <linearGradient id="gradient-sys-leads" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-chart-purple)" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="var(--color-chart-purple)" stopOpacity={0.0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px', fontWeight: 500 }}
                tick={{ fill: 'var(--color-neutral-600)' }}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px' }}
                axisLine={false}
                tickLine={false}
                dx={-10}
              />
              <Tooltip content={<CustomFrostedTooltip />} />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
              <Area type="monotone" dataKey="organizations" stroke="var(--color-chart-green-light)" strokeWidth={3} fill="url(#gradient-sys-organizations)" dot={{ fill: 'var(--color-chart-green-light)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Organizations" />
              <Area type="monotone" dataKey="managers" stroke="var(--color-error)" strokeWidth={3} fill="url(#gradient-sys-managers)" dot={{ fill: 'var(--color-error)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Managers" />
              <Area type="monotone" dataKey="agents" stroke="var(--color-warning)" strokeWidth={3} fill="url(#gradient-sys-agents)" dot={{ fill: 'var(--color-warning)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Agents" />
              <Area type="monotone" dataKey="leads" stroke="var(--color-chart-purple)" strokeWidth={3} fill="url(#gradient-sys-leads)" dot={{ fill: 'var(--color-chart-purple)', strokeWidth: 2, r: 4, stroke: '#fff' }} activeDot={{ r: 6, strokeWidth: 0 }} name="Leads" />
            </AreaChart>
          ) : (
            <BarChart
              data={data}
              margin={{ top: 5, right: 30, left: 10, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-gray-200)" vertical={false} />
              <XAxis
                dataKey="month"
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px', fontWeight: 500 }}
                tick={{ fill: 'var(--color-neutral-600)' }}
                axisLine={false}
                tickLine={false}
                dy={10}
              />
              <YAxis
                stroke="var(--color-gray-500)"
                style={{ fontSize: '11px' }}
                axisLine={false}
                tickLine={false}
                dx={-10}
              />
              <Tooltip
                cursor={{ fill: 'rgba(0, 0, 0, 0.04)' }}
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  border: 'none',
                  borderRadius: '12px',
                  boxShadow: '0 8px 16px -4px rgba(0, 0, 0, 0.1), 0 4px 8px -2px rgba(0, 0, 0, 0.05)',
                  padding: '12px',
                }}
                labelStyle={{ fontWeight: 700, marginBottom: '8px', color: 'var(--color-neutral-800)' }}
              />
              <Legend verticalAlign="bottom" height={36} iconType="circle" />
              <Bar dataKey="organizations" fill="var(--color-chart-green-light)" radius={[4, 4, 0, 0]} name="Organizations" />
              <Bar dataKey="managers" fill="var(--color-error)" radius={[4, 4, 0, 0]} name="Managers" />
              <Bar dataKey="agents" fill="var(--color-warning)" radius={[4, 4, 0, 0]} name="Agents" />
              <Bar dataKey="leads" fill="var(--color-chart-purple)" radius={[4, 4, 0, 0]} name="Leads" />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}

interface SystemAnalyticsSectionProps {
  metrics: DashboardMetrics | null
  projectsCount: number
  recentTasksCount: number
  navigate: (path: string) => void
  profile: CrmUserProfile | null
  dateRange: { startYear: number; startMonth: number; endYear: number; endMonth: number }
  setDateRange: (range: { startYear: number; startMonth: number; endYear: number; endMonth: number }) => void
  analyticsLoading: boolean
  analyticsData: SystemAnalyticsData[] | undefined
  showMissedCalls: boolean
}

export default function SystemAnalyticsSection({
  metrics,
  projectsCount,
  recentTasksCount,
  navigate,
  profile,
  dateRange,
  setDateRange,
  analyticsLoading,
  analyticsData,
  showMissedCalls
}: SystemAnalyticsSectionProps) {
  const isOrganizationUser = profile?.role === 'organization'

  return (
    <>
      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6 mb-8">
        <StatCard
          title="Total Leads"
          value={metrics?.leads.total || 0}
          icon="fas fa-users"
          variant="success"
          subtext="+12.5% vs last month"
          onClick={() => navigate(getRoleBasedRoute('/leads', profile?.role))}
        />
        <StatCard
          title="Closed Deals"
          value={metrics?.deals.total || 0}
          icon="fas fa-handshake"
          variant="info"
          subtext="+5.2% conversion"
          onClick={() => navigate(getRoleBasedRoute('/deals/won', profile?.role))}
        />
        <StatCard
          title="Open Tasks"
          value={recentTasksCount}
          icon="fas fa-check-double"
          variant="warning"
          subtext="4 Overdue items"
          onClick={() => navigate(getRoleBasedRoute('/activities', profile?.role))}
        />
        <StatCard
          title="Active Projects"
          value={projectsCount}
          icon="fas fa-building"
          variant="primary"
          subtext="2 New this week"
          onClick={() => navigate(getRoleBasedRoute('/inventory-management', profile?.role))}
        />
        <StatCard
          title="Revenue"
          value="₹45.2M"
          icon="fas fa-indian-rupee-sign"
          variant="success"
          subtext="+18% growth"
          onClick={() => navigate(getRoleBasedRoute('/deals/won', profile?.role))}
        />
        <StatCard
          title="Missed Calls"
          value={8}
          icon="fas fa-phone-slash"
          variant="error"
          subtext="-20% vs LW"
          onClick={() => navigate(getRoleBasedRoute('/calls', profile?.role))}
        />
      </div>

      <div className={`grid grid-cols-1 gap-6 mb-8 ${isOrganizationUser && showMissedCalls ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}>
        <div className={`h-full min-w-0${
          isOrganizationUser && !showMissedCalls
            ? ' lg:col-span-3'
            : !isOrganizationUser
              ? ' lg:col-span-2'
              : ''
        }`}>
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col min-w-0">
            <div className="mb-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  System Analytics
                </h2>
                <SystemAnalyticsControls
                  dateRange={dateRange}
                  onDateRangeChange={setDateRange}
                  loading={analyticsLoading}
                />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <SystemAnalyticsChart data={analyticsData} loading={analyticsLoading} />
            </div>
          </div>
        </div>

        {isOrganizationUser && showMissedCalls ? (
          <div className="h-full min-w-0">
            <MissedCallNotifications showAll />
          </div>
        ) : !isOrganizationUser ? (
          <div className="h-full">
            <div className="bg-background-secondary p-6 rounded-lg shadow-lg border h-full flex flex-col">
              <div className="mb-6">
                <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                  <svg className="w-5 h-5 mr-2 text-neutral-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                  </svg>
                  Quick Actions
                </h2>
              </div>
              <div className="h-[350px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={analyticsData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{fill: '#94a3b8', fontSize: 12}} dx={-10} />
                    <Tooltip 
                      contentStyle={{borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)'}}
                      itemStyle={{fontWeight: 'bold'}}
                    />
                    <Line type="monotone" dataKey="totalLeads" stroke="#10b981" strokeWidth={4} dot={{r: 6, fill: '#10b981', strokeWidth: 3, stroke: '#fff'}} activeDot={{r: 8}} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </>
  )
}
