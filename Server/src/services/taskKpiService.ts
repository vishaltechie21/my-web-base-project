import { supabase } from '../config/database.js';

type PeriodType = 'daily' | 'weekly' | 'monthly';

type HrmsTaskStatus = 'pending' | 'in_progress' | 'completed' | 'overdue' | 'cancelled';
type HrmsTaskPriority = 'low' | 'normal' | 'high' | 'urgent';

interface HrmsTaskRecord {
  id: string;
  assigned_to: string;
  status: HrmsTaskStatus;
  priority: HrmsTaskPriority;
  due_date: string;
  completed_at: string | null;
  last_updated_at: string | null;
  created_at: string;
  update_reminder_hours: number;
}

interface EmployeeKpiResult {
  user_id: string;
  period_type: PeriodType;
  period_value: string;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  performance_score: number;
}

export class TaskKpiService {
  private static readonly TASKS_TABLE = 'hrms_tasks';
  private static readonly KPI_TABLE = 'employee_kpis';
  private static readonly KPI_TEMPLATES_TABLE = 'kpi_templates';
  private static readonly TASK_PERFORMANCE_TEMPLATE_NAME = 'Task Performance';

  static async calculateEmployeeKpi(userId: string, periodType: PeriodType): Promise<EmployeeKpiResult> {
    const { start, end, periodValue } = this.getPeriodRange(periodType, new Date());

    const tasks = await this.loadTasksForUser(userId, start, end);

    const {
      totalTasks,
      completedTasks,
      overdueTasks,
      performanceScore,
    } = this.computeKpiFromTasks(tasks, end);

    await this.upsertKpi({
      user_id: userId,
      period_type: periodType,
      period_value: periodValue,
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
      overdue_tasks: overdueTasks,
      performance_score: performanceScore,
    });

    return {
      user_id: userId,
      period_type: periodType,
      period_value: periodValue,
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
      overdue_tasks: overdueTasks,
      performance_score: performanceScore,
    };
  }

  static async calculateAllEmployeesKpi(periodType: PeriodType): Promise<EmployeeKpiResult[]> {
    const { start, end, periodValue } = this.getPeriodRange(periodType, new Date());

    const { data, error } = await supabase
      .from(this.TASKS_TABLE)
      .select(
        'id, assigned_to, status, priority, due_date, completed_at, last_updated_at, created_at, update_reminder_hours'
      )
      .gte('due_date', start.toISOString())
      .lte('due_date', end.toISOString());

    if (error) {
      throw new Error(error.message || 'Failed to load tasks for KPI calculation');
    }

    const tasks = (data ?? []) as HrmsTaskRecord[];

    const tasksByUser = new Map<string, HrmsTaskRecord[]>();
    for (const task of tasks) {
      if (!tasksByUser.has(task.assigned_to)) {
        tasksByUser.set(task.assigned_to, []);
      }
      tasksByUser.get(task.assigned_to)?.push(task);
    }

    const results: EmployeeKpiResult[] = [];

    for (const [userId, userTasks] of tasksByUser.entries()) {
      const {
        totalTasks,
        completedTasks,
        overdueTasks,
        performanceScore,
      } = this.computeKpiFromTasks(userTasks, end);

      const result: EmployeeKpiResult = {
        user_id: userId,
        period_type: periodType,
        period_value: periodValue,
        total_tasks: totalTasks,
        completed_tasks: completedTasks,
        overdue_tasks: overdueTasks,
        performance_score: performanceScore,
      };

      results.push(result);

      await this.upsertKpi(result);
    }

    return results;
  }

  static async getEmployeeKpi(userId: string, periodType: PeriodType): Promise<EmployeeKpiResult | null> {
    const { periodValue } = this.getPeriodRange(periodType, new Date());
    const organizationId = await this.getOrganizationIdForUser(userId);
    if (!organizationId) {
      return null;
    }

    const templateId = await this.getOrCreateTaskPerformanceTemplate(organizationId);
    const period = `${periodType}:${periodValue}`;

    const { data, error } = await supabase
      .from(this.KPI_TABLE)
      .select('*')
      .eq('user_id', userId)
      .eq('kpi_template_id', templateId)
      .eq('period', period)
      .maybeSingle();

    if (error) {
      throw new Error(error.message || 'Failed to load KPI');
    }

    if (!data) {
      return null;
    }

    return this.mapKpiRecordToResult(data);
  }

