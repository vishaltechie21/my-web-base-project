import { supabase } from '../config/database.js';
import type { 
  LeaveType, 
  LeaveRequest, 
  LeaveBalance, 
  LeaveRequestStatus,
  LeaveCalendarDay,
  Holiday,
  CreateHolidayData
} from '../types/hrms.js';

export class LeaveService {
  /**
   * Get leave types for organization
   */
  static async getLeaveTypes(organizationId: string, includeInactive = false): Promise<LeaveType[]> {
    let query = supabase
      .from('leave_types')
      .select('*')
      .eq('organization_id', organizationId)
      .order('name', { ascending: true });

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;

    if (error) throw error;
    return (data as LeaveType[]) || [];
  }

  /**
   * Create leave type
   */
  static async createLeaveType(organizationId: string, data: Partial<LeaveType>): Promise<LeaveType> {
    const { data: leaveType, error } = await supabase
      .from('leave_types')
      .insert({
        organization_id: organizationId,
        ...data,
        is_active: true,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return leaveType as LeaveType;
  }

  /**
   * Request leave
   */
  static async requestLeave(userId: string, data: {
    leave_type_id: string;
    start_date: string;
    end_date: string;
    reason: string;
  }): Promise<LeaveRequest> {
    // 1. Get user and organization context
    const { data: user } = await supabase.from('users').select('date_of_joining, organization_id').eq('id', userId).single();
    if (!user) throw new Error('User not found');

    // 2. Validate against joining date
    const startDate = new Date(data.start_date);
    const endDate = new Date(data.end_date);
    if (user.date_of_joining) {
      const joiningDate = new Date(user.date_of_joining);
      if (startDate < joiningDate) {
        throw new Error(`Cannot request leave before joining date (${new Date(user.date_of_joining).toLocaleDateString()})`);
      }
    }

    if (startDate > endDate) throw new Error('End date must be after start date');

    const timeDiff = endDate.getTime() - startDate.getTime();
    const totalDays = Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1;

    // 3. Check for overlapping requests
    const { data: overlapping } = await supabase
      .from('leave_requests')
      .select('id')
      .eq('user_id', userId)
      .neq('status', 'rejected')
      .lte('start_date', data.end_date)
      .gte('end_date', data.start_date)
      .maybeSingle();
    
    if (overlapping) throw new Error('Overlap with another leave request');

    // 4. Check balance
    const currentYear = new Date().getFullYear();
    const { data: balance } = await supabase
      .from('leave_balances')
      .select('allocated_days, used_days')
      .eq('user_id', userId)
      .eq('leave_type_id', data.leave_type_id)
      .eq('year', currentYear)
      .maybeSingle();

    if (balance) {
      const available = (balance.allocated_days || 0) - (balance.used_days || 0);
      if (available < totalDays) {
        throw new Error(`Insufficient leave balance. Available: ${available} days`);
      }
    } else {
        // Find default days
        const { data: type } = await supabase.from('leave_types').select('max_days_per_year').eq('id', data.leave_type_id).single();
        if (type && (type.max_days_per_year || 0) < totalDays) {
            throw new Error(`Insufficient leave balance. Max allowed: ${type.max_days_per_year} days`);
        }
    }

    const { data: leaveRequest, error } = await supabase
      .from('leave_requests')
      .insert({
        user_id: userId,
        leave_type_id: data.leave_type_id,
        start_date: data.start_date,
        end_date: data.end_date,
        total_days: totalDays,
        reason: data.reason,
        status: 'pending',
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return leaveRequest as LeaveRequest;
  }

  /**
   * Get leave requests with filters
   */
  static async getLeaveRequests(filters: {
    userId?: string;
    userIds?: string[];
    organizationId?: string;
    managerId?: string;
    hrManagerId?: string;
    status?: LeaveRequestStatus;
    startDate?: string;
    endDate?: string;
  }): Promise<LeaveRequest[]> {
    let query = supabase
      .from('leave_requests')
      .select(`
        *,
        leave_type:leave_types (*),
        user:users!leave_requests_user_id_fkey (id, name, email),
        approver:users!leave_requests_approved_by_fkey (id, name, email)
      `);

    if (filters.userId) {
      query = query.eq('user_id', filters.userId);
    } else if (filters.userIds && Array.isArray(filters.userIds) && filters.userIds.length > 0) {
      query = query.in('user_id', filters.userIds);
    } else if (filters.managerId) {
      // Get team members first
      const { data: members } = await supabase
        .from('users')
        .select('id')
        .or(`reporting_manager_id.eq.${filters.managerId},parent_id.eq.${filters.managerId}`);
      
      const ids = [filters.managerId, ...(members?.map(m => m.id) || [])];
      query = query.in('user_id', ids);
    } else if (filters.hrManagerId) {
      const { data: members } = await supabase
        .from('users')
        .select('id')
        .eq('hr_manager_id', filters.hrManagerId);
      
      const ids = [filters.hrManagerId, ...(members?.map(m => m.id) || [])];
      query = query.in('user_id', ids);
    } else if (filters.organizationId) {
      const { data: members } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', filters.organizationId);
      
      const ids = members?.map(m => m.id) || [];
      if (ids.length > 0) {
        query = query.in('user_id', ids);
      } else {
        return [];
      }
    }

    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.startDate) {
      query = query.gte('start_date', filters.startDate);
    }
    if (filters.endDate) {
      query = query.lte('end_date', filters.endDate);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data as LeaveRequest[]) || [];
  }

  /**
   * Approve leave
   */
  static async approveLeave(requestId: string, approverId: string): Promise<LeaveRequest> {
    const { data: leaveRequest, error: fetchError } = await supabase
      .from('leave_requests')
      .select('*')
      .eq('id', requestId)
      .single();

    if (fetchError || !leaveRequest) throw new Error('Leave request not found');
    if (leaveRequest.status !== 'pending') throw new Error('Request already processed');

    const { data, error } = await supabase
      .from('leave_requests')
      .update({
        status: 'approved',
        approved_by: approverId,
        approved_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) throw error;

    // Update balance
    const currentYear = new Date().getFullYear();
    const { data: balance } = await supabase
      .from('leave_balances')
      .select('*')
      .eq('user_id', leaveRequest.user_id)
      .eq('leave_type_id', leaveRequest.leave_type_id)
      .eq('year', currentYear)
      .maybeSingle();

    if (balance) {
      await supabase
        .from('leave_balances')
        .update({
          used_days: (balance.used_days || 0) + leaveRequest.total_days,
          updated_at: new Date().toISOString()
        })
        .eq('id', balance.id);
    } else {
      // Create if missing
      const { data: leaveType } = await supabase
        .from('leave_types')
        .select('max_days_per_year')
        .eq('id', leaveRequest.leave_type_id)
        .single();

      await supabase.from('leave_balances').insert({
        user_id: leaveRequest.user_id,
        leave_type_id: leaveRequest.leave_type_id,
        year: currentYear,
        allocated_days: leaveType?.max_days_per_year || 0,
        used_days: leaveRequest.total_days,
        carried_forward_days: 0,
        updated_at: new Date().toISOString()
      });
    }

    return data as LeaveRequest;
  }

  /**
   * Reject leave
   */
  static async rejectLeave(requestId: string, approverId: string, reason: string): Promise<LeaveRequest> {
    const { data, error } = await supabase
      .from('leave_requests')
      .update({
        status: 'rejected',
        approved_by: approverId,
        approved_at: new Date().toISOString(),
        rejection_reason: reason,
        updated_at: new Date().toISOString()
      })
      .eq('id', requestId)
      .select()
      .single();

    if (error) throw error;
    return data as LeaveRequest;
  }

  /**
   * Get leave balances
   */
  static async getLeaveBalances(userId: string, year: number): Promise<LeaveBalance[]> {
    const { data, error } = await supabase
      .from('leave_balances')
      .select('*, leave_type:leave_types (*)')
      .eq('user_id', userId)
      .eq('year', year);

    if (error) throw error;
    return (data as LeaveBalance[]) || [];
  }

  /**
   * Get leave calendar
   */
  static async getLeaveCalendar(organizationId: string, month: number, year: number): Promise<LeaveCalendarDay[]> {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}`;

    // Get all users in org
    const { data: users } = await supabase
      .from('users')
      .select('id')
      .eq('organization_id', organizationId);
    
    const userIds = users?.map(u => u.id) || [];
    if (userIds.length === 0) return [];

    // Get holidays
    const { data: holidays } = await supabase
      .from('holidays')
      .select('name, date')
      .eq('organization_id', organizationId)
      .lte('date', endDate)
      .gte('date', startDate);

    // Get leaves
    const { data: requests, error } = await supabase
      .from('leave_requests')
      .select('*, leave_type:leave_types (*), user:users (id, name)')
      .eq('status', 'approved')
      .in('user_id', userIds)
      .lte('start_date', endDate)
      .gte('end_date', startDate);

    if (error) throw error;

    const daysInMonth = new Date(year, month, 0).getDate();
    const calendar: LeaveCalendarDay[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayRequests = (requests || []).filter(r => {
        return dateStr >= r.start_date && dateStr <= r.end_date;
      });

      const holiday = (holidays || []).find(h => h.date === dateStr);

      calendar.push({
        date: dateStr,
        leave_requests: dayRequests as LeaveRequest[],
        is_holiday: !!holiday,
        holiday_name: holiday?.name
      });
    }

    return calendar;
  }

  /**
   * Update leave type
   */
  static async updateLeaveType(leaveTypeId: string, data: Partial<LeaveType>): Promise<LeaveType> {
    const { data: leaveType, error } = await supabase
      .from('leave_types')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', leaveTypeId)
      .select()
      .single();

    if (error) throw error;
    return leaveType as LeaveType;
  }

  /**
   * Deactivate leave type
   */
  static async deactivateLeaveType(leaveTypeId: string): Promise<LeaveType> {
    const { data: leaveType, error } = await supabase
      .from('leave_types')
      .update({
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', leaveTypeId)
      .select()
      .single();

    if (error) throw error;
    return leaveType as LeaveType;
  }

  /**
   * Initialize leave balances for a user
   */
  static async initializeLeaveBalances(userId: string, organizationId: string, year: number): Promise<LeaveBalance[]> {
    const { data: types } = await supabase.from('leave_types').select('*').eq('organization_id', organizationId).eq('is_active', true);
    if (!types || types.length === 0) return [];

    const balances: LeaveBalance[] = [];
    for (const type of types) {
      const { data: existing } = await supabase.from('leave_balances').select('id').eq('user_id', userId).eq('leave_type_id', type.id).eq('year', year).maybeSingle();
      if (!existing) {
        const { data: balance, error } = await supabase.from('leave_balances').insert({
          user_id: userId,
          leave_type_id: type.id,
          year,
          allocated_days: type.max_days_per_year || 0,
          used_days: 0,
          carried_forward_days: 0,
          updated_at: new Date().toISOString()
        }).select().single();
        if (balance) balances.push(balance as LeaveBalance);
      }
    }
    return balances;
  }

  /**
   * Override leave balance
   */
  static async overrideLeaveBalance(userId: string, leaveTypeId: string, year: number, data: { allocated_days: number, used_days: number, carried_forward_days: number }): Promise<LeaveBalance> {
     const { data: existing } = await supabase.from('leave_balances').select('id').eq('user_id', userId).eq('leave_type_id', leaveTypeId).eq('year', year).maybeSingle();
     
     if (existing) {
       const { data: result, error } = await supabase.from('leave_balances').update({
         ...data,
         updated_at: new Date().toISOString()
       }).eq('id', existing.id).select().single();
       if (error) throw error;
       return result as LeaveBalance;
     } else {
       const { data: balance, error } = await supabase.from('leave_balances').insert({
         user_id: userId,
         leave_type_id: leaveTypeId,
         year,
         ...data,
         updated_at: new Date().toISOString()
       }).select().single();
       if (error) throw error;
       return balance as LeaveBalance;
     }
  }

  /**
   * Get holidays
   */
  static async getHolidays(organizationId: string, startDate?: string, endDate?: string): Promise<Holiday[]> {
    let query = supabase
      .from('holidays')
      .select(`
        *,
        created_by_user:users!holidays_created_by_fkey(id, name, email)
      `)
      .eq('organization_id', organizationId)
      .order('date', { ascending: true });

    if (startDate) query = query.gte('date', startDate);
    if (endDate) query = query.lte('date', endDate);

    const { data, error } = await query;
    if (error) throw error;
    return (data as Holiday[]) || [];
  }

  /**
   * Create holiday
   */
  static async createHoliday(organizationId: string, createdBy: string, data: CreateHolidayData): Promise<Holiday> {
    const { data: holiday, error } = await supabase
      .from('holidays')
      .insert({
        organization_id: organizationId,
        created_by: createdBy,
        ...data,
        updated_at: new Date().toISOString()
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
   * Update holiday
   */
  static async updateHoliday(holidayId: string, data: Partial<CreateHolidayData>): Promise<Holiday> {
    const { data: holiday, error } = await supabase
      .from('holidays')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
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
   * Delete holiday
   */
  static async deleteHoliday(holidayId: string): Promise<void> {
    const { error } = await supabase.from('holidays').delete().eq('id', holidayId);
    if (error) throw error;
  }
}
