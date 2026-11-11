import type { CrmUserProfile } from '@shared/types/user'
import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

export interface InventoryMetric {
  label: string
  value: number
  periodValue?: number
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
  assignedProjectCount?: number
}

export interface UnitDetail {
  id: string
  plot_number: string
  status: string
  project_id: string
  project_name: string
  block_name: string | null
  sold_date?: string | null
  registry_date?: string | null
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

let cachedProjects: { data: { id: string, name: string }[]; timestamp: number } | null = null;
let inFlightProjectsPromise: Promise<{ id: string, name: string }[]> | null = null;
const PROJECTS_TTL_MS = 60000;

/**
 * Inventory dashboard — all DB access via backend API.
 */
class InventoryDashboardService {
  private user: CrmUserProfile | null

  constructor(user: CrmUserProfile | null) {
    this.user = user
  }

  private ensureUser(): CrmUserProfile {
    if (!this.user) throw new Error('User not authenticated')
    return this.user
  }

  private getHeaders(): Record<string, string> {
    const authHeaders = getAuthHeaders()
    if (!this.user) return authHeaders

    const organizationId = this.user.organization_id || ''
    return {
      ...authHeaders,
      'X-User-Id': this.user.id,
      'X-User-Role': this.user.role,
      'X-Organization-Id': organizationId
    }
  }

  async getProjects(): Promise<{ id: string, name: string }[]> {
    if (!this.user) throw new Error('User not authenticated')

    if (cachedProjects && Date.now() - cachedProjects.timestamp < PROJECTS_TTL_MS) {
      return cachedProjects.data;
    }

    if (inFlightProjectsPromise) {
      return inFlightProjectsPromise;
    }

    inFlightProjectsPromise = (async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/projects`, {
          headers: this.getHeaders()
        })

        if (!response.ok) {
          throw new Error('Failed to fetch projects')
        }

        const data = await response.json()
        cachedProjects = { data: data || [], timestamp: Date.now() }
        return data || []
      } finally {
        inFlightProjectsPromise = null
      }
    })();

    return inFlightProjectsPromise;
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
        soldUnits: { label: 'Registry', value: 0, trend: 0, trendDirection: 'neutral' }
      },
      actionTrends: [],
      statusDistribution: [],
      recentActions: []
    }
  }
}

export const inventoryDashboardService = (user: CrmUserProfile | null) =>
  new InventoryDashboardService(user)
