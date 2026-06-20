import { supabase } from '../config/database.js';
import { parseISO } from 'date-fns';
import { HierarchyService } from '../authorization/HierarchyService.js';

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
        const organization_id = this.getOrganizationId()

        if (!isAdministrator && !organization_id) throw new Error('Organization ID not found')

        let assignedProjectIds: string[] | null = null
        if (!isAdministrator && this.user.role !== 'organization') {
            let descendants: string[] = [];
            if (organization_id) {
                descendants = await HierarchyService.getDescendantUserIds(organization_id, this.user.id);
            } else {
                const { data: legacyDescendants } = await supabase
                    .from('users')
                    .select('id')
                    .eq('parent_id', this.user.id);
                descendants = (legacyDescendants || []).map((u) => u.id);
            }
            const allowedUserIds = [this.user.id, ...descendants];

            const { data: assignments, error: assignmentsError } = await supabase
                .from('project_agents')
                .select('project_id')
                .in('agent_id', allowedUserIds)
                .eq('is_active', true)

            if (assignmentsError) {
                console.error('Error fetching project assignments:', assignmentsError)
                throw assignmentsError
            }
            assignedProjectIds = [...new Set((assignments || []).map(a => a.project_id))]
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

        if (assignedProjectIds) {
            query = query.in('id', assignedProjectIds)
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

        const { startDate, endDate } = this.getDateRangeBounds(days)

        // Fetch user and team details for scope checks
        let descendants: string[] = [];
        if (!isAdministrator && this.user.role !== 'organization') {
            if (organization_id) {
                descendants = await HierarchyService.getDescendantUserIds(organization_id, this.user.id);
            } else {
                const { data: legacyDescendants } = await supabase
                    .from('users')
                    .select('id')
                    .eq('parent_id', this.user.id);
                descendants = (legacyDescendants || []).map((u) => u.id);
            }
        }
        
        const allUserIds = [this.user.id, ...descendants];
        
        // Fetch profiles for the user and their descendants to get their names/full_names
        const { data: userProfiles } = await supabase
            .from('users')
            .select('id, name, full_name, permissions')
            .in('id', allUserIds);

        const requestingUserProfile = userProfiles?.find(u => u.id === this.user.id);
        const userPermissions = requestingUserProfile?.permissions || [];
        
        const scopeUserIds = (userProfiles || []).map(u => u.id);
        const scopeNames = (userProfiles || []).map(u => (u.name || '').trim().toLowerCase()).filter(Boolean);
        const scopeFullNames = (userProfiles || []).map(u => (u.full_name || '').trim().toLowerCase()).filter(Boolean);

        const hasPermission = (permission: string): boolean => {
            if (isAdministrator || this.user.role === 'organization') {
                return true;
            }
            return userPermissions.includes(permission);
        };

        const checkHoldOwned = (plot: any): boolean => {
            if (isAdministrator || this.user.role === 'organization') return true;
            if (!plot) return false;
            const holdBy = plot.hold_by;
            if (!holdBy) return false;

            if (typeof holdBy === 'string' && scopeUserIds.includes(holdBy)) {
                return true;
            }

            if (Array.isArray(holdBy)) {
                return holdBy.some(h => {
                    const val = String(h).trim().toLowerCase();
                    return scopeUserIds.includes(val) || scopeNames.includes(val) || scopeFullNames.includes(val);
                });
            }

            if (typeof holdBy === 'string' && holdBy.trim().startsWith('[')) {
                try {
                    const parsed = JSON.parse(holdBy);
                    if (Array.isArray(parsed)) {
                        return parsed.some(h => {
                            const name = typeof h === 'string' ? h : (typeof h === 'object' && h !== null && 'name' in h ? String((h as any).name ?? '') : '');
                            const val = name.trim().toLowerCase();
                            const creatorId = typeof h === 'object' && h !== null && 'created_by' in h ? String((h as any).created_by ?? '') : '';
                            return scopeUserIds.includes(creatorId) || scopeUserIds.includes(val) || scopeNames.includes(val) || scopeFullNames.includes(val);
                        });
                    }
                } catch {
                    // Fall back
                }
            }

            const val = String(holdBy).trim().toLowerCase();
            return scopeUserIds.includes(val) || scopeNames.includes(val) || scopeFullNames.includes(val);
        };

        const checkSoldOwned = (plot: any): boolean => {
            if (isAdministrator || this.user.role === 'organization') return true;
            if (!plot) return false;
            const soldBy = typeof plot.sold_by === 'string' ? plot.sold_by.trim().toLowerCase() : '';
            return scopeUserIds.includes(soldBy) || scopeNames.includes(soldBy) || scopeFullNames.includes(soldBy);
        };

        // 1. Fetch ALL relevant project IDs for the organization
        let projectsQuery = supabase
            .from('projects')
            .select('id')
            .or('is_hidden.is.null,is_hidden.eq.false')

        if (!isAdministrator) {
            projectsQuery = projectsQuery.eq('organization_id', organization_id)
        }

        if (!isAdministrator && this.user.role !== 'organization') {
            const { data: assignments } = await supabase
                .from('project_agents')
                .select('project_id')
                .in('agent_id', allUserIds)
                .eq('is_active', true)

            const assignedIds = [...new Set((assignments || []).map(a => a.project_id))]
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
        const basePlotRangeQuery = () => supabase.from('plots').select('id', { count: 'exact', head: true }).in('project_id', targetProjectIds)

        // Filters for database query level scope check
        const buildHoldQueryScopeFilter = (query: any) => {
            if (isAdministrator || this.user.role === 'organization') return query;
            if (!hasPermission('view_own_held_units')) return query;
            const orFilters: string[] = [];
            scopeUserIds.forEach(id => orFilters.push(`hold_by.ilike.%${id}%`));
            scopeNames.forEach(name => orFilters.push(`hold_by.ilike.%${name}%`));
            scopeFullNames.forEach(fn => orFilters.push(`hold_by.ilike.%${fn}%`));
            if (orFilters.length === 0) return query.eq('id', 'no-match-fallback-scope');
            return query.or(orFilters.join(','));
        };

        const buildStrongHoldQueryScopeFilter = (query: any) => {
            if (isAdministrator || this.user.role === 'organization') return query;
            if (!hasPermission('view_own_strong_held_units')) return query;
            const orFilters: string[] = [];
            scopeUserIds.forEach(id => orFilters.push(`hold_by.ilike.%${id}%`));
            scopeNames.forEach(name => orFilters.push(`hold_by.ilike.%${name}%`));
            scopeFullNames.forEach(fn => orFilters.push(`hold_by.ilike.%${fn}%`));
            if (orFilters.length === 0) return query.eq('id', 'no-match-fallback-scope');
            return query.or(orFilters.join(','));
        };

        const buildSoldQueryScopeFilter = (query: any) => {
            if (isAdministrator || this.user.role === 'organization') return query;
            if (!hasPermission('view_own_booked_units')) return query;
            const orFilters: string[] = [];
            scopeUserIds.forEach(id => orFilters.push(`sold_by.ilike.%${id}%`));
            scopeNames.forEach(name => orFilters.push(`sold_by.ilike.%${name}%`));
            scopeFullNames.forEach(fn => orFilters.push(`sold_by.ilike.%${fn}%`));
            if (orFilters.length === 0) return query.eq('id', 'no-match-fallback-scope');
            return query.or(orFilters.join(','));
        };

        // Fetch counts individually based on permissions and scope
        let availableCount = 0;
        let holdCount = 0;
        let strongHoldCount = 0;
        let soldCount = 0;
        let registryCount = 0;

        if (hasPermission('view_tooltip_available') || hasPermission('edit_unit_available') || hasPermission('edit_timeline_available')) {
            const { count, error } = await basePlotRangeQuery().eq('status', 'available');
            if (error) console.error('Error fetching available units:', error);
            availableCount = count || 0;
        }

        if (hasPermission('view_tooltip_hold') || hasPermission('edit_unit_hold') || hasPermission('edit_timeline_hold')) {
            let q = basePlotRangeQuery().eq('status', 'hold');
            q = buildHoldQueryScopeFilter(q);
            const { count, error } = await q;
            if (error) console.error('Error fetching hold units:', error);
            holdCount = count || 0;
        }

        if (hasPermission('view_tooltip_strong_hold') || hasPermission('edit_unit_strong_hold') || hasPermission('edit_timeline_strong_hold')) {
            let q = basePlotRangeQuery().eq('status', 'strong_hold');
            q = buildStrongHoldQueryScopeFilter(q);
            const { count, error } = await q;
            if (error) console.error('Error fetching strong hold units:', error);
            strongHoldCount = count || 0;
        }

        if (hasPermission('view_tooltip_sold') || hasPermission('edit_unit_sold') || hasPermission('edit_timeline_sold')) {
            let q = basePlotRangeQuery().eq('status', 'sold');
            q = buildSoldQueryScopeFilter(q);
            const { count, error } = await q;
            if (error) console.error('Error fetching sold units:', error);
            soldCount = count || 0;
        }

        if (hasPermission('view_tooltip_registry') || hasPermission('edit_unit_registry') || hasPermission('edit_timeline_registry')) {
            const { count, error } = await basePlotRangeQuery().eq('status', 'registry');
            if (error) console.error('Error fetching registry units:', error);
            registryCount = count || 0;
        }

        const statusCounts = {
            available: availableCount,
            hold: holdCount,
            strong_hold: strongHoldCount,
            sold: soldCount,
            registry: registryCount
        }

        // Period counts (Calculated from timeline events because plots.updated_at is unreliable)
        const periodCounts = {
            available: 0,
            hold: 0,
            strong_hold: 0,
            sold: 0,
            registry: 0
        }

        // Fetch events if not already done (we need them for periodCounts now)
        let eventsQuery = supabase
            .from('unit_timeline_events')
            .select('*, plot:plots!inner(id, project_id, status, hold_by, sold_by)')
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
                let isAllowed = false;
                const plot = event.plot;
                
                if (transitionedStatus === 'available') {
                    isAllowed = hasPermission('view_tooltip_available') || hasPermission('edit_unit_available') || hasPermission('edit_timeline_available');
                } else if (transitionedStatus === 'hold') {
                    if (hasPermission('view_tooltip_hold') || hasPermission('edit_unit_hold') || hasPermission('edit_timeline_hold')) {
                        isAllowed = true;
                        if (hasPermission('view_own_held_units')) {
                            isAllowed = checkHoldOwned(plot);
                        }
                    }
                } else if (transitionedStatus === 'strong_hold') {
                    if (hasPermission('view_tooltip_strong_hold') || hasPermission('edit_unit_strong_hold') || hasPermission('edit_timeline_strong_hold')) {
                        isAllowed = true;
                        if (hasPermission('view_own_strong_held_units')) {
                            isAllowed = checkHoldOwned(plot);
                        }
                    }
                } else if (transitionedStatus === 'sold') {
                    if (hasPermission('view_tooltip_sold') || hasPermission('edit_unit_sold') || hasPermission('edit_timeline_sold')) {
                        isAllowed = true;
                        if (hasPermission('view_own_booked_units')) {
                            isAllowed = checkSoldOwned(plot);
                        }
                    }
                } else if (transitionedStatus === 'registry') {
                    isAllowed = hasPermission('view_tooltip_registry') || hasPermission('edit_unit_registry') || hasPermission('edit_timeline_registry');
                }
                
                if (isAllowed) {
                    periodCounts[transitionedStatus] = (periodCounts[transitionedStatus] || 0) + 1
                }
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

        ; (events || []).forEach((event: any) => {
            const dateStr = this.getDateKeyInInventoryTimezone(parseISO(event.event_date))
            const dayData = trendsMap.get(dateStr)
            if (dayData) {
                const transitionedStatus = this.getStatusTransitionFromEvent(event)
                if (transitionedStatus) {
                    let isAllowed = false;
                    const plot = event.plot;
                    
                    if (transitionedStatus === 'sold') {
                        if (hasPermission('view_tooltip_sold') || hasPermission('edit_unit_sold') || hasPermission('edit_timeline_sold')) {
                            isAllowed = true;
                            if (hasPermission('view_own_booked_units')) {
                                isAllowed = checkSoldOwned(plot);
                            }
                        }
                    } else if (transitionedStatus === 'hold') {
                        if (hasPermission('view_tooltip_hold') || hasPermission('edit_unit_hold') || hasPermission('edit_timeline_hold')) {
                            isAllowed = true;
                            if (hasPermission('view_own_held_units')) {
                                isAllowed = checkHoldOwned(plot);
                            }
                        }
                    } else if (transitionedStatus === 'strong_hold') {
                        if (hasPermission('view_tooltip_strong_hold') || hasPermission('edit_unit_strong_hold') || hasPermission('edit_timeline_strong_hold')) {
                            isAllowed = true;
                            if (hasPermission('view_own_strong_held_units')) {
                                isAllowed = checkHoldOwned(plot);
                            }
                        }
                    } else if (transitionedStatus === 'registry') {
                        isAllowed = hasPermission('view_tooltip_registry') || hasPermission('edit_unit_registry') || hasPermission('edit_timeline_registry');
                    } else if (transitionedStatus === 'available') {
                        isAllowed = hasPermission('view_tooltip_available') || hasPermission('edit_unit_available') || hasPermission('edit_timeline_available');
                    }
                    
                    if (isAllowed) {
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
                }
            }
        })

        const actionTrends = Array.from(trendsMap.values()).reverse()

        // 4. Status Distribution for Pie Chart
        const statusDistribution = [
            { name: 'Available', value: statusCounts['available'] || 0, color: '#10b981' },
            { name: 'Hold', value: statusCounts['hold'] || 0, color: '#f59e0b' },
            { name: 'Strong Hold', value: statusCounts['strong_hold'] || 0, color: '#a855f7' },
            { name: 'Booked', value: statusCounts['sold'] || 0, color: '#3b82f6' },
            { name: 'Registered', value: statusCounts['registry'] || 0, color: '#ef4444' }
        ]

        // 5. Calculate Metrics

        // Recent actions - fetch 100 rows to ensure we get enough after in-memory filtering
        let recentQuery = supabase
            .from('unit_timeline_events')
            .select('*, creator:users!unit_timeline_events_created_by_fkey(name), plot:plots!inner(project_id, status, hold_by, sold_by)')
            .order('event_date', { ascending: false })
            .limit(100)

        if (!isAdministrator) {
            recentQuery = recentQuery.eq('organization_id', organization_id)
        }

        if (projectId) {
            recentQuery = recentQuery.eq('plots.project_id', projectId)
        }

        const { data: recentActions, error: recentError } = await recentQuery

        if (recentError) throw recentError

        const filteredRecentActions: any[] = []
        for (const action of (recentActions || [])) {
            const plot = action.plot
            if (!plot) continue
            
            const status = plot.status
            let isAllowed = false
            
            if (status === 'available') {
                isAllowed = hasPermission('view_tooltip_available') || hasPermission('edit_unit_available') || hasPermission('edit_timeline_available')
            } else if (status === 'hold') {
                if (hasPermission('view_tooltip_hold') || hasPermission('edit_unit_hold') || hasPermission('edit_timeline_hold')) {
                    isAllowed = true
                    if (hasPermission('view_own_held_units')) {
                        isAllowed = checkHoldOwned(plot)
                    }
                }
            } else if (status === 'strong_hold') {
                if (hasPermission('view_tooltip_strong_hold') || hasPermission('edit_unit_strong_hold') || hasPermission('edit_timeline_strong_hold')) {
                    isAllowed = true
                    if (hasPermission('view_own_strong_held_units')) {
                        isAllowed = checkHoldOwned(plot)
                    }
                }
            } else if (status === 'sold') {
                if (hasPermission('view_tooltip_sold') || hasPermission('edit_unit_sold') || hasPermission('edit_timeline_sold')) {
                    isAllowed = true
                    if (hasPermission('view_own_booked_units')) {
                        isAllowed = checkSoldOwned(plot)
                    }
                }
            } else if (status === 'registry') {
                isAllowed = hasPermission('view_tooltip_registry') || hasPermission('edit_unit_registry') || hasPermission('edit_timeline_registry')
            }
            
            if (isAllowed) {
                filteredRecentActions.push({
                    id: action.id,
                    title: action.title,
                    description: action.description,
                    event_type: action.event_type,
                    event_date: action.event_date,
                    creator: action.creator
                })
                if (filteredRecentActions.length >= 10) {
                    break
                }
            }
        }

        return {
            metrics: {
                totalUnits: {
                    label: 'Total Unit',
                    value: (statusCounts.available + statusCounts.hold + statusCounts.strong_hold + statusCounts.sold + statusCounts.registry),
                    periodValue: (periodCounts.available + periodCounts.hold + periodCounts.strong_hold + periodCounts.sold + periodCounts.registry),
                    trend: 0,
                    trendDirection: 'neutral'
                },
                availableUnits: {
                    label: 'Total Available Unit',
                    value: statusCounts.available,
                    periodValue: periodCounts.available,
                    trend: 0,
                    trendDirection: 'neutral'
                },
                bookedUnits: {
                    label: 'Total Booked Unit',
                    value: statusCounts.sold,
                    periodValue: periodCounts.sold,
                    trend: 0,
                    trendDirection: 'neutral'
                },
                holdUnits: {
                    label: 'Total On Hold Unit',
                    value: statusCounts.hold,
                    periodValue: periodCounts.hold,
                    trend: 0,
                    trendDirection: 'neutral'
                },
                strongHoldUnits: {
                    label: 'Total Strong Hold Unit',
                    value: statusCounts.strong_hold,
                    periodValue: periodCounts.strong_hold,
                    trend: 0,
                    trendDirection: 'neutral'
                },
                soldUnits: {
                    label: 'Total Registered Unit',
                    value: statusCounts.registry,
                    periodValue: periodCounts.registry,
                    trend: 0,
                    trendDirection: 'neutral'
                }
            },
            actionTrends,
            statusDistribution,
            recentActions: filteredRecentActions
        }
    }

    async getStatusUnits(statusLabel: string, days?: number, projectId?: string): Promise<UnitDetail[]> {
        if (!this.user) throw new Error('User not authenticated')

        const isAdministrator = this.user.role === 'administrator'
        const organization_id = this.getOrganizationId()

        // Fetch user and team details for scope checks
        let descendants: string[] = [];
        if (!isAdministrator && this.user.role !== 'organization') {
            if (organization_id) {
                descendants = await HierarchyService.getDescendantUserIds(organization_id, this.user.id);
            } else {
                const { data: legacyDescendants } = await supabase
                    .from('users')
                    .select('id')
                    .eq('parent_id', this.user.id);
                descendants = (legacyDescendants || []).map((u) => u.id);
            }
        }
        
        const allUserIds = [this.user.id, ...descendants];
        
        const { data: userProfiles } = await supabase
            .from('users')
            .select('id, name, full_name, permissions')
            .in('id', allUserIds);

        const requestingUserProfile = userProfiles?.find(u => u.id === this.user.id);
        const userPermissions = requestingUserProfile?.permissions || [];
        
        const scopeUserIds = (userProfiles || []).map(u => u.id);
        const scopeNames = (userProfiles || []).map(u => (u.name || '').trim().toLowerCase()).filter(Boolean);
        const scopeFullNames = (userProfiles || []).map(u => (u.full_name || '').trim().toLowerCase()).filter(Boolean);

        const hasPermission = (permission: string): boolean => {
            if (isAdministrator || this.user.role === 'organization') {
                return true;
            }
            return userPermissions.includes(permission);
        };

        const checkHoldOwned = (plot: any): boolean => {
            if (isAdministrator || this.user.role === 'organization') return true;
            if (!plot) return false;
            const holdBy = plot.hold_by;
            if (!holdBy) return false;

            if (typeof holdBy === 'string' && scopeUserIds.includes(holdBy)) {
                return true;
            }

            if (Array.isArray(holdBy)) {
                return holdBy.some(h => {
                    const val = String(h).trim().toLowerCase();
                    return scopeUserIds.includes(val) || scopeNames.includes(val) || scopeFullNames.includes(val);
                });
            }

            if (typeof holdBy === 'string' && holdBy.trim().startsWith('[')) {
                try {
                    const parsed = JSON.parse(holdBy);
                    if (Array.isArray(parsed)) {
                        return parsed.some(h => {
                            const name = typeof h === 'string' ? h : (typeof h === 'object' && h !== null && 'name' in h ? String((h as any).name ?? '') : '');
                            const val = name.trim().toLowerCase();
                            const creatorId = typeof h === 'object' && h !== null && 'created_by' in h ? String((h as any).created_by ?? '') : '';
                            return scopeUserIds.includes(creatorId) || scopeUserIds.includes(val) || scopeNames.includes(val) || scopeFullNames.includes(val);
                        });
                    }
                } catch {
                    // Fall back
                }
            }

            const val = String(holdBy).trim().toLowerCase();
            return scopeUserIds.includes(val) || scopeNames.includes(val) || scopeFullNames.includes(val);
        };

        const checkSoldOwned = (plot: any): boolean => {
            if (isAdministrator || this.user.role === 'organization') return true;
            if (!plot) return false;
            const soldBy = typeof plot.sold_by === 'string' ? plot.sold_by.trim().toLowerCase() : '';
            return scopeUserIds.includes(soldBy) || scopeNames.includes(soldBy) || scopeFullNames.includes(soldBy);
        };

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
                .select('plot_id, event_date, event_type, metadata, plots!inner(project_id, status, hold_by, sold_by)')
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
                    let isAllowed = true;
                    const plot = t.plots || (t as any).plot;
                    if (transitionedStatus === 'hold' && hasPermission('view_own_held_units')) {
                        isAllowed = checkHoldOwned(plot);
                    } else if (transitionedStatus === 'strong_hold' && hasPermission('view_own_strong_held_units')) {
                        isAllowed = checkHoldOwned(plot);
                    } else if (transitionedStatus === 'sold' && hasPermission('view_own_booked_units')) {
                        isAllowed = checkSoldOwned(plot);
                    }

                    if (isAllowed) {
                        if (!plotIdToDate.has(t.plot_id) || new Date(t.event_date) > new Date(plotIdToDate.get(t.plot_id)!)) {
                            plotIdToDate.set(t.plot_id, t.event_date)
                        }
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
            hold_by: string | null
            sold_by: string | null
            projects: { id: string; name: string; organization_id: string } | { id: string; name: string; organization_id: string }[]
            blocks: { name: string } | { name: string }[] | null
        }

        // Filters for database query level scope check
        const buildHoldQueryScopeFilter = (query: any) => {
            if (!hasPermission('view_own_held_units')) return query;
            const orFilters: string[] = [];
            scopeUserIds.forEach(id => orFilters.push(`hold_by.ilike.%${id}%`));
            scopeNames.forEach(name => orFilters.push(`hold_by.ilike.%${name}%`));
            scopeFullNames.forEach(fn => orFilters.push(`hold_by.ilike.%${fn}%`));
            if (orFilters.length === 0) return query.eq('id', 'no-match-fallback-scope');
            return query.or(orFilters.join(','));
        };

        const buildStrongHoldQueryScopeFilter = (query: any) => {
            if (!hasPermission('view_own_strong_held_units')) return query;
            const orFilters: string[] = [];
            scopeUserIds.forEach(id => orFilters.push(`hold_by.ilike.%${id}%`));
            scopeNames.forEach(name => orFilters.push(`hold_by.ilike.%${name}%`));
            scopeFullNames.forEach(fn => orFilters.push(`hold_by.ilike.%${fn}%`));
            if (orFilters.length === 0) return query.eq('id', 'no-match-fallback-scope');
            return query.or(orFilters.join(','));
        };

        const buildSoldQueryScopeFilter = (query: any) => {
            if (!hasPermission('view_own_booked_units')) return query;
            const orFilters: string[] = [];
            scopeUserIds.forEach(id => orFilters.push(`sold_by.ilike.%${id}%`));
            scopeNames.forEach(name => orFilters.push(`sold_by.ilike.%${name}%`));
            scopeFullNames.forEach(fn => orFilters.push(`sold_by.ilike.%${fn}%`));
            if (orFilters.length === 0) return query.eq('id', 'no-match-fallback-scope');
            return query.or(orFilters.join(','));
        };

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
                    hold_by,
                    sold_by,
                    projects!inner (id, name, organization_id),
                    blocks (name)
                `)
                .range(from, from + step - 1)

            if (targetStatus && days === undefined) {
                query = query.eq('status', targetStatus)
            }

            if (targetStatus === 'hold') {
                query = buildHoldQueryScopeFilter(query)
            } else if (targetStatus === 'strong_hold') {
                query = buildStrongHoldQueryScopeFilter(query)
            } else if (targetStatus === 'sold') {
                query = buildSoldQueryScopeFilter(query)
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
