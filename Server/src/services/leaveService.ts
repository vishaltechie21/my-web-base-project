import { createHash } from "node:crypto";
import { companyOfPerson } from "../authorization/hrmsCompany.js";
import { amount, clockTime, date, fail, isUuid, text } from "../utils/inputChecks.js";
import { ServiceError } from "../utils/serviceHelpers.js";
import { minutesLeftInShift } from "../utils/shiftDay.js";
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

/** What is sent to ask for leave. */
export interface LeaveRequestInput {
  leave_type_id: string;
  start_date: string;
  end_date: string;
  reason: string;
  sl_date?: string;
  sl_start_time?: string;
}

/** Leave that counts. A refused or cancelled one leaves its days free. */
const LIVE_STATUSES: LeaveRequestStatus[] = ["pending", "approved"];
const REQUEST_ATTEMPTS = 3;
const ALREADY_DECIDED = "This leave request has already been decided";

const refuse = (message: string, status = 409): never => {
  throw new ServiceError(message, status);
};

/** The fields of a holiday a person may set. */
function holidayFields(input: Partial<CreateHolidayData>, isNew: boolean): Partial<CreateHolidayData> {
  const fields: Partial<CreateHolidayData> = {};
  if (isNew || input.name !== undefined) fields.name = text(input.name, 200) || fail("Enter the name of the holiday");
  if (isNew || input.date !== undefined) fields.date = date(input.date, "The date") ?? fail("Choose the date of the holiday");
  if (input.description !== undefined) fields.description = input.description;
  if (input.is_recurring !== undefined) fields.is_recurring = input.is_recurring === true;
  return fields;
}

/** One row per day, so a second one on the same day is refused by the database. */
function holidayError(error: { code?: string }): unknown {
  return error.code === "23505" ? new ServiceError("There is already a holiday on this day", 409) : error;
}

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
        ...data,
        organization_id: organizationId,
        is_active: true,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return leaveType as LeaveType;
  }

  /**
   * Request leave.
   *
   * Two requests at the same moment (a double click) do not see each other. Both
   * work out the same id from the person's newest request, so the database takes
   * only one. The other is checked again and then finds the first.
   */
  static async requestLeave(userId: string, data: LeaveRequestInput): Promise<LeaveRequest> {
    for (let attempt = 0; attempt < REQUEST_ATTEMPTS; attempt += 1) {
      const id = await this.nextRequestId(userId);
      const row = await this.checkedRequest(userId, data);
      const { data: saved, error } = await supabase
        .from("leave_requests")
        .insert({ ...row, id, user_id: userId, reason: text(data.reason, 2000), status: "pending", updated_at: new Date().toISOString() })
        .select()
        .single();
      if (!error) return saved as LeaveRequest;
      if (error.code !== "23505") throw error;
    }
    return refuse("Another leave request was sent at the same moment. Please try again.");
  }

  private static async nextRequestId(userId: string): Promise<string> {
    const { data, count, error } = await supabase
      .from("leave_requests")
      .select("id", { count: "exact" })
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .order("id")
      .limit(1);
    if (error) throw error;
    const hash = createHash("sha256").update(`${userId}|${count ?? 0}|${data?.[0]?.id ?? ""}`).digest("hex");
    return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
  }

  /** Checks a request against the rules of its leave type, and gives the values to save. */
  private static async checkedRequest(userId: string, data: LeaveRequestInput): Promise<Record<string, unknown>> {
    const { data: user } = await supabase
      .from("users")
      .select("id, name, email, role, date_of_joining, organization_id, preferences, hrms_team_only")
      .eq("id", userId)
      .single();
    
    if (!user) return refuse("Employee not found", 404);
    if (isHrmsTeamOnlyUser(user)) {
      refuse("Personal leave requests are disabled for this account", 403);
    }

    const { data: leaveType } = isUuid(data.leave_type_id)
      ? await supabase
          .from("leave_types")
          .select("*")
          .eq("id", data.leave_type_id)
          .eq("organization_id", companyOfPerson(user))
          .maybeSingle()
      : { data: null };

    if (!leaveType) return fail("Choose a leave type from the list");

    if (leaveType.probation_eligible === false) {
      const isProbation = user.preferences && (user.preferences as any).is_probation === true;
      const probationMonthsRequired = leaveType.probation_months_required || 3;

      if (isProbation) {
        fail(`${leaveType.name} is not available during probation period.`);
      }

      if (user.date_of_joining) {
        const joiningDate = new Date(user.date_of_joining);
        const eligibleDate = new Date(joiningDate);
        eligibleDate.setMonth(eligibleDate.getMonth() + probationMonthsRequired);

        if (new Date() < eligibleDate) {
          fail(`${leaveType.name} requires ${probationMonthsRequired} months of service.`);
        }
      }
    }

    if (leaveType.is_short_leave) {
      return this.checkedShortLeave(userId, data, leaveType as LeaveType);
    }

    const firstDay = date(data.start_date, "The first day") ?? fail("Choose the first day of the leave");
    const lastDay = date(data.end_date, "The last day") ?? fail("Choose the last day of the leave");
    if (lastDay < firstDay) fail("The last day is before the first day");
    if (user.date_of_joining && firstDay < String(user.date_of_joining).slice(0, 10)) {
      fail("Leave cannot start before the joining date");
    }

    const startDate = new Date(firstDay);
    const totalDays = Math.round((Date.parse(lastDay) - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    const { data: overlapping, error: overlapError } = await supabase
      .from("leave_requests")
      .select("id")
      .eq("user_id", userId)
      .in("status", LIVE_STATUSES)
      .lte("start_date", lastDay)
      .gte("end_date", firstDay)
      .limit(1);
    if (overlapError) throw overlapError;
    if (overlapping.length > 0) refuse("There is already a leave request for one of these days");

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
        fail(`Monthly limit reached for ${leaveType.name}.`);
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
        fail(`Insufficient leave balance. Available: ${available} days`);
      }
    }

    return {
      leave_type_id: data.leave_type_id,
      start_date: firstDay,
      end_date: lastDay,
      total_days: totalDays,
      is_short_leave: false,
    };
  }

  private static async checkedShortLeave(
    userId: string,
    data: LeaveRequestInput,
    leaveType: LeaveType
  ): Promise<Record<string, unknown>> {
    const day = date(data.sl_date, "The date") ?? fail("Leave date is required for Short Leave");
    const startTime = data.sl_start_time ? clockTime(data.sl_start_time, "The start time") : fail("Start time is required for Short Leave");

    const { data: same, error: sameError } = await supabase
      .from("leave_requests")
      .select("id")
      .eq("user_id", userId)
      .eq("sl_date", day)
      .eq("sl_start_time", startTime)
      .in("status", LIVE_STATUSES)
      .limit(1);
    if (sameError) throw sameError;
    if (same.length > 0) refuse("There is already a short leave request for this time");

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
      const remainingShiftMinutes = minutesLeftInShift(shift, startTime);
      if (remainingShiftMinutes <= 0) fail("No shift time remaining");
      slHours = Math.min(slHours, remainingShiftMinutes / 60);
    }

    return {
      leave_type_id: leaveType.id,
      start_date: day,
      end_date: day,
      total_days: 1,
      is_short_leave: true,
      sl_date: day,
      sl_start_time: startTime,
      sl_hours: slHours,
    };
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

  /** One request, for the checks before it is decided or cancelled. */
  static async findRequest(id: unknown): Promise<LeaveRequest> {
    const { data, error } = isUuid(id)
      ? await supabase.from("leave_requests").select("*").eq("id", id).maybeSingle()
      : { data: null, error: null };
    if (error) throw error;
    return (data as LeaveRequest | null) ?? refuse("Leave request not found", 404);
  }

  /** Moves a request on, unless somebody else did so since it was read. */
  private static async changeStatus(request: LeaveRequest, change: Record<string, unknown>): Promise<LeaveRequest> {
    const { data, error } = await supabase
      .from("leave_requests")
      .update({ ...change, updated_at: new Date().toISOString() })
      .eq("id", request.id)
      .eq("status", request.status)
      .select()
      .maybeSingle();
    if (error) throw error;
    return (data as LeaveRequest | null) ?? refuse(ALREADY_DECIDED);
  }

  static async approveLeave(leaveRequest: LeaveRequest, approverId: string): Promise<LeaveRequest> {
    if (leaveRequest.status !== "pending") refuse(ALREADY_DECIDED);
    const data = await this.changeStatus(leaveRequest, {
      status: "approved",
      approved_by: approverId,
      approved_at: new Date().toISOString(),
    });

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

    return data;
  }

  static async cancelLeave(leaveRequest: LeaveRequest): Promise<LeaveRequest> {
    if (!LIVE_STATUSES.includes(leaveRequest.status)) refuse(ALREADY_DECIDED);
    const data = await this.changeStatus(leaveRequest, { status: "cancelled" });

    if (leaveRequest.status === "approved") {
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
    return data;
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

  static async rejectLeave(leaveRequest: LeaveRequest, approverId: string, reason: string): Promise<LeaveRequest> {
    if (leaveRequest.status !== "pending") refuse(ALREADY_DECIDED);
    return this.changeStatus(leaveRequest, {
      status: "rejected",
      approved_by: approverId,
      approved_at: new Date().toISOString(),
      rejection_reason: reason,
    });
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

  /** Refuses a leave type or a holiday of another company. `null` is an administrator. */
  private static async assertInCompany(table: "leave_types" | "holidays", company: string | null, id: string): Promise<void> {
    let query = supabase.from(table).select("id").eq("id", id);
    if (company) query = query.eq("organization_id", company);
    const { data, error } = isUuid(id) ? await query.maybeSingle() : { data: null, error: null };
    if (error) throw error;
    if (!data) refuse(table === "holidays" ? "Holiday not found" : "Leave type not found", 404);
  }

  static async deactivateLeaveType(company: string | null, id: string): Promise<'deleted' | 'deactivated'> {
    await this.assertInCompany("leave_types", company, id);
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

  static async updateLeaveType(company: string | null, id: string, input: Partial<LeaveType>): Promise<LeaveType> {
    await this.assertInCompany("leave_types", company, id);
    // A type never moves to another company.
    const { id: _id, organization_id: _company, ...data } = input;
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
        ...holidayFields(data, true),
        organization_id: organizationId,
        created_by: userId
      })
      .select()
      .single();
    if (error) throw holidayError(error);
    return holiday as Holiday;
  }

  static async updateHoliday(company: string | null, id: string, input: Partial<CreateHolidayData>): Promise<Holiday> {
    await this.assertInCompany("holidays", company, id);
    const fields = { ...holidayFields(input, false), updated_at: new Date().toISOString() };
    const { data: updated, error } = await supabase.from("holidays").update(fields).eq("id", id).select().single();
    if (error) throw holidayError(error);
    return updated as Holiday;
  }

  static async deleteHoliday(company: string | null, id: string): Promise<void> {
    await this.assertInCompany("holidays", company, id);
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

  static async overrideLeaveBalance(userId: string, leaveTypeId: string, year: number, input: Record<string, unknown>): Promise<void> {
    const data: Record<string, number> = {};
    for (const key of ["allocated_days", "used_days", "carried_forward_days"]) {
      if (input[key] !== undefined) data[key] = amount(input[key], "The number of days", 2);
    }
    const { error } = await supabase.from("leave_balances").update(data).eq("user_id", userId).eq("leave_type_id", leaveTypeId).eq("year", year);
    if (error) throw error;
  }
}
