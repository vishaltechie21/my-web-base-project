import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { LeaveType } from '@hrms/types'

export interface CreateLeaveTypeData {
  name: string
  max_days_per_year: number
  max_days_per_month?: number | null
  carry_forward_allowed: boolean
  max_carry_forward_days?: number | null
  is_encashable?: boolean
  probation_eligible?: boolean
  probation_months_required?: number
  requires_approval?: boolean
  is_short_leave?: boolean
  max_hours_per_leave?: number | null
  max_leaves_per_month?: number | null
}

export interface UpdateLeaveTypeData {
  name?: string
  max_days_per_year?: number
  max_days_per_month?: number | null
  carry_forward_allowed?: boolean
  max_carry_forward_days?: number | null
  is_encashable?: boolean
  probation_eligible?: boolean
  probation_months_required?: number
  requires_approval?: boolean
  is_active?: boolean
  is_short_leave?: boolean
  max_hours_per_leave?: number | null
  max_leaves_per_month?: number | null
}

export interface StandardResponse<T = unknown> {
  success: boolean
  message: string
  data?: T
}

export class LeavePolicyService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Create a new leave type (Org Admin only)
   */
  async createLeaveType(organizationId: string, data: CreateLeaveTypeData): Promise<StandardResponse<LeaveType>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/types`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ organizationId, ...data })
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to create leave type'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave type created successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in createLeaveType:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to create leave type'
      }
    }
  }

  /**
   * Get all leave types for an organization
   */
  async getLeaveTypesByOrg(organizationId: string, includeInactive = false): Promise<StandardResponse<LeaveType[]>> {
    try {
      const url = new URL(`${API_BASE_URL}/api/leaves/types`)
      url.searchParams.append('organizationId', organizationId)
      if (includeInactive) url.searchParams.append('includeInactive', 'true')

      const response = await fetch(url.toString(), {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to fetch leave types'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave types fetched successfully',
        data: result.data || []
      }
    } catch (error) {
      console.error('Error in getLeaveTypesByOrg:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to fetch leave types'
      }
    }
  }

  /**
   * Update a leave type (Org Admin only)
   */
  async updateLeaveType(leaveTypeId: string, data: UpdateLeaveTypeData): Promise<StandardResponse<LeaveType>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/types/${leaveTypeId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to update leave type'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave type updated successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in updateLeaveType:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to update leave type'
      }
    }
  }

  /**
   * Deactivate a leave type (soft delete)
   */
  async deactivateLeaveType(leaveTypeId: string): Promise<StandardResponse<LeaveType>> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/leaves/types/${leaveTypeId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to deactivate leave type'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave type deactivated successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in deactivateLeaveType:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to deactivate leave type'
      }
    }
  }

  async deleteLeaveType(leaveTypeId: string): Promise<StandardResponse<LeaveType>> {
    return this.deactivateLeaveType(leaveTypeId)
  }
}
