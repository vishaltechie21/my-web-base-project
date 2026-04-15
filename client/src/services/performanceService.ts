import { API_BASE_URL } from '../api';

export type PeriodType = 'daily' | 'weekly' | 'monthly';

export interface EmployeeKpi {
  user_id: string;
  period_type: PeriodType;
  period_value: string;
  total_tasks: number;
  completed_tasks: number;
  overdue_tasks: number;
  performance_score: number;
}

type PerformanceSuccessResponse<T> = {
  success: true;
  data: T;
};

type PerformanceErrorResponse = {
  success: false;
  error: string;
};

type PerformanceApiResponse<T> = PerformanceSuccessResponse<T> | PerformanceErrorResponse;

function buildHeaders(): HeadersInit {
  const savedSession = localStorage.getItem('user_session');
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string };
      return {
        'Content-Type': 'application/json',
        'X-User-Id': parsed.user_id ?? '',
        'X-User-Role': parsed.role ?? '',
      };
    } catch (error) {
      console.error('Failed to parse user session', error);
    }
  }

  return {
    'Content-Type': 'application/json',
    'X-User-Id': '',
    'X-User-Role': '',
  };
}

async function getRequest<T>(path: string, period: PeriodType): Promise<T> {
  const url = `${API_BASE_URL}/api/performance${path}?period=${period}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: buildHeaders(),
  });

  const body = (await response.json()) as PerformanceApiResponse<T>;

  if (!response.ok || !body.success) {
    const message = 'error' in body ? body.error : response.statusText;
    throw new Error(message || 'Failed to load performance data');
  }

  return body.data;
}

export interface OrganizationKpi extends EmployeeKpi {
  user_name: string;
  user_email: string | null;
  user_role: string | null;
  hr_manager_id: string | null;
  reporting_manager_id: string | null;
}

export class TaskPerformanceService {
  static async getMyPerformance(period: PeriodType = 'monthly'): Promise<EmployeeKpi> {
    const data = await getRequest<EmployeeKpi>('/my', period);
    return data;
  }

  static async getOrganizationPerformance(period: PeriodType = 'monthly'): Promise<OrganizationKpi[]> {
    const data = await getRequest<OrganizationKpi[]>('/org', period);
    return data;
  }

  static async getHrPerformance(period: PeriodType = 'monthly'): Promise<OrganizationKpi[]> {
    const data = await getRequest<OrganizationKpi[]>('/hr', period);
    return data;
  }
}

import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  KPITemplate,
  EmployeeKPI,
  Appraisal,
  AppraisalFeedback,
  KPIAssignmentData,
  AppraisalFormData,
  KPIStatus,
  AppraisalStatus
} from '../types/hrms'
import { HrmsTaskService } from './hrmsTaskService'

export class PerformanceService {
  constructor(private user: CrmUserProfile) {}

  /**
   * Get KPI templates for organization
   */
  async getKPITemplates(organizationId: string): Promise<KPITemplate[]> {
    try {
      const { data, error } = await supabase
        .from('kpi_templates')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('name', { ascending: true })

      if (error) {
        console.error('Error fetching KPI templates:', error)
        throw new Error(`Failed to fetch KPI templates: ${error.message}`)
      }

      return (data as KPITemplate[]) || []
    } catch (error) {
      console.error('Error in getKPITemplates:', error)
      throw error
    }
  }

  /**
   * Create KPI template (HR only)
   */
  async createKPITemplate(
    organizationId: string,
    data: {
      name: string
      description?: string
      category?: string
      target_value?: number
      unit?: string
    }
  ): Promise<KPITemplate> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to create KPI templates')
      }

      const { data: template, error } = await supabase
        .from('kpi_templates')
        .insert({
          organization_id: organizationId,
          ...data,
          is_active: true
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating KPI template:', error)
        throw new Error(`Failed to create KPI template: ${error.message}`)
      }

      return template as KPITemplate
    } catch (error) {
      console.error('Error in createKPITemplate:', error)
      throw error
    }
  }

  /**
   * Assign KPI to employee
   */
  async assignKPI(
    userId: string,
    data: KPIAssignmentData
  ): Promise<EmployeeKPI> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You do not have permission to assign KPIs')
      }

      const { data: kpi, error } = await supabase
        .from('employee_kpis')
        .insert({
          user_id: userId,
          kpi_template_id: data.kpi_template_id,
          period: data.period,
          target_value: data.target_value,
          actual_value: null,
          status: 'on_track',
          evaluated_by: this.user.id
        })
        .select()
        .single()

      if (error) {
        console.error('Error assigning KPI:', error)
        throw new Error(`Failed to assign KPI: ${error.message}`)
      }

      return kpi as EmployeeKPI
    } catch (error) {
      console.error('Error in assignKPI:', error)
      throw error
    }
  }

  /**
   * Update KPI value
   */
  async updateKPIValue(
    kpiId: string,
    actualValue: number,
    notes?: string
  ): Promise<EmployeeKPI> {
    try {
      // Get KPI to check permissions
      const { data: kpi } = await supabase
        .from('employee_kpis')
        .select('*')
        .eq('id', kpiId)
        .single()

      if (!kpi) {
        throw new Error('KPI not found')
      }

      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== kpi.user_id) {
        throw new Error('You can only update your own KPIs')
      }

      // Calculate status based on achievement
      const targetValue = kpi.target_value
      // Guard against division by zero: when the target is 0 the KPI is not properly
      // configured, so we default the achievement to 100 % which keeps the status as
      // 'on_track' rather than producing Infinity/NaN and silently misclassifying it.
      const achievement = targetValue > 0 ? (actualValue / targetValue) * 100 : 100
      let status: KPIStatus = 'on_track'
      if (achievement < 70) {
        status = 'below_target'
      } else if (achievement < 90) {
        status = 'at_risk'
      }

      const { data, error } = await supabase
        .from('employee_kpis')
        .update({
          actual_value: actualValue,
          status,
          notes: notes || null,
          evaluated_at: new Date().toISOString()
        })
        .eq('id', kpiId)
        .select()
        .single()

      if (error) {
        console.error('Error updating KPI value:', error)
        throw new Error(`Failed to update KPI value: ${error.message}`)
      }

      return data as EmployeeKPI
    } catch (error) {
      console.error('Error in updateKPIValue:', error)
      throw error
    }
  }

  /**
   * Get employee KPIs
   */
  async getEmployeeKPIs(userId: string, period?: string): Promise<EmployeeKPI[]> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You do not have permission to view these KPIs')
      }

      let query = supabase
        .from('employee_kpis')
        .select(
          `
          *,
          kpi_template:kpi_templates (*),
          evaluator:users!employee_kpis_evaluated_by_fkey (id, name)
        `
        )
        .eq('user_id', userId)

      if (period) {
        query = query.eq('period', period)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching employee KPIs:', error)
        throw new Error(`Failed to fetch employee KPIs: ${error.message}`)
      }

      return (data as EmployeeKPI[]) || []
    } catch (error) {
      console.error('Error in getEmployeeKPIs:', error)
      throw error
    }
  }

  /**
   * Create appraisal
   */
  async createAppraisal(userId: string, data: AppraisalFormData): Promise<Appraisal> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You do not have permission to create appraisals')
      }

      const { data: appraisal, error } = await supabase
        .from('appraisals')
        .insert({
          user_id: userId,
          appraisal_period: data.appraisal_period,
          start_date: data.start_date,
          end_date: data.end_date,
          reviewer_id: data.reviewer_id,
          status: 'draft'
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating appraisal:', error)
        throw new Error(`Failed to create appraisal: ${error.message}`)
      }

      return appraisal as Appraisal
    } catch (error) {
      console.error('Error in createAppraisal:', error)
      throw error
    }
  }

  /**
   * Update appraisal
   */
  async updateAppraisal(
    appraisalId: string,
    data: Partial<AppraisalFormData & { status?: AppraisalStatus; overall_rating?: number; employee_comments?: string; manager_comments?: string }>
  ): Promise<Appraisal> {
    try {
      // Get appraisal to check permissions
      const { data: appraisal } = await supabase
        .from('appraisals')
        .select('*')
        .eq('id', appraisalId)
        .single()

      if (!appraisal) {
        throw new Error('Appraisal not found')
      }

      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== appraisal.user_id) {
        throw new Error('You do not have permission to update this appraisal')
      }

      const updateData: Record<string, unknown> = {}
      if (data.status) updateData.status = data.status
      if (data.overall_rating !== undefined) updateData.overall_rating = data.overall_rating
      if (data.employee_comments !== undefined) updateData.employee_comments = data.employee_comments
      if (data.manager_comments !== undefined) updateData.manager_comments = data.manager_comments
      if (data.reviewer_id) updateData.reviewer_id = data.reviewer_id
      if (data.appraisal_period) updateData.appraisal_period = data.appraisal_period
      if (data.start_date) updateData.start_date = data.start_date
      if (data.end_date) updateData.end_date = data.end_date

      if (data.status === 'completed' && !updateData.reviewed_at) {
        updateData.reviewed_at = new Date().toISOString()
      }

      const { data: updated, error } = await supabase
        .from('appraisals')
        .update(updateData)
        .eq('id', appraisalId)
        .select()
        .single()

      if (error) {
        console.error('Error updating appraisal:', error)
        throw new Error(`Failed to update appraisal: ${error.message}`)
      }

      return updated as Appraisal
    } catch (error) {
      console.error('Error in updateAppraisal:', error)
      throw error
    }
  }

  /**
   * Submit appraisal feedback
   */
  async submitAppraisalFeedback(
    appraisalId: string,
    feedback: {
      feedback_type: 'strength' | 'improvement_area' | 'goal'
      title: string
      description: string
    }
  ): Promise<AppraisalFeedback> {
    try {
      // Get appraisal to check permissions
      const { data: appraisal } = await supabase
        .from('appraisals')
        .select('*')
        .eq('id', appraisalId)
        .single()

      if (!appraisal) {
        throw new Error('Appraisal not found')
      }

      // Check permissions
      if (
        this.user.role === 'agent' &&
        this.user.id !== appraisal.user_id &&
        this.user.id !== appraisal.reviewer_id
      ) {
        throw new Error('You do not have permission to add feedback to this appraisal')
      }

      const { data, error } = await supabase
        .from('appraisal_feedbacks')
        .insert({
          appraisal_id: appraisalId,
          feedback_type: feedback.feedback_type,
          title: feedback.title,
          description: feedback.description,
          added_by: this.user.id
        })
        .select()
        .single()

      if (error) {
        console.error('Error submitting appraisal feedback:', error)
        throw new Error(`Failed to submit appraisal feedback: ${error.message}`)
      }

      return data as AppraisalFeedback
    } catch (error) {
      console.error('Error in submitAppraisalFeedback:', error)
      throw error
    }
  }

  /**
   * Get appraisals with filters
   */
  async getAppraisals(filters?: {
    userId?: string
    status?: AppraisalStatus
    organizationId?: string
  }): Promise<Appraisal[]> {
    try {
      let query = supabase
        .from('appraisals')
        .select(
          `
          *,
          user:users!appraisals_user_id_fkey (id, name, email),
          reviewer:users!appraisals_reviewer_id_fkey (id, name, email),
          feedbacks:appraisal_feedbacks (*)
        `
        )

      if (filters?.userId) {
        query = query.eq('user_id', filters.userId)
      } else if (filters?.organizationId) {
        // Get all users in organization
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', filters.organizationId)
          .in('role', ['manager', 'agent'])

        const userIds = orgUsers?.map((u) => u.id) || []
        if (userIds.length > 0) {
          query = query.in('user_id', userIds)
        } else {
          return []
        }
      }

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching appraisals:', error)
        throw new Error(`Failed to fetch appraisals: ${error.message}`)
      }

      return (data as Appraisal[]) || []
    } catch (error) {
      console.error('Error in getAppraisals:', error)
      throw error
    }
  }

  /**
   * Evaluate employee performance based on task completion
   * Tasks that are overdue or not updated in time will negatively impact performance
   */
  async evaluatePerformanceFromTasks(userId: string, period?: string): Promise<{
    taskCompletionRate: number
    overdueTasks: number
    notUpdatedTasks: number
    performanceRating: number // 1-5 rating based on task performance
    recommendation: string
  }> {
    try {
      const taskService = new HrmsTaskService(this.user)
      
      // Get task statistics
      const taskStats = await taskService.checkTaskPerformanceImpact(userId)
      const allTasks = await taskService.getTasks({ assignedTo: userId })
      
      // Filter tasks by period if specified
      let periodTasks = allTasks
      if (period) {
        const periodStart = new Date(period)
        const periodEnd = new Date(periodStart)
        periodEnd.setMonth(periodEnd.getMonth() + 1)
        
        periodTasks = allTasks.filter(task => {
          const taskDate = new Date(task.created_at)
          return taskDate >= periodStart && taskDate < periodEnd
        })
      }
      
      const totalTasks = periodTasks.length
      const completedTasks = periodTasks.filter(t => t.status === 'completed').length
      const taskCompletionRate = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 100
      
      // Calculate performance rating (1-5 scale)
      // Base rating starts at 5 (excellent)
      let performanceRating = 5
      
      // Deduct points for overdue tasks
      if (taskStats.overdueTasks > 0) {
        const overduePenalty = Math.min(taskStats.overdueTasks * 0.5, 2) // Max 2 point deduction
        performanceRating -= overduePenalty
      }
      
      // Deduct points for tasks not updated in time
      if (taskStats.notUpdatedTasks > 0) {
        const notUpdatedPenalty = Math.min(taskStats.notUpdatedTasks * 0.3, 1.5) // Max 1.5 point deduction
        performanceRating -= notUpdatedPenalty
      }
      
      // Deduct points for low completion rate
      if (taskCompletionRate < 80) {
        const completionPenalty = (80 - taskCompletionRate) / 20 // Up to 1 point deduction
        performanceRating -= completionPenalty
      }
      
      // Ensure rating is between 1 and 5
      performanceRating = Math.max(1, Math.min(5, performanceRating))
      
      // Generate recommendation
      let recommendation = 'Excellent task performance!'
      if (performanceRating < 2) {
        recommendation = 'Critical: Multiple overdue tasks and poor completion rate. Immediate attention required.'
      } else if (performanceRating < 3) {
        recommendation = 'Poor: Significant number of overdue or not updated tasks. Performance improvement needed.'
      } else if (performanceRating < 4) {
        recommendation = 'Needs Improvement: Some tasks are overdue or not updated. Focus on timely task completion.'
      } else if (performanceRating < 4.5) {
        recommendation = 'Good: Most tasks completed on time. Minor improvements needed.'
      }
      
      return {
        taskCompletionRate,
        overdueTasks: taskStats.overdueTasks,
        notUpdatedTasks: taskStats.notUpdatedTasks,
        performanceRating: Math.round(performanceRating * 100) / 100, // Round to 2 decimal places
        recommendation
      }
    } catch (error) {
      console.error('Error evaluating performance from tasks:', error)
      throw error
    }
  }

  /**
   * Update employee KPI based on task performance
   * This should be called periodically to update performance metrics
   */
  async updateKPIFromTaskPerformance(
    userId: string,
    kpiTemplateId: string,
    period: string
  ): Promise<EmployeeKPI> {
    try {
      const taskEvaluation = await this.evaluatePerformanceFromTasks(userId, period)
      
      // Get or create KPI for task completion
      const existingKPIs = await this.getEmployeeKPIs(userId, period)
      let taskKPI = existingKPIs.find(kpi => kpi.kpi_template_id === kpiTemplateId)
      
      if (!taskKPI) {
        // Create new KPI if it doesn't exist
        const kpiData: KPIAssignmentData = {
          kpi_template_id: kpiTemplateId,
          period,
          target_value: 100 // Target is 100% task completion
        }
        taskKPI = await this.assignKPI(userId, kpiData)
      }
      
      // Update KPI with actual task completion rate
      const updatedKPI = await this.updateKPIValue(
        taskKPI.id,
        taskEvaluation.taskCompletionRate,
        `Task completion rate: ${taskEvaluation.taskCompletionRate.toFixed(1)}%. ${taskEvaluation.recommendation}`
      )
      
      return updatedKPI
    } catch (error) {
      console.error('Error updating KPI from task performance:', error)
      throw error
    }
  }
}

