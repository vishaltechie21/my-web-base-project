<  :client/src/services/inventoryDashboardService.ts
import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import { startOfDay, endOfDay, subDays, format, parseISO } from 'date-fns'
  =
import { supabase } from '../config/database.js';
import { endOfDay, format, startOfDay, subDays, parseISO } from 'date-fns';

/** Loaded from DB — organization users use id as org scope (matches client). */
export interface InventoryDashboardActor {
  id: string;
  role: string;
  organization_id: string | null;
}
> :Server/src/services/inventoryDashboardBackendService.ts

export interface InventoryMetric {
    label: string
    value: number
    periodValue?: number // Count specifically for the selected time range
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
    sold_date?: string | null
    registry_date?: string | null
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

export class InventoryDashboardBackendService {
    private user: InventoryDashboardActor
    private _tempEventDates: Map<string, string> | null = null

    constructor(user: InventoryDashboardActor) {
        this.user = user
    }

    private getOrganizationId(): string | null {
        if (this.user.role === 'administrator') return null
        if (this.user.role === 'organization') return this.user.id
        return this.user.organization_id
    }

    async getProjects(): Promise<{ id: string, name: string }[]> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const isAgent = this.user.role === 'agent'
        const organization_id = this.getOrganizationId()

        if (!isAdministrator && !organization_id) throw new Error('Organization ID not found')

        // If user is an agent, we need to find their assigned projects first
        let assignedProjectIds: string[] | null = null
        if (isAgent) {
            const { data: assignments, error: assignmentsError } = await supabase
                .from('project_agents')
                .select('project_id')
                .eq('agent_id', this.user.id)
                .eq('is_active', true)

            if (assignmentsError) {
                console.error('Error fetching agent project assignments:', assignmentsError)
                throw assignmentsError
            }
            assignedProjectIds = (assignments || []).map(a => a.project_id)
            if (assignedProjectIds.length === 0) return []
        }

        let query = supabase
            .from('projects')
            .select('id, name')
            .or('is_hidden.is.null,is_hidden.eq.false')
            .order('name', { ascending: true })

        if (!isAdministrator) {
            query = query.eq('organization_id', organization_id)
        }

        if (isAgent && assignedProjectIds) {
            query = query.in('id', assignedProjectIds)
        }

        const { data, error } = await query

        if (error) throw error
        return data || []
    }

    async getInventoryDashboardData(days: number = 30, projectId?: string): Promise<InventoryDashboardData> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const isAgent = this.user.role === 'agent'
        const organization_id = this.getOrganizationId()

        if (!isAdministrator && !organization_id) throw new Error('Organization ID not found')

        const now = new Date()
        const startDate = subDays(startOfDay(now), days)
        const endDate = endOfDay(now)

        // 1. Fetch ALL relevant project IDs for the organization
        let projectsQuery = supabase
            .from('projects')
            .select('id')
            .or('is_hidden.is.null,is_hidden.eq.false')

        if (!isAdministrator) {
            projectsQuery = projectsQuery.eq('organization_id', organization_id)
        }

        if (isAgent) {
            const { data: assignments } = await supabase
                .from('project_agents')
                .select('project_id')
                .eq('agent_id', this.user.id)
                .eq('is_active', true)
            
            const assignedIds = (assignments || []).map(a => a.project_id)
            if (assignedIds.length === 0) return this.getEmptyDashboardData()
            projectsQuery = projectsQuery.in('id', assignedIds)
        }

        const { data: allProjectData, error: allProjectsError } = await projectsQuery

        if (allProjectsError) throw allProjectsError
        const allProjectIds = allProjectData?.map(p => p.id) || []

        if (allProjectIds.length === 0) {
            return this.getEmptyDashboardData()
        }

        // 2. Determine target project IDs for the rest of the metrics (scope for all cards)
        const targetProjectIds = projectId ? [projectId] : allProjectIds

        // 3. Get real counts using ID-based count queries (more reliable than head-only in some environments)
        const basePlotRangeQuery = () => supabase.from('plots').select('id', { count: 'exact' }).in('project_id', targetProjectIds)
        
