import { supabase } from '../config/database.js';

type AttendanceStatus = 'present' | 'absent' | 'half_day' | 'on_leave';
type OnboardingStatus = 'pending' | 'in_progress' | 'completed';
type HrmsTaskStatus = 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';

interface OrganizationStats {
  totalEmployees: number;
  presentToday: number;
  onLeave: number;
  pendingLeaveRequests: number;
  upcomingAppraisals: number;
  activeOnboardings: number;
  activeOffboardings: number;
  birthdaysThisMonth: number;
  contractsExpiring: number;
}

interface HrStats {
  totalAssignedEmployees: number;
  presentToday: number;
  onLeave: number;
  pendingLeaveRequests: number;
  upcomingAppraisals: number;
  activeOnboarding: number;
  activeOffboarding: number;
  birthdaysThisMonth: number;
}

interface ManagerStats {
  totalTeamMembers: number;
  presentToday: number;
  onLeave: number;
  pendingTeamLeaveRequests: number;
  upcomingAppraisals: number;
  totalTasks: number;
}

interface AttendanceSnapshot {
  id: string;
  user_id: string;
  date: string;
  status: AttendanceStatus;
  check_in_time: string;
  check_out_time: string | null;
  total_work_hours: number | null;
}

interface LeaveBalanceRecord {
  id: string;
  leave_type_id: string;
  allocated_days: number;
  used_days: number;
  available_days: number | null;
  carried_forward_days: number;
  year: number;
  leave_type?: { name: string | null } | null;
}

interface LeaveRequestRecord {
  id: string;
  user_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  total_days: number;
  status: string;
  leave_type?: { name: string | null } | null;
}

interface AppraisalRecord {
  id: string;
  appraisal_period: string;
  start_date: string;
  end_date: string;
  status: string;
}

interface DocumentSummary {
  id: string;
  title: string;
  document_type: string;
  expiry_date: string | null;
  created_at: string;
}

interface TaskSummary {
  id: string;
  title: string;
  status: HrmsTaskStatus;
  due_date: string | null;
  priority: string;
}

interface AgentDashboardData {
  attendanceToday: AttendanceSnapshot | null;
  leaveBalances: LeaveBalanceRecord[];
  pendingLeaveRequests: LeaveRequestRecord[];
  upcomingAppraisal: AppraisalRecord | null;
  documents: DocumentSummary[];
  tasks: TaskSummary[];
}

type DateString = string;

const ATTENDANCE_TABLE = 'attendance';
const USERS_TABLE = 'users';
const LEAVE_REQUESTS_TABLE = 'leave_requests';
const EMPLOYEE_ONBOARDING_TABLE = 'employee_onboarding';
const EMPLOYEE_OFFBOARDING_TABLE = 'employee_offboarding';
const APPRAISALS_TABLE = 'appraisals';
const DOCUMENTS_TABLE = 'hrms_documents';
const LEAVE_BALANCES_TABLE = 'leave_balances';
const HRMS_TASKS_TABLE = 'hrms_tasks';

const UPCOMING_WINDOW_DAYS = 30;

export class HrmsDashboardService {
  static async getOrganizationDashboard(organizationId: string): Promise<{ stats: OrganizationStats }> {
    const employeeIds = await this.getOrganizationEmployeeIds(organizationId);
    const stats = await this.buildOrganizationStats(employeeIds);
    return { stats };
  }

  static async getHrDashboard(hrId: string): Promise<{ stats: HrStats }> {
    const employeeIds = await this.getHrEmployeeIds(hrId);
    const stats = await this.buildHrStats(employeeIds);
    return { stats };
  }

  static async getManagerDashboard(managerId: string): Promise<{ stats: ManagerStats }> {
    const teamMemberIds = await this.getManagerTeamIds(managerId);
    const stats = await this.buildManagerStats(teamMemberIds, managerId);
    return { stats };
  }

  static async getAgentDashboard(agentId: string): Promise<{ data: AgentDashboardData }> {
    const data = await this.buildAgentData(agentId);
    return { data };
  }

  private static getTodayDate(): DateString {
    return new Date().toISOString().slice(0, 10);
  }

