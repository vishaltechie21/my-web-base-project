import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { CreateShiftData, ShiftRemarkType, UpdateShiftData, WorkingShift } from '../../types/hrms'

export class ShiftService {
  constructor(private user: CrmUserProfile) {}

  private getHeaders() {
    return {
      ...getAuthHeaders(),
      'Content-Type': 'application/json'
    }
  }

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
      const response = await fetch(`${API_BASE_URL}/api/working-shifts/${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch shifts')
      }

      const result = await response.json()
      return (result.data as WorkingShift[]) || []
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
      const response = await fetch(`${API_BASE_URL}/api/working-shifts/shift/${shiftId}`, {
        headers: this.getHeaders()
      })

      if (response.status === 404) return null

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch shift')
      }

      const result = await response.json()
      return result.data as WorkingShift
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
      const response = await fetch(`${API_BASE_URL}/api/working-shifts`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organization_id: organizationId,
          ...data,
          created_by: this.user.id
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to create shift')
      }

      const result = await response.json()
      return result.data as WorkingShift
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
      const response = await fetch(`${API_BASE_URL}/api/working-shifts/${shiftId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update shift')
      }

      const result = await response.json()
      return result.data as WorkingShift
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
      const response = await fetch(`${API_BASE_URL}/api/working-shifts/${shiftId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to delete shift')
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
      const response = await fetch(`${API_BASE_URL}/api/working-shifts/assign`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          employeeId,
          shiftId
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to assign shift')
      }
    } catch (error) {
      console.error('Error in assignShiftToEmployee:', error)
      throw error
    }
  }

  /**
   * Compute the attendance remark based on check-in time and shift definition.
   */
  static computeShiftRemark(
    checkInTime: Date,
    shift: WorkingShift
  ): ShiftRemarkType | string {
    const [startH, startM] = shift.start_time.split(':').map(Number)
    const shiftStart = new Date(checkInTime)
    shiftStart.setHours(startH ?? 0, startM ?? 0, 0, 0)

    const diffInMinutes = (checkInTime.getTime() - shiftStart.getTime()) / (1000 * 60)

    if (diffInMinutes > shift.grace_minutes) {
      return 'Arrived Late'
    } else if (diffInMinutes < 0) {
      return 'Arrived Early'
    } else {
      return 'Arrived On Time'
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
   */
  static calculateLatePenalty(lateDays: number, shift: WorkingShift): number {
    const penaltyCount = Math.floor(lateDays / 3)
    const halfShiftHours = ShiftService.getShiftDurationHours(shift) / 2
    return penaltyCount * halfShiftHours
  }
}
