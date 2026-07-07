import { supabase } from "../config/database.js";
import { HierarchyService } from "../authorization/HierarchyService.js";
import {
  excludeHrmsTeamOnlyFromIds,
  isHrmsTeamOnlyUser,
} from "../authorization/hrmsTeamOnly.js";
import type { 
  LeaveType, 
  LeaveRequest, 
  LeaveBalance, 
  LeaveRequestStatus,
  LeaveCalendarDay,
  Holiday,
  CreateHolidayData
} from "../types/hrms.js";

export class LeaveService {
  /**
   * Get leave types for organization
   */
  static async getLeaveTypes(organizationId: string, includeInactive = false): Promise<LeaveType[]> {
    let query = supabase
      .from("leave_types")
      .select("*")
      .eq("organization_id", organizationId)
      .order("name", { ascending: true });

    if (!includeInactive) {
      query = query.eq("is_active", true);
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
      .from("leave_types")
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
    sl_date?: string;
    sl_start_time?: string;
  }): Promise<LeaveRequest> {
    const { data: user } = await supabase
      .from("users")
      .select("id, name, email, role, date_of_joining, organization_id, preferences, hrms_team_only")
      .eq("id", userId)
      .single();
    
    if (!user) throw new Error("User not found");
    if (isHrmsTeamOnlyUser(user)) {
      throw new Error("Personal leave requests are disabled for this account");
    }

    const { data: leaveType } = await supabase
      .from("leave_types")
      .select("*")
      .eq("id", data.leave_type_id)
      .single();

    if (!leaveType) throw new Error("Leave type not found");

    if (leaveType.probation_eligible === false) {
      const isProbation = user.preferences && (user.preferences as any).is_probation === true;
      const probationMonthsRequired = leaveType.probation_months_required || 3;

      if (isProbation) {
        throw new Error(`${leaveType.name} is not available during probation period.`);
      }

      if (user.date_of_joining) {
        const joiningDate = new Date(user.date_of_joining);
        const eligibleDate = new Date(joiningDate);
        eligibleDate.setMonth(eligibleDate.getMonth() + probationMonthsRequired);

        if (new Date() < eligibleDate) {
          throw new Error(`${leaveType.name} requires ${probationMonthsRequired} months of service.`);
        }
      }
    }

    if (leaveType.is_short_leave) {
      return await this.requestShortLeave(userId, data, leaveType as LeaveType);
    }

    const startDate = new Date(data.start_date);
    const endDate = new Date(data.end_date);
    
    if (user.date_of_joining) {
      const joiningDate = new Date(user.date_of_joining);
      if (startDate < joiningDate) {
        throw new Error(`Cannot request leave before joining date.`);
      }
    }

    if (startDate > endDate) throw new Error("End date must be after start date");

    const timeDiff = endDate.getTime() - startDate.getTime();
    const totalDays = Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1;

    const { data: overlapping } = await supabase
      .from("leave_requests")
      .select("id")
      .eq("user_id", userId)
      .neq("status", "rejected")
      .lte("start_date", data.end_date)
      .gte("end_date", data.start_date)
      .maybeSingle();
    
    if (overlapping) throw new Error("Overlap with another leave request");

    if (leaveType.max_days_per_month && leaveType.max_days_per_month > 0) {
      const reqMonth = startDate.getMonth();
      const reqYear = startDate.getFullYear();
      const monthStart = `${reqYear}-${String(reqMonth + 1).padStart(2, "0")}-01`;
      const monthEndStr = `${reqYear}-${String(reqMonth + 1).padStart(2, "0")}-${new Date(reqYear, reqMonth + 1, 0).getDate()}`;

      const { data: monthlyRequests } = await supabase
        .from("leave_requests")
        .select("total_days")
        .eq("user_id", userId)
        .eq("leave_type_id", data.leave_type_id)
        .in("status", ["pending", "approved"])
        .gte("start_date", monthStart)
        .lte("start_date", monthEndStr);

      const usedThisMonth = (monthlyRequests || []).reduce((sum, r) => sum + (r.total_days || 0), 0);
      if (usedThisMonth + totalDays > leaveType.max_days_per_month) {
        throw new Error(`Monthly limit reached for ${leaveType.name}.`);
      }
    }

    const currentYear = new Date().getFullYear();
    const { data: balance } = await supabase
      .from("leave_balances")
      .select("allocated_days, used_days")
      .eq("user_id", userId)
      .eq("leave_type_id", data.leave_type_id)
      .eq("year", currentYear)
      .maybeSingle();

    if (balance) {
      const available = (balance.allocated_days || 0) - (balance.used_days || 0);
      if (available < totalDays) {
        throw new Error(`Insufficient leave balance. Available: ${available} days`);
      }
    }

    const { data: leaveRequest, error } = await supabase
      .from("leave_requests")
      .insert({
        user_id: userId,
        leave_type_id: data.leave_type_id,
        start_date: data.start_date,
        end_date: data.end_date,
        total_days: totalDays,
        reason: data.reason,
        status: "pending",
        is_short_leave: false,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return leaveRequest as LeaveRequest;
  }

  private static async requestShortLeave(
    userId: string,
    data: any,
    leaveType: LeaveType
  ): Promise<LeaveRequest> {
    if (!data.sl_date) throw new Error("Leave date is required for Short Leave");
    if (!data.sl_start_time) throw new Error("Start time is required for Short Leave");

    const { data: user } = await supabase
      .from("users")
      .select("shift_id")
      .eq("id", userId)
      .single();
    
    let shift = null;
    if (user?.shift_id) {
      const { data: shiftData } = await supabase
        .from("working_shifts")
        .select("*")
        .eq("id", user.shift_id)
        .single();
      shift = shiftData;
    }

    let slHours = leaveType.max_hours_per_leave || 2;

    if (shift) {
      const [slH, slM] = data.sl_start_time.split(":").map(Number);
      const [shiftEndH, shiftEndM] = shift.end_time.split(":").map(Number);
      const slMinutes = (slH || 0) * 60 + (slM || 0);
      const shiftEndMinutes = (shiftEndH || 0) * 60 + (shiftEndM || 0);
      const remainingShiftMinutes = shiftEndMinutes - slMinutes;
      if (remainingShiftMinutes <= 0) throw new Error("No shift time remaining");
      slHours = Math.min(slHours, remainingShiftMinutes / 60);
    }

    const { data: leaveRequest, error } = await supabase
      .from("leave_requests")
      .insert({
        user_id: userId,
        leave_type_id: leaveType.id,
        start_date: data.sl_date,
        end_date: data.sl_date,
        total_days: 1,
        reason: data.reason,
        status: "pending",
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
      .from("leave_requests")
      .select(`
        *,
        leave_type:leave_types (*),
        user:users!leave_requests_user_id_fkey (id, name, email),
        approver:users!leave_requests_approved_by_fkey (id, name, email)
      `);

    let allowedUserIds: string[] | null = null;

    if (filters.managerId) {
      const { data: mgrUser } = await supabase
        .from("users")
        .select("organization_id, hrms_team_only")
        .eq("id", filters.managerId)
        .single();
      const orgId = mgrUser?.organization_id || null;
      let descendants: string[] = [];
      if (orgId) {
        descendants = await HierarchyService.getVisibleTeamUserIds(orgId, filters.managerId);
      } else {
        const { data: legacyDescendants } = await supabase
          .from("users")
          .select("id")
          .eq("parent_id", filters.managerId);
        descendants = (legacyDescendants || []).map((u) => u.id);
      }
      allowedUserIds = isHrmsTeamOnlyUser(mgrUser)
        ? [...descendants]
        : [filters.managerId, ...descendants];
    } else if (filters.hrManagerId) {
      const { data: hrUser } = await supabase
        .from("users")
        .select("organization_id")
        .eq("id", filters.hrManagerId)
        .single();
      const orgId = hrUser?.organization_id || null;
      if (orgId) {
        const { data: members } = await supabase.from("users").select("id").eq("organization_id", orgId);
        allowedUserIds = (members || []).map(m => m.id);
      } else {
        allowedUserIds = [filters.hrManagerId];
      }
    } else if (filters.organizationId) {
      const { data: members } = await supabase.from("users").select("id").eq("organization_id", filters.organizationId);
      allowedUserIds = (members || []).map(m => m.id);
      allowedUserIds.push(filters.organizationId);
    }

    if (allowedUserIds) {
      allowedUserIds = await excludeHrmsTeamOnlyFromIds(allowedUserIds);
    }

    if (allowedUserIds) {
      if (filters.userId) {
        if (allowedUserIds.includes(filters.userId)) {
          query = query.eq("user_id", filters.userId);
        } else {
          query = query.eq("user_id", "00000000-0000-0000-0000-000000000000");
        }
      } else if (filters.userIds && filters.userIds.length > 0) {
        const validIds = filters.userIds.filter(id => allowedUserIds!.includes(id));
        if (validIds.length > 0) {
          query = query.in("user_id", validIds);
        } else {
          query = query.eq("user_id", "00000000-0000-0000-0000-000000000000");
        }
      } else {
        if (allowedUserIds.length > 0) {
          query = query.in("user_id", allowedUserIds);
        } else {
          query = query.eq("user_id", "00000000-0000-0000-0000-000000000000");
        }
      }
    } else {
      if (filters.userId) {
        query = query.eq("user_id", filters.userId);
      } else if (filters.userIds && filters.userIds.length > 0) {
        query = query.in("user_id", filters.userIds);
      }
    }

    if (filters.status) query = query.eq("status", filters.status);
    if (filters.startDate) query = query.gte("start_date", filters.startDate);
    if (filters.endDate) query = query.lte("end_date", filters.endDate);

    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) {
      console.error("Error fetching leave requests:", error);
      throw error;
    }
    return (data as LeaveRequest[]) || [];
  }

  static async approveLeave(requestId: string, approverId: string): Promise<LeaveRequest> {
    const { data: leaveRequest, error: fetchError } = await supabase
      .from("leave_requests")
      .select("*")
      .eq("id", requestId)
      .single();

    if (fetchError || !leaveRequest) throw new Error("Leave request not found");
    if (leaveRequest.status !== "pending") throw new Error("Request already processed");

    const { data, error } = await supabase
      .from("leave_requests")
      .update({
        status: "approved",
        approved_by: approverId,
        approved_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq("id", requestId)
      .select()
      .single();

    if (error) throw error;

    const currentYear = new Date().getFullYear();
    const { data: balance } = await supabase
      .from("leave_balances")
      .select("id, used_days")
      .eq("user_id", leaveRequest.user_id)
      .eq("leave_type_id", leaveRequest.leave_type_id)
      .eq("year", currentYear)
      .maybeSingle();

    if (balance) {
      await supabase
        .from("leave_balances")
        .update({
          used_days: (balance.used_days || 0) + leaveRequest.total_days,
          updated_at: new Date().toISOString()
        })
        .eq("id", balance.id);
    }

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

  static async cancelLeave(requestId: string, userId: string): Promise<LeaveRequest> {
    const { data: leaveRequest, error: fetchError } = await supabase
      .from("leave_requests")
      .select("*")
      .eq("id", requestId)
      .single();

    if (fetchError || !leaveRequest) throw new Error("Leave request not found");
    if (leaveRequest.status === "rejected" || leaveRequest.status === "cancelled") {
      throw new Error("Request already processed");
    }

    const oldStatus = leaveRequest.status;
    const { data, error } = await supabase
      .from("leave_requests")
      .update({
        status: "cancelled",
        updated_at: new Date().toISOString()
      })
      .eq("id", requestId)
      .select()
      .single();

    if (error) throw error;

    if (oldStatus === "approved") {
      const currentYear = new Date().getFullYear();
      const { data: balance } = await supabase
        .from("leave_balances")
        .select("id, used_days")
        .eq("user_id", leaveRequest.user_id)
        .eq("leave_type_id", leaveRequest.leave_type_id)
        .eq("year", currentYear)
        .maybeSingle();

      if (balance) {
        await supabase
          .from("leave_balances")
          .update({ used_days: Math.max(0, (balance.used_days || 0) - (leaveRequest.total_days || 0)) })
          .eq("id", balance.id);
      }
    }
    return data as LeaveRequest;
  }

  private static async handleSlAutoCheckout(
    userId: string,
    slDate: string,
    slStartTime: string,
    slHours: number
  ): Promise<void> {
    try {
      const { data: attendance } = await supabase
        .from("attendance")
        .select("*")
        .eq("user_id", userId)
        .eq("date", slDate)
        .maybeSingle();

      if (!attendance) return;

      const checkoutTime = new Date(`${slDate}T${slStartTime}:00`).toISOString();
      await supabase
        .from("attendance")
        .update({
          check_out_time: checkoutTime,
          remarks: (attendance.remarks ? attendance.remarks + " " : "") + `[SL Auto-Checkout: ${slHours}h]`,
          updated_at: new Date().toISOString()
        })
        .eq("id", attendance.id);
    } catch (error) {
      console.error("Error in handleSlAutoCheckout:", error);
    }
  }

  static async rejectLeave(requestId: string, approverId: string, reason: string): Promise<LeaveRequest> {
    const { data, error } = await supabase
      .from("leave_requests")
      .update({
        status: "rejected",
        approved_by: approverId,
        approved_at: new Date().toISOString(),
        rejection_reason: reason,
        updated_at: new Date().toISOString()
      })
      .eq("id", requestId)
      .select()
      .single();

    if (error) throw error;
    return data as LeaveRequest;
  }

  static async getLeaveBalances(userId: string, year: number): Promise<LeaveBalance[]> {
    const { data, error } = await supabase
      .from("leave_balances")
      .select("*, leave_type:leave_types (*)")
      .eq("user_id", userId)
      .eq("year", year);

    if (error) throw error;
    return (data as LeaveBalance[]) || [];
  }

  static async getLeaveCalendar(organizationId: string, month: number, year: number): Promise<LeaveCalendarDay[]> {
    return []; 
  }

  static async deactivateLeaveType(id: string): Promise<'deleted' | 'deactivated'> {
    // Try to hard delete first
    const { error: deleteError } = await supabase.from("leave_types").delete().eq("id", id);
    if (deleteError) {
      if (deleteError.code === '23503') {
        // Fallback to deactivating it if there are foreign key references (leave requests)
        const { error: updateError } = await supabase.from("leave_types").update({ is_active: false }).eq("id", id);
        if (updateError) throw updateError;
        return 'deactivated';
      }
      throw deleteError;
    }
    return 'deleted';
  }

  static async updateLeaveType(id: string, data: Partial<LeaveType>): Promise<LeaveType> {
    const { data: updated, error } = await supabase.from("leave_types").update(data).eq("id", id).select().single();
    if (error) throw error;
    return updated as LeaveType;
  }

  static async getHolidays(organizationId: string, startDate?: string, endDate?: string): Promise<Holiday[]> {
    let query = supabase.from("holidays").select("*").eq("organization_id", organizationId);
    if (startDate) query = query.gte("date", startDate);
    if (endDate) query = query.lte("date", endDate);
    const { data, error } = await query.order("date", { ascending: true });
    if (error) throw error;
    return data as Holiday[];
  }

  static async createHoliday(organizationId: string, userId: string, data: CreateHolidayData): Promise<Holiday> {
    const { data: holiday, error } = await supabase
      .from("holidays")
      .insert({
        organization_id: organizationId,
        created_by: userId,
        ...data
      })
      .select()
      .single();
    if (error) throw error;
    return holiday as Holiday;
  }

  static async updateHoliday(id: string, data: Partial<CreateHolidayData>): Promise<Holiday> {
    const { data: updated, error } = await supabase.from("holidays").update(data).eq("id", id).select().single();
    if (error) throw error;
    return updated as Holiday;
  }

  static async deleteHoliday(id: string): Promise<void> {
    const { error } = await supabase.from("holidays").delete().eq("id", id);
    if (error) throw error;
  }

  static async initializeLeaveBalances(userId: string, organizationId: string, year: number): Promise<void> {
    const leaveTypes = await this.getLeaveTypes(organizationId);
    for (const lt of leaveTypes) {
      const { data: exists } = await supabase.from("leave_balances").select("id").eq("user_id", userId).eq("leave_type_id", lt.id).eq("year", year).maybeSingle();
      if (!exists) {
        const allocDays = lt.is_short_leave ? (lt.max_leaves_per_month || 0) * 12 : (lt.max_days_per_year || 0);
        await supabase.from("leave_balances").insert({
          user_id: userId, leave_type_id: lt.id, year, allocated_days: allocDays, used_days: 0, updated_at: new Date().toISOString()
        });
      }
    }
  }

  static async overrideLeaveBalance(userId: string, leaveTypeId: string, year: number, data: { allocated_days?: number; used_days?: number }): Promise<void> {
    const { error } = await supabase.from("leave_balances").update(data).eq("user_id", userId).eq("leave_type_id", leaveTypeId).eq("year", year);
    if (error) throw error;
  }
}
