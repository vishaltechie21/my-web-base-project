import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { LeaveBalance } from '../../types/hrms'

export interface StandardResponse<T = unknown> {
  success: boolean
  message: string
  data?: T
}

export class LeaveBalanceService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Initialize leave balance for a new employee
   */
  async initializeLeaveBalanceForEmployee(
    userId: string,
    organizationId: string,
    year?: number
  ): Promise<StandardResponse<LeaveBalance[]>> {
    try {
      const currentYear = year || new Date().getFullYear()

      const response = await fetch(`${API_BASE_URL}/api/leaves/balances/initialize`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({ userId, organizationId, year: currentYear })
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to initialize leave balances'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave balances initialized successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in initializeLeaveBalanceForEmployee:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to initialize leave balances'
      }
    }
  }

  /**
   * Calculate and return leave balance for a user
   */
  async calculateLeaveBalance(userId: string, year?: number): Promise<StandardResponse<LeaveBalance[]>> {
    try {
      const currentYear = year || new Date().getFullYear()
      const url = new URL(`${API_BASE_URL}/api/leaves/balance`)
      url.searchParams.append('userId', userId)
      url.searchParams.append('year', String(currentYear))

      const response = await fetch(url.toString(), {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to fetch leave balances'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave balances fetched successfully',
        data: result.data || []
      }
    } catch (error) {
      console.error('Error in calculateLeaveBalance:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to calculate leave balance'
      }
    }
  }

  /**
   * Deduct leave balance (Now handled fully by backend upon approval)
   */
  async deductLeaveBalance(
    _userId: string,
    _leaveTypeId: string,
    _days: number,
    _year?: number
  ): Promise<StandardResponse<LeaveBalance>> {
    // This is now purely backend logic. Kept for type compatibility
    return { success: true, message: 'Managed by backend', data: {} as LeaveBalance }
  }

  /**
   * Restore leave balance (Now handled fully by backend upon rejection)
   */
  async restoreLeaveBalance(
    _userId: string,
    _leaveTypeId: string,
    _days: number,
    _year?: number
  ): Promise<StandardResponse<LeaveBalance>> {
    // This is now purely backend logic. Kept for type compatibility
    return { success: true, message: 'Managed by backend', data: {} as LeaveBalance }
  }

  /**
   * Manually override leave balance (Org Admin only)
   */
  async overrideLeaveBalance(
    userId: string,
    leaveTypeId: string,
    allocatedDays: number,
    usedDays: number,
    carriedForwardDays: number,
    year?: number
  ): Promise<StandardResponse<LeaveBalance>> {
    try {
      const currentYear = year || new Date().getFullYear()

      const response = await fetch(`${API_BASE_URL}/api/leaves/balances/override`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          userId,
          leaveTypeId,
          year: currentYear,
          allocated_days: allocatedDays,
          used_days: usedDays,
          carried_forward_days: carriedForwardDays
        })
      })

      if (!response.ok) {
        const result = await response.json()
        return {
          success: false,
          message: result.error || 'Failed to override leave balance'
        }
      }

      const result = await response.json()
      return {
        success: true,
        message: 'Leave balance overridden successfully',
        data: result.data
      }
    } catch (error) {
      console.error('Error in overrideLeaveBalance:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to override leave balance'
      }
    }
  }
}
