import { API_BASE_URL, getAuthHeaders } from '../api'
import type { CrmUserProfile } from '../types/user'
import type { LeaveRequest, LeaveRequestStatus } from '../types/hrms'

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
    status?: LeaveRequestStatus
    startDate?: string
    endDate?: string
    organizationId?: string
  }): Promise<StandardResponse<LeaveRequest[]>> {
    try {
      const params = new URLSearchParams()
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value)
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
}