  private static getUpcomingDate(): DateString {
    const future = new Date();
    future.setDate(future.getDate() + UPCOMING_WINDOW_DAYS);
    return future.toISOString().slice(0, 10);
  }

  private static async getOrganizationEmployeeIds(organizationId: string): Promise<string[]> {
    // Get all employees - don't filter by status in query, filter in code to handle NULL values
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id, status')
      .eq('organization_id', organizationId)
      .in('role', ['manager', 'agent', 'hr', 'other']);

    if (error) {
      console.error('Error fetching organization employees:', error);
      throw new Error(error.message || 'Failed to load organization employees');
    }

    if (!data || data.length === 0) {
      console.log(`No employees found for organization ${organizationId}`);
      return [];
    }

    console.log(`Found ${data.length} employees for organization ${organizationId}`);

    // Filter to only include active employees (status='active' or status is NULL/undefined)
    // Match the logic from Employees page: !emp.status || emp.status === 'active'
    const activeEmployees = data
      .filter((row: { id: string; status: string | null | undefined }) => {
        const status = row.status;
        // Treat NULL, undefined, empty string, or 'active' as active
        const isActive = !status || status === 'active' || status === '';
        return isActive;
      })
      .map((row: { id: string }) => row.id);

    console.log(`Filtered to ${activeEmployees.length} active employees out of ${data.length} total`);
    return activeEmployees;
  }

  private static async getHrEmployeeIds(hrId: string): Promise<string[]> {
    // Get all employees first, then filter by active status (including NULL as active)
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id, status')
      .eq('hr_manager_id', hrId)
      .in('role', ['manager', 'agent', 'other']);

    if (error) {
      throw new Error(error.message || 'Failed to load HR assigned employees');
    }

    // Filter to only include active employees (status='active' or status is NULL)
    return (data ?? [])
      .filter((row) => !row.status || row.status === 'active')
      .map((row) => row.id as string);
  }

  private static async getManagerTeamIds(managerId: string): Promise<string[]> {
    // Get all team members first, then filter by active status (including NULL as active)
    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('id, status')
      .eq('reporting_manager_id', managerId)
      .eq('role', 'agent');

    if (error) {
      throw new Error(error.message || 'Failed to load team members');
    }

    // Filter to only include active employees (status='active' or status is NULL)
    return (data ?? [])
      .filter((row) => !row.status || row.status === 'active')
      .map((row) => row.id as string);
  }

