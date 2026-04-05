import { supabase } from '../config/database.js';
import type { Holiday, CreateHolidayData } from '../types/hrms.js';

export class HolidayService {
  /**
   * Get holidays for an organization
   */
  static async getHolidays(
    organizationId: string,
    startDate?: string,
    endDate?: string
  ): Promise<Holiday[]> {
    let query = supabase
      .from('holidays')
      .select(`
        *,
        created_by_user:users!holidays_created_by_fkey(id, name, email)
      `)
      .eq('organization_id', organizationId)
      .order('date', { ascending: true });

    if (startDate) {
      query = query.gte('date', startDate);
    }

    if (endDate) {
      query = query.lte('date', endDate);
    }

    const { data, error } = await query;

    if (error) throw error;
    return (data as Holiday[]) || [];
  }

  /**
   * Create a new holiday
   */
  static async createHoliday(
    organizationId: string,
    userId: string,
    data: CreateHolidayData
  ): Promise<Holiday> {
    const { data: holiday, error } = await supabase
      .from('holidays')
      .insert({
        organization_id: organizationId,
        name: data.name,
        date: data.date,
        description: data.description || null,
        is_recurring: data.is_recurring || false,
        created_by: userId
      })
      .select(`
        *,
        created_by_user:users!holidays_created_by_fkey(id, name, email)
      `)
      .single();

    if (error) throw error;
    return holiday as Holiday;
  }

  /**
   * Update an existing holiday
   */
  static async updateHoliday(
    holidayId: string,
    data: Partial<CreateHolidayData>
  ): Promise<Holiday> {
    const updateData: Record<string, unknown> = {
      updated_at: new Date().toISOString()
    };

    if (data.name !== undefined) updateData.name = data.name;
    if (data.date !== undefined) updateData.date = data.date;
    if (data.description !== undefined) updateData.description = data.description || null;
    if (data.is_recurring !== undefined) updateData.is_recurring = data.is_recurring;

    const { data: holiday, error } = await supabase
      .from('holidays')
      .update(updateData)
      .eq('id', holidayId)
      .select(`
        *,
        created_by_user:users!holidays_created_by_fkey(id, name, email)
      `)
      .single();

    if (error) throw error;
    return holiday as Holiday;
  }

  /**
   * Delete a holiday
   */
  static async deleteHoliday(holidayId: string): Promise<void> {
    const { error } = await supabase.from('holidays').delete().eq('id', holidayId);
    if (error) throw error;
  }

  /**
   * Get holiday by ID
   */
  static async getHolidayById(holidayId: string): Promise<Holiday | null> {
    const { data, error } = await supabase
      .from('holidays')
      .select(`
        *,
        created_by_user:users!holidays_created_by_fkey(id, name, email)
      `)
      .eq('id', holidayId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null; // Not found
      throw error;
    }
    return data as Holiday;
  }
}