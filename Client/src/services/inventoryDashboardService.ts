import type { CrmUserProfile } from '../types/user'

const API_BASE_URL = import.meta.env.VITE_API_URL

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

const BASE_URL = `${API_BASE_URL}/api/crm/inventory`

type ApiSuccess<T> = { success: true; data: T }
type ApiFail = { success: false; error?: string }
type ApiResponse<T> = ApiSuccess<T> | ApiFail

function buildHeaders(): HeadersInit {
  const headers: HeadersInit = { 'Content-Type': 'application/json' }
  const savedSession = localStorage.getItem('user_session')
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string }
      headers['X-User-Id'] = parsed.user_id ?? ''
      headers['X-User-Role'] = parsed.role ?? ''
    } catch {
      headers['X-User-Id'] = ''
      headers['X-User-Role'] = ''
    }
  } else {
    headers['X-User-Id'] = ''
    headers['X-User-Role'] = ''
  }
  return headers
}

async function parseJson<T>(response: Response): Promise<T> {
  let body: ApiResponse<T> | null = null
  try {
    body = (await response.json()) as ApiResponse<T>
  } catch {
    throw new Error('Invalid response from server')
  }
  if (!response.ok || !body || !('success' in body) || !body.success) {
    const msg = body && 'error' in body ? body.error : response.statusText
    throw new Error(msg || 'Request failed')
  }
  return (body as ApiSuccess<T>).data
}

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

export const inventoryDashboardService = (user: CrmUserProfile | null) =>
  new InventoryDashboardService(user)