  private static async countPresentToday(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const today = this.getTodayDate();

    // Treat both full-day present and half-day as "present" for dashboard purposes
    const { error, count } = await supabase
      .from(ATTENDANCE_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .eq('date', today)
      .in('status', ['present', 'half_day'] as AttendanceStatus[]);

    if (error) {
      throw new Error(error.message || 'Failed to load attendance stats');
    }

    return count ?? 0;
  }

  private static async countEmployeesOnLeave(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const today = this.getTodayDate();
    const { error, count } = await supabase
      .from(LEAVE_REQUESTS_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .eq('status', 'approved')
      .lte('start_date', today)
      .gte('end_date', today);

    if (error) {
      throw new Error(error.message || 'Failed to load leave stats');
    }

    return count ?? 0;
  }

  private static async countPendingLeaveRequests(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const { error, count } = await supabase
      .from(LEAVE_REQUESTS_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .eq('status', 'pending');

    if (error) {
      throw new Error(error.message || 'Failed to load pending leave requests');
    }

    return count ?? 0;
  }

  private static async countActiveOnboarding(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const { error, count } = await supabase
      .from(EMPLOYEE_ONBOARDING_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .in('status', ['pending', 'in_progress'] as OnboardingStatus[]);

    if (error) {
      throw new Error(error.message || 'Failed to load onboarding stats');
    }

    return count ?? 0;
  }

  private static async countActiveOffboarding(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const { error, count } = await supabase
      .from(EMPLOYEE_OFFBOARDING_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .in('status', ['pending', 'in_progress'] as OnboardingStatus[]);

    if (error) {
      throw new Error(error.message || 'Failed to load offboarding stats');
    }

    return count ?? 0;
  }

  private static async countUpcomingAppraisals(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const today = this.getTodayDate();
    const upcoming = this.getUpcomingDate();

    const { error, count } = await supabase
      .from(APPRAISALS_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .gte('start_date', today)
      .lte('start_date', upcoming);

    if (error) {
      throw new Error(error.message || 'Failed to load appraisal stats');
    }

    return count ?? 0;
  }

  private static async countBirthdaysThisMonth(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const { data, error } = await supabase
      .from(USERS_TABLE)
      .select('date_of_birth')
      .in('id', userIds)
      .not('date_of_birth', 'is', null);

    if (error) {
      throw new Error(error.message || 'Failed to load birthday stats');
    }

    const now = new Date();
    const month = now.getMonth();

    return (data ?? []).filter((row) => {
      if (!row.date_of_birth) return false;
      const dob = new Date(row.date_of_birth as string);
      return dob.getMonth() === month;
    }).length;
  }

  private static async countContractsExpiring(userIds: string[]): Promise<number> {
    if (userIds.length === 0) {
      return 0;
    }

    const today = this.getTodayDate();
    const upcoming = this.getUpcomingDate();

    const { error, count } = await supabase
      .from(DOCUMENTS_TABLE)
      .select('id', { count: 'exact', head: true })
      .in('user_id', userIds)
      .not('expiry_date', 'is', null)
      .gte('expiry_date', today)
      .lte('expiry_date', upcoming);

    if (error) {
      throw new Error(error.message || 'Failed to load contract stats');
    }

    return count ?? 0;
  }

  private static async buildOrganizationStats(employeeIds: string[]): Promise<OrganizationStats> {
    const [
      presentToday,
      onLeave,
      pendingLeaveRequests,
      upcomingAppraisals,
      activeOnboarding,
      activeOffboarding,
      birthdaysThisMonth,
      contractsExpiring,
    ] = await Promise.all([
      this.countPresentToday(employeeIds),
      this.countEmployeesOnLeave(employeeIds),
      this.countPendingLeaveRequests(employeeIds),
      this.countUpcomingAppraisals(employeeIds),
      this.countActiveOnboarding(employeeIds),
      this.countActiveOffboarding(employeeIds),
      this.countBirthdaysThisMonth(employeeIds),
      this.countContractsExpiring(employeeIds),
    ]);

    return {
      totalEmployees: employeeIds.length,
      presentToday,
      onLeave,
      pendingLeaveRequests,
      upcomingAppraisals,
      activeOnboardings: activeOnboarding,
      activeOffboardings: activeOffboarding,
      birthdaysThisMonth,
      contractsExpiring,
    };
  }

  private static async buildHrStats(employeeIds: string[]): Promise<HrStats> {
    const [
      presentToday,
      onLeave,
      pendingLeaveRequests,
      upcomingAppraisals,
      activeOnboarding,
      activeOffboarding,
      birthdaysThisMonth,
    ] = await Promise.all([
      this.countPresentToday(employeeIds),
      this.countEmployeesOnLeave(employeeIds),
      this.countPendingLeaveRequests(employeeIds),
      this.countUpcomingAppraisals(employeeIds),
      this.countActiveOnboarding(employeeIds),
      this.countActiveOffboarding(employeeIds),
      this.countBirthdaysThisMonth(employeeIds),
    ]);

    return {
      totalAssignedEmployees: employeeIds.length,
      presentToday,
      onLeave,
      pendingLeaveRequests,
      upcomingAppraisals,
      activeOnboarding,
      activeOffboarding,
      birthdaysThisMonth,
    };
  }

  private static async buildManagerStats(teamMemberIds: string[], managerId: string): Promise<ManagerStats> {
    const [
      presentToday,
      onLeave,
      pendingTeamLeaveRequests,
      upcomingAppraisals,
      totalTasks,
    ] = await Promise.all([
      this.countPresentToday(teamMemberIds),
      this.countEmployeesOnLeave(teamMemberIds),
      this.countPendingLeaveRequests(teamMemberIds),
      this.countUpcomingAppraisals(teamMemberIds),
      this.countManagerTasks(teamMemberIds, managerId),
    ]);

    return {
      totalTeamMembers: teamMemberIds.length,
      presentToday,
      onLeave,
      pendingTeamLeaveRequests,
      upcomingAppraisals,
      totalTasks,
    };
  }

  private static async countManagerTasks(teamMemberIds: string[], managerId: string): Promise<number> {
    // Count tasks assigned to manager, team members, or created by manager
    // Get team members using both reporting_manager_id and parent_id
    const { data: allTeamMembers } = await supabase
      .from(USERS_TABLE)
      .select('id')
      .or(`reporting_manager_id.eq.${managerId},parent_id.eq.${managerId}`)
      .eq('role', 'agent');

    const allTeamMemberIds = (allTeamMembers || []).map((m: { id: string }) => m.id);
    const allIds = [managerId, ...allTeamMemberIds];

    // Combine unique task IDs (avoid double counting)
    const taskIds = new Set<string>();

    // Get tasks assigned to manager or team members
    if (allIds.length > 0) {
      const { data: assignedTasks, error: assignedError } = await supabase
        .from(HRMS_TASKS_TABLE)
        .select('id')
        .in('assigned_to', allIds)
        .in('status', ['pending', 'in_progress']);

      if (assignedError) {
        console.error('Error counting assigned tasks:', assignedError);
      } else if (assignedTasks) {
        assignedTasks.forEach((task: { id: string }) => taskIds.add(task.id));
      }
    }

    // Get tasks created by manager (including those already counted above - Set will dedupe)
    const { data: createdTasks, error: createdError } = await supabase
      .from(HRMS_TASKS_TABLE)
      .select('id')
      .eq('assigned_by', managerId)
      .in('status', ['pending', 'in_progress']);

    if (createdError) {
      console.error('Error counting created tasks:', createdError);
    } else if (createdTasks) {
      createdTasks.forEach((task: { id: string }) => taskIds.add(task.id));
    }

    return taskIds.size;
  }

  private static async buildAgentData(agentId: string): Promise<AgentDashboardData> {
    const today = this.getTodayDate();
    const upcoming = this.getUpcomingDate();

    const attendancePromise = supabase
      .from(ATTENDANCE_TABLE)
      .select('*')
      .eq('user_id', agentId)
      .eq('date', today)
      .maybeSingle();

    const leaveBalancesPromise = supabase
      .from(LEAVE_BALANCES_TABLE)
      .select('*, leave_type:leave_type_id(name)')
      .eq('user_id', agentId);

    const pendingLeavesPromise = supabase
      .from(LEAVE_REQUESTS_TABLE)
      .select('*, leave_type:leave_type_id(name)')
      .eq('user_id', agentId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(5);

    const upcomingAppraisalPromise = supabase
      .from(APPRAISALS_TABLE)
      .select('*')
      .eq('user_id', agentId)
      .gte('start_date', today)
      .lte('start_date', upcoming)
      .order('start_date', { ascending: true })
      .maybeSingle();

    const documentsPromise = supabase
      .from(DOCUMENTS_TABLE)
      .select('id, title, document_type, expiry_date, created_at')
      .eq('user_id', agentId)
      .order('created_at', { ascending: false })
      .limit(5);

    const tasksPromise = supabase
      .from(HRMS_TASKS_TABLE)
      .select('id, title, status, due_date, priority')
      .eq('assigned_to', agentId)
      .not('status', 'in', '(completed,cancelled)')
      .order('due_date', { ascending: true })
      .limit(5);

    const [
      attendanceResult,
      leaveBalancesResult,
      pendingLeavesResult,
      upcomingAppraisalResult,
      documentsResult,
      tasksResult,
    ] = await Promise.all([
      attendancePromise,
      leaveBalancesPromise,
      pendingLeavesPromise,
      upcomingAppraisalPromise,
      documentsPromise,
      tasksPromise,
    ]);

    const attendanceToday = attendanceResult.data ?? null;
    const leaveBalances = leaveBalancesResult.data ?? [];
    const pendingLeaveRequests = pendingLeavesResult.data ?? [];
    const upcomingAppraisal = upcomingAppraisalResult.data ?? null;
    const documents = documentsResult.data ?? [];
    const tasks = tasksResult.data ?? [];

    return {
      attendanceToday,
      leaveBalances,
      pendingLeaveRequests,
      upcomingAppraisal,
      documents,
      tasks,
    };
  }
}


