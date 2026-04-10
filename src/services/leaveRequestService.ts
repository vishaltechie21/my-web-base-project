import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { LeaveRequest, LeaveRequestStatus } from '../types/hrms'
import { LeaveBalanceService } from './leaveBalanceService'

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
  constructor(private user: CrmUserProfile) {}

  /**
   * Apply for leave (Agent/Employee only)
   * Includes all business rule validations
   */
  async applyLeave(userId: string, leaveData: ApplyLeaveData): Promise<StandardResponse<LeaveRequest>> {
    try {
      // Check permissions - agents can only apply for themselves
      if (this.user.role === 'agent' && this.user.id !== userId) {
        return {
          success: false,
          message: 'You can only apply for leave for yourself'
        }
      }

      // Validate input
      if (!leaveData.leave_type_id) {
        return {
          success: false,
          message: 'Leave type is required'
        }
      }

      if (!leaveData.start_date || !leaveData.end_date) {
        return {
          success: false,
          message: 'Start date and end date are required'
        }
      }

      if (!leaveData.reason || leaveData.reason.trim().length === 0) {
        return {
          success: false,
          message: 'Reason is required'
        }
      }

      const startDate = new Date(leaveData.start_date)
      const endDate = new Date(leaveData.end_date)

      // Validate date range
      if (startDate > endDate) {
        return {
          success: false,
          message: 'End date must be after start date'
        }
      }

      // Calculate total days (inclusive of both start and end date)
      const timeDiff = endDate.getTime() - startDate.getTime()
      const totalDays = Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1

      if (totalDays <= 0) {
        return {
          success: false,
          message: 'Invalid date range'
        }
      }

      // BUSINESS RULE: Check if leave is before joining date
      const { data: employee } = await supabase
        .from('users')
        .select('date_of_joining')
        .eq('id', userId)
        .single()

      if (employee?.date_of_joining) {
        const joiningDate = new Date(employee.date_of_joining)
        if (startDate < joiningDate) {
          return {
            success: false,
            message: `Cannot apply for leave before joining date (${new Date(employee.date_of_joining).toLocaleDateString()})`
          }
        }
      }

      // BUSINESS RULE: Check for overlapping leave requests
      const { data: overlappingRequests } = await supabase
        .from('leave_requests')
        .select('id, start_date, end_date, status')
        .eq('user_id', userId)
        .in('status', ['pending', 'approved'])
        .or(`and(start_date.lte.${leaveData.end_date},end_date.gte.${leaveData.start_date})`)

      if (overlappingRequests && overlappingRequests.length > 0) {
        const overlapping = overlappingRequests[0]
        return {
          success: false,
          message: `You have an overlapping leave request from ${new Date(overlapping.start_date).toLocaleDateString()} to ${new Date(overlapping.end_date).toLocaleDateString()}`
        }
      }
      // BUSINESS RULE: Monthly limit check (configurable per leave type)
      const { data: leaveTypeForLimit } = await supabase
        .from('leave_types')
        .select('name, max_days_per_month')
        .eq('id', leaveData.leave_type_id)
        .single()

      if (leaveTypeForLimit && leaveTypeForLimit.max_days_per_month && leaveTypeForLimit.max_days_per_month > 0) {
        const reqMonth = startDate.getMonth() // 0-indexed
        const reqYear = startDate.getFullYear()
        const monthStart = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-01`
        const monthEnd = new Date(reqYear, reqMonth + 1, 0)
        const monthEndStr = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-${String(monthEnd.getDate()).padStart(2, '0')}`

        const { data: monthlyRequests, error: monthlyError } = await supabase
          .from('leave_requests')
          .select('id, total_days')
          .eq('user_id', userId)
          .eq('leave_type_id', leaveData.leave_type_id)
          .in('status', ['pending', 'approved'])
          .gte('start_date', monthStart)
          .lte('start_date', monthEndStr)

        if (!monthlyError && monthlyRequests) {
          const usedDaysThisMonth = monthlyRequests.reduce((sum, r) => sum + (r.total_days || 0), 0)

          if (usedDaysThisMonth + totalDays > leaveTypeForLimit.max_days_per_month) {
            return {
              success: false,
              message: `You can only apply for a maximum of ${leaveTypeForLimit.max_days_per_month} day(s) of ${leaveTypeForLimit.name} per month. You have already used ${usedDaysThisMonth} day(s) this month.`
            }
          }
        }
      }

      // Get leave type details
      const { data: leaveType, error: typeError } = await supabase
        .from('leave_types')
        .select('*')
        .eq('id', leaveData.leave_type_id)
        .eq('is_active', true)
        .single()

      if (typeError || !leaveType) {
        return {
          success: false,
          message: 'Leave type not found or inactive'
        }
      }

      // BUSINESS RULE: Check leave balance
      const currentYear = new Date().getFullYear()
      const balanceService = new LeaveBalanceService(this.user)
      const balanceResponse = await balanceService.calculateLeaveBalance(userId, currentYear)

      if (!balanceResponse.success || !balanceResponse.data) {
        return {
          success: false,
          message: 'Failed to fetch leave balance. Please contact HR.'
        }
      }

      const balance = balanceResponse.data.find((b) => b.leave_type_id === leaveData.leave_type_id)

      if (!balance) {
        // Balance doesn't exist, initialize it
        const { data: user } = await supabase
          .from('users')
          .select('organization_id')
          .eq('id', userId)
          .single()

        if (user?.organization_id) {
          await balanceService.initializeLeaveBalanceForEmployee(userId, user.organization_id, currentYear)
          
          // Retry getting balance
          const retryBalanceResponse = await balanceService.calculateLeaveBalance(userId, currentYear)
          const retryBalance = retryBalanceResponse.data?.find((b) => b.leave_type_id === leaveData.leave_type_id)
          
          if (!retryBalance || retryBalance.available_days < totalDays) {
            return {
              success: false,
              message: `Insufficient leave balance. Available: ${retryBalance?.available_days || 0} days, Required: ${totalDays} days`
            }
          }
        } else {
          return {
            success: false,
            message: 'Employee organization not found. Cannot check leave balance.'
          }
        }
      } else if (balance.available_days < totalDays) {
        return {
          success: false,
          message: `Insufficient leave balance. Available: ${balance.available_days} days, Required: ${totalDays} days`
        }
      }

      // Create leave request
      const { data: leaveRequest, error } = await supabase
        .from('leave_requests')
        .insert({
          user_id: userId,
          leave_type_id: leaveData.leave_type_id,
          start_date: leaveData.start_date,
          end_date: leaveData.end_date,
          total_days: totalDays,
          reason: leaveData.reason.trim(),
          status: 'pending'
        })
        .select(`
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error creating leave request:', error)
        return {
          success: false,
          message: `Failed to create leave request: ${error.message}`
        }
      }

      // Create timeline event for leave request
      try {
        const { createEmployeeTimelineEvent } = await import('../utils/employeeTimelineUtils')
        const { formatDate } = await import('../utils/dateFormat')
        await createEmployeeTimelineEvent(this.user, {
          employee_id: userId,
          event_type: 'leave_request',
          title: `Leave Request - ${leaveRequest.leave_type?.name || 'Leave'}`,
          description: `${leaveRequest.leave_type?.name || 'Leave'} from ${formatDate(new Date(leaveData.start_date))} to ${formatDate(new Date(leaveData.end_date))}. Reason: ${leaveData.reason.trim()}`,
          event_date: new Date().toISOString(),
          metadata: {
            leave_request_id: leaveRequest.id,
            leave_type_id: leaveData.leave_type_id,
            leave_type_name: leaveRequest.leave_type?.name,
            start_date: leaveData.start_date,
            end_date: leaveData.end_date,
            total_days: totalDays,
            reason: leaveData.reason.trim(),
            status: 'pending'
          }
        })
      } catch (timelineError) {
        console.error('Error creating timeline event for leave request:', timelineError)
        // Don't fail the request if timeline event creation fails
      }

      return {
        success: true,
        message: 'Leave request submitted successfully',
        data: leaveRequest as LeaveRequest
      }
    } catch (error) {
      console.error('Error in applyLeave:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to apply for leave'
      }
    }
  }

  /**
   * Get employee's leave requests
   */
  async getEmployeeLeaves(
    userId: string,
    filters?: {
      status?: LeaveRequestStatus
      year?: number
    }
  ): Promise<StandardResponse<LeaveRequest[]>> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        return {
          success: false,
          message: 'You can only view your own leave requests'
        }
      }

      let query = supabase
        .from('leave_requests')
        .select(`
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email),
          approver:users!leave_requests_approved_by_fkey (id, name, email)
        `)
        .eq('user_id', userId)

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      if (filters?.year) {
        query = query
          .gte('start_date', `${filters.year}-01-01`)
          .lte('end_date', `${filters.year}-12-31`)
      }

      query = query.order('created_at', { ascending: false })

      const { data, error } = await query

      if (error) {
        console.error('Error fetching leave requests:', error)
        return {
          success: false,
          message: `Failed to fetch leave requests: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave requests fetched successfully',
        data: (data as LeaveRequest[]) || []
      }
    } catch (error) {
      console.error('Error in getEmployeeLeaves:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to fetch leave requests'
      }
    }
  }

  /**
   * Get all leave requests for organization (Org Admin)
   */
  async getOrgLeaveRequests(
    organizationId: string,
    filters?: {
      status?: LeaveRequestStatus
      userId?: string
      startDate?: string
      endDate?: string
    }
  ): Promise<StandardResponse<LeaveRequest[]>> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        return {
          success: false,
          message: 'You do not have permission to view organization leave requests'
        }
      }

      // Get all users in organization
      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .or(`organization_id.eq.${organizationId},id.eq.${organizationId}`)

      if (!orgUsers || orgUsers.length === 0) {
        return {
          success: true,
          message: 'No employees found',
          data: []
        }
      }

      const userIds = orgUsers.map((u) => u.id)

      let query = supabase
        .from('leave_requests')
        .select(`
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email),
          approver:users!leave_requests_approved_by_fkey (id, name, email)
        `)
        .in('user_id', userIds)

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      if (filters?.userId) {
        query = query.eq('user_id', filters.userId)
      }

      if (filters?.startDate) {
        query = query.gte('start_date', filters.startDate)
      }

      if (filters?.endDate) {
        query = query.lte('end_date', filters.endDate)
      }

      query = query.order('created_at', { ascending: false })

      const { data, error } = await query

      if (error) {
        console.error('Error fetching organization leave requests:', error)
        return {
          success: false,
          message: `Failed to fetch leave requests: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave requests fetched successfully',
        data: (data as LeaveRequest[]) || []
      }
    } catch (error) {
      console.error('Error in getOrgLeaveRequests:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to fetch leave requests'
      }
    }
  }

  /**
   * Approve leave request (Org Admin only)
   * Auto-deducts leave balance
   */
  async approveLeave(
    requestId: string,
    approverId: string
  ): Promise<StandardResponse<LeaveRequest>> {
    try {
      // Check permissions - only organization role can approve
      if (this.user.role !== 'organization') {
        return {
          success: false,
          message: 'Only organization accounts can approve leave requests'
        }
      }

      // Get leave request
      const { data: leaveRequest, error: fetchError } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (fetchError || !leaveRequest) {
        return {
          success: false,
          message: 'Leave request not found'
        }
      }

      if (leaveRequest.status !== 'pending') {
        return {
          success: false,
          message: `Leave request is already ${leaveRequest.status}. Cannot approve.`
        }
      }

      // BUSINESS RULE: Check leave balance before approval
      const currentYear = new Date().getFullYear()
      const balanceService = new LeaveBalanceService(this.user)
      const balanceResponse = await balanceService.calculateLeaveBalance(leaveRequest.user_id, currentYear)

      if (balanceResponse.success && balanceResponse.data) {
        const balance = balanceResponse.data.find((b) => b.leave_type_id === leaveRequest.leave_type_id)
        if (balance && balance.available_days < leaveRequest.total_days) {
          return {
            success: false,
            message: `Cannot approve: Insufficient leave balance. Available: ${balance.available_days} days, Required: ${leaveRequest.total_days} days`
          }
        }
      }

      // Update leave request status
      const { data: updated, error } = await supabase
        .from('leave_requests')
        .update({
          status: 'approved',
          approved_by: approverId,
          approved_at: new Date().toISOString()
        })
        .eq('id', requestId)
        .select(`
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email),
          approver:users!leave_requests_approved_by_fkey (id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error approving leave request:', error)
        return {
          success: false,
          message: `Failed to approve leave request: ${error.message}`
        }
      }

      // BUSINESS RULE: Auto-deduct leave balance
      const deductResponse = await balanceService.deductLeaveBalance(
        leaveRequest.user_id,
        leaveRequest.leave_type_id,
        leaveRequest.total_days,
        currentYear
      )

      if (!deductResponse.success) {
        console.error('Warning: Leave approved but balance deduction failed:', deductResponse.message)
        // Don't fail the approval, but log the error
      }

      // Create timeline event for leave approval
      try {
        const { createEmployeeTimelineEvent } = await import('../utils/employeeTimelineUtils')
        const { formatDate } = await import('../utils/dateFormat')
        await createEmployeeTimelineEvent(this.user, {
          employee_id: leaveRequest.user_id,
          event_type: 'leave_approved',
          title: `Leave Approved - ${updated.leave_type?.name || 'Leave'}`,
          description: `${updated.leave_type?.name || 'Leave'} from ${formatDate(new Date(leaveRequest.start_date))} to ${formatDate(new Date(leaveRequest.end_date))} has been approved.`,
          event_date: new Date().toISOString(),
          metadata: {
            leave_request_id: requestId,
            leave_type_id: leaveRequest.leave_type_id,
            leave_type_name: updated.leave_type?.name,
            start_date: leaveRequest.start_date,
            end_date: leaveRequest.end_date,
            total_days: leaveRequest.total_days,
            approved_by: approverId,
            approved_at: new Date().toISOString()
          }
        })
      } catch (timelineError) {
        console.error('Error creating timeline event for leave approval:', timelineError)
        // Don't fail the approval if timeline event creation fails
      }

      return {
        success: true,
        message: 'Leave request approved successfully',
        data: updated as LeaveRequest
      }
    } catch (error) {
      console.error('Error in approveLeave:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to approve leave request'
      }
    }
  }

  /**
   * Reject leave request (Org Admin only)
   */
  async rejectLeave(
    requestId: string,
    approverId: string,
    reason: string
  ): Promise<StandardResponse<LeaveRequest>> {
    try {
      // Check permissions - only organization role can reject
      if (this.user.role !== 'organization') {
        return {
          success: false,
          message: 'Only organization accounts can reject leave requests'
        }
      }

      if (!reason || reason.trim().length === 0) {
        return {
          success: false,
          message: 'Rejection reason is required'
        }
      }

      // Get leave request
      const { data: leaveRequest, error: fetchError } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (fetchError || !leaveRequest) {
        return {
          success: false,
          message: 'Leave request not found'
        }
      }

      if (leaveRequest.status !== 'pending') {
        return {
          success: false,
          message: `Leave request is already ${leaveRequest.status}. Cannot reject.`
        }
      }

      // Update leave request status
      const { data: updated, error } = await supabase
        .from('leave_requests')
        .update({
          status: 'rejected',
          approved_by: approverId,
          approved_at: new Date().toISOString(),
          rejection_reason: reason.trim()
        })
        .eq('id', requestId)
        .select(`
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email),
          approver:users!leave_requests_approved_by_fkey (id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error rejecting leave request:', error)
        return {
          success: false,
          message: `Failed to reject leave request: ${error.message}`
        }
      }

      // Note: No need to restore balance since it was never deducted (only deducted on approval)

      // Create timeline event for leave rejection
      try {
        const { createEmployeeTimelineEvent } = await import('../utils/employeeTimelineUtils')
        const { formatDate } = await import('../utils/dateFormat')
        await createEmployeeTimelineEvent(this.user, {
          employee_id: leaveRequest.user_id,
          event_type: 'leave_rejected',
          title: `Leave Rejected - ${updated.leave_type?.name || 'Leave'}`,
          description: `${updated.leave_type?.name || 'Leave'} from ${formatDate(new Date(leaveRequest.start_date))} to ${formatDate(new Date(leaveRequest.end_date))} has been rejected. Reason: ${reason.trim()}`,
          event_date: new Date().toISOString(),
          metadata: {
            leave_request_id: requestId,
            leave_type_id: leaveRequest.leave_type_id,
            leave_type_name: updated.leave_type?.name,
            start_date: leaveRequest.start_date,
            end_date: leaveRequest.end_date,
            total_days: leaveRequest.total_days,
            rejection_reason: reason.trim(),
            rejected_by: approverId,
            rejected_at: new Date().toISOString()
          }
        })
      } catch (timelineError) {
        console.error('Error creating timeline event for leave rejection:', timelineError)
        // Don't fail the rejection if timeline event creation fails
      }

      return {
        success: true,
        message: 'Leave request rejected successfully',
        data: updated as LeaveRequest
      }
    } catch (error) {
      console.error('Error in rejectLeave:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to reject leave request'
      }
    }
  }

  /**
   * Cancel leave request (Employee only)
   * Restores leave balance if previously approved
   */
  async cancelLeave(
    requestId: string,
    userId: string
  ): Promise<StandardResponse<LeaveRequest>> {
    try {
      // Check permissions - only the employee can cancel their own leave
      if (this.user.role === 'agent' && this.user.id !== userId) {
        return {
          success: false,
          message: 'You can only cancel your own leave requests'
        }
      }

      // Get leave request
      const { data: leaveRequest, error: fetchError } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('id', requestId)
        .eq('user_id', userId)
        .single()

      if (fetchError || !leaveRequest) {
        return {
          success: false,
          message: 'Leave request not found'
        }
      }

      if (leaveRequest.status === 'cancelled') {
        return {
          success: false,
          message: 'Leave request is already cancelled'
        }
      }

      const wasApproved = leaveRequest.status === 'approved'

      // Update leave request status
      const { data: updated, error } = await supabase
        .from('leave_requests')
        .update({
          status: 'cancelled'
        })
        .eq('id', requestId)
        .select(`
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error cancelling leave request:', error)
        return {
          success: false,
          message: `Failed to cancel leave request: ${error.message}`
        }
      }

      // BUSINESS RULE: Restore leave balance if it was approved
      if (wasApproved) {
        const currentYear = new Date().getFullYear()
        const balanceService = new LeaveBalanceService(this.user)
        await balanceService.restoreLeaveBalance(
          userId,
          leaveRequest.leave_type_id,
          leaveRequest.total_days,
          currentYear
        )
      }

      return {
        success: true,
        message: 'Leave request cancelled successfully',
        data: updated as LeaveRequest
      }
    } catch (error) {
      console.error('Error in cancelLeave:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to cancel leave request'
      }
    }
  }
}

