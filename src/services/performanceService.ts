import { supabase } from '../../supabase/lib/supabase'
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
      const achievement = (actualValue / targetValue) * 100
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
}

