import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { LeaveRequest, LeaveRequestStatus } from '@hrms/types'

export interface ApplyLeaveData {
  leave_type_id: string
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  reason: string
}

export interface StandardResponse<T = unknown> {
  success: boolean
  message: string
  data?: T
}

export class LeaveRequestService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Apply for leave (Agent/Employee only)
   */
  async applyLeave(userId: string, leaveData: ApplyLeaveData): Promise<StandardResponse<LeaveRequest>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/request`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ user_id: userId, ...leaveData })
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to submit leave request'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave request submitted successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in applyLeave:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to submit leave request'
      }
    }
  }

  /**
   * Get leave requests with filters
   */
  async getLeaveRequests(filters: {
    userId?: string
    userIds?: string[]
    status?: LeaveRequestStatus
    startDate?: string
    endDate?: string
    organizationId?: string
  }): Promise<StandardResponse<LeaveRequest[]>> {
    try {
      const params = new URLSearchParams()
      Object.entries(filters).forEach(([key, value]) => {
        if (value) {
          if (Array.isArray(value)) {
            value.forEach(v => params.append(key, v))
          } else {
            params.append(key, value)
          }
        }
      })

      const response = await fetch(`${API_BASE_URL}/api/leaves/requests?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to fetch leave requests'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave requests fetched successfully',
        data: result.data || []
      }
    } catch (error) {
      console.error('Error in getLeaveRequests:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to fetch leave requests'
      }
    }
  }

  // Backward-compatible alias used by leave approval pages
  async getOrgLeaveRequests(
    organizationId: string,
    filters?: {
      status?: LeaveRequestStatus
      startDate?: string
      endDate?: string
    }
  ): Promise<StandardResponse<LeaveRequest[]>> {
    return this.getLeaveRequests({
      organizationId,
      status: filters?.status,
      startDate: filters?.startDate,
      endDate: filters?.endDate
    })
  }

  // Backward-compatible alias used by employee leave balance pages
  async getEmployeeLeaves(
    userId: string,
    filters?: {
      status?: LeaveRequestStatus
      startDate?: string
      endDate?: string
      year?: number
    }
  ): Promise<StandardResponse<LeaveRequest[]>> {
    const startDate = filters?.year ? `${filters.year}-01-01` : filters?.startDate
    const endDate = filters?.year ? `${filters.year}-12-31` : filters?.endDate

    return this.getLeaveRequests({
      userId,
      status: filters?.status,
      startDate,
      endDate
    })
  }

  /**
   * Approve leave request
   */
  async approveLeaveRequest(requestId: string): Promise<StandardResponse<LeaveRequest>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/approve`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ requestId })
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to approve leave request'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave request approved successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in approveLeaveRequest:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to approve leave request'
      }
    }
  }

  // Backward-compatible alias used by leave approval pages
  async approveLeave(requestId: string, _approvedByUserId?: string): Promise<StandardResponse<LeaveRequest>> {
    return this.approveLeaveRequest(requestId)
  }

  /**
   * Reject leave request
   */
  async rejectLeaveRequest(requestId: string, reason: string): Promise<StandardResponse<LeaveRequest>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/reject`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ requestId, reason })
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to reject leave request'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave request rejected successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in rejectLeaveRequest:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to reject leave request'
      }
    }
  }

  // Backward-compatible alias used by leave approval pages
  async rejectLeave(requestId: string, _rejectedByUserId: string, reason: string): Promise<StandardResponse<LeaveRequest>> {
    return this.rejectLeaveRequest(requestId, reason)
  }

  /**
   * Cancel a leave request
   */
  async cancelLeaveRequest(requestId: string): Promise<StandardResponse<LeaveRequest>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/cancel/${requestId}`, {
        method: 'POST',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        return {
          success: false,
          message: result.error || 'Failed to cancel leave request'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave request cancelled successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in cancelLeaveRequest:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to cancel leave request'
      }
    }
  }
}