        // Total counts (current status of all units)
        const [availableRes, holdRes, strongHoldRes, soldRes, registryRes] = await Promise.all([
            basePlotRangeQuery().eq('status', 'available'),
            basePlotRangeQuery().eq('status', 'hold'),
            basePlotRangeQuery().eq('status', 'strong_hold'),
            basePlotRangeQuery().eq('status', 'sold'),
            basePlotRangeQuery().eq('status', 'registry')
        ])

        if (availableRes.error) console.error('Error fetching available units:', availableRes.error)
        if (holdRes.error) console.error('Error fetching hold units:', holdRes.error)
        if (strongHoldRes.error) console.error('Error fetching strong hold units:', strongHoldRes.error)
        if (soldRes.error) console.error('Error fetching sold units:', soldRes.error)
        if (registryRes.error) console.error('Error fetching registry units:', registryRes.error)

        const statusCounts: Record<string, number> = {
            available: availableRes.count || 0,
            hold: holdRes.count || 0,
            strong_hold: strongHoldRes.count || 0,
            sold: soldRes.count || 0,
            registry: registryRes.count || 0
        }

        // Period counts (Calculated from timeline events because plots.updated_at is unreliable)
        const periodCounts: Record<string, number> = {
            available: 0,
            hold: 0,
            strong_hold: 0,
            sold: 0,
            registry: 0
        }

        // Fetch events if not already done (we need them for periodCounts now)
        let eventsQuery = supabase
            .from('unit_timeline_events')
            .select('*, plot:plots!inner(id, project_id, status)')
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

        // Deduplicate plots touched in this period to avoid double counting
        const touchedPlotIds = new Set<string>()
        const plotStatusMap = new Map<string, string>()

        ;(events || []).forEach(event => {
            const plot = event.plot as unknown as { id: string, status: string }
            if (plot) {
                touchedPlotIds.add(plot.id)
                plotStatusMap.set(plot.id, plot.status)
            }
        })

        touchedPlotIds.forEach(id => {
            const status = plotStatusMap.get(id)
            if (status && status in periodCounts) {
                periodCounts[status] = (periodCounts[status] || 0) + 1;
            }
        })

        // 4. Use already fetched events for trends graph
        if (!events) throw new Error('Events should have been fetched by now')

        // Trends calculation...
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

