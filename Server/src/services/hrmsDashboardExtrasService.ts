import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';

const USERS_TABLE = 'users';
const ATTENDANCE_TABLE = 'attendance';
const LEAVE_REQUESTS_TABLE = 'leave_requests';
const LEAVE_BALANCES_TABLE = 'leave_balances';
const DOCUMENTS_TABLE = 'hrms_documents';

type DbUser = {
  id: string;
  role: string;
  organization_id: string | null;
};

export type UpcomingBirthdayDto = {
  id: string;
  name: string;
  email: string | null;
  department: string | null;
  designation: string | null;
  date_of_birth: string;
  days_until: number;
  birthday_date: string;
};

export type EmployeePerformanceSummaryDto = {
  topPerformers: Array<{
    id: string;
    name: string;
    email: string | null;
    department: string | null;
    performance_rating: number;
    kpi_score: number | null;
    task_completion_rate: number | null;
  }>;
  ratingDistribution: {
    excellent: number;
    good: number;
    average: number;
    needsImprovement: number;
  };
  recentAppraisals: Array<{
    id: string;
    user_id: string;
    user_name: string;
    appraisal_period: string;
    overall_rating: number | null;
    status: string;
    end_date: string;
  }>;
  totalEmployees: number;
};

export type AttendanceSummaryDataDto = {
  presentToday: number;
  absentToday: number;
  onLeaveToday: number;
  lateArrivals: number;
  totalEmployees: number;
  attendancePercentage: number;
  last7DaysTrend: Array<{
    date: string;
    present: number;
    absent: number;
    onLeave: number;
  }>;
};

