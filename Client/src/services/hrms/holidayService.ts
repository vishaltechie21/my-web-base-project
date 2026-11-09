import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type { Holiday, CreateHolidayData } from '../../types/hrms'

export class HolidayService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Get holidays for an organization
   */
  async getHolidays(organizationId: string, startDate?: Date, endDate?: Date): Promise<Holiday[]> {
    try {
      const params = new URLSearchParams()
      params.append('organizationId', organizationId)
      if (startDate) {
        params.append('startDate', startDate.toISOString().split('T')[0])
      }
      if (endDate) {
        params.append('endDate', endDate.toISOString().split('T')[0])
      }

      const response = await fetch(`${API_BASE_URL}/api/leaves/holidays?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch holidays')
      }

      const result = await response.json()
      return (result.data || []) as Holiday[]
    } catch (error) {
      console.error('Error in getHolidays:', error)
      throw error
    }
  }

  /**
   * Create a new holiday
   */
  async createHoliday(organizationId: string, data: CreateHolidayData): Promise<Holiday> {
    try {
      // Permission check handled by backend as well, but keeping frontend logic for UX
      if (this.user.role !== 'organization' && this.user.role !== 'hr' && this.user.role !== 'administrator') {
        throw new Error('You do not have permission to create holidays')
      }

      const response = await fetch(`${API_BASE_URL}/api/leaves/holidays`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organizationId,
          ...data
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to create holiday')
      }

      const result = await response.json()
      return result.data as Holiday
    } catch (error) {
      console.error('Error in createHoliday:', error)
      throw error
    }
  }

  /**
   * Update an existing holiday
   */
  async updateHoliday(holidayId: string, data: Partial<CreateHolidayData>): Promise<Holiday> {
    try {
      if (this.user.role !== 'organization' && this.user.role !== 'hr' && this.user.role !== 'administrator') {
        throw new Error('You do not have permission to update holidays')
      }

      const response = await fetch(`${API_BASE_URL}/api/leaves/holidays/${holidayId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update holiday')
      }

      const result = await response.json()
      return result.data as Holiday
    } catch (error) {
      console.error('Error in updateHoliday:', error)
      throw error
    }
  }

  /**
   * Delete a holiday
   */
  async deleteHoliday(holidayId: string): Promise<void> {
    try {
      if (this.user.role !== 'organization' && this.user.role !== 'hr' && this.user.role !== 'administrator') {
        throw new Error('You do not have permission to delete holidays')
      }

      const response = await fetch(`${API_BASE_URL}/api/leaves/holidays/${holidayId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to delete holiday')
      }
    } catch (error) {
      console.error('Error in deleteHoliday:', error)
      throw error
    }
  }
}