        ; (events || []).forEach((event: { event_date: string, event_type: string, metadata: Record<string, unknown> }) => {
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
            { name: 'Available', value: statusCounts['available'] || 0, color: '#10b981' },
            { name: 'Hold', value: statusCounts['hold'] || 0, color: '#f59e0b' },
            { name: 'Strong Hold', value: statusCounts['strong_hold'] || 0, color: '#a855f7' },
            { name: 'Booked', value: statusCounts['sold'] || 0, color: '#3b82f6' },
            { name: 'Registered', value: statusCounts['registry'] || 0, color: '#ef4444' }
        ]

        // 5. Calculate Metrics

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
                    value: ((statusCounts.available || 0) + (statusCounts.hold || 0) + (statusCounts.strong_hold || 0) + (statusCounts.sold || 0) + (statusCounts.registry || 0)),
                    periodValue: ((periodCounts.available || 0) + (periodCounts.hold || 0) + (periodCounts.strong_hold || 0) + (periodCounts.sold || 0) + (periodCounts.registry || 0)),
                    trend: 0,
                    trendDirection: 'neutral'
                },
                availableUnits: { 
                    label: 'Total Available Unit', 
                    value: statusCounts.available || 0, 
                    periodValue: periodCounts.available || 0,
                    trend: 0, 
                    trendDirection: 'neutral' 
                },
                bookedUnits: { 
                    label: 'Total Booked Unit', 
                    value: statusCounts.sold || 0, 
                    periodValue: periodCounts.sold || 0,
                    trend: 0, 
                    trendDirection: 'neutral' 
                },
                holdUnits: { 
                    label: 'Total On Hold Unit', 
                    value: statusCounts.hold || 0, 
                    periodValue: periodCounts.hold || 0,
                    trend: 0, 
                    trendDirection: 'neutral' 
                },
                strongHoldUnits: { 
                    label: 'Total Strong Hold Unit', 
                    value: statusCounts.strong_hold || 0, 
                    periodValue: periodCounts.strong_hold || 0,
                    trend: 0, 
                    trendDirection: 'neutral' 
                },
                soldUnits: { 
                    label: 'Total Registered Unit', 
                    value: statusCounts.registry || 0, 
                    periodValue: periodCounts.registry || 0,
                    trend: 0, 
                    trendDirection: 'neutral' 
                }
            },
            actionTrends,
            statusDistribution,
            recentActions: recentActions || []
        }
    }

    async getStatusUnits(statusLabel: string, days?: number, projectId?: string): Promise<UnitDetail[]> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const organization_id = this.getOrganizationId()

        const statusMap: Record<string, string> = {
            'availableUnits': 'available',
            'holdUnits': 'hold',
            'strongHoldUnits': 'strong_hold',
            'bookedUnits': 'sold', 
            'soldUnits': 'registry'
        }

        const targetStatus = statusMap[statusLabel]
        this._tempEventDates = null

        const touchedPlotIds: string[] = []
        if (days !== undefined) {
            const now = new Date()
            const startDate = subDays(startOfDay(now), days)
            
            // Get plot IDs touched in this period via timeline events
            let timelineQuery = supabase
                .from('unit_timeline_events')
                .select('plot_id, event_date, plots!inner(project_id)')
                .gte('event_date', startDate.toISOString())

            if (projectId) {
                timelineQuery = timelineQuery.eq('plots.project_id', projectId)
            }

            if (!isAdministrator) {
                timelineQuery = timelineQuery.eq('organization_id', organization_id)
            }
            
            const { data: timelineData } = await timelineQuery
            const plotIdToDate = new Map<string, string>()
            timelineData?.forEach(t => {
                if (!plotIdToDate.has(t.plot_id) || new Date(t.event_date) > new Date(plotIdToDate.get(t.plot_id)!)) {
                    plotIdToDate.set(t.plot_id, t.event_date)
                }
            })

            const plotIds = Array.from(plotIdToDate.keys())
            if (plotIds.length === 0) return [] // No events today, no units to list
            
            touchedPlotIds.push(...plotIds)
            this._tempEventDates = plotIdToDate
        }
        
        interface RawPlotData {
            id: string
            plot_number: string
            project_id: string
            status: string
            updated_at: string
            sold_date: string | null
            registry_date: string | null
            projects: { id: string; name: string; organization_id: string } | { id: string; name: string; organization_id: string }[]
            blocks: { name: string } | { name: string }[] | null
        }

        let allData: RawPlotData[] = []
        let from = 0
        const step = 1000
        let hasMore = true

        while (hasMore) {
            let query = supabase
                .from('plots')
                .select(`
                    id,
                    plot_number,
                    project_id,
                    status,
                    updated_at,
                    sold_date,
                    registry_date,
                    projects!inner (id, name, organization_id),
                    blocks (name)
                `)
                .order('plot_number', { ascending: true })
                .range(from, from + step - 1)

            if (targetStatus) {
                query = query.eq('status', targetStatus)
            }

            if (touchedPlotIds.length > 0) {
                query = query.in('id', touchedPlotIds)
            }

            if (!isAdministrator) {
                query = query.eq('projects.organization_id', organization_id)
            }

            const { data, error } = await query
            if (error) throw error

            if (data && data.length > 0) {
                allData = [...allData, ...(data as unknown as RawPlotData[])]
                from += step
                if (data.length < step) {
                    hasMore = false
                }
            } else {
                hasMore = false
            }
        }

        return allData.map(plot => ({
            id: plot.id,
            plot_number: plot.plot_number,
            status: plot.status,
            project_id: (Array.isArray(plot.projects) ? plot.projects[0]?.id : plot.projects?.id) || '',
            project_name: (Array.isArray(plot.projects) ? plot.projects[0]?.name : plot.projects?.name) || '',
            block_name: (Array.isArray(plot.blocks) ? plot.blocks[0]?.name : plot.blocks?.name) || null,
            last_action_date: this._tempEventDates?.get(plot.id) || plot.updated_at,
            sold_date: plot.sold_date,
            registry_date: plot.registry_date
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