function parseUserIdsParam(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function loadUser(userId: string): Promise<DbUser | null> {
  const { data, error } = await supabase
    .from(USERS_TABLE)
    .select('id, role, organization_id')
    .eq('id', userId)
    .single();
  if (error || !data) return null;
  return data as DbUser;
}

/** Effective org id for scoping (matches client: org_id || user.id for org accounts). */
function baseOrgId(user: DbUser): string {
  return user.organization_id || user.id;
}

function resolveOrganizationScope(
  user: DbUser,
  headerOrgId: string | undefined,
  queryOrgId: string | undefined
): string | null {
  if (user.role === 'administrator') {
    return headerOrgId || queryOrgId || null;
  }
  return baseOrgId(user);
}

async function fetchOrgEmployeeIds(organizationId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from(USERS_TABLE)
    .select('id')
    .eq('organization_id', organizationId)
    .in('role', ['manager', 'agent', 'hr', 'other'])
    .eq('status', 'active');

  if (error) {
    throw new Error(error.message || 'Failed to fetch employees');
  }
  return (data || []).map((r: { id: string }) => r.id);
}

async function validateUserIdsForActor(
  user: DbUser,
  requestedIds: string[],
  headerOrgId: string | undefined,
  queryOrgId: string | undefined
): Promise<string[]> {
  if (requestedIds.length === 0) return [];

  if (user.role === 'hr' || user.role === 'other') {
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id')
      .eq('hr_manager_id', user.id)
      .in('role', ['manager', 'agent', 'other'])
      .eq('status', 'active')
      .in('id', requestedIds);
    if (error) throw new Error(error.message || 'Permission check failed');
    const allowed = new Set((data || []).map((r: { id: string }) => r.id));
    return requestedIds.filter((id) => allowed.has(id));
  }

  if (user.role === 'manager') {
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id')
      .eq('reporting_manager_id', user.id)
      .eq('role', 'agent')
      .eq('status', 'active')
      .in('id', requestedIds);
    if (error) throw new Error(error.message || 'Permission check failed');
    const allowed = new Set((data || []).map((r: { id: string }) => r.id));
    return requestedIds.filter((id) => allowed.has(id));
  }

  if (user.role === 'organization' || user.role === 'administrator') {
    const orgId = resolveOrganizationScope(user, headerOrgId, queryOrgId);
    if (!orgId) return [];
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id')
      .eq('organization_id', orgId)
      .in('id', requestedIds);
    if (error) throw new Error(error.message || 'Permission check failed');
    const allowed = new Set((data || []).map((r: { id: string }) => r.id));
    return requestedIds.filter((id) => allowed.has(id));
  }

  return [];
}

async function resolvePerformanceEmployeeIds(
  user: DbUser,
  headerOrgId: string | undefined,
  queryOrgId: string | undefined,
  userIdsParam: string | undefined
): Promise<string[]> {
  const parsed = parseUserIdsParam(userIdsParam);
  if (parsed.length > 0) {
    return validateUserIdsForActor(user, parsed, headerOrgId, queryOrgId);
  }

  const orgFromQuery = queryOrgId?.trim() || undefined;
  const orgId = resolveOrganizationScope(user, headerOrgId, orgFromQuery);
  if (!orgId) return [];

  if (user.role === 'organization' || user.role === 'administrator') {
    return fetchOrgEmployeeIds(orgId);
  }

  // HR / manager / other: org-wide performance widget is not used without explicit user IDs
  return [];
}

export class HrmsDashboardExtrasService {
  static async getHrAssignedEmployeeIds(hrUserId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id')
      .eq('hr_manager_id', hrUserId)
      .in('role', ['manager', 'agent', 'other'])
      .eq('status', 'active');

    if (error) {
      throw new Error(error.message || 'Failed to load assigned employees');
    }
    return (data || []).map((r: { id: string }) => r.id);
  }

  static async getManagerTeamMembers(managerId: string): Promise<Record<string, unknown>[]> {
    // Get manager's organizationId
    const { data: managerRow } = await supabase
      .from(USERS_TABLE)
      .select('organization_id')
      .eq('id', managerId)
      .single();

    const orgId = managerRow?.organization_id || managerId;

    // Get all descendant IDs recursively
    const descendants = await HierarchyService.resolveDataScopeUserIds(orgId, managerId);

    if (descendants.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('*')
      .in('id', descendants)
      .eq('status', 'active')
      .order('name', { ascending: true });

    if (error) {
      throw new Error(error.message || 'Failed to load team members');
    }
    return (data || []) as Record<string, unknown>[];
  }

  static async getUpcomingBirthdays(
    userId: string,
    _userRole: string,
    headerOrgId: string | undefined,
    query: { days?: string; organizationId?: string; userIds?: string }
  ): Promise<UpcomingBirthdayDto[]> {
    const user = await loadUser(userId);
    if (!user) throw new Error('User not found');

    const days = Math.min(Math.max(parseInt(query.days || '30', 10) || 30, 1), 366);
    const scopedIds = parseUserIdsParam(query.userIds);
    let filterIds: string[] | null = null;

    if (scopedIds.length > 0) {
      filterIds = await validateUserIdsForActor(user, scopedIds, headerOrgId, query.organizationId);
      if (filterIds.length === 0) {
        return [];
      }
    }

    const orgFromQuery = query.organizationId?.trim() || undefined;
    const effectiveOrgId = resolveOrganizationScope(user, headerOrgId, orgFromQuery);

    if (!filterIds && !effectiveOrgId) {
      return [];
    }

    if (!filterIds && user.role !== 'administrator' && user.role !== 'organization') {
      const mine = baseOrgId(user);
      if (effectiveOrgId !== mine) {
        throw new Error('You can only view birthdays for your organization');
      }
    }

    let userQuery = supabase
      .from(USERS_TABLE)
      .select('id, name, email, department, designation, date_of_birth')
      .not('date_of_birth', 'is', null)
      .eq('status', 'active');

    if (filterIds) {
      userQuery = userQuery.in('id', filterIds);
    } else {
      userQuery = userQuery.eq('organization_id', effectiveOrgId as string);
    }

    const { data, error } = await userQuery;

    if (error) {
      throw new Error(error.message || 'Failed to fetch birthdays');
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const endDate = new Date(today);
    endDate.setDate(endDate.getDate() + days);

    const upcoming: UpcomingBirthdayDto[] = [];

    for (const employee of data || []) {
      if (!employee.date_of_birth) continue;
      const birthDate = new Date(employee.date_of_birth as string);
      const currentYear = today.getFullYear();
      const thisYearBirthday = new Date(currentYear, birthDate.getMonth(), birthDate.getDate());
      const nextYearBirthday = new Date(currentYear + 1, birthDate.getMonth(), birthDate.getDate());
      const nextBirthday = thisYearBirthday >= today ? thisYearBirthday : nextYearBirthday;
      if (nextBirthday <= endDate) {
        const daysUntil = Math.ceil((nextBirthday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        upcoming.push({
          id: employee.id as string,
          name: (employee.name as string) || 'Unknown',
          email: (employee.email as string) || null,
          department: (employee.department as string) || null,
          designation: (employee.designation as string) || null,
          date_of_birth: employee.date_of_birth as string,
          days_until: daysUntil,
          birthday_date: nextBirthday.toLocaleDateString('en-CA'),
        });
      }
    }

    return upcoming.sort((a, b) => a.days_until - b.days_until);
  }

  static async getEmployeePerformanceSummary(
    userId: string,
    headerOrgId: string | undefined,
    query: { organizationId?: string; userIds?: string }
  ): Promise<EmployeePerformanceSummaryDto> {
    const user = await loadUser(userId);
    if (!user) throw new Error('User not found');

    const empty = (): EmployeePerformanceSummaryDto => ({
      topPerformers: [],
      ratingDistribution: { excellent: 0, good: 0, average: 0, needsImprovement: 0 },
      recentAppraisals: [],
      totalEmployees: 0,
    });

    const employeeIds = await resolvePerformanceEmployeeIds(user, headerOrgId, query.organizationId, query.userIds);

    if (employeeIds.length === 0) {
      return empty();
    }

    const [kpisData, appraisalsData] = await Promise.all([
      supabase
        .from('employee_kpis')
        .select('user_id, actual_value, target_value, status')
        .in('user_id', employeeIds),
      supabase
        .from('appraisals')
        .select(
          'id, user_id, appraisal_period, overall_rating, status, end_date, user:users!appraisals_user_id_fkey(id, name)'
        )
        .in('user_id', employeeIds)
        .order('end_date', { ascending: false })
        .limit(10),
    ]);

    if (kpisData.error) console.error('Error fetching KPIs:', kpisData.error);
    if (appraisalsData.error) console.error('Error fetching appraisals:', appraisalsData.error);

    const { data: usersData } = await supabase
      .from(USERS_TABLE)
      .select('id, name, email, department')
      .in('id', employeeIds);

    const usersMap = new Map((usersData || []).map((u: { id: string }) => [u.id, u]));

    const performanceMap = new Map<string, { rating: number; kpiScore: number | null; taskCompletion: number | null }>();

    const kpis = kpisData.data || [];
    for (const kpi of kpis) {
      if (!kpi.user_id) continue;
      const achievement =
        kpi.target_value > 0 && kpi.actual_value !== null
          ? (Number(kpi.actual_value) / Number(kpi.target_value)) * 100
          : null;

      let rating = 3.0;
      if (achievement !== null) {
        if (achievement >= 100) rating = 5.0;
        else if (achievement >= 90) rating = 4.5;
        else if (achievement >= 80) rating = 4.0;
        else if (achievement >= 70) rating = 3.5;
        else if (achievement >= 60) rating = 3.0;
        else if (achievement >= 50) rating = 2.5;
        else if (achievement >= 40) rating = 2.0;
        else rating = 1.5;
      }

      const existing = performanceMap.get(kpi.user_id as string);
      if (!existing || rating > existing.rating) {
        performanceMap.set(kpi.user_id as string, {
          rating,
          kpiScore: achievement,
          taskCompletion: null,
        });
      }
    }

    const topPerformers = Array.from(performanceMap.entries())
      .map(([uid, perf]) => {
        const u = usersMap.get(uid) as { name?: string; email?: string; department?: string } | undefined;
        return {
          id: uid,
          name: u?.name || 'Unknown',
          email: u?.email ?? null,
          department: u?.department ?? null,
          performance_rating: perf.rating,
          kpi_score: perf.kpiScore,
          task_completion_rate: perf.taskCompletion,
        };
      })
      .sort((a, b) => b.performance_rating - a.performance_rating)
      .slice(0, 10);

    const ratingDistribution = {
      excellent: 0,
      good: 0,
      average: 0,
      needsImprovement: 0,
    };

    for (const [, perf] of performanceMap) {
      if (perf.rating >= 4.5) ratingDistribution.excellent++;
      else if (perf.rating >= 3.5) ratingDistribution.good++;
      else if (perf.rating >= 2.5) ratingDistribution.average++;
      else ratingDistribution.needsImprovement++;
    }

    const recentAppraisals = (appraisalsData.data || []).map((appraisal: Record<string, unknown>) => {
      const u = appraisal.user as Record<string, unknown> | Record<string, unknown>[] | null;
      const userName = Array.isArray(u) ? (u[0] as Record<string, unknown>)?.name : u?.name;
      return {
        id: appraisal.id as string,
        user_id: appraisal.user_id as string,
        user_name: typeof userName === 'string' ? userName : 'Unknown',
        appraisal_period: appraisal.appraisal_period as string,
        overall_rating: appraisal.overall_rating as number | null,
        status: appraisal.status as string,
        end_date: appraisal.end_date as string,
      };
    });

    return {
      topPerformers,
      ratingDistribution,
      recentAppraisals,
      totalEmployees: employeeIds.length,
    };
  }

  static async getAttendanceSummary(
    userId: string,
    headerOrgId: string | undefined,
    query: { organizationId?: string; userIds?: string }
  ): Promise<AttendanceSummaryDataDto> {
    const user = await loadUser(userId);
    if (!user) throw new Error('User not found');

    const empty = (): AttendanceSummaryDataDto => ({
      presentToday: 0,
      absentToday: 0,
      onLeaveToday: 0,
      lateArrivals: 0,
      totalEmployees: 0,
      attendancePercentage: 0,
      last7DaysTrend: [],
    });

    const employeeIds = await resolvePerformanceEmployeeIds(user, headerOrgId, query.organizationId, query.userIds);

    if (employeeIds.length === 0) {
      return empty();
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toLocaleDateString('en-CA');

    const { data: todayAttendance, error: attendanceError } = await supabase
      .from(ATTENDANCE_TABLE)
      .select('user_id, status, check_in_time')
      .eq('date', todayStr)
      .in('user_id', employeeIds);

    if (attendanceError) console.error('Error fetching attendance:', attendanceError);

    const { data: todayLeaves, error: leavesError } = await supabase
      .from(LEAVE_REQUESTS_TABLE)
      .select('user_id')
      .eq('status', 'approved')
      .lte('start_date', todayStr)
      .gte('end_date', todayStr)
      .in('user_id', employeeIds);

    if (leavesError) console.error('Error fetching leaves:', leavesError);

    const attendanceMap = new Map((todayAttendance || []).map((a: { user_id: string }) => [a.user_id, a]));
    const onLeaveIds = new Set((todayLeaves || []).map((l: { user_id: string }) => l.user_id));

    let presentToday = 0;
    let absentToday = 0;
    let onLeaveToday = 0;
    let lateArrivals = 0;

    for (const uid of employeeIds) {
      if (onLeaveIds.has(uid)) {
        onLeaveToday++;
      } else {
        const attendance = attendanceMap.get(uid) as
          | { status: string; check_in_time?: string | null }
          | undefined;
        if (attendance) {
          if (attendance.status === 'present') {
            presentToday++;
            if (attendance.check_in_time) {
              const checkInTime = new Date(attendance.check_in_time);
              const expectedTime = new Date(today);
              expectedTime.setHours(9, 30, 0, 0);
              if (checkInTime > expectedTime) lateArrivals++;
            }
          } else if (attendance.status === 'absent') {
            absentToday++;
          } else {
            presentToday++;
          }
        } else {
          absentToday++;
        }
      }
    }

    const totalEmployees = employeeIds.length;
    const attendancePercentage = totalEmployees > 0 ? (presentToday / totalEmployees) * 100 : 0;

    const last7Days: Date[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      last7Days.push(d);
    }

    const last7DaysTrend = await Promise.all(
      last7Days.map(async (date) => {
        const dateStr = date.toLocaleDateString('en-CA');
        const [attendanceData, leavesData] = await Promise.all([
          supabase.from(ATTENDANCE_TABLE).select('user_id, status').eq('date', dateStr).in('user_id', employeeIds),
          supabase
            .from(LEAVE_REQUESTS_TABLE)
            .select('user_id')
            .eq('status', 'approved')
            .lte('start_date', dateStr)
            .gte('end_date', dateStr)
            .in('user_id', employeeIds),
        ]);

        const dayAttendance = new Map(
          (attendanceData.data || []).map((a: { user_id: string; status: string }) => [a.user_id, a])
        );
        const dayOnLeave = new Set((leavesData.data || []).map((l: { user_id: string }) => l.user_id));

        let present = 0;
        let absent = 0;
        let onLeave = 0;

        for (const uid of employeeIds) {
          if (dayOnLeave.has(uid)) {
            onLeave++;
          } else {
            const att = dayAttendance.get(uid) as { status: string } | undefined;
            if (att && (att.status === 'present' || att.status === 'half_day')) {
              present++;
            } else {
              absent++;
            }
          }
        }

        return { date: dateStr, present, absent, onLeave };
      })
    );

    return {
      presentToday,
      absentToday,
      onLeaveToday,
      lateArrivals,
      totalEmployees,
      attendancePercentage,
      last7DaysTrend,
    };
  }

  /** Personal workspace strip: month attendance, leave balances, own documents (same as OtherDashboard). */
  static async getWorkspaceSummary(
    userId: string,
    _userRole: string,
    month: number,
    year: number
  ): Promise<{
    attendanceSummary: {
      total_days: number;
      present_days: number;
      absent_days: number;
      half_days: number;
      on_leave_days: number;
      total_work_hours: number;
      average_work_hours: number;
    };
    leaveBalances: unknown[];
    documents: unknown[];
  }> {
    const user = await loadUser(userId);
    if (!user) throw new Error('User not found');

    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);

    const { data: attendanceRows, error: attErr } = await supabase
      .from(ATTENDANCE_TABLE)
      .select('status, total_work_hours')
      .eq('user_id', userId)
      .gte('date', startDate.toISOString().split('T')[0])
      .lte('date', endDate.toISOString().split('T')[0]);

    if (attErr) {
      throw new Error(attErr.message || 'Failed to fetch attendance summary');
    }

    const records = (attendanceRows || []) as Array<{
      status: string;
      total_work_hours: number | null;
    }>;

    const attendanceSummary = {
      total_days: records.length,
      present_days: records.filter((r) => r.status === 'present').length,
      absent_days: records.filter((r) => r.status === 'absent').length,
      half_days: records.filter((r) => r.status === 'half_day').length,
      on_leave_days: records.filter((r) => r.status === 'on_leave').length,
      total_work_hours: records.reduce((sum, r) => sum + (r.total_work_hours || 0), 0),
      average_work_hours: 0,
    };

    if (attendanceSummary.present_days > 0) {
      attendanceSummary.average_work_hours =
        attendanceSummary.total_work_hours / attendanceSummary.present_days;
    }

    const { data: balances, error: balErr } = await supabase
      .from(LEAVE_BALANCES_TABLE)
      .select(
        `
        *,
        leave_type:leave_types (*)
      `
      )
      .eq('user_id', userId)
      .eq('year', year)
      .order('leave_type_id', { ascending: true });

    if (balErr) {
      throw new Error(balErr.message || 'Failed to fetch leave balances');
    }

    const { data: docs, error: docErr } = await supabase
      .from(DOCUMENTS_TABLE)
      .select(
        `
        *,
        uploaded_by_user:users!hrms_documents_uploaded_by_fkey (id, name),
        user:users!hrms_documents_user_id_fkey (id, name, email)
      `
      )
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (docErr) {
      throw new Error(docErr.message || 'Failed to fetch documents');
    }

    return {
      attendanceSummary,
      leaveBalances: balances || [],
      documents: docs || [],
    };
  }
}
