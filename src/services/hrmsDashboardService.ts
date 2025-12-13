import { API_BASE_URL } from '../api'
import type {
  AttendanceRecord,
  LeaveRequest,
  LeaveBalance,
  Appraisal,
  HRMSDocument,
  HrmsTask
} from '../types/hrms'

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

export class HrmsDashboardService {
  private static buildHeaders(organizationId?: string | null): HeadersInit {
    const savedSession = localStorage.getItem('user_session')
    const headers: HeadersInit = {
      'Content-Type': 'application/json'
    }

    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string }
        headers['X-User-Id'] = parsed.user_id ?? ''
        headers['X-User-Role'] = parsed.role ?? ''
      } catch (error) {
        console.error('Failed to parse user session', error)
      }
    } else {
      headers['X-User-Id'] = ''
      headers['X-User-Role'] = ''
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

  static async getOrganizationDashboard(organizationId?: string | null): Promise<OrganizationDashboardStats> {
    const data = await this.request<{ stats: OrganizationDashboardStats }>('/org', organizationId)
    return data.stats
  }

  static async getHrDashboard(): Promise<HrDashboardStats> {
    const data = await this.request<{ stats: HrDashboardStats }>('/hr')
    return data.stats
  }

  static async getManagerDashboard(): Promise<ManagerDashboardStats> {
    const data = await this.request<{ stats: ManagerDashboardStats }>('/manager')
    return data.stats
  }

  static async getAgentDashboard(): Promise<AgentDashboardData> {
    const data = await this.request<{ data: AgentDashboardData }>('/agent')
    return data.data
  }
}


