import { supabase } from '../config/database.js';
import { parseISO } from 'date-fns';

/** Loaded from DB — organization users use id as org scope (matches client). */
export interface InventoryDashboardActor {
    id: string;
    role: string;
    organization_id: string | null;
}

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
    private static readonly INVENTORY_TIMEZONE_OFFSET_MINUTES = 330 // Asia/Kolkata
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

    private getDateRangeBounds(days: number): { startDate: Date, endDate: Date } {
        const offsetMs = InventoryDashboardBackendService.INVENTORY_TIMEZONE_OFFSET_MINUTES * 60 * 1000
        const now = new Date()
        const zonedNow = new Date(now.getTime() + offsetMs)

        const startDate = new Date(
            Date.UTC(
                zonedNow.getUTCFullYear(),
                zonedNow.getUTCMonth(),
                zonedNow.getUTCDate() - days,
                0,
                0,
                0,
                0
            ) - offsetMs
        )

        const endDate = new Date(
            Date.UTC(
                zonedNow.getUTCFullYear(),
                zonedNow.getUTCMonth(),
                zonedNow.getUTCDate(),
                23,
                59,
                59,
                999
            ) - offsetMs
        )

        return { startDate, endDate }
    }

    private getDateKeyInInventoryTimezone(input: Date | string): string {
        const date = typeof input === 'string' ? new Date(input) : input
        const offsetMs = InventoryDashboardBackendService.INVENTORY_TIMEZONE_OFFSET_MINUTES * 60 * 1000
        const zonedDate = new Date(date.getTime() + offsetMs)
        const year = zonedDate.getUTCFullYear()
        const month = String(zonedDate.getUTCMonth() + 1).padStart(2, '0')
        const day = String(zonedDate.getUTCDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    private getStatusTransitionFromEvent(event: {
        event_type: string
        metadata?: Record<string, unknown> | null
    }): 'available' | 'hold' | 'strong_hold' | 'sold' | 'registry' | null {
        if (event.event_type === 'status_change') {
            const metadata = (event.metadata || {}) as Record<string, string | undefined>
            const newStatus = metadata.new_status || metadata.newStatus || metadata.status
            if (newStatus === 'available' || newStatus === 'hold' || newStatus === 'strong_hold' || newStatus === 'sold' || newStatus === 'registry') {
                return newStatus
            }
        }

        if (event.event_type === 'hold_released' || event.event_type === 'hold_expired') {
            return 'available'
        }

        return null
    }

    async getProjects(): Promise<{ id: string, name: string }[]> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const isAgent = this.user.role === 'agent'
        const isManager = this.user.role === 'manager'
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

        // If user is a manager, find projects assigned to their agents
        if (isManager) {
            // Get agents under this manager
            const { data: teamAgents, error: teamError } = await supabase
                .from('users')
                .select('id')
                .eq('parent_id', this.user.id)
                .eq('role', 'agent')

            if (teamError) {
                console.error('Error fetching manager team agents:', teamError)
                throw teamError
            }

            const agentIds = (teamAgents || []).map(a => a.id)
            if (agentIds.length === 0) return []

            // Get projects assigned to these agents
            const { data: agentAssignments, error: assignmentsError } = await supabase
                .from('project_agents')
                .select('project_id')
                .in('agent_id', agentIds)
                .eq('is_active', true)

            if (assignmentsError) {
                console.error('Error fetching manager agent project assignments:', assignmentsError)
                throw assignmentsError
            }

            // Deduplicate project IDs
            assignedProjectIds = [...new Set((agentAssignments || []).map(a => a.project_id))]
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

        if ((isAgent || isManager) && assignedProjectIds) {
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

        const { startDate, endDate } = this.getDateRangeBounds(days)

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

        ; (events || []).forEach(event => {
            const transitionedStatus = this.getStatusTransitionFromEvent(event)
            if (transitionedStatus) {
                periodCounts[transitionedStatus] = (periodCounts[transitionedStatus] || 0) + 1
            }
        })

        // 4. Use already fetched events for trends graph
        if (!events) throw new Error('Events should have been fetched by now')

        // Trends calculation...
        const trendsMap = new Map<string, InventoryActionData>()

        // Initialize map with all dates in range
        for (let i = 0; i <= days; i++) {
            const dateStr = this.getDateKeyInInventoryTimezone(new Date(endDate.getTime() - (i * 24 * 60 * 60 * 1000)))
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
            const dateStr = this.getDateKeyInInventoryTimezone(parseISO(event.event_date))
            const dayData = trendsMap.get(dateStr)
            if (dayData) {
                const transitionedStatus = this.getStatusTransitionFromEvent(event)
                if (transitionedStatus === 'sold') {
                    dayData.booked++
                } else if (transitionedStatus === 'hold' || transitionedStatus === 'strong_hold') {
                    dayData.held++
                } else if (transitionedStatus === 'registry') {
                    dayData.sold++
                } else if (transitionedStatus === 'available') {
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
            const { startDate } = this.getDateRangeBounds(days)

            // Get plot IDs touched in this period via timeline events
            let timelineQuery = supabase
                .from('unit_timeline_events')
                .select('plot_id, event_date, event_type, metadata, plots!inner(project_id)')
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
                const transitionedStatus = this.getStatusTransitionFromEvent({
                    event_type: t.event_type,
                    metadata: (t.metadata || {}) as Record<string, unknown>
                })

                if (transitionedStatus === targetStatus) {
                    if (!plotIdToDate.has(t.plot_id) || new Date(t.event_date) > new Date(plotIdToDate.get(t.plot_id)!)) {
                        plotIdToDate.set(t.plot_id, t.event_date)
                    }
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
                .range(from, from + step - 1)

            if (targetStatus && days === undefined) {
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

        // Sort plots numerically by plot_number after fetching all data
        allData.sort((a, b) => {
            const numA = parseInt(a.plot_number) || 0;
            const numB = parseInt(b.plot_number) || 0;
            return numA - numB;
        });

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
