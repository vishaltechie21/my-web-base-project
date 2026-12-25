import { mapToCrmUserProfile, type CrmUserProfile } from '@shared/types/user'
import { normalizeRole } from '@shared/types/user'
import type { Database } from '@shared/types/db'
import { API_BASE_URL, getAuthHeaders, readStoredSessionRaw } from '@core/http/api'

type LeadRow = Database['public']['Tables']['leads']['Row']
type UserRow = Database['public']['Tables']['users']['Row']


export interface DashboardMetrics {
  leads: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  deals: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  organizations?: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  revenue: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  activities: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
  projects?: {
    total: number
    trend: number
    trendDirection: 'up' | 'down' | 'neutral'
  }
}

export interface PipelineStage {
  stage: string
  count: number
  percentage: number
  color: string
}

export interface DashboardTask {
  id: string
  title: string
  priority: 'Normal' | 'High' | 'Urgent'
  dueDate: string | null
  assignedTo: string | null
  status: 'pending' | 'in_progress' | 'completed'
  leadId?: string
}

export interface SystemAnalyticsData {
  month: string
  organizations: number
  managers: number
  agents: number
  leads: number
}

export interface SystemActivity {
  id: string
  message: string
  timestamp: string
  icon: string
  color: string
}

export interface LeadActivity {
  id: string
  leadName: string
  company: string | null
  status: string
  timestamp: string
  description: string
}

export interface PipelineAnalyticsData {
  month: string
  managers?: number
  agents?: number
  totalLeads?: number
  notContacted?: number
  attemptedToContact?: number
  contacted?: number
  qualified?: number
  unqualified?: number
  junkLead?: number
  lostLead?: number
}

export interface DashboardData {
  metrics: DashboardMetrics
  pipelineStages: PipelineStage[]
  recentTasks: DashboardTask[]
  recentLeads: LeadRow[]
  teamMembers?: CrmUserProfile[]
  systemAnalytics?: SystemAnalyticsData[]
  systemActivity?: SystemActivity[]
  leadActivities?: LeadActivity[]
  pipelineAnalytics?: PipelineAnalyticsData[]
}

/** Performance block returned for manager dashboard cards (from backend). */
export interface ManagerDashboardTeamMemberApi {
  id: string
  name: string
  email: string
  role: string
  status: string
  performance?: {
    totalLeads: number
    convertedLeads: number
    conversionRate: string
  }
}

export interface CrmDashboardApiPayload extends DashboardData {
  managerTeamMembers?: ManagerDashboardTeamMemberApi[]
  managerAgentCount?: number
  agentLeadCounts?: {
    nonContacted: number
    contacted: number
  }
}

type ApiSuccess<T> = { success: true; data: T }
type ApiFail = { success: false; error?: string }
type ApiResponse<T> = ApiSuccess<T> | ApiFail

const BASE_URL = `${API_BASE_URL}/api/crm/dashboard`

function buildCrmDashboardHeaders(): HeadersInit {
  const authHeaders = getAuthHeaders();
  const savedSession = readStoredSessionRaw();
  
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string };
      // Keep legacy headers for backward compatibility if backend still needs them, 
      // but the Authorization header from getAuthHeaders() is now primary.
      return {
        ...authHeaders,
        'X-User-Id': parsed.user_id ?? '',
        'X-User-Role': parsed.role ?? ''
      };
    } catch {
      return authHeaders;
    }
  }
  return authHeaders;
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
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

function stripSupplements(payload: CrmDashboardApiPayload): DashboardData {
  const {
    managerTeamMembers: _m,
    managerAgentCount: _a,
    agentLeadCounts: _c,
    ...core
  } = payload
  return core
}

/**
 * CRM dashboard — all aggregation runs on the backend; frontend only calls APIs.
 */
export class DashboardService {
  private user: CrmUserProfile | null

  constructor(user: CrmUserProfile | null) {
    this.user = user
  }

  async getDashboardData(): Promise<DashboardData> {
    if (!this.user) {
      throw new Error('User not authenticated')
    }
    const response = await fetch(`${BASE_URL}/`, {
      method: 'GET',
      headers: buildCrmDashboardHeaders(),
    })
    const data = await parseJsonResponse<CrmDashboardApiPayload>(response)
    
    // Normalize team members in the payload
    if (data.teamMembers) {
      data.teamMembers = (data.teamMembers as unknown as UserRow[]).map(m => mapToCrmUserProfile(m)).filter((u): u is CrmUserProfile => u !== null)
    }
    
    return stripSupplements(data)
  }

  /** Full payload including manager team / agent counts (used by hooks). */
  async getCrmDashboardFull(): Promise<CrmDashboardApiPayload> {
    if (!this.user) {
      throw new Error('User not authenticated')
    }
    const response = await fetch(`${BASE_URL}/`, {
      method: 'GET',
      headers: buildCrmDashboardHeaders(),
    })
    const data = await parseJsonResponse<CrmDashboardApiPayload>(response)
    
    // Normalize team members in the payload
    if (data.teamMembers) {
      data.teamMembers = (data.teamMembers as unknown as UserRow[]).map(m => mapToCrmUserProfile(m)).filter((u): u is CrmUserProfile => u !== null)
    }
    
    if (data.managerTeamMembers) {
      data.managerTeamMembers = data.managerTeamMembers.map(m => ({
        ...m,
        role: normalizeRole(m.role)
      }))
    }
    
    return data
  }

  async getSystemAnalyticsWithDateRange(
    startYear?: number,
    startMonth?: number,
    endYear?: number,
    endMonth?: number
  ): Promise<SystemAnalyticsData[] | undefined> {
    if (!this.user) {
      throw new Error('User not authenticated')
    }
    const params = new URLSearchParams()
    if (startYear !== undefined) params.set('startYear', String(startYear))
    if (startMonth !== undefined) params.set('startMonth', String(startMonth))
    if (endYear !== undefined) params.set('endYear', String(endYear))
    if (endMonth !== undefined) params.set('endMonth', String(endMonth))
    const q = params.toString()
    const response = await fetch(`${BASE_URL}/analytics/system${q ? `?${q}` : ''}`, {
      method: 'GET',
      headers: buildCrmDashboardHeaders(),
    })
    const raw = await parseJsonResponse<SystemAnalyticsData[] | null>(response)
    return raw ?? undefined
  }

  async getPipelineAnalyticsWithDateRange(
    startYear?: number,
    startMonth?: number,
    endYear?: number,
    endMonth?: number
  ): Promise<PipelineAnalyticsData[] | undefined> {
    if (!this.user) {
      throw new Error('User not authenticated')
    }
    const params = new URLSearchParams()
    if (startYear !== undefined) params.set('startYear', String(startYear))
    if (startMonth !== undefined) params.set('startMonth', String(startMonth))
    if (endYear !== undefined) params.set('endYear', String(endYear))
    if (endMonth !== undefined) params.set('endMonth', String(endMonth))
    const q = params.toString()
    const response = await fetch(`${BASE_URL}/analytics/pipeline${q ? `?${q}` : ''}`, {
      method: 'GET',
      headers: buildCrmDashboardHeaders(),
    })
    const raw = await parseJsonResponse<PipelineAnalyticsData[] | null>(response)
    return raw ?? undefined
  }
}

export function useDashboardService(user: CrmUserProfile | null) {
  return new DashboardService(user)
}
