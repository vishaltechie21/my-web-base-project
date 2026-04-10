import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { LeaveType } from '../types/hrms'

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
  // Short Leave fields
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
  // Short Leave fields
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
  constructor(private user: CrmUserProfile) {}

  /**
   * Create a new leave type (Org Admin only)
   */
  async createLeaveType(organizationId: string, data: CreateLeaveTypeData): Promise<StandardResponse<LeaveType>> {
    try {
      // Check permissions - Only Organization/Admin/HR can create leave policies
      if (
        this.user.role !== 'organization' &&
        this.user.role !== 'administrator' &&
        this.user.role !== 'hr'
      ) {
        return {
          success: false,
          message: 'You do not have permission to create leave types. Only Organization/Admin/HR can manage leave policies.'
        }
      }

      // Validate organization access
      if (this.user.role === 'organization' && this.user.id !== organizationId) {
        return {
          success: false,
          message: 'You can only create leave types for your own organization'
        }
      }

      if (this.user.role === 'hr' && this.user.organization_id !== organizationId) {
        return {
          success: false,
          message: 'You can only create leave types for your assigned organization'
        }
      }

      // Validate input
      if (!data.name || data.name.trim().length === 0) {
        return {
          success: false,
          message: 'Leave type name is required'
        }
      }

      if (data.max_days_per_year < 0) {
        return {
          success: false,
          message: 'Max days per year must be a positive number'
        }
      }

      // Check if leave type with same name already exists
      const { data: existing } = await supabase
        .from('leave_types')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('name', data.name.trim())
        .single()

      if (existing) {
        return {
          success: false,
          message: `A leave type named "${data.name}" already exists for this organization`
        }
      }

      // Create leave type
      const { data: leaveType, error } = await supabase
        .from('leave_types')
        .insert({
          organization_id: organizationId,
          name: data.name.trim(),
          max_days_per_year: data.max_days_per_year,
          max_days_per_month: data.max_days_per_month ?? null,
          carry_forward_allowed: data.carry_forward_allowed || false,
          max_carry_forward_days: data.max_carry_forward_days ?? null,
          is_encashable: data.is_encashable ?? false,
          probation_eligible: data.probation_eligible ?? true,
          probation_months_required: data.probation_months_required ?? 0,
          requires_approval: data.requires_approval !== false, // Default to true
          is_active: true,
          // Short Leave fields
          is_short_leave: data.is_short_leave ?? false,
          max_hours_per_leave: data.max_hours_per_leave ?? null,
          max_leaves_per_month: data.max_leaves_per_month ?? null
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating leave type:', error)
        return {
          success: false,
          message: `Failed to create leave type: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave type created successfully',
        data: leaveType as LeaveType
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
      // Check permissions
      if (this.user.role === 'agent') {
        // Agents can only see active leave types
        includeInactive = false
      }

      let query = supabase
        .from('leave_types')
        .select('*')
        .eq('organization_id', organizationId)

      if (!includeInactive) {
        query = query.eq('is_active', true)
      }

      query = query.order('name', { ascending: true })

      const { data, error } = await query

      if (error) {
        console.error('Error fetching leave types:', error)
        return {
          success: false,
          message: `Failed to fetch leave types: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave types fetched successfully',
        data: (data as LeaveType[]) || []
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
      // Check permissions - Only Organization/Admin/HR can update leave types
      if (
        this.user.role !== 'organization' &&
        this.user.role !== 'administrator' &&
        this.user.role !== 'hr'
      ) {
        return {
          success: false,
          message: 'You do not have permission to update leave types'
        }
      }

      // Get existing leave type to verify ownership
      const { data: existing, error: fetchError } = await supabase
        .from('leave_types')
        .select('organization_id')
        .eq('id', leaveTypeId)
        .single()

      if (fetchError || !existing) {
        return {
          success: false,
          message: 'Leave type not found'
        }
      }

      // Verify organization access
      if (this.user.role === 'organization' && this.user.id !== existing.organization_id) {
        return {
          success: false,
          message: 'You can only update leave types for your own organization'
        }
      }

      if (this.user.role === 'hr' && this.user.organization_id !== existing.organization_id) {
        return {
          success: false,
          message: 'You can only update leave types for your assigned organization'
        }
      }

      // Validate name uniqueness if name is being updated
      if (data.name && data.name.trim().length > 0) {
        const { data: duplicate } = await supabase
          .from('leave_types')
          .select('id')
          .eq('organization_id', existing.organization_id)
          .eq('name', data.name.trim())
          .neq('id', leaveTypeId)
          .single()

        if (duplicate) {
          return {
            success: false,
            message: `A leave type named "${data.name}" already exists`
          }
        }
      }

      // Validate max_days
      if (data.max_days_per_year !== undefined && data.max_days_per_year < 0) {
        return {
          success: false,
          message: 'Max days per year must be a positive number'
        }
      }

      // Prepare update data
      const updateData: Record<string, unknown> = {}
      if (data.name !== undefined) updateData.name = data.name.trim()
      if (data.max_days_per_year !== undefined) updateData.max_days_per_year = data.max_days_per_year
      if (data.max_days_per_month !== undefined) updateData.max_days_per_month = data.max_days_per_month
      if (data.carry_forward_allowed !== undefined) updateData.carry_forward_allowed = data.carry_forward_allowed
      if (data.max_carry_forward_days !== undefined) updateData.max_carry_forward_days = data.max_carry_forward_days
      if (data.is_encashable !== undefined) updateData.is_encashable = data.is_encashable
      if (data.probation_eligible !== undefined) updateData.probation_eligible = data.probation_eligible
      if (data.probation_months_required !== undefined) updateData.probation_months_required = data.probation_months_required
      if (data.requires_approval !== undefined) updateData.requires_approval = data.requires_approval
      if (data.is_active !== undefined) updateData.is_active = data.is_active
      // Short Leave fields
      if (data.is_short_leave !== undefined) updateData.is_short_leave = data.is_short_leave
      if (data.max_hours_per_leave !== undefined) updateData.max_hours_per_leave = data.max_hours_per_leave
      if (data.max_leaves_per_month !== undefined) updateData.max_leaves_per_month = data.max_leaves_per_month

      // Update leave type
      const { data: updated, error } = await supabase
        .from('leave_types')
        .update(updateData)
        .eq('id', leaveTypeId)
        .select()
        .single()

      if (error) {
        console.error('Error updating leave type:', error)
        return {
          success: false,
          message: `Failed to update leave type: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave type updated successfully',
        data: updated as LeaveType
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
      // Check permissions
      if (
        this.user.role !== 'organization' &&
        this.user.role !== 'administrator' &&
        this.user.role !== 'hr'
      ) {
        return {
          success: false,
          message: 'You do not have permission to deactivate leave types'
        }
      }

      // Get existing leave type to verify ownership
      const { data: existing, error: fetchError } = await supabase
        .from('leave_types')
        .select('organization_id')
        .eq('id', leaveTypeId)
        .single()

      if (fetchError || !existing) {
        return {
          success: false,
          message: 'Leave type not found'
        }
      }

      // Verify organization access
      if (this.user.role === 'organization' && this.user.id !== existing.organization_id) {
        return {
          success: false,
          message: 'You can only deactivate leave types for your own organization'
        }
      }

      if (this.user.role === 'hr' && this.user.organization_id !== existing.organization_id) {
        return {
          success: false,
          message: 'You can only deactivate leave types for your assigned organization'
        }
      }

      // Deactivate leave type
      const { data: updated, error } = await supabase
        .from('leave_types')
        .update({ is_active: false })
        .eq('id', leaveTypeId)
        .select()
        .single()

      if (error) {
        console.error('Error deactivating leave type:', error)
        return {
          success: false,
          message: `Failed to deactivate leave type: ${error.message}`
        }
      }

      return {
        success: true,
        message: 'Leave type deactivated successfully',
        data: updated as LeaveType
      }
    } catch (error) {
      console.error('Error in deactivateLeaveType:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to deactivate leave type'
      }
    }
  }

  /**
   * Permanently delete a leave type and all associated records (leave requests, leave balances).
   * This is a destructive operation that cannot be undone.
   */
  async deleteLeaveType(leaveTypeId: string): Promise<StandardResponse> {
    try {
      // Check permissions - only organization, administrator, and HR can delete
      if (
        this.user.role !== 'organization' &&
        this.user.role !== 'administrator' &&
        this.user.role !== 'hr'
      ) {
        return {
          success: false,
          message: 'You do not have permission to delete leave types. Only Organization/Admin/HR can perform this action.'
        }
      }

      // Get existing leave type to verify ownership
      const { data: existing, error: fetchError } = await supabase
        .from('leave_types')
        .select('organization_id, name')
        .eq('id', leaveTypeId)
        .single()

      if (fetchError || !existing) {
        return {
          success: false,
          message: 'Leave type not found'
        }
      }

      // Verify organization access
      if (this.user.role === 'organization' && this.user.id !== existing.organization_id) {
        return {
          success: false,
          message: 'You can only delete leave types for your own organization'
        }
      }

      if (this.user.role === 'hr' && this.user.organization_id !== existing.organization_id) {
        return {
          success: false,
          message: 'You can only delete leave types for your assigned organization'
        }
      }

      // Step 1: Delete all leave_requests referencing this leave type
      // (leave_requests has ON DELETE RESTRICT, so we must remove them first)
      const { error: requestsDeleteError } = await supabase
        .from('leave_requests')
        .delete()
        .eq('leave_type_id', leaveTypeId)

      if (requestsDeleteError) {
        console.error('Error deleting leave requests for leave type:', requestsDeleteError)
        return {
          success: false,
          message: `Failed to delete associated leave requests: ${requestsDeleteError.message}`
        }
      }

      // Step 2: Delete the leave type itself
      // (leave_balances has ON DELETE CASCADE, so they are removed automatically)
      const { error: deleteError } = await supabase
        .from('leave_types')
        .delete()
        .eq('id', leaveTypeId)

      if (deleteError) {
        console.error('Error deleting leave type:', deleteError)
        return {
          success: false,
          message: `Failed to delete leave type: ${deleteError.message}`
        }
      }

      return {
        success: true,
        message: `Leave type "${existing.name}" and all associated records have been permanently deleted.`
      }
    } catch (error) {
      console.error('Error in deleteLeaveType:', error)
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Failed to delete leave type'
      }
    }
  }
}
