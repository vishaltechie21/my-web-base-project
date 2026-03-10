import { useState, useEffect, useMemo } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { inventoryDashboardService, type InventoryDashboardData } from '../../services/inventoryDashboardService'
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, AreaChart, Area
} from 'recharts'
import Loader from '../../components/Loader'

// COLORS is used dynamically in statusDistribution cell colors from service

export default function InventoryDashboard() {
    const { data: profile } = useProfile()
    const [data, setData] = useState<InventoryDashboardData | null>(null)
    const [projects, setProjects] = useState<{ id: string, name: string }[]>([])
    const [selectedProjectId, setSelectedProjectId] = useState<string>('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [timeRange, setTimeRange] = useState(30)
    const [chartDateFrom, setChartDateFrom] = useState('')
    const [chartDateTo, setChartDateTo] = useState('')

    useEffect(() => {
        async function loadProjects() {
            if (!profile) return
            try {
                const projectList = await inventoryDashboardService(profile).getProjects()
                setProjects(projectList)
            } catch (err) {
                console.error('Failed to load projects', err)
            }
        }
        loadProjects()
    }, [profile])

    useEffect(() => {
        async function loadData() {
            if (!profile) return
            setLoading(true)
            try {
                const dashboardData = await inventoryDashboardService(profile).getInventoryDashboardData(timeRange, selectedProjectId || undefined)
                setData(dashboardData)
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'Failed to load inventory dashboard data'
                setError(message)
            } finally {
                setLoading(false)
            }
        }

        loadData()
    }, [profile, timeRange, selectedProjectId])

    const filteredActionTrends = useMemo(() => {
        const trends = data?.actionTrends ?? []
        if (!chartDateFrom && !chartDateTo) return trends
        return trends.filter((d) => {
            const date = typeof d?.date === 'string' ? d.date : ''
            if (chartDateFrom && date < chartDateFrom) return false
            if (chartDateTo && date > chartDateTo) return false
            return true
        })
    }, [data?.actionTrends, chartDateFrom, chartDateTo])

    const clearChartDateFilter = () => {
        setChartDateFrom('')
        setChartDateTo('')
    }

    if (loading && !data) return <Loader label="Loading Inventory Dashboard..." />

    if (error) {
        return (
            <div className="p-8 text-center">
                <div className="bg-error-light text-error p-4 rounded-xl border border-neutral-200 inline-block">
                    <i className="fas fa-exclamation-circle mr-2" aria-hidden></i>
                    {error}
                </div>
            </div>
        )
    }

    if (!data) return null

    const { metrics, actionTrends, statusDistribution, recentActions } = data

    return (
        <div className="mx-auto w-full max-w-7xl pb-12">
            {/* Header */}
            <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-neutral-800">Inventory Dashboard</h1>
                    <p className="text-neutral-500 mt-1">Real-time overview of your units and inventory actions</p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-neutral-500 font-medium whitespace-nowrap">Project:</span>
                        <select
                            value={selectedProjectId}
                            onChange={(e) => setSelectedProjectId(e.target.value)}
                            className="bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium min-w-[150px]"
                        >
                            <option value="">All Projects</option>
                            {projects.map(project => (
                                <option key={project.id} value={project.id}>{project.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-neutral-500 font-medium whitespace-nowrap">Time Range:</span>
                        <select
                            value={timeRange}
                            onChange={(e) => setTimeRange(Number(e.target.value))}
                            className="bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
                        >
                            <option value={7}>Last 7 Days</option>
                            <option value={15}>Last 15 Days</option>
                            <option value={30}>Last 30 Days</option>
                            <option value={90}>Last 90 Days</option>
                        </select>
                    </div>
                </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6 mb-8">
                {Object.entries(metrics).map(([key, metric], index) => (
                    <div key={key} className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 hover:shadow-md transition-all group overflow-hidden relative">
                        <div className={`absolute top-0 right-0 w-16 h-16 opacity-5 -mr-4 -mt-4 rounded-full ${index === 0 ? 'bg-primary' : index === 1 ? 'bg-success' : index === 2 ? 'bg-info' : index === 3 ? 'bg-warning' : index === 4 ? 'bg-chart-purple' : 'bg-error'}`}></div>
                        <p className="text-sm font-semibold text-neutral-500 mb-1">{metric.label}</p>
                        <div className="flex items-end justify-between">
                            <h3 className="text-2xl font-bold text-neutral-800">{metric.value.toLocaleString()}</h3>
                            {metric.trend !== 0 && (
                                <span className={`text-xs font-bold px-2 py-1 rounded-full ${metric.trendDirection === 'up' ? 'bg-success-light text-success' : 'bg-error-light text-error'}`}>
                                    {metric.trend > 0 ? '+' : ''}{metric.trend}%
                                </span>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Action Trends Chart */}
                <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-neutral-100">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-lg font-bold text-neutral-800">Inventory Action Trends</h2>
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                                <span className="text-xs font-semibold text-neutral-500">Booked</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                                <span className="text-xs font-semibold text-neutral-500">Hold</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full bg-emerald-500"></div>
                                <span className="text-xs font-semibold text-neutral-500">Released</span>
                            </div>
                        </div>
                    </div>
                    <div className="h-[350px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={actionTrends}>
                                <defs>
                                    <linearGradient id="colorBooked" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="colorHeld" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.1} />
                                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="colorReleased" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.1} />
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                                <XAxis
                                    dataKey="date"
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#a3a3a3', fontSize: 12 }}
                                    tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                />
                                <YAxis
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#a3a3a3', fontSize: 12 }}
                                />
                                <Tooltip
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                    labelStyle={{ fontWeight: 'bold', marginBottom: '4px' }}
                                />
                                <Area type="monotone" dataKey="booked" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorBooked)" name="Booked" />
                                <Area type="monotone" dataKey="held" stroke="#f59e0b" strokeWidth={3} fillOpacity={1} fill="url(#colorHeld)" name="On Hold" />
                                <Area type="monotone" dataKey="released" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorReleased)" name="Released" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Status Distribution */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 flex flex-col">
                    <h2 className="text-lg font-bold text-neutral-800 mb-6">Status Distribution</h2>
                    <div className="flex-1 flex items-center justify-center min-h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={statusDistribution}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={80}
                                    outerRadius={110}
                                    paddingAngle={8}
                                    dataKey="value"
                                >
                                    {statusDistribution.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                    <div className="grid grid-cols-2 gap-4 mt-6">
                        {statusDistribution.map((status) => (
                            <div key={status.name} className="flex items-center gap-2">
                                <div className="w-3 h-3 rounded-full" style={{ backgroundColor: status.color }}></div>
                                <div className="flex flex-col">
                                    <span className="text-xs font-bold text-neutral-800">{status.name}</span>
                                    <span className="text-[10px] text-neutral-500">{status.value} Units</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Bar Chart - Daily Activity Total (height = title + chart only, no extra space below graph) */}
                <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 h-[400px] flex flex-col">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2 shrink-0">
                        <h2 className="text-lg font-bold text-neutral-800">Daily Activity Volume</h2>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-neutral-500 font-medium whitespace-nowrap">From:</span>
                            <input
                                type="date"
                                value={chartDateFrom}
                                onChange={(e) => setChartDateFrom(e.target.value)}
                                className="bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
                                aria-label="Filter chart from date"
                            />
                            <span className="text-sm text-neutral-500 font-medium whitespace-nowrap">To:</span>
                            <input
                                type="date"
                                value={chartDateTo}
                                onChange={(e) => setChartDateTo(e.target.value)}
                                className="bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
                                aria-label="Filter chart to date"
                            />
                            {(chartDateFrom || chartDateTo) && (
                                <button
                                    type="button"
                                    onClick={clearChartDateFilter}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-800 bg-neutral-100 hover:bg-neutral-200 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20"
                                    aria-label="Clear date filter"
                                >
                                    <i className="fas fa-times" aria-hidden></i>
                                    Clear
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="h-[300px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={filteredActionTrends}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                                <XAxis
                                    dataKey="date"
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#a3a3a3', fontSize: 12 }}
                                    tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                />
                                <YAxis
                                    axisLine={false}
                                    tickLine={false}
                                    tick={{ fill: '#a3a3a3', fontSize: 12 }}
                                />
                                <Tooltip
                                    cursor={{ fill: '#f8fafc' }}
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                                />
                                <Bar dataKey="total" fill="#8b5cf6" radius={[6, 6, 0, 0]} name="Total Actions" />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Recent Actions List - same height as Daily Activity (ends at graph bottom), internally scrollable */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 flex flex-col h-[400px]">
                    <h2 className="text-lg font-bold text-neutral-800 mb-6 shrink-0">Recent Actions</h2>
                    <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                        <div className="space-y-6">
                            {recentActions.length === 0 ? (
                                <p className="text-center text-neutral-500 py-8 text-sm">No recent actions found</p>
                            ) : (
                                recentActions.map((action) => (
                                    <div key={action.id} className="flex gap-4 relative last:after:hidden after:absolute after:left-[17px] after:top-[34px] after:w-[2px] after:h-[calc(100%+8px)] after:bg-neutral-100">
                                        <div className={`w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-white z-10 ${action.event_type.includes('hold') ? 'bg-amber-500' :
                                            action.event_type.includes('sold') ? 'bg-red-500' :
                                                action.event_type.includes('released') ? 'bg-emerald-500' : 'bg-blue-500'
                                            }`}>
                                            <i className={`fas text-xs ${action.event_type.includes('hold') ? 'fa-hand-paper' :
                                                action.event_type.includes('sold') ? 'fa-check-circle' :
                                                    action.event_type.includes('released') ? 'fa-unlock' : 'fa-info-circle'
                                                }`}></i>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <p className="text-sm font-bold text-neutral-800 leading-tight">{action.title}</p>
                                            <p className="text-xs text-neutral-500 leading-normal">{action.description}</p>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-[10px] bg-neutral-100 text-neutral-600 px-2 py-0.5 rounded-full font-bold uppercase">{action.creator?.name || 'System'}</span>
                                                <span className="text-[10px] text-neutral-400 font-medium">{new Date(action.event_date).toLocaleString()}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}
