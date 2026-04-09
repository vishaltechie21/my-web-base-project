import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { LeaveBalance } from '../types/hrms'

export interface StandardResponse<T = unknown> {
  success: boolean
  message: string
  data?: T
}

export class LeaveBalanceService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Initialize leave balance for a new employee
   * This should be called automatically when an employee is created
   * Allows agents to initialize their own balances
   */
  async initializeLeaveBalanceForEmployee(
    userId: string,
    organizationId: string,
    year?: number
  ): Promise<StandardResponse<LeaveBalance[]>> {
    try {
      // Check permissions - agents can only initialize their own balances
      if (this.user.role === 'agent' && this.user.id !== userId) {
        return {
          success: false,
          message: 'You can only initialize leave balances for yourself'
        }
      }

      const currentYear = year || new Date().getFullYear()

      // Get all active leave types for the organization
      const { data: leaveTypes, error: typesError } = await supabase
        .from('leave_types')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)

      if (typesError) {
        return {
          success: false,
          message: `Failed to fetch leave types: ${typesError.message}`
        }
      }

      if (!leaveTypes || leaveTypes.length === 0) {
        return {
          success: true,
          message: 'No active leave types found. Leave balances will be created when leave types are added.',
          data: []
        }
      }

      // Initialize balance for each leave type
      const balances: LeaveBalance[] = []

      for (const leaveType of leaveTypes) {
        // Check if balance already exists
        const { data: existing } = await supabase
          .from('leave_balances')
          .select('*')
          .eq('user_id', userId)
          .eq('leave_type_id', leaveType.id)
          .eq('year', currentYear)
          .single()

        if (!existing) {
          // Check previous year's balance for carry-forward calculation
          let carriedForwardDays = 0

          if (leaveType.carry_forward_allowed) {
            const { data: prevBalance } = await supabase
              .from('leave_balances')
              .select('allocated_days, used_days, carried_forward_days')
              .eq('user_id', userId)
              .eq('leave_type_id', leaveType.id)
              .eq('year', currentYear - 1)
              .single()

            if (prevBalance) {
              const prevAvailable = (prevBalance.allocated_days + (prevBalance.carried_forward_days || 0)) - prevBalance.used_days
              const remainingDays = Math.max(0, prevAvailable)

              // Apply max carry forward cap if configured
              if (leaveType.max_carry_forward_days !== null && leaveType.max_carry_forward_days !== undefined && leaveType.max_carry_forward_days > 0) {
                carriedForwardDays = Math.min(remainingDays, leaveType.max_carry_forward_days)
              } else {
                carriedForwardDays = remainingDays
              }
            }
          }

          // Create new balance record
          const allocatedDays = leaveType.is_short_leave
            ? (leaveType.max_leaves_per_month ?? 0) * 12
            : (leaveType.max_days_per_year || 0)

          const { data: balance, error: balanceError } = await supabase
            .from('leave_balances')
            .insert({
              user_id: userId,
              leave_type_id: leaveType.id,
              year: currentYear,
              allocated_days: allocatedDays,
              used_days: 0,
              carried_forward_days: carriedForwardDays
            })
            .select()
            .single()

          if (balanceError) {
            console.error(`Error creating balance for leave type ${leaveType.name}:`, balanceError)
            continue
          }

          balances.push(balance as LeaveBalance)
        }
      }

      return {
        success: true,
        message: `Leave balances initialized successfully for ${balances.length} leave type(s)`,
        data: balances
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
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        return {
          success: false,
          message: 'You can only view your own leave balance'
        }
      }

      const currentYear = year || new Date().getFullYear()

      // Get all leave balances for the user
      const { data: balances, error } = await supabase
        .from('leave_balances')
        .select(`
          *,
          leave_type:leave_types (*)
        `)
        .eq('user_id', userId)
        .eq('year', currentYear)
        .order('updated_at', { ascending: true })

      if (error) {
        console.error('Error fetching leave balances:', error)
        return {
          success: false,
          message: `Failed to fetch leave balances: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave balances fetched successfully',
        data: (balances as LeaveBalance[]) || []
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
   * Deduct leave balance (called when leave is approved)
   */
  async deductLeaveBalance(
    userId: string,
    leaveTypeId: string,
    days: number,
    year?: number
  ): Promise<StandardResponse<LeaveBalance>> {
    try {
      // Check permissions - only Org Admin or Manager can deduct
      if (this.user.role === 'agent') {
        return {
          success: false,
          message: 'You do not have permission to deduct leave balance'
        }
      }

      const currentYear = year || new Date().getFullYear()

      // Get current balance
      const { data: balance, error: fetchError } = await supabase
        .from('leave_balances')
        .select('*')
        .eq('user_id', userId)
        .eq('leave_type_id', leaveTypeId)
        .eq('year', currentYear)
        .single()

      if (fetchError || !balance) {
        // Balance doesn't exist, create it
        const { data: leaveType } = await supabase
          .from('leave_types')
          .select('max_days_per_year')
          .eq('id', leaveTypeId)
          .single()

        const { data: newBalance, error: createError } = await supabase
          .from('leave_balances')
          .insert({
            user_id: userId,
            leave_type_id: leaveTypeId,
            year: currentYear,
            allocated_days: leaveType?.max_days_per_year || 0,
            used_days: days,
            carried_forward_days: 0
          })
          .select()
          .single()

        if (createError) {
          return {
            success: false,
            message: `Failed to create leave balance: ${createError.message}`
          }
        }

        return {
          success: true,
          message: 'Leave balance deducted successfully',
          data: newBalance as LeaveBalance
        }
      }

      // Update balance
      const { data: updated, error } = await supabase
        .from('leave_balances')
        .update({
          used_days: balance.used_days + days
        })
        .eq('id', balance.id)
        .select()
        .single()

      if (error) {
        console.error('Error deducting leave balance:', error)
        return {
          success: false,
          message: `Failed to deduct leave balance: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave balance deducted successfully',
        data: updated as LeaveBalance
      }
    } catch (error) {
      console.error('Error in deductLeaveBalance:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to deduct leave balance'
      }
    }
  }

  /**
   * Restore leave balance (called when leave is rejected or cancelled)
   */
  async restoreLeaveBalance(
    userId: string,
    leaveTypeId: string,
    days: number,
    year?: number
  ): Promise<StandardResponse<LeaveBalance>> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        return {
          success: false,
          message: 'You do not have permission to restore leave balance'
        }
      }

      const currentYear = year || new Date().getFullYear()

      // Get current balance
      const { data: balance, error: fetchError } = await supabase
        .from('leave_balances')
        .select('*')
        .eq('user_id', userId)
        .eq('leave_type_id', leaveTypeId)
        .eq('year', currentYear)
        .single()

      if (fetchError || !balance) {
        return {
          success: false,
          message: 'Leave balance not found. Cannot restore.'
        }
      }

      // Restore balance (reduce used_days)
      const newUsedDays = Math.max(0, balance.used_days - days)

      const { data: updated, error } = await supabase
        .from('leave_balances')
        .update({
          used_days: newUsedDays
        })
        .eq('id', balance.id)
        .select()
        .single()

      if (error) {
        console.error('Error restoring leave balance:', error)
        return {
          success: false,
          message: `Failed to restore leave balance: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave balance restored successfully',
        data: updated as LeaveBalance
      }
    } catch (error) {
      console.error('Error in restoreLeaveBalance:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to restore leave balance'
      }
    }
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
      // Check permissions - only Org Admin
      if (this.user.role !== 'organization' && this.user.role !== 'administrator') {
        return {
          success: false,
          message: 'Only organization administrators can manually override leave balances'
        }
      }

      const currentYear = year || new Date().getFullYear()

      // Get or create balance
      const { data: existing } = await supabase
        .from('leave_balances')
        .select('*')
        .eq('user_id', userId)
        .eq('leave_type_id', leaveTypeId)
        .eq('year', currentYear)
        .single()

      let result

      if (existing) {
        // Update existing balance
        const { data: updated, error } = await supabase
          .from('leave_balances')
          .update({
            allocated_days: allocatedDays,
            used_days: usedDays,
            carried_forward_days: carriedForwardDays
          })
          .eq('id', existing.id)
          .select()
          .single()

        if (error) {
          return {
            success: false,
            message: `Failed to update leave balance: ${error.message}`
          }
        }

        result = updated
      } else {
        // Create new balance
        const { data: created, error } = await supabase
          .from('leave_balances')
          .insert({
            user_id: userId,
            leave_type_id: leaveTypeId,
            year: currentYear,
            allocated_days: allocatedDays,
            used_days: usedDays,
            carried_forward_days: carriedForwardDays
          })
          .select()
          .single()

        if (error) {
          return {
            success: false,
            message: `Failed to create leave balance: ${error.message}`
          }
        }

        result = created
      }

      return {
        success: true,
        message: 'Leave balance overridden successfully',
        data: result as LeaveBalance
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

