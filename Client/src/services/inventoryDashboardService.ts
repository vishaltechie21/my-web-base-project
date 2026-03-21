import type { CrmUserProfile } from '../types/user'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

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

    private getHeaders(): Record<string, string> {
        if (!this.user) return { 'Content-Type': 'application/json' }
        const organizationId = this.getOrganizationId() || ''
        return {
            'x-user-id': this.user.id,
            'x-user-role': this.user.role,
            'x-organization-id': organizationId,
            'Content-Type': 'application/json'
        }
    }

    async getProjects(): Promise<{ id: string, name: string }[]> {
        if (!this.user) throw new Error('User not authenticated')

        const response = await fetch(`${API_BASE_URL}/api/projects`, {
            headers: this.getHeaders()
        })

        if (!response.ok) {
            throw new Error('Failed to fetch projects')
        }

        return await response.json()
    }

    async getInventoryDashboardData(days: number = 30, projectId?: string): Promise<InventoryDashboardData> {
        if (!this.user) throw new Error('User not authenticated')

        const url = new URL(`${API_BASE_URL}/api/projects/inventory-dashboard`)
        url.searchParams.append('days', days.toString())
        if (projectId) url.searchParams.append('projectId', projectId)

        const response = await fetch(url.toString(), {
            headers: this.getHeaders()
        })

        if (!response.ok) {
            throw new Error('Failed to fetch inventory dashboard data')
        }

        return await response.json()
    }

    async getStatusUnits(statusLabel: string, days?: number, projectId?: string): Promise<UnitDetail[]> {
        if (!this.user) throw new Error('User not authenticated')
        
        const url = new URL(`${API_BASE_URL}/api/projects/status-units`)
        url.searchParams.append('statusLabel', statusLabel)
        if (days !== undefined) url.searchParams.append('days', days.toString())
        if (projectId) url.searchParams.append('projectId', projectId)

        const response = await fetch(url.toString(), {
            headers: this.getHeaders()
        })

        if (!response.ok) {
            throw new Error('Failed to fetch status units')
        }

        return await response.json()
    }

    getEmptyDashboardData(): InventoryDashboardData {
        return {
            metrics: {
                totalUnits: { label: 'Total Units', value: 0, trend: 0, trendDirection: 'neutral' },
                availableUnits: { label: 'Available', value: 0, trend: 0, trendDirection: 'neutral' },
                bookedUnits: { label: 'Booked', value: 0, trend: 0, trendDirection: 'neutral' },
                holdUnits: { label: 'Hold', value: 0, trend: 0, trendDirection: 'neutral' },
                strongHoldUnits: { label: 'Strong Hold', value: 0, trend: 0, trendDirection: 'neutral' },
                soldUnits: { label: 'Sold', value: 0, trend: 0, trendDirection: 'neutral' }
            },
            actionTrends: [],
            statusDistribution: [],
            recentActions: []
        }
    }
}

export const inventoryDashboardService = (user: CrmUserProfile | null) => new InventoryDashboardService(user)
