import { supabase } from '../../supabase/lib/supabase'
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
        soldUnits: InventoryMetric
    }
    actionTrends: InventoryActionData[]
    statusDistribution: StatusDistribution[]
    recentActions: RecentAction[]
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

    async getProjects(): Promise<{ id: string, name: string }[]> {
        if (!this.user) throw new Error('User not authenticated')
        const organization_id = this.user.organization_id
        if (!organization_id) throw new Error('Organization ID not found')

        const { data, error } = await supabase
            .from('projects')
            .select('id, name')
            .eq('organization_id', organization_id)
            .order('name', { ascending: true })

        if (error) throw error
        return data || []
    }

    async getInventoryDashboardData(days: number = 30, projectId?: string): Promise<InventoryDashboardData> {
        if (!this.user) throw new Error('User not authenticated')

        const organization_id = this.user.organization_id
        if (!organization_id) throw new Error('Organization ID not found')

        const startDate = subDays(startOfDay(new Date()), days)
        const endDate = endOfDay(new Date())

        // 1. Fetch ALL project IDs for the organization (to calculate global total)
        const { data: allProjectData, error: allProjectsError } = await supabase
            .from('projects')
            .select('id')
            .eq('organization_id', organization_id)

        if (allProjectsError) throw allProjectsError
        const allProjectIds = allProjectData?.map(p => p.id) || []

        if (allProjectIds.length === 0) {
            return this.getEmptyDashboardData()
        }

        // Fetch global total units across all projects
        const { count: globalTotalUnits, error: countError } = await supabase
            .from('plots')
            .select('*', { count: 'exact', head: true })
            .in('project_id', allProjectIds)

        if (countError) throw countError

        // 2. Determine target project IDs for the rest of the metrics
        const targetProjectIds = projectId ? [projectId] : allProjectIds

        // 3. Fetch current status distribution from plots using targetProjectIds
        const { data: plots, error: plotsError } = await supabase
            .from('plots')
            .select('status, id')
            .in('project_id', targetProjectIds)

        if (plotsError) throw plotsError

        const statusCounts = plots.reduce((acc: Record<string, number>, plot) => {
            acc[plot.status] = (acc[plot.status] || 0) + 1
            return acc
        }, {})

        // 3. Fetch timeline events for trends
        let eventsQuery = supabase
            .from('unit_timeline_events')
            .select('*, plot:plots!inner(project_id)')
            .eq('organization_id', organization_id)
            .gte('event_date', startDate.toISOString())
            .lte('event_date', endDate.toISOString())
            .order('event_date', { ascending: true })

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

        events.forEach(event => {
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

        // 4. Status Distribution for Pie Chart
        const statusDistribution = [
            { name: 'Available', value: statusCounts['available'] || 0, color: '#10b981' },
            { name: 'Hold', value: (statusCounts['hold'] || 0) + (statusCounts['strong_hold'] || 0), color: '#f59e0b' },
            { name: 'Booked', value: statusCounts['booked'] || 0, color: '#3b82f6' },
            { name: 'Sold', value: (statusCounts['sold'] || 0) + (statusCounts['registry'] || 0), color: '#ef4444' }
        ]

        // 5. Calculate Metrics
        const availableUnits = statusCounts['available'] || 0
        const holdUnits = (statusCounts['hold'] || 0) + (statusCounts['strong_hold'] || 0)
        const bookedUnits = statusCounts['booked'] || 0
        const soldUnits = (statusCounts['sold'] || 0) + (statusCounts['registry'] || 0)

        // Recent actions
        let recentQuery = supabase
            .from('unit_timeline_events')
            .select('*, creator:users!unit_timeline_events_created_by_fkey(name), plot:plots!inner(project_id)')
            .eq('organization_id', organization_id)
            .order('event_date', { ascending: false })
            .limit(10)

        if (projectId) {
            recentQuery = recentQuery.eq('plots.project_id', projectId)
        }

        const { data: recentActions, error: recentError } = await recentQuery

        if (recentError) throw recentError

        return {
            metrics: {
                totalUnits: {
                    label: projectId ? 'Total Units (Global)' : 'Total Units',
                    value: globalTotalUnits || 0,
                    trend: 0,
                    trendDirection: 'neutral'
                },
                availableUnits: { label: 'Available', value: availableUnits, trend: 0, trendDirection: 'neutral' },
                bookedUnits: { label: 'Booked', value: bookedUnits, trend: 0, trendDirection: 'neutral' },
                holdUnits: { label: 'On Hold', value: holdUnits, trend: 0, trendDirection: 'neutral' },
                soldUnits: { label: 'Sold', value: soldUnits, trend: 0, trendDirection: 'neutral' }
            },
            actionTrends,
            statusDistribution,
            recentActions: recentActions || []
        }
    }

    private getEmptyDashboardData(): InventoryDashboardData {
        return {
            metrics: {
                totalUnits: { label: 'Total Units', value: 0, trend: 0, trendDirection: 'neutral' },
                availableUnits: { label: 'Available', value: 0, trend: 0, trendDirection: 'neutral' },
                bookedUnits: { label: 'Booked', value: 0, trend: 0, trendDirection: 'neutral' },
                holdUnits: { label: 'On Hold', value: 0, trend: 0, trendDirection: 'neutral' },
                soldUnits: { label: 'Sold', value: 0, trend: 0, trendDirection: 'neutral' }
            },
            actionTrends: [],
            statusDistribution: [
                { name: 'Available', value: 0, color: '#10b981' },
                { name: 'Hold', value: 0, color: '#f59e0b' },
                { name: 'Booked', value: 0, color: '#3b82f6' },
                { name: 'Sold', value: 0, color: '#ef4444' }
            ],
            recentActions: []
        }
    }
}

export const inventoryDashboardService = (user: CrmUserProfile | null) => new InventoryDashboardService(user)
