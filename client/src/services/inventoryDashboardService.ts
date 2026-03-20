import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import { startOfDay, endOfDay, subDays, format, parseISO } from 'date-fns'

export interface InventoryMetric {
    label: string
    value: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
}

export interface InventoryActionData {
    date: string
    booked: number
    held: number
    released: number
    sold: number
    total: number
    [key: string]: string | number | boolean | null | undefined
}

export interface StatusDistribution {
    name: string
    value: number
    color: string
    [key: string]: string | number | boolean | null | undefined
}

export interface InventoryDashboardData {
    metrics: {
        totalUnits: InventoryMetric
        availableUnits: InventoryMetric
        bookedUnits: InventoryMetric
        holdUnits: InventoryMetric
        strongHoldUnits: InventoryMetric
        soldUnits: InventoryMetric
    }
    actionTrends: InventoryActionData[]
    statusDistribution: StatusDistribution[]
    recentActions: RecentAction[]
}

export interface UnitDetail {
    id: string
    plot_number: string
    status: string
    project_id: string
    project_name: string
    block_name: string | null
    last_action_date?: string
}

interface RecentAction {
    id: string
    title: string
    description: string
    event_type: string
    event_date: string
    creator?: {
        name: string
    }
}

class InventoryDashboardService {
    private user: CrmUserProfile | null

    constructor(user: CrmUserProfile | null) {
        this.user = user
    }

    private getOrganizationId(): string | null {
        if (!this.user) return null
        if (this.user.role === 'administrator') return null
        if (this.user.role === 'organization') return this.user.id
        return this.user.organization_id
    }

    async getProjects(): Promise<{ id: string, name: string }[]> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const organization_id = this.getOrganizationId()

        if (!isAdministrator && !organization_id) throw new Error('Organization ID not found')

        let query = supabase
            .from('projects')
            .select('id, name')
            .order('name', { ascending: true })

        if (!isAdministrator) {
            query = query.eq('organization_id', organization_id)
        }

        const { data, error } = await query

