import { useState, useEffect } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { useNavigate } from 'react-router-dom'
import { inventoryDashboardService, type InventoryDashboardData } from '../../../services/inventoryDashboardService'
import type { OrganizationPermission } from '../../../types/user'
import { usePermissions } from '../../../components/layout/permissions-context'
import { canViewInventoryDashboardMetric } from '../../../utils/unitsAccess'
import {
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
    PieChart, Pie, Cell, AreaChart, Area
} from 'recharts'
import Loader from '../../../components/Loader'
import { StatCard } from '../../../components/StatCards'

// COLORS is used dynamically in statusDistribution cell colors from service

export default function InventoryDashboard() {
    const { data: profile } = useProfile()
    const { hasPermission } = usePermissions()
    const navigate = useNavigate()
    const [data, setData] = useState<InventoryDashboardData | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [timeRange, setTimeRange] = useState(() => {
        const saved = localStorage.getItem('inventory_time_range');
        return saved !== null ? Number(saved) : 0;
    })

    // Drag and drop states for metrics cards
    const [cardOrder, setCardOrder] = useState<string[]>(['availableUnits', 'bookedUnits', 'holdUnits', 'strongHoldUnits', 'soldUnits'])
    const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
    const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

    // Load card order from localStorage or default on user role load
    useEffect(() => {
        if (profile?.role) {
            const savedOrder = localStorage.getItem(`inventory_metrics_order_${profile.role}`)
            if (savedOrder) {
                try {
                    const parsed = JSON.parse(savedOrder)
                    const defaultOrder = ['availableUnits', 'bookedUnits', 'holdUnits', 'strongHoldUnits', 'soldUnits']
                    if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
                        const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
                        if (hasSameKeys) {
                            setCardOrder(parsed)
                            return
                        }
                    }
                } catch (e) {
                    console.error('Error loading inventory metrics card order:', e)
                }
            }
            setCardOrder(['availableUnits', 'bookedUnits', 'holdUnits', 'strongHoldUnits', 'soldUnits'])
        }
    }, [profile?.role])

    const handleDragStart = (e: React.DragEvent, index: number) => {
        setDraggedIndex(index)
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', index.toString())
    }

    const handleDragOver = (e: React.DragEvent, index: number) => {
        e.preventDefault()
        if (draggedIndex === null || draggedIndex === index) return
        if (dragOverIndex !== index) {
            setDragOverIndex(index)
        }
    }

    const handleDrop = (e: React.DragEvent, index: number) => {
        e.preventDefault()
        if (draggedIndex === null) return

        const newOrder = [...cardOrder]
        const draggedKey = newOrder[draggedIndex]
        
        newOrder.splice(draggedIndex, 1)
        newOrder.splice(index, 0, draggedKey)

        setCardOrder(newOrder)
        if (profile?.role) {
            localStorage.setItem(`inventory_metrics_order_${profile.role}`, JSON.stringify(newOrder))
        }

        setDraggedIndex(null)
        setDragOverIndex(null)
    }

    const handleDragEnd = () => {
        setDraggedIndex(null)
        setDragOverIndex(null)
    }

    useEffect(() => {
        localStorage.setItem('inventory_time_range', timeRange.toString());
    }, [timeRange])

    useEffect(() => {
        async function loadData() {
            if (!profile) return
            setLoading(true)
            try {
                const dashboardData = await inventoryDashboardService(profile).getInventoryDashboardData(timeRange)
                setData(dashboardData)
            } catch (err: unknown) {
                const message = err instanceof Error ? err.message : 'Failed to load inventory dashboard data'
                setError(message)
            } finally {
                setLoading(false)
            }
        }

        loadData()

        // Listen for socket-triggered inventory updates
        const handleInventoryUpdate = () => {
            loadData();
        };

        window.addEventListener('inventoryUpdated', handleInventoryUpdate);
        return () => window.removeEventListener('inventoryUpdated', handleInventoryUpdate);
    }, [profile, timeRange])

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
    const canShowMetric = (
        viewPerm: OrganizationPermission,
        editUnitPerm: OrganizationPermission,
        editTimelinePerm: OrganizationPermission
    ) => canViewInventoryDashboardMetric(hasPermission, viewPerm, editUnitPerm, editTimelinePerm)

    const filteredStatusDistribution = (statusDistribution || []).filter(status => {
        let key = status.name.toLowerCase().replace(/\s+/g, '_');
        if (key === 'booked') key = 'sold';
        if (key === 'registered') key = 'registry';
        
        const viewPerm = `view_tooltip_${key}` as OrganizationPermission;
        const editUnitPerm = `edit_unit_${key}` as OrganizationPermission;
        const editTimelinePerm = `edit_timeline_${key}` as OrganizationPermission;
        
        return canShowMetric(viewPerm, editUnitPerm, editTimelinePerm);
    });
    const hasTrendActivity = actionTrends.some(point =>
        point.booked > 0 || point.held > 0 || point.released > 0
    )

    return (
        <div className="mx-auto w-full max-w-7xl pb-12">

            <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-neutral-800">Inventory Dashboard</h1>
                    <p className="text-neutral-500 mt-1">Real-time overview of your units and inventory actions</p>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                        <span className="text-sm text-neutral-500 font-medium whitespace-nowrap">Time Range:</span>
                        <select
                            value={timeRange}
                            onChange={(e) => setTimeRange(Number(e.target.value))}
                            className="bg-white border border-neutral-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium"
                        >
                            <option value={0}>Today</option>
                            <option value={7}>Last 7 Days</option>
                            <option value={15}>Last 15 Days</option>
                            <option value={30}>Last 30 Days</option>
                        </select>
                    </div>
                </div>
            </div>

            {data.assignedProjectCount === 0 &&
                profile?.role !== 'organization' &&
                profile?.role !== 'administrator' && (
                <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    <i className="fas fa-info-circle mr-2" aria-hidden></i>
                    No projects are assigned to your account yet. Ask your organization admin to assign projects under Edit User → Units → Assign Projects, then refresh this page.
                </div>
            )}

            {(() => {
                const visibleCardsCount = [
                    canShowMetric('view_tooltip_available', 'edit_unit_available', 'edit_timeline_available'),
                    canShowMetric('view_tooltip_hold', 'edit_unit_hold', 'edit_timeline_hold'),
                    canShowMetric('view_tooltip_strong_hold', 'edit_unit_strong_hold', 'edit_timeline_strong_hold'),
                    canShowMetric('view_tooltip_sold', 'edit_unit_sold', 'edit_timeline_sold'),
                    canShowMetric('view_tooltip_registry', 'edit_unit_registry', 'edit_timeline_registry')
                ].filter(Boolean).length

                const gridColsClass = 
                    visibleCardsCount === 1 ? 'grid-cols-1 max-w-sm mx-auto' :
                    visibleCardsCount === 2 ? 'grid-cols-1 sm:grid-cols-2 max-w-2xl mx-auto' :
                    visibleCardsCount === 3 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3' :
                    visibleCardsCount === 4 ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4' :
                    'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'

                return (
                    <div className={`grid ${gridColsClass} gap-6 mb-8`}>
                        {cardOrder.map((key, index) => {
                            const metric = metrics[key as keyof typeof metrics];
                            if (!metric) return null;

                            if (key === 'availableUnits' && !canShowMetric('view_tooltip_available', 'edit_unit_available', 'edit_timeline_available')) return null;
                            if (key === 'holdUnits' && !canShowMetric('view_tooltip_hold', 'edit_unit_hold', 'edit_timeline_hold')) return null;
                            if (key === 'strongHoldUnits' && !canShowMetric('view_tooltip_strong_hold', 'edit_unit_strong_hold', 'edit_timeline_strong_hold')) return null;
                            if (key === 'bookedUnits' && !canShowMetric('view_tooltip_sold', 'edit_unit_sold', 'edit_timeline_sold')) return null;
                            if (key === 'soldUnits' && !canShowMetric('view_tooltip_registry', 'edit_unit_registry', 'edit_timeline_registry')) return null;

                            const timeLabel = timeRange === 0 ? 'Today' :
                                timeRange === 7 ? '7 Days' :
                                    timeRange === 15 ? '15 Days' :
                                        timeRange === 30 ? '30 Days' :
                                            timeRange === 90 ? '90 Days' : 'Period';
                            const displayLabel = metric.label.replace('Total', timeLabel);

                            const getColor = () => {
                                switch (key) {
                                    case 'availableUnits': return 'success';
                                    case 'bookedUnits': return 'info';
                                    case 'holdUnits': return 'warning';
                                    case 'strongHoldUnits': return 'primary';
                                    case 'soldUnits': return 'error';
                                    default: return 'primary';
                                }
                            }

                            return (
                                <StatCard
                                    key={key}
                                    title={displayLabel}
                                    value={
                                        <div className="flex flex-col">
                                            <h3 className="text-xl sm:text-2xl font-bold">{metric.periodValue?.toLocaleString() ?? 0}</h3>
                                            <div className="flex items-center gap-1.5 mt-0.5">
                                                <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-tight">Total:</span>
                                                <span className="text-[11px] font-bold text-primary bg-primary/5 px-1.5 py-0.2 rounded border border-primary/10">
                                                    {metric.value.toLocaleString()}
                                                </span>
                                            </div>
                                        </div>
                                    }
                                    color={getColor()}
                                    minimal={true}
                                    onClick={() => navigate(`/inventory/details?status=${key}&days=${timeRange}`)}
                                    subtext={metric.trend !== 0 ? `${metric.trend > 0 ? '+' : ''}${metric.trend}% Trend` : undefined}
                                    draggable={true}
                                    onDragStart={(e) => handleDragStart(e, index)}
                                    onDragOver={(e) => handleDragOver(e, index)}
                                    onDragEnd={handleDragEnd}
                                    onDrop={(e) => handleDrop(e, index)}
                                    isDragging={draggedIndex === index}
                                    isDragOver={dragOverIndex === index}
                                />
                            )
                        })}
                    </div>
                )
            })()}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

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
                    <div className="h-[250px]">
                        {hasTrendActivity ? (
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
                        ) : (
                            <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-neutral-200 bg-neutral-50/60 text-center">
                                <div>
                                    <p className="text-sm font-semibold text-neutral-700">No inventory actions in this time range</p>
                                    <p className="mt-1 text-xs text-neutral-500">Try switching from Today to the last 7 or 30 days.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>


                <div className="bg-white p-6 rounded-2xl shadow-sm border border-neutral-100 flex flex-col">
                    <h2 className="text-lg font-bold text-neutral-800 mb-6">Status Distribution</h2>
                    <div className="flex-1 flex items-center justify-center min-h-[220px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie
                                    data={filteredStatusDistribution}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={80}
                                    outerRadius={110}
                                    paddingAngle={8}
                                    dataKey="value"
                                >
                                    {filteredStatusDistribution.map((entry, index) => (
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
                        {filteredStatusDistribution.map((status) => (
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
