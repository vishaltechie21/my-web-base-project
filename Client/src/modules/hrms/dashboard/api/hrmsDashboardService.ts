import { API_BASE_URL, getAuthHeaders, readStoredSessionRaw } from '@core/http/api'
import type {
  AttendanceRecord,
  AttendanceSummary,
  LeaveRequest,
  LeaveBalance,
  Appraisal,
  HrmsTask,
  HRMSDocument
} from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { normalizeRole } from '@shared/types/user'

export interface UpcomingBirthday {
  id: string
  name: string
  email: string | null
  department: string | null
  designation: string | null
  date_of_birth: string
  days_until: number
  birthday_date: string
}

export interface EmployeePerformanceSummary {
  topPerformers: Array<{
    id: string
    name: string
    email: string | null
    department: string | null
    performance_rating: number
    kpi_score: number | null
    task_completion_rate: number | null
  }>
  ratingDistribution: {
    excellent: number
    good: number
    average: number
    needsImprovement: number
  }
  recentAppraisals: Array<{
    id: string
    user_id: string
    user_name: string
    appraisal_period: string
    overall_rating: number | null
    status: string
    end_date: string
  }>
  totalEmployees: number
}

export interface AttendanceSummaryData {
  presentToday: number
  absentToday: number
  onLeaveToday: number
  lateArrivals: number
  totalEmployees: number
  attendancePercentage: number
  last7DaysTrend: Array<{
    date: string
    present: number
    absent: number
    onLeave: number
  }>
}

type DashboardSuccessResponse<T> = {
  success: true
  data: T
}

type DashboardErrorResponse = {
  success: false
  error: string
}

type ApiResponse<T> = DashboardSuccessResponse<T> | DashboardErrorResponse

export interface OrganizationDashboardStats {
  totalEmployees: number
  presentToday: number
  onLeave: number
  pendingLeaveRequests: number
  upcomingAppraisals: number
  activeOnboardings: number
  activeOffboardings: number
  birthdaysThisMonth: number
  contractsExpiring: number
}

export interface HrDashboardStats {
  totalAssignedEmployees: number
  presentToday: number
  onLeave: number
  pendingLeaveRequests: number
  upcomingAppraisals: number
  activeOnboarding: number
  activeOffboarding: number
  birthdaysThisMonth: number
}

export interface ManagerDashboardStats {
  totalTeamMembers: number
  presentToday: number
  onLeave: number
  pendingTeamLeaveRequests: number
  upcomingAppraisals: number
  totalTasks: number
  birthdaysThisMonth: number
}

export interface AgentDocumentSummary {
  id: string
  title: string
  document_type: string
  expiry_date: string | null
  created_at: string
}

export interface AgentTaskSummary {
  id: string
  title: string
  status: HrmsTask['status']
  due_date: string
  priority: HrmsTask['priority']
}

export interface AgentDashboardData {
  attendanceToday: AttendanceRecord | null
  leaveBalances: LeaveBalance[]
  pendingLeaveRequests: LeaveRequest[]
  upcomingAppraisal: Appraisal | null
  documents: AgentDocumentSummary[]
  tasks: AgentTaskSummary[]
}

const BASE_URL = `${API_BASE_URL}/api/hrms/dashboard`

const hrmsOrgCache: Record<string, { data: OrganizationDashboardStats; timestamp: number } | undefined> = {}
let hrmsManagerCache: { data: ManagerDashboardStats; timestamp: number } | null = null
let hrmsHrCache: { data: HrDashboardStats; timestamp: number } | null = null
const inFlightHrmsPromises: Record<string, Promise<unknown> | undefined> = {}
const HRMS_CACHE_TTL_MS = 60000

export class HrmsDashboardService {
  static getCachedOrganizationDashboard(organizationId?: string | null): OrganizationDashboardStats | null {
    const key = organizationId || 'default'
    const cached = hrmsOrgCache[key]
    if (cached && Date.now() - cached.timestamp < HRMS_CACHE_TTL_MS) {
      return cached.data
    }
    return null
  }

  static getCachedManagerDashboard(): ManagerDashboardStats | null {
    if (hrmsManagerCache && Date.now() - hrmsManagerCache.timestamp < HRMS_CACHE_TTL_MS) {
      return hrmsManagerCache.data
    }
    return null
  }

