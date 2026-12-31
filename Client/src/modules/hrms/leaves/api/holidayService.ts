import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import { queryClient } from '@core/http/queryClient'
import type { CrmUserProfile } from '@shared/types/user'
import type { Holiday, CreateHolidayData } from '@hrms/types'

/** After a change, the attendance screens ask for the holidays again. */
const holidaysChanged = () => void queryClient.invalidateQueries({ queryKey: ['hrms', 'holidays'] })

export class HolidayService {
  constructor(private user: CrmUserProfile) { }

  static buildFixedHolidaysForYear(year: number, organizationId: string): Holiday[] {
    const fixedHolidayDefinitions = [
      { name: 'Republic Day', month: 1, day: 26 },
      { name: 'Independence Day', month: 8, day: 15 },
      { name: 'Gandhi Jayanti', month: 10, day: 2 },
    ]

    return fixedHolidayDefinitions.map((holiday) => {
      const month = String(holiday.month).padStart(2, '0')
      const day = String(holiday.day).padStart(2, '0')
      const date = `${year}-${month}-${day}`

      return {
        id: `fixed-${organizationId}-${date}`,
        organization_id: organizationId,
        name: holiday.name,
        date,
        description: 'Fixed public holiday (all employees)',
        is_recurring: true,
        created_by: 'system-fixed',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
    })
  }

  static mergeWithFixedHolidays(
    orgHolidays: Holiday[],
    years: number[],
    organizationId: string
  ): Holiday[] {
    const uniqueYears = Array.from(new Set(years))
    const fixedHolidays = uniqueYears.flatMap((yr) =>
      HolidayService.buildFixedHolidaysForYear(yr, organizationId)
    )
    const orgDates = new Set(orgHolidays.map((h) => h.date))
    return [
      ...orgHolidays,
      ...fixedHolidays.filter((h) => !orgDates.has(h.date)),
    ].sort((a, b) => a.date.localeCompare(b.date))
  }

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
      holidaysChanged()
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
      holidaysChanged()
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
      holidaysChanged()
    } catch (error) {
      console.error('Error in deleteHoliday:', error)
      throw error
    }
  }
}