  static async getTeamKpi(managerId: string, periodType: PeriodType): Promise<EmployeeKpiResult[]> {
    const { periodValue } = this.getPeriodRange(periodType, new Date());

    const { data: manager, error: mgrError } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', managerId)
      .maybeSingle();

    if (mgrError || !manager) {
      throw new Error(mgrError?.message || 'Manager not found');
    }

    const organizationId = manager.organization_id as string;
    const templateId = await this.getOrCreateTaskPerformanceTemplate(organizationId);
    const period = `${periodType}:${periodValue}`;

    const { data: teamMembers, error: teamError } = await supabase
      .from('users')
      .select('id')
      .eq('reporting_manager_id', managerId)
      .eq('role', 'agent');

    if (teamError) {
      throw new Error(teamError.message || 'Failed to load team members');
    }

    const memberIds = (teamMembers ?? []).map((row) => row.id as string);

    if (memberIds.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from(this.KPI_TABLE)
      .select('*')
      .in('user_id', memberIds)
      .eq('kpi_template_id', templateId)
      .eq('period', period);

    if (error) {
      throw new Error(error.message || 'Failed to load team KPI');
    }

    return (data ?? []).map(this.mapKpiRecordToResult);
  }

  static async getHrKpi(hrId: string, periodType: PeriodType): Promise<EmployeeKpiResult[]> {
    const { periodValue } = this.getPeriodRange(periodType, new Date());

    const { data: hr, error: hrError } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', hrId)
      .maybeSingle();

    if (hrError || !hr) {
      throw new Error(hrError?.message || 'HR not found');
    }

    const organizationId = hr.organization_id as string;
    const templateId = await this.getOrCreateTaskPerformanceTemplate(organizationId);
    const period = `${periodType}:${periodValue}`;

    const { data: employees, error: empError } = await supabase
      .from('users')
      .select('id')
      .eq('hr_manager_id', hrId)
      .in('role', ['manager', 'agent']);

    if (empError) {
      throw new Error(empError.message || 'Failed to load HR employees');
    }

    const employeeIds = (employees ?? []).map((row) => row.id as string);

    if (employeeIds.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from(this.KPI_TABLE)
      .select('*')
      .in('user_id', employeeIds)
      .eq('kpi_template_id', templateId)
      .eq('period', period);

    if (error) {
      throw new Error(error.message || 'Failed to load HR KPI');
    }

    return (data ?? []).map(this.mapKpiRecordToResult);
  }

  static async getOrganizationKpi(organizationId: string, periodType: PeriodType): Promise<EmployeeKpiResult[]> {
    const { periodValue } = this.getPeriodRange(periodType, new Date());
    const templateId = await this.getOrCreateTaskPerformanceTemplate(organizationId);
    const period = `${periodType}:${periodValue}`;

    const { data: employees, error: empError } = await supabase
      .from('users')
      .select('id')
      .eq('organization_id', organizationId)
      .in('role', ['manager', 'agent']);

    if (empError) {
      throw new Error(empError.message || 'Failed to load organization employees');
    }

    const employeeIds = (employees ?? []).map((row) => row.id as string);

    if (employeeIds.length === 0) {
      return [];
    }

    const { data, error } = await supabase
      .from(this.KPI_TABLE)
      .select('*')
      .in('user_id', employeeIds)
      .eq('kpi_template_id', templateId)
      .eq('period', period);

    if (error) {
      throw new Error(error.message || 'Failed to load organization KPI');
    }

    return (data ?? []).map(this.mapKpiRecordToResult);
  }

  private static mapKpiRecordToResult(record: Record<string, unknown>): EmployeeKpiResult {
    const metadata = record.notes ? JSON.parse(record.notes as string) : {};
    const [periodType, periodValue] = (record.period as string).split(':');

    return {
      user_id: record.user_id as string,
      period_type: periodType as PeriodType,
      period_value: periodValue || '',
      total_tasks: metadata.total_tasks ?? 0,
      completed_tasks: metadata.completed_tasks ?? 0,
      overdue_tasks: metadata.overdue_tasks ?? 0,
      performance_score: Number(record.actual_value ?? 0),
    };
  }

  static async recalculateForTask(taskId: string): Promise<void> {
    const { data, error } = await supabase
      .from(this.TASKS_TABLE)
      .select('assigned_to, due_date')
      .eq('id', taskId)
      .maybeSingle();

    if (error || !data) {
      return;
    }

    const assignedTo = data.assigned_to as string;
    const _dueDate = new Date(data.due_date as string);

    await this.calculateEmployeeKpi(assignedTo, 'daily');
    await this.calculateEmployeeKpi(assignedTo, 'weekly');
    await this.calculateEmployeeKpi(assignedTo, 'monthly');
    await this.calculateEmployeeKpi(assignedTo, 'daily');
    await this.calculateEmployeeKpi(assignedTo, 'weekly');
    await this.calculateEmployeeKpi(assignedTo, 'monthly');
  }

  private static async loadTasksForUser(userId: string, start: Date, end: Date): Promise<HrmsTaskRecord[]> {
    const { data, error } = await supabase
      .from(this.TASKS_TABLE)
      .select(
        'id, assigned_to, status, priority, due_date, completed_at, last_updated_at, created_at, update_reminder_hours'
      )
      .eq('assigned_to', userId)
      .gte('due_date', start.toISOString())
      .lte('due_date', end.toISOString());

    if (error) {
      throw new Error(error.message || 'Failed to load tasks for user KPI');
    }

    return (data ?? []) as HrmsTaskRecord[];
  }

  private static computeKpiFromTasks(tasks: HrmsTaskRecord[], periodEnd: Date): {
    totalTasks: number;
    completedTasks: number;
    overdueTasks: number;
    performanceScore: number;
  } {
    if (tasks.length === 0) {
      return {
        totalTasks: 0,
        completedTasks: 0,
        overdueTasks: 0,
        performanceScore: 0,
      };
    }

    let totalWeightedScore = 0;
    let maxWeightedScore = 0;
    let completedTasks = 0;
    // This represents tasks that are either overdue or performance impacted
    let overdueTasks = 0;

    for (const task of tasks) {
      const { baseScore, isCompleted, isOverdue } = this.getTaskBaseScore(task, periodEnd);
      const priorityWeight = this.getPriorityWeight(task.priority);

      const isImpacted = this.isTaskNotUpdated(task, periodEnd);

      const taskWeightedScore = baseScore * priorityWeight;
      const taskMaxScore = 100 * priorityWeight;

      totalWeightedScore += taskWeightedScore;
      maxWeightedScore += taskMaxScore;

      if (isCompleted) {
        completedTasks += 1;
      }

      if (isOverdue || isImpacted) {
        overdueTasks += 1;
      }
    }

    const performanceScore = maxWeightedScore > 0 ? (totalWeightedScore / maxWeightedScore) * 100 : 0;

    return {
      totalTasks: tasks.length,
      completedTasks,
      overdueTasks,
      performanceScore: Number(performanceScore.toFixed(2)),
    };
  }

  private static getTaskBaseScore(task: HrmsTaskRecord, periodEnd: Date): {
    baseScore: number;
    isCompleted: boolean;
    isOverdue: boolean;
  } {
    const dueDate = new Date(task.due_date);
    const completedAt = task.completed_at ? new Date(task.completed_at) : null;

    const dayInMs = 24 * 60 * 60 * 1000;

    if (task.status === 'completed' && completedAt) {
      if (completedAt <= dueDate) {
        return { baseScore: 100, isCompleted: true, isOverdue: false };
      }

      const diffMs = completedAt.getTime() - dueDate.getTime();
      if (diffMs <= dayInMs) {
        return { baseScore: 70, isCompleted: true, isOverdue: false };
      }

      return { baseScore: 40, isCompleted: true, isOverdue: false };
    }

    if (periodEnd > dueDate && task.status !== 'completed' && task.status !== 'cancelled') {
      return { baseScore: 0, isCompleted: false, isOverdue: true };
    }

    return { baseScore: 0, isCompleted: false, isOverdue: false };
  }

  /**
   * Determine if a task is performance impacted because it was not updated
   * within the configured reminder window, even if it is not yet overdue.
   * This mirrors the client-side logic in `HrmsTaskService.isTaskNotUpdated`
   * so that KPI calculations stay in sync with the HRMS task list.
   */
  private static isTaskNotUpdated(task: HrmsTaskRecord, evaluationDate: Date): boolean {
    if (task.status === 'completed' || task.status === 'cancelled') {
      return false;
    }

    const dueDate = new Date(task.due_date);

    // If task is already overdue, we treat it as overdue rather than "not updated"
    if (evaluationDate > dueDate) {
      return false;
    }

    const lastUpdatedSource = task.last_updated_at ?? task.created_at;
    const lastUpdate = new Date(lastUpdatedSource);

    if (Number.isNaN(lastUpdate.getTime())) {
      return false;
    }

    const reminderHours =
      typeof task.update_reminder_hours === 'number' && task.update_reminder_hours > 0
        ? task.update_reminder_hours
        : 24;

    const updateDeadline = new Date(lastUpdate.getTime() + reminderHours * 60 * 60 * 1000);

    return updateDeadline < evaluationDate && dueDate > evaluationDate;
  }

  private static getPriorityWeight(priority: HrmsTaskPriority): number {
    switch (priority) {
      case 'low':
        return 1;
      case 'normal':
        return 1.2;
      case 'high':
        return 1.5;
      case 'urgent':
        return 2;
      default:
        return 1;
    }
  }

  private static async getOrCreateTaskPerformanceTemplate(organizationId: string): Promise<string> {
    const { data: existing, error: findError } = await supabase
      .from(this.KPI_TEMPLATES_TABLE)
      .select('id')
      .eq('organization_id', organizationId)
      .eq('name', this.TASK_PERFORMANCE_TEMPLATE_NAME)
      .eq('is_active', true)
      .maybeSingle();

    if (findError && findError.code !== 'PGRST116') {
      throw new Error(findError.message || 'Failed to find KPI template');
    }

    if (existing) {
      return existing.id as string;
    }

    const { data: created, error: createError } = await supabase
      .from(this.KPI_TEMPLATES_TABLE)
      .insert({
        organization_id: organizationId,
        name: this.TASK_PERFORMANCE_TEMPLATE_NAME,
        description: 'Task-based performance KPI calculated from HRMS task completion',
        category: 'task_performance',
        target_value: 100,
        unit: 'percentage',
        is_active: true,
      })
      .select('id')
      .single();

    if (createError || !created) {
      throw new Error(createError?.message || 'Failed to create KPI template');
    }

    return created.id as string;
  }

  private static async getOrganizationIdForUser(userId: string): Promise<string | null> {
    const { data, error } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', userId)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    return data.organization_id as string | null;
  }

  private static async upsertKpi(payload: Omit<EmployeeKpiResult, 'id'>): Promise<void> {
    const organizationId = await this.getOrganizationIdForUser(payload.user_id);
    if (!organizationId) {
      throw new Error('User organization not found');
    }

    const templateId = await this.getOrCreateTaskPerformanceTemplate(organizationId);

    const metadata = {
      total_tasks: payload.total_tasks,
      completed_tasks: payload.completed_tasks,
      overdue_tasks: payload.overdue_tasks,
      period_type: payload.period_type,
    };

    const kpiRecord = {
      user_id: payload.user_id,
      kpi_template_id: templateId,
      period: `${payload.period_type}:${payload.period_value}`,
      target_value: 100,
      actual_value: payload.performance_score,
      status: this.getKpiStatus(payload.performance_score),
      notes: JSON.stringify(metadata),
      evaluated_by: payload.user_id,
    };

    const { error } = await supabase
      .from(this.KPI_TABLE)
      .upsert(kpiRecord, {
        onConflict: 'user_id,kpi_template_id,period',
      });

    if (error) {
      throw new Error(error.message || 'Failed to save KPI');
    }
  }

  private static getKpiStatus(score: number): 'on_track' | 'at_risk' | 'below_target' {
    if (score >= 80) return 'on_track';
    if (score >= 60) return 'at_risk';
    return 'below_target';
  }

  private static getPeriodRange(periodType: PeriodType, reference: Date): {
    start: Date;
    end: Date;
    periodValue: string;
  } {
    const start = new Date(reference);
    const end = new Date(reference);

    if (periodType === 'daily') {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
      const periodValue = start.toISOString().slice(0, 10);
      return { start, end, periodValue };
    }

    if (periodType === 'weekly') {
      const day = reference.getUTCDay() || 7;
      const diffToMonday = day - 1;
      start.setUTCDate(reference.getUTCDate() - diffToMonday);
      start.setUTCHours(0, 0, 0, 0);

      end.setUTCDate(start.getUTCDate() + 6);
      end.setUTCHours(23, 59, 59, 999);

      const year = start.getUTCFullYear();
      const week = this.getIsoWeekNumber(start);
      const periodValue = `${year}-W${week.toString().padStart(2, '0')}`;
      return { start, end, periodValue };
    }

    if (periodType === 'monthly') {
      start.setUTCDate(1);
      start.setUTCHours(0, 0, 0, 0);

      end.setUTCMonth(start.getUTCMonth() + 1, 0);
      end.setUTCHours(23, 59, 59, 999);

      const year = start.getUTCFullYear();
      const month = (start.getUTCMonth() + 1).toString().padStart(2, '0');
      const periodValue = `${year}-${month}`;
      return { start, end, periodValue };
    }

    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    const periodValueFallback = start.toISOString().slice(0, 10);
    return { start, end, periodValue: periodValueFallback };
  }

  private static getIsoWeekNumber(date: Date): number {
    const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    const weekNum = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return weekNum;
  }
}


