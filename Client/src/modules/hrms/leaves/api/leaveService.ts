import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  LeaveType,
  LeaveRequest,
  LeaveBalance,
  LeaveCalendarDay,
  LeaveRequestFormData,
  LeaveRequestStatus
} from '@hrms/types'

export class LeaveService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Get leave types for organization
   */
  async getLeaveTypes(organizationId: string): Promise<LeaveType[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/types?organizationId=${organizationId}`, {
        headers: getAuthHeaders()
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to fetch leave types');
      }
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getLeaveTypes:', error)
      throw error
    }
  }

  /**
   * Create leave type (HR only)
   */
  async createLeaveType(
    organizationId: string,
    data: {
      name: string
      max_days_per_year: number
      carry_forward_allowed: boolean
      requires_approval: boolean
    }
  ): Promise<LeaveType> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/types`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ organizationId, ...data })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create leave type')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in createLeaveType:', error)
      throw error
    }
  }

  /**
   * Request leave
   */
  async requestLeave(userId: string, data: LeaveRequestFormData): Promise<LeaveRequest> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/request`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ userId, ...data })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to request leave')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in requestLeave:', error)
      throw error
    }
  }

  /**
   * Get leave requests with filters
   */
  async getLeaveRequests(filters?: {
    userId?: string
    managerId?: string
    status?: LeaveRequestStatus
    startDate?: string
    endDate?: string
    organizationId?: string
    hrManagerId?: string
  }): Promise<LeaveRequest[]> {
    try {
      const params = new URLSearchParams()
      if (filters) {
        Object.entries(filters).forEach(([key, value]) => {
          if (value) params.append(key, value)
        })
      }

      const response = await fetch(`${API_BASE_URL}/api/leaves/requests?${params.toString()}`, {
        headers: getAuthHeaders()
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to fetch leave requests');
      }
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getLeaveRequests:', error)
      throw error
    }
  }

  /**
   * Approve leave request
   */
  async approveLeaveRequest(
    requestId: string,
    approverId: string
  ): Promise<LeaveRequest> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/approve`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ requestId, approverId })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to approve leave request')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in approveLeaveRequest:', error)
      throw error
    }
  }

  /**
   * Reject leave request
   */
  async rejectLeaveRequest(
    requestId: string,
    approverId: string,
    reason: string
  ): Promise<LeaveRequest> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/reject`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ requestId, approverId, reason })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to reject leave request')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in rejectLeaveRequest:', error)
      throw error
    }
  }

  /**
   * Cancel own leave request
   */
  async cancelLeaveRequest(requestId: string): Promise<LeaveRequest> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/cancel/${requestId}`, {
        method: 'POST',
        headers: getAuthHeaders()
      })

      if (!response.ok) {
        const error = await response.json().catch(() => ({}))
        throw new Error(error.error || 'Failed to cancel leave request')
      }
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in cancelLeaveRequest:', error)
      throw error
    }
  }

  /**
   * Get leave balance for user
   */
  async getLeaveBalance(
    userId: string,
    leaveTypeId: string,
    year: number
  ): Promise<LeaveBalance | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/balance?userId=${userId}&leaveTypeId=${leaveTypeId}&year=${year}`, {
        headers: getAuthHeaders()
      })

      if (!response.ok) return null
      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in getLeaveBalance:', error)
      throw error
    }
  }

  /**
   * Get all leave balances for user
   */
  async getAllLeaveBalances(userId: string, year: number): Promise<LeaveBalance[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/balance?userId=${userId}&year=${year}`, {
        headers: getAuthHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch leave balances')
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getAllLeaveBalances:', error)
      throw error
    }
  }

  /**
   * Get leave calendar for organization
   */
  async getLeaveCalendar(
    organizationId: string,
    month: number,
    year: number
  ): Promise<LeaveCalendarDay[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/calendar?organizationId=${organizationId}&month=${month}&year=${year}`, {
        headers: getAuthHeaders()
      })

      if (!response.ok) throw new Error('Failed to fetch leave calendar')
      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getLeaveCalendar:', error)
      throw error
    }
  }
}
