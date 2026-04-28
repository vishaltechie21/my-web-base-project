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
    // Short Leave fields
    sl_date?: string;
    sl_start_time?: string;
  }): Promise<LeaveRequest> {
    // 1. Get user and organization context
    const { data: user } = await supabase
      .from('users')
      .select('id, name, email, role, date_of_joining, organization_id, preferences')
      .eq('id', userId)
      .single();
    
    if (!user) throw new Error('User not found');

    // Fetch leave type info
    const { data: leaveType } = await supabase
      .from('leave_types')
      .select('*')
      .eq('id', data.leave_type_id)
      .single();

    if (!leaveType) throw new Error('Leave type not found');

    // 2. Probation eligibility check
    if (leaveType.probation_eligible === false) {
      const isProbation = user.preferences && (user.preferences as any).is_probation === true;
      const probationMonthsRequired = leaveType.probation_months_required || 3;

      if (isProbation) {
        throw new Error(`${leaveType.name} is not available during probation period. You need to complete ${probationMonthsRequired} months of service.`);
      }

      if (user.date_of_joining && probationMonthsRequired > 0) {
        const joiningDate = new Date(user.date_of_joining);
        const eligibleDate = new Date(joiningDate);
        eligibleDate.setMonth(eligibleDate.getMonth() + probationMonthsRequired);

        if (new Date() < eligibleDate) {
          throw new Error(`${leaveType.name} requires ${probationMonthsRequired} months of service.`);
        }
      }
    }

    // 3. Short Leave Path
    if (leaveType.is_short_leave) {
      return await this.requestShortLeave(userId, data, leaveType as LeaveType);
    }

    // 4. Regular Leave Path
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

    // 5. Overlap Check
    const { data: overlapping } = await supabase
      .from('leave_requests')
      .select('id')
      .eq('user_id', userId)
      .neq('status', 'rejected')
      .lte('start_date', data.end_date)
      .gte('end_date', data.start_date)
      .maybeSingle();
    
    if (overlapping) throw new Error('Overlap with another leave request');

    // 6. Monthly limit check
    if (leaveType.max_days_per_month && leaveType.max_days_per_month > 0) {
      const reqMonth = startDate.getMonth();
      const reqYear = startDate.getFullYear();
      const monthStart = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-01`;
      const monthEndStr = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-${new Date(reqYear, reqMonth + 1, 0).getDate()}`;

      const { data: monthlyRequests } = await supabase
        .from('leave_requests')
        .select('total_days')
        .eq('user_id', userId)
        .eq('leave_type_id', data.leave_type_id)
        .in('status', ['pending', 'approved'])
        .gte('start_date', monthStart)
        .lte('start_date', monthEndStr);

      const usedThisMonth = (monthlyRequests || []).reduce((sum, r) => sum + (r.total_days || 0), 0);
      if (usedThisMonth + totalDays > leaveType.max_days_per_month) {
        throw new Error(`Monthly limit reached for ${leaveType.name}. Max ${leaveType.max_days_per_month} days/month.`);
      }
    }

    // 7. Check balance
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
      if (leaveType.max_days_per_year && leaveType.max_days_per_year < totalDays) {
        throw new Error(`Insufficient leave balance. Max allowed: ${leaveType.max_days_per_year} days`);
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
        is_short_leave: false,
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
        .select('max_days_per_year, is_short_leave, max_leaves_per_month')
        .eq('id', leaveRequest.leave_type_id)
        .single();

      const allocDays = leaveType?.is_short_leave 
        ? (leaveType.max_leaves_per_month || 0) * 12
        : (leaveType?.max_days_per_year || 0);

      await supabase.from('leave_balances').insert({
        user_id: leaveRequest.user_id,
        leave_type_id: leaveRequest.leave_type_id,
        year: currentYear,
        allocated_days: allocDays,
        used_days: leaveRequest.total_days,
        carried_forward_days: 0,
        updated_at: new Date().toISOString()
      });
    }

    // ===== SHORT LEAVE AUTO-CHECKOUT LOGIC =====
    if (leaveRequest.is_short_leave && leaveRequest.sl_date && leaveRequest.sl_start_time && leaveRequest.sl_hours) {
      await this.handleSlAutoCheckout(
        leaveRequest.user_id,
        leaveRequest.sl_date,
        leaveRequest.sl_start_time,
        leaveRequest.sl_hours
      );
    }

    return data as LeaveRequest;
  }

  /**
   * Internal: Request Short Leave (SL)
   */
  private static async requestShortLeave(
    userId: string,
    data: any,
    leaveType: LeaveType
  ): Promise<LeaveRequest> {
    if (!data.sl_date) throw new Error('Leave date is required for Short Leave');
    if (!data.sl_start_time) throw new Error('Start time is required for Short Leave');
    if (!leaveType.max_hours_per_leave || leaveType.max_hours_per_leave <= 0) {
      throw new Error('Short Leave type is not configured properly (max hours per leave is missing)');
    }

    // Check employee's shift
    const { data: user } = await supabase
      .from('users')
      .select('shift_id')
      .eq('id', userId)
      .single();
    
    let shift = null;
    if (user?.shift_id) {
      const { data: shiftData } = await supabase
        .from('working_shifts')
        .select('*')
        .eq('id', user.shift_id)
        .single();
      shift = shiftData;
    }

    let slHours = leaveType.max_hours_per_leave || 0;

    if (shift) {
      const [slH, slM] = data.sl_start_time.split(':').map(Number);
      const [shiftEndH, shiftEndM] = shift.end_time.split(':').map(Number);

      const slMinutes = (slH || 0) * 60 + (slM || 0);
      const shiftEndMinutes = (shiftEndH || 0) * 60 + (shiftEndM || 0);

      const remainingShiftMinutes = shiftEndMinutes - slMinutes;
      if (remainingShiftMinutes <= 0) {
        throw new Error('No shift time remaining after the selected start time');
      }

      slHours = Math.min(leaveType.max_hours_per_leave || 0, remainingShiftMinutes / 60);
    }

    // Monthly SL limit check
    if (leaveType.max_leaves_per_month && leaveType.max_leaves_per_month > 0) {
      const slDate = new Date(data.sl_date);
      const reqMonth = slDate.getMonth();
      const reqYear = slDate.getFullYear();
      const monthStart = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-01`;
      const monthEndStr = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-${new Date(reqYear, reqMonth + 1, 0).getDate()}`;

      const { data: monthlySlRequests } = await supabase
        .from('leave_requests')
        .select('id')
        .eq('user_id', userId)
        .eq('leave_type_id', leaveType.id)
        .eq('is_short_leave', true)
        .in('status', ['pending', 'approved'])
        .gte('sl_date', monthStart)
        .lte('sl_date', monthEndStr);

      if (leaveType.max_leaves_per_month && (monthlySlRequests || []).length >= leaveType.max_leaves_per_month) {
        throw new Error(`Monthly SL limit reached (${leaveType.max_leaves_per_month}).`);
      }
    }

    // Insert SL request
    const { data: leaveRequest, error } = await supabase
      .from('leave_requests')
      .insert({
        user_id: userId,
        leave_type_id: leaveType.id,
        start_date: data.sl_date,
        end_date: data.sl_date,
        total_days: 1,
        reason: data.reason,
        status: 'pending',
        is_short_leave: true,
        sl_date: data.sl_date,
        sl_start_time: data.sl_start_time,
        sl_hours: slHours,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return leaveRequest as LeaveRequest;
  }

  /**
   * Handle auto-checkout for approved Short Leave
   */
  private static async handleSlAutoCheckout(
    userId: string,
    slDate: string,
    slStartTime: string,
    slHours: number
  ): Promise<void> {
    try {
      // Find existing attendance for that date
      const { data: attendance } = await supabase
        .from('attendance')
        .select('*')
        .eq('user_id', userId)
        .eq('date', slDate)
        .maybeSingle();

      if (!attendance) return; // No attendance record to update

      // If already has checkout, don't overwrite if it's earlier than SL start
      if (attendance.check_out_time) {
        const existingCheckout = new Date(attendance.check_out_time);
        const slStart = new Date(`${slDate}T${slStartTime}:00`);
        if (existingCheckout < slStart) return;
      }

      // Perform auto-checkout at SL start time
      const checkoutTime = new Date(`${slDate}T${slStartTime}:00`).toISOString();
      
      await supabase
        .from('attendance')
        .update({
          check_out_time: checkoutTime,
          remarks: (attendance.remarks ? attendance.remarks + ' ' : '') + `[SL Auto-Checkout: ${slHours}h]`,
          updated_at: new Date().toISOString()
        })
        .eq('id', attendance.id);

    } catch (error) {
      console.error('Error in handleSlAutoCheckout:', error);
    }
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