        if (error) throw error
        return data || []
    }

    async getInventoryDashboardData(days: number = 30, projectId?: string): Promise<InventoryDashboardData> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const organization_id = this.getOrganizationId()

        if (!isAdministrator && !organization_id) throw new Error('Organization ID not found')

        const startDate = subDays(startOfDay(new Date()), days)
        const endDate = endOfDay(new Date())

        // 1. Fetch ALL project IDs for the organization (to calculate global total)
        let projectsQuery = supabase
            .from('projects')
            .select('id')

        if (!isAdministrator) {
            projectsQuery = projectsQuery.eq('organization_id', organization_id)
        }

        const { data: allProjectData, error: allProjectsError } = await projectsQuery

        if (allProjectsError) throw allProjectsError
        const allProjectIds = allProjectData?.map(p => p.id) || []

        if (allProjectIds.length === 0) {
            return this.getEmptyDashboardData()
        }

        // 2. Determine target project IDs for the rest of the metrics (scope for all cards)
        const targetProjectIds = projectId ? [projectId] : allProjectIds

        // 3. Get real counts using count-only queries (no 1000-row limit; exact totals)
        const basePlotsQuery = () => supabase.from('plots').select('*', { count: 'exact', head: true }).in('project_id', targetProjectIds)

        const { count: totalUnitsInScope, error: totalError } = await basePlotsQuery()

        if (totalError) throw totalError

        // Query only statuses that exist in DB. On Hold and Strong Hold are separate cards.
        const statusCounts: Record<string, number> = { available: 0, hold: 0, strong_hold: 0, sold: 0, registry: 0 }

        const baseCount = () =>
            supabase.from('plots').select('*', { count: 'exact', head: true }).in('project_id', targetProjectIds)

        const [availableRes, holdRes, strongHoldRes, soldRes, registryRes] = await Promise.all([
            baseCount().eq('status', 'available'),
            baseCount().eq('status', 'hold'),
            baseCount().eq('status', 'strong_hold'),
            baseCount().eq('status', 'sold'),
            baseCount().eq('status', 'registry')
        ])

        if (!availableRes.error) statusCounts['available'] = availableRes.count ?? 0
        if (!holdRes.error) statusCounts['hold'] = holdRes.count ?? 0
        if (!strongHoldRes.error) statusCounts['strong_hold'] = strongHoldRes.count ?? 0
        if (!soldRes.error) statusCounts['sold'] = soldRes.count ?? 0
        if (!registryRes.error) statusCounts['registry'] = registryRes.count ?? 0

        // 3. Fetch timeline events for trends
        let eventsQuery = supabase
            .from('unit_timeline_events')
            .select('*, plot:plots!inner(project_id)')
            .gte('event_date', startDate.toISOString())
            .lte('event_date', endDate.toISOString())
            .order('event_date', { ascending: true })

        if (!isAdministrator) {
            eventsQuery = eventsQuery.eq('organization_id', organization_id)
        }

        if (projectId) {
            eventsQuery = eventsQuery.eq('plots.project_id', projectId)
        }

        const { data: events, error: eventsError } = await eventsQuery

        if (eventsError) throw eventsError

        // Process trends
        const trendsMap = new Map<string, InventoryActionData>()

        // Initialize map with all dates in range
        for (let i = 0; i <= days; i++) {
            const dateStr = format(subDays(new Date(), i), 'yyyy-MM-dd')
            trendsMap.set(dateStr, {
                date: dateStr,
                booked: 0,
                held: 0,
                released: 0,
                sold: 0,
                total: 0
            })
        }

        ; (events || []).forEach(event => {
            const dateStr = format(parseISO(event.event_date), 'yyyy-MM-dd')
            const dayData = trendsMap.get(dateStr)
            if (dayData) {
                if (event.event_type === 'status_change') {
                    const metadata = event.metadata as Record<string, string | undefined>
                    const newStatus = metadata.new_status || metadata.newStatus || metadata.status
                    if (newStatus === 'booked') dayData.booked++
                    if (newStatus === 'sold' || newStatus === 'registry') dayData.sold++
                    if (newStatus === 'hold' || newStatus === 'strong_hold') dayData.held++
                    if (newStatus === 'available') dayData.released++
                } else if (event.event_type === 'hold_assigned' || event.event_type === 'strong_hold_assigned') {
                    dayData.held++
                } else if (event.event_type === 'sold' || event.event_type === 'registry') {
                    dayData.sold++
                } else if (event.event_type === 'hold_released' || event.event_type === 'hold_expired') {
                    dayData.released++
                }
                dayData.total++
            }
        })

        const actionTrends = Array.from(trendsMap.values()).reverse()

        // 4. Status Distribution for Pie Chart (Hold and Strong Hold separate)
        const statusDistribution = [
            { name: 'Available', value: statusCounts['available'], color: '#10b981' },
            { name: 'Hold', value: statusCounts['hold'], color: '#f59e0b' },
            { name: 'Strong Hold', value: statusCounts['strong_hold'], color: '#a855f7' },
            { name: 'Booked', value: statusCounts['sold'], color: '#3b82f6' },
            { name: 'Registered', value: statusCounts['registry'], color: '#ef4444' }
        ]

        // 5. Calculate Metrics: On Hold (hold only), Strong Hold (strong_hold only)
        const availableUnits = statusCounts['available']
        const holdUnits = statusCounts['hold']
        const strongHoldUnits = statusCounts['strong_hold']
        const bookedUnits = statusCounts['sold']
        const registeredUnits = statusCounts['registry']

        // Recent actions
        let recentQuery = supabase
            .from('unit_timeline_events')
            .select('*, creator:users!unit_timeline_events_created_by_fkey(name), plot:plots!inner(project_id)')
            .order('event_date', { ascending: false })
            .limit(10)

        if (!isAdministrator) {
            recentQuery = recentQuery.eq('organization_id', organization_id)
        }

        if (projectId) {
            recentQuery = recentQuery.eq('plots.project_id', projectId)
        }

        const { data: recentActions, error: recentError } = await recentQuery

        if (recentError) throw recentError

        return {
            metrics: {
                totalUnits: {
                    label: 'Total Unit',
                    value: totalUnitsInScope ?? 0,
                    trend: 0,
                    trendDirection: 'neutral'
                },
                availableUnits: { label: 'Total Available Unit', value: availableUnits, trend: 0, trendDirection: 'neutral' },
                bookedUnits: { label: 'Total Booked Unit', value: bookedUnits, trend: 0, trendDirection: 'neutral' },
                holdUnits: { label: 'Total On Hold Unit', value: holdUnits, trend: 0, trendDirection: 'neutral' },
                strongHoldUnits: { label: 'Total Strong Hold Unit', value: strongHoldUnits, trend: 0, trendDirection: 'neutral' },
                soldUnits: { label: 'Total Registered Unit', value: registeredUnits, trend: 0, trendDirection: 'neutral' }
            },
            actionTrends,
            statusDistribution,
            recentActions: recentActions || []
        }
    }

    async getStatusUnits(statusLabel: string): Promise<UnitDetail[]> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const organization_id = this.getOrganizationId()

        // Mapping from metric keys to DB statuses
        const statusMap: Record<string, string> = {
            'availableUnits': 'available',
            'holdUnits': 'hold',
            'strongHoldUnits': 'strong_hold',
            'bookedUnits': 'sold', // As per statusDistribution logic in this file
            'soldUnits': 'registry', // As per statusDistribution logic in this file
            'totalUnits': '' // Fetch all for total
        }

        const dbStatus = statusMap[statusLabel]

        let query = supabase
            .from('plots')
            .select(`
                id,
                plot_number,
                project_id,
                status,
                updated_at,
                projects!inner (id, name, organization_id),
                blocks (name)
            `)
            .order('plot_number', { ascending: true })

        if (dbStatus) {
            query = query.eq('status', dbStatus)
        }

        if (!isAdministrator) {
            query = query.eq('projects.organization_id', organization_id)
        }

        const { data, error } = await query

        if (error) throw error

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return (data as any[] || []).map(plot => ({
            id: plot.id,
            plot_number: plot.plot_number,
            status: plot.status,
            project_id: plot.projects?.[0]?.id || plot.projects?.id,
            project_name: plot.projects?.[0]?.name || plot.projects?.name,
            block_name: plot.blocks?.[0]?.name || plot.blocks?.name,
            last_action_date: plot.updated_at
        }))
    }

    private getEmptyDashboardData(): InventoryDashboardData {
        return {
            metrics: {
                totalUnits: { label: 'Total Unit', value: 0, trend: 0, trendDirection: 'neutral' },
                availableUnits: { label: 'Total Available Unit', value: 0, trend: 0, trendDirection: 'neutral' },
                bookedUnits: { label: 'Total Booked Unit', value: 0, trend: 0, trendDirection: 'neutral' },
                holdUnits: { label: 'Total On Hold Unit', value: 0, trend: 0, trendDirection: 'neutral' },
                strongHoldUnits: { label: 'Total Strong Hold Unit', value: 0, trend: 0, trendDirection: 'neutral' },
                soldUnits: { label: 'Total Registered Unit', value: 0, trend: 0, trendDirection: 'neutral' }
            },
            actionTrends: [],
            statusDistribution: [
                { name: 'Available', value: 0, color: '#10b981' },
                { name: 'Hold', value: 0, color: '#f59e0b' },
                { name: 'Strong Hold', value: 0, color: '#a855f7' },
                { name: 'Booked', value: 0, color: '#3b82f6' },
                { name: 'Registered', value: 0, color: '#ef4444' }
            ],
            recentActions: []
        }
    }
}

export const inventoryDashboardService = (user: CrmUserProfile | null) => new InventoryDashboardService(user)
