import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type { Holiday, CreateHolidayData } from '../types/hrms'

export class HolidayService {
  constructor(private user: CrmUserProfile) {}

  /**
   * Get holidays for an organization
   */
  async getHolidays(organizationId: string, startDate?: Date, endDate?: Date): Promise<Holiday[]> {
    try {
      let query = supabase
        .from('holidays')
        .select(`
          *,
          created_by_user:users!holidays_created_by_fkey(id, name, email)
        `)
        .eq('organization_id', organizationId)
        .order('date', { ascending: true })

      if (startDate) {
        query = query.gte('date', startDate.toISOString().split('T')[0])
      }

      if (endDate) {
        query = query.lte('date', endDate.toISOString().split('T')[0])
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching holidays:', error)
        throw new Error(`Failed to fetch holidays: ${error.message}`)
      }

      return (data || []).map((row: Record<string, unknown>) => ({
        id: row.id as string,
        organization_id: row.organization_id as string,
        name: row.name as string,
        date: row.date as string,
        description: row.description as string | undefined,
        is_recurring: row.is_recurring as boolean,
        created_by: row.created_by as string,
        created_at: row.created_at as string,
        updated_at: row.updated_at as string,
        created_by_user: row.created_by_user
          ? {
              id: (row.created_by_user as Record<string, unknown>).id as string,
              name: (row.created_by_user as Record<string, unknown>).name as string,
              email: (row.created_by_user as Record<string, unknown>).email as string
            }
          : undefined
      })) as Holiday[]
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
      // Check permissions - only organization and HR can create holidays
      if (this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to create holidays')
      }

      // Verify organization access for HR
      if (this.user.role === 'hr' && this.user.organization_id !== organizationId) {
        throw new Error('You do not have permission to create holidays for this organization')
      }

      const { data: holiday, error } = await supabase
        .from('holidays')
        .insert({
          organization_id: organizationId,
          name: data.name,
          date: data.date,
          description: data.description || null,
          is_recurring: data.is_recurring || false,
          created_by: this.user.id
        })
        .select(`
          *,
          created_by_user:users!holidays_created_by_fkey(id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error creating holiday:', error)
        throw new Error(`Failed to create holiday: ${error.message}`)
      }

      return {
        id: holiday.id,
        organization_id: holiday.organization_id,
        name: holiday.name,
        date: holiday.date,
        description: holiday.description,
        is_recurring: holiday.is_recurring,
        created_by: holiday.created_by,
        created_at: holiday.created_at,
        updated_at: holiday.updated_at,
        created_by_user: holiday.created_by_user
          ? {
              id: holiday.created_by_user.id,
              name: holiday.created_by_user.name,
              email: holiday.created_by_user.email
            }
          : undefined
      }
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
      // Check permissions
      if (this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to update holidays')
      }

      // Get holiday to verify organization access
      const { data: existingHoliday, error: fetchError } = await supabase
        .from('holidays')
        .select('organization_id')
        .eq('id', holidayId)
        .single()

      if (fetchError || !existingHoliday) {
        throw new Error('Holiday not found')
      }

      // Verify organization access for HR
      if (this.user.role === 'hr' && this.user.organization_id !== existingHoliday.organization_id) {
        throw new Error('You do not have permission to update this holiday')
      }

      const updateData: Record<string, unknown> = {
        updated_at: new Date().toISOString()
      }

      if (data.name !== undefined) updateData.name = data.name
      if (data.date !== undefined) updateData.date = data.date
      if (data.description !== undefined) updateData.description = data.description || null
      if (data.is_recurring !== undefined) updateData.is_recurring = data.is_recurring

      const { data: holiday, error } = await supabase
        .from('holidays')
        .update(updateData)
        .eq('id', holidayId)
        .select(`
          *,
          created_by_user:users!holidays_created_by_fkey(id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error updating holiday:', error)
        throw new Error(`Failed to update holiday: ${error.message}`)
      }

      return {
        id: holiday.id,
        organization_id: holiday.organization_id,
        name: holiday.name,
        date: holiday.date,
        description: holiday.description,
        is_recurring: holiday.is_recurring,
        created_by: holiday.created_by,
        created_at: holiday.created_at,
        updated_at: holiday.updated_at,
        created_by_user: holiday.created_by_user
          ? {
              id: holiday.created_by_user.id,
              name: holiday.created_by_user.name,
              email: holiday.created_by_user.email
            }
          : undefined
      }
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
      // Check permissions
      if (this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to delete holidays')
      }

      // Get holiday to verify organization access
      const { data: existingHoliday, error: fetchError } = await supabase
        .from('holidays')
        .select('organization_id')
        .eq('id', holidayId)
        .single()

      if (fetchError || !existingHoliday) {
        throw new Error('Holiday not found')
      }

      // Verify organization access for HR
      if (this.user.role === 'hr' && this.user.organization_id !== existingHoliday.organization_id) {
        throw new Error('You do not have permission to delete this holiday')
      }

      const { error } = await supabase.from('holidays').delete().eq('id', holidayId)

      if (error) {
        console.error('Error deleting holiday:', error)
        throw new Error(`Failed to delete holiday: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deleteHoliday:', error)
      throw error
    }
  }
}