  static getCachedHrDashboard(): HrDashboardStats | null {
    if (hrmsHrCache && Date.now() - hrmsHrCache.timestamp < HRMS_CACHE_TTL_MS) {
      return hrmsHrCache.data
    }
    return null
  }
  private static buildHeaders(organizationId?: string | null): HeadersInit {
    const authHeaders = getAuthHeaders();
    const savedSession = readStoredSessionRaw()
    const headers: HeadersInit = {
      ...authHeaders
    }

    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string }
        headers['X-User-Id'] = parsed.user_id ?? ''
        headers['X-User-Role'] = parsed.role ?? ''
      } catch (error) {
        console.error('Failed to parse user session', error)
      }
    }

    // Add organization ID header if provided (for administrators viewing specific organization)
    if (organizationId) {
      headers['X-Organization-Id'] = organizationId
    }

    return headers
  }

  private static async request<T>(path: string, organizationId?: string | null): Promise<T> {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'GET',
      headers: this.buildHeaders(organizationId)
    })

    const body = (await response.json()) as ApiResponse<T>

    if (!response.ok || !body.success) {
      const message = 'error' in body ? body.error : response.statusText
      throw new Error(message || 'Failed to load dashboard data')
    }

    return body.data
  }

  private static async requestQuery<T>(
    path: string,
    searchParams: Record<string, string | undefined>,
    organizationHeader?: string | null
  ): Promise<T> {
    const qs = new URLSearchParams()
    for (const [key, value] of Object.entries(searchParams)) {
      if (value !== undefined && value !== '') {
        qs.set(key, value)
      }
    }
    const query = qs.toString()
    const url = query ? `${BASE_URL}${path}?${query}` : `${BASE_URL}${path}`
    const response = await fetch(url, {
      method: 'GET',
      headers: this.buildHeaders(organizationHeader ?? undefined)
    })

    const body = (await response.json()) as ApiResponse<T>

    if (!response.ok || !body.success) {
      const message = 'error' in body ? body.error : response.statusText
      throw new Error(message || 'Failed to load dashboard data')
    }

    return body.data
  }

  static async getOrganizationDashboard(organizationId?: string | null): Promise<OrganizationDashboardStats> {
    const key = organizationId || 'default'
    const cached = this.getCachedOrganizationDashboard(organizationId)
    if (cached) return cached

    if (!inFlightHrmsPromises[`org_${key}`]) {
      inFlightHrmsPromises[`org_${key}`] = (async () => {
        try {
          const data = await this.request<{ stats: OrganizationDashboardStats }>('/org', organizationId)
          hrmsOrgCache[key] = { data: data.stats, timestamp: Date.now() }
          return data.stats
        } finally {
          delete inFlightHrmsPromises[`org_${key}`]
        }
      })()
    }

    return inFlightHrmsPromises[`org_${key}`] as Promise<OrganizationDashboardStats>
  }

  static async getHrDashboard(): Promise<HrDashboardStats> {
    const cached = this.getCachedHrDashboard()
    if (cached) return cached

    if (!inFlightHrmsPromises['hr']) {
      inFlightHrmsPromises['hr'] = (async () => {
        try {
          const data = await this.request<{ stats: HrDashboardStats }>('/hr')
          hrmsHrCache = { data: data.stats, timestamp: Date.now() }
          return data.stats
        } finally {
          delete inFlightHrmsPromises['hr']
        }
      })()
    }

    return inFlightHrmsPromises['hr'] as Promise<HrDashboardStats>
  }

  static async getManagerDashboard(): Promise<ManagerDashboardStats> {
    const cached = this.getCachedManagerDashboard()
    if (cached) return cached

    if (!inFlightHrmsPromises['manager']) {
      inFlightHrmsPromises['manager'] = (async () => {
        try {
          const data = await this.request<{ stats: ManagerDashboardStats }>('/manager')
          hrmsManagerCache = { data: data.stats, timestamp: Date.now() }
          return data.stats
        } finally {
          delete inFlightHrmsPromises['manager']
        }
      })()
    }

    return inFlightHrmsPromises['manager'] as Promise<ManagerDashboardStats>
  }

  static async getAgentDashboard(): Promise<AgentDashboardData> {
    const data = await this.request<{ data: AgentDashboardData }>('/agent')
    return data.data
  }

  /**
   * Get upcoming birthdays for employees (server-side)
   */
  static async getUpcomingBirthdays(
    days: number = 30,
    organizationId?: string | null,
    userIds?: string[]
  ): Promise<UpcomingBirthday[]> {
    if (userIds !== undefined && userIds.length === 0) {
      return []
    }
    if (userIds === undefined && !organizationId) {
      return []
    }

    const params: Record<string, string | undefined> = {
      days: String(days),
      organizationId: organizationId ?? undefined,
      userIds: userIds !== undefined ? userIds.join(',') : undefined
    }

    return this.requestQuery<UpcomingBirthday[]>('/birthdays', params, organizationId)
  }

  /**
   * Get employee performance summary (server-side)
   */
  static async getEmployeePerformanceSummary(
    organizationId?: string | null,
    userIds?: string[]
  ): Promise<EmployeePerformanceSummary> {
    const params: Record<string, string | undefined> = {
      organizationId: organizationId ?? undefined,
      userIds: userIds !== undefined && userIds.length > 0 ? userIds.join(',') : undefined
    }

    return this.requestQuery<EmployeePerformanceSummary>('/employee-performance', params, organizationId)
  }

  /**
   * Get attendance summary widget data (server-side)
   */
  static async getAttendanceSummary(
    organizationId?: string | null,
    userIds?: string[]
  ): Promise<AttendanceSummaryData> {
    const params: Record<string, string | undefined> = {
      organizationId: organizationId ?? undefined,
      userIds: userIds !== undefined && userIds.length > 0 ? userIds.join(',') : undefined
    }

    return this.requestQuery<AttendanceSummaryData>('/attendance-summary', params, organizationId)
  }

  /** HR-assigned employee IDs (same filter as legacy HR dashboard). */
  static async getHrAssignedEmployeeIds(): Promise<string[]> {
    const data = await this.request<{ ids: string[] }>('/hr-assigned-employees')
    return data.ids
  }

  /** Manager's active agent team (full profile rows). */
  static async getManagerTeamMembers(): Promise<CrmUserProfile[]> {
    const data = await this.request<{ team: CrmUserProfile[] }>('/manager-team')
    return (data.team || []).map(member => ({
      ...member,
      role: normalizeRole(member.role)
    }))
  }

  /** Personal workspace stats for OtherDashboard (own attendance, leaves, documents). */
  static async getWorkspaceSummary(month: number, year: number): Promise<{
    attendanceSummary: AttendanceSummary
    leaveBalances: LeaveBalance[]
    documents: HRMSDocument[]
  }> {
    return this.requestQuery<{
      attendanceSummary: AttendanceSummary
      leaveBalances: LeaveBalance[]
      documents: HRMSDocument[]
    }>('/workspace-summary', {
      month: String(month),
      year: String(year)
    })
  }
}

