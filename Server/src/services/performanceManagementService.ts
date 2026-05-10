import { supabase } from '../config/database.js';
import type {
  KPITemplate,
  EmployeeKPI,
  Appraisal,
  AppraisalFeedback,
  KPIAssignmentData,
  AppraisalFormData,
  AppraisalStatus,
  KPIStatus
} from '../types/hrms.js';

export class PerformanceManagementService {
  /**
   * Get KPI templates
   */
  static async getKPITemplates(organizationId: string): Promise<KPITemplate[]> {
    const { data, error } = await supabase
      .from('kpi_templates')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) throw error;
    return (data as KPITemplate[]) || [];
  }

  /**
   * Create KPI template
   */
  static async createKPITemplate(organizationId: string, data: Partial<KPITemplate>): Promise<KPITemplate> {
    const { data: template, error } = await supabase
      .from('kpi_templates')
      .insert({
        organization_id: organizationId,
        ...data,
        is_active: true,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return template as KPITemplate;
  }

  /**
   * Assign KPI to employee
   */
  static async assignKPI(userId: string, evaluatorId: string, data: KPIAssignmentData): Promise<EmployeeKPI> {
    const { data: kpi, error } = await supabase
      .from('employee_kpis')
      .insert({
        user_id: userId,
        kpi_template_id: data.kpi_template_id,
        period: data.period,
        target_value: data.target_value,
        status: 'on_track',
        evaluated_by: evaluatorId,
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return kpi as EmployeeKPI;
  }

  /**
   * Update KPI value
   */
  static async updateKPIValue(kpiId: string, actualValue: number, notes?: string): Promise<EmployeeKPI> {
    const { data: kpi, error: fetchError } = await supabase
      .from('employee_kpis')
      .select('target_value')
      .eq('id', kpiId)
      .single();

    if (fetchError || !kpi) throw new Error('KPI not found');

    const achievement = (actualValue / kpi.target_value) * 100;
    let status: KPIStatus = 'on_track';
    if (achievement < 70) {
      status = 'below_target';
    } else if (achievement < 90) {
      status = 'at_risk';
    }

    const { data, error } = await supabase
      .from('employee_kpis')
      .update({
        actual_value: actualValue,
        status,
        notes: notes || null,
        evaluated_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', kpiId)
      .select()
      .single();

    if (error) throw error;
    return data as EmployeeKPI;
  }

  /**
   * Get employee KPIs
   */
  static async getEmployeeKPIs(userId: string, period?: string): Promise<EmployeeKPI[]> {
    let query = supabase
      .from('employee_kpis')
      .select(`
        *,
        kpi_template:kpi_templates (*),
        evaluator:users!employee_kpis_evaluated_by_fkey (id, name)
      `)
      .eq('user_id', userId);

    if (period) {
      query = query.eq('period', period);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data as EmployeeKPI[]) || [];
  }

  /**
   * Create appraisal
   */
  static async createAppraisal(userId: string, data: AppraisalFormData): Promise<Appraisal> {
    const { data: appraisal, error } = await supabase
      .from('appraisals')
      .insert({
        user_id: userId,
        appraisal_period: data.appraisal_period,
        start_date: data.start_date,
        end_date: data.end_date,
        reviewer_id: data.reviewer_id,
        status: 'draft',
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return appraisal as Appraisal;
  }

  /**
   * Update appraisal
   */
  static async updateAppraisal(appraisalId: string, data: Partial<Appraisal & { status?: AppraisalStatus }>): Promise<Appraisal> {
    const updateData: any = {
      ...data,
      updated_at: new Date().toISOString()
    };

    if (data.status === 'completed' && !data.reviewed_at) {
      updateData.reviewed_at = new Date().toISOString();
    }

    const { data: updated, error } = await supabase
      .from('appraisals')
      .update(updateData)
      .eq('id', appraisalId)
      .select()
      .single();

    if (error) throw error;
    return updated as Appraisal;
  }

  /**
   * Submit appraisal feedback
   */
  static async submitAppraisalFeedback(appraisalId: string, addedBy: string, feedback: Partial<AppraisalFeedback>): Promise<AppraisalFeedback> {
    const { data, error } = await supabase
      .from('appraisal_feedbacks')
      .insert({
        appraisal_id: appraisalId,
        feedback_type: feedback.feedback_type,
        title: feedback.title,
        description: feedback.description,
        added_by: addedBy
      })
      .select()
      .single();

    if (error) throw error;
    return data as AppraisalFeedback;
  }

  /**
   * Get appraisals with filters
   */
  static async getAppraisals(filters?: {
    userId?: string;
    status?: AppraisalStatus;
    organizationId?: string;
  }): Promise<Appraisal[]> {
    let query = supabase
      .from('appraisals')
      .select(`
        *,
        user:users!appraisals_user_id_fkey (id, name, email),
        reviewer:users!appraisals_reviewer_id_fkey (id, name, email),
        feedbacks:appraisal_feedbacks (*)
      `);

    if (filters?.userId) {
      query = query.eq('user_id', filters.userId);
    } else if (filters?.organizationId) {
      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', filters.organizationId);

      const userIds = orgUsers?.map((u) => u.id) || [];
      if (userIds.length > 0) {
        query = query.in('user_id', userIds);
      } else {
        return [];
      }
    }

    if (filters?.status) {
      query = query.eq('status', filters.status);
    }

    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return (data as Appraisal[]) || [];
  }

  /**
   * Evaluate performance from tasks
   */
  static async evaluatePerformanceFromTasks(userId: string, period?: string): Promise<{
    taskCompletionRate: number
    overdueTasks: number
    notUpdatedTasks: number
    performanceRating: number
    recommendation: string
  }> {
    // Basic calculation based on hrms_tasks table
    const { data: tasks, error } = await supabase
      .from('hrms_tasks')
      .select('status, due_date, updated_at')
      .eq('assigned_to', userId);

    if (error) throw error;
    if (!tasks || tasks.length === 0) {
      return {
        taskCompletionRate: 0,
        overdueTasks: 0,
        notUpdatedTasks: 0,
        performanceRating: 0,
        recommendation: 'No tasks found for evaluation'
      };
    }

    const completed = tasks.filter(t => t.status === 'completed').length;
    const total = tasks.length;
    const rate = (completed / total) * 100;
    
    const now = new Date();
    const overdue = tasks.filter(t => t.status !== 'completed' && t.due_date && new Date(t.due_date) < now).length;
    
    // Not updated in last 7 days
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const notUpdated = tasks.filter(t => t.status !== 'completed' && t.updated_at && new Date(t.updated_at) < weekAgo).length;

    let rating = (rate / 20); // 0-5 scale
    if (overdue > 2) rating -= 0.5;
    rating = Math.max(0, Math.min(5, rating));

    let recommendation = 'Good performance, keep it up!';
    if (rating < 3) recommendation = 'Needs improvement in task completion timeliness';
    else if (rating > 4.5) recommendation = 'Outstanding performance, potential candidate for promotion';

    return {
      taskCompletionRate: Math.round(rate),
      overdueTasks: overdue,
      notUpdatedTasks: notUpdated,
      performanceRating: Number(rating.toFixed(1)),
      recommendation
    };
  }
}
