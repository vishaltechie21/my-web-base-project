import { supabase } from '../lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { Database } from '../../supabase/types/database.types'
import type {
  WorkingShift,
  CreateShiftData,
  UpdateShiftData,
  ShiftRemarkType
} from '../types/hrms'

export class ShiftService {
  constructor(private user: CrmUserProfile) {}

  /**
   * Check if user has permission to manage shifts (admin, organization, hr)
   */
  private canManageShifts(): boolean {
    return (
      this.user.role === 'administrator' ||
      this.user.role === 'organization' ||
      this.user.role === 'hr'
    )
  }

  /**
   * Get all shifts for an organization
   */
  async getShifts(organizationId: string): Promise<WorkingShift[]> {
    try {
      const { data, error } = await supabase
        .from('working_shifts')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching shifts:', error)
        throw new Error(`Failed to fetch shifts: ${error.message}`)
      }

      return (data as WorkingShift[]) || []
    } catch (error) {
      console.error('Error in getShifts:', error)
      throw error
    }
  }

  /**
   * Get a single shift by ID
   */
  async getShiftById(shiftId: string): Promise<WorkingShift | null> {
    try {
      const { data, error } = await supabase
        .from('working_shifts')
        .select('*')
        .eq('id', shiftId)
        .single()

      if (error) {
        if (error.code === 'PGRST116') return null // Not found
        console.error('Error fetching shift:', error)
        throw new Error(`Failed to fetch shift: ${error.message}`)
      }

      return data as WorkingShift
    } catch (error) {
      console.error('Error in getShiftById:', error)
      throw error
    }
  }

  /**
   * Create a new shift
   */
  async createShift(
    organizationId: string,
    data: CreateShiftData
  ): Promise<WorkingShift> {
    if (!this.canManageShifts()) {
      throw new Error('You do not have permission to create shifts')
    }

    try {
      const { data: created, error } = await supabase
        .from('working_shifts')
        .insert({
          organization_id: organizationId,
          shift_name: data.shift_name,
          start_time: data.start_time,
          end_time: data.end_time,
          grace_minutes: data.grace_minutes,
          created_by: this.user.id
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating shift:', error)
        throw new Error(`Failed to create shift: ${error.message}`)
      }

      return created as WorkingShift
    } catch (error) {
      console.error('Error in createShift:', error)
      throw error
    }
  }

  /**
   * Update an existing shift
   */
  async updateShift(
    shiftId: string,
    data: UpdateShiftData
  ): Promise<WorkingShift> {
    if (!this.canManageShifts()) {
      throw new Error('You do not have permission to update shifts')
    }

    try {
      const updatePayload: Database['public']['Tables']['working_shifts']['Update'] = {}
      if (data.shift_name !== undefined) updatePayload.shift_name = data.shift_name
      if (data.start_time !== undefined) updatePayload.start_time = data.start_time
      if (data.end_time !== undefined) updatePayload.end_time = data.end_time
      if (data.grace_minutes !== undefined) updatePayload.grace_minutes = data.grace_minutes
      updatePayload.updated_at = new Date().toISOString()

      const { data: updated, error } = await supabase
        .from('working_shifts')
        .update(updatePayload)
        .eq('id', shiftId)
        .select()
        .single()

      if (error) {
        console.error('Error updating shift:', error)
        throw new Error(`Failed to update shift: ${error.message}`)
      }

      return updated as WorkingShift
    } catch (error) {
      console.error('Error in updateShift:', error)
      throw error
    }
  }

  /**
   * Delete a shift
   */
  async deleteShift(shiftId: string): Promise<void> {
    if (!this.canManageShifts()) {
      throw new Error('You do not have permission to delete shifts')
    }

    try {
      // First, unassign this shift from all employees
      const { error: unassignError } = await supabase
        .from('users')
        .update({ shift_id: null })
        .eq('shift_id', shiftId)

      if (unassignError) {
        console.error('Error unassigning shift from employees:', unassignError)
        // Continue with deletion anyway
      }

      const { error } = await supabase
        .from('working_shifts')
        .delete()
        .eq('id', shiftId)

      if (error) {
        console.error('Error deleting shift:', error)
        throw new Error(`Failed to delete shift: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deleteShift:', error)
      throw error
    }
  }

  /**
   * Assign a shift to an employee
   */
  async assignShiftToEmployee(
    employeeId: string,
    shiftId: string | null
  ): Promise<void> {
    if (!this.canManageShifts()) {
      throw new Error('You do not have permission to assign shifts')
    }

    try {
      const { error } = await supabase
        .from('users')
        .update({ shift_id: shiftId, updated_at: new Date().toISOString() })
        .eq('id', employeeId)

      if (error) {
        console.error('Error assigning shift:', error)
        throw new Error(`Failed to assign shift: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in assignShiftToEmployee:', error)
      throw error
    }
  }

  /**
   * Compute the attendance remark based on check-in time and shift definition.
   * - Before shift start → 'Arrived Early'
   * - Between shift start and shift start + grace → 'Arrived On Time'
   * - After shift start + grace → 'Arrived Late'
   */
  static computeShiftRemark(
    checkInTime: Date,
    shift: WorkingShift
  ): ShiftRemarkType {
    const [shiftHours, shiftMinutes] = shift.start_time.split(':').map(Number)

    // Build a date for the shift start on the same day as check-in
    const shiftStart = new Date(checkInTime)
    shiftStart.setHours(shiftHours ?? 0, shiftMinutes ?? 0, 0, 0)

    // Grace period end
    const graceEnd = new Date(shiftStart.getTime() + shift.grace_minutes * 60 * 1000)

    if (checkInTime < shiftStart) {
      return 'Arrived Early'
    } else if (checkInTime <= graceEnd) {
      return 'Arrived On Time'
    } else {
      return 'Arrived Late'
    }
  }

  /**
   * Calculate shift duration in hours
   */
  static getShiftDurationHours(shift: WorkingShift): number {
    const [startH, startM] = shift.start_time.split(':').map(Number)
    const [endH, endM] = shift.end_time.split(':').map(Number)
    const startMinutes = (startH ?? 0) * 60 + (startM ?? 0)
    const endMinutes = (endH ?? 0) * 60 + (endM ?? 0)
    return (endMinutes - startMinutes) / 60
  }

  /**
   * Calculate late penalty hours.
   * For every 3 times late, deduct half the shift's duration.
   */
  static calculateLatePenalty(lateDays: number, shift: WorkingShift): number {
    const penaltyCount = Math.floor(lateDays / 3)
    const halfShiftHours = ShiftService.getShiftDurationHours(shift) / 2
    return penaltyCount * halfShiftHours
  }
}
