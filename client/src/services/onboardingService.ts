import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  OnboardingChecklist,
  EmployeeOnboarding,
  OffboardingChecklist,
  EmployeeOffboarding,
  ChecklistItem,
  OnboardingStatus
} from '../types/hrms'

export class OnboardingService {
  constructor(private user: CrmUserProfile) {}

  // ========== ONBOARDING ==========

  /**
   * Get onboarding checklists for organization
   */
  async getOnboardingChecklists(organizationId: string): Promise<OnboardingChecklist[]> {
    try {
      const { data, error } = await supabase
        .from('onboarding_checklists')
        .select('*')
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true })

      if (error) {
        console.error('Error fetching onboarding checklists:', error)
        throw new Error(`Failed to fetch onboarding checklists: ${error.message}`)
      }

      return (data as OnboardingChecklist[]) || []
    } catch (error) {
      console.error('Error in getOnboardingChecklists:', error)
      throw error
    }
  }

  /**
   * Create onboarding checklist template (HR only)
   */
  async createOnboardingChecklist(
    organizationId: string,
    data: {
      name: string
      is_default?: boolean
      items: ChecklistItem[]
    }
  ): Promise<OnboardingChecklist> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to create onboarding checklists')
      }

      // If setting as default, unset other defaults
      if (data.is_default) {
        await supabase
          .from('onboarding_checklists')
          .update({ is_default: false })
          .eq('organization_id', organizationId)
          .eq('is_default', true)
      }

      const { data: checklist, error } = await supabase
        .from('onboarding_checklists')
        .insert({
          organization_id: organizationId,
          name: data.name,
          is_default: data.is_default || false,
          items: data.items
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating onboarding checklist:', error)
        throw new Error(`Failed to create onboarding checklist: ${error.message}`)
      }

      return checklist as OnboardingChecklist
    } catch (error) {
      console.error('Error in createOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Set onboarding checklist as default
   */
  async setDefaultOnboardingChecklist(organizationId: string, checklistId: string): Promise<void> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to update onboarding checklists')
      }

      await supabase
        .from('onboarding_checklists')
        .update({ is_default: false })
        .eq('organization_id', organizationId)
        .eq('is_default', true)

      const { error } = await supabase
        .from('onboarding_checklists')
        .update({ is_default: true })
        .eq('id', checklistId)

      if (error) {
        throw new Error(error.message || 'Failed to update default checklist')
      }
    } catch (error) {
      console.error('Error in setDefaultOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Update onboarding checklist
   */
  async updateOnboardingChecklist(
    checklistId: string,
    data: {
      name?: string
      is_default?: boolean
      items?: ChecklistItem[]
    }
  ): Promise<OnboardingChecklist> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to update onboarding checklists')
      }

      const { data: checklist, error } = await supabase
        .from('onboarding_checklists')
        .update(data)
        .eq('id', checklistId)
        .select()
        .single()

      if (error) {
        console.error('Error updating onboarding checklist:', error)
        throw new Error(`Failed to update onboarding checklist: ${error.message}`)
      }

      return checklist as OnboardingChecklist
    } catch (error) {
      console.error('Error in updateOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Delete onboarding checklist
   */
  async deleteOnboardingChecklist(checklistId: string): Promise<void> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to delete onboarding checklists')
      }

      const { error } = await supabase
        .from('onboarding_checklists')
        .delete()
        .eq('id', checklistId)

      if (error) {
        console.error('Error deleting onboarding checklist:', error)
        throw new Error(`Failed to delete onboarding checklist: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deleteOnboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Start onboarding for employee
   */
  async startOnboarding(
    userId: string,
    checklistTemplateId: string,
    assignedHrId: string
  ): Promise<EmployeeOnboarding> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to start onboarding')
      }

      // Get checklist template
      const { data: template, error: templateError } = await supabase
        .from('onboarding_checklists')
        .select('*')
        .eq('id', checklistTemplateId)
        .single()

      if (templateError || !template) {
        throw new Error('Onboarding checklist template not found')
      }

      // Initialize progress object
      const progress: Record<string, { completed: boolean; completed_at?: string; completed_by?: string }> = {}
      template.items.forEach((item: ChecklistItem) => {
        progress[item.id] = { completed: false }
      })

      const { data: onboarding, error } = await supabase
        .from('employee_onboarding')
        .insert({
          user_id: userId,
          checklist_template_id: checklistTemplateId,
          status: 'pending',
          assigned_hr_id: assignedHrId,
          progress
        })
        .select()
        .single()

      if (error) {
        console.error('Error starting onboarding:', error)
        throw new Error(`Failed to start onboarding: ${error.message}`)
      }

      return onboarding as EmployeeOnboarding
    } catch (error) {
      console.error('Error in startOnboarding:', error)
      throw error
    }
  }

  /**
   * Update onboarding progress
   */
  async updateOnboardingProgress(
    onboardingId: string,
    itemId: string,
    completed: boolean
  ): Promise<EmployeeOnboarding> {
    try {
      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*')
        .eq('id', onboardingId)
        .single()

      if (fetchError || !onboarding) {
        throw new Error('Onboarding not found')
      }

      // Check permissions
      if (
        this.user.role === 'agent' &&
        this.user.id !== onboarding.user_id &&
        this.user.id !== onboarding.assigned_hr_id
      ) {
        throw new Error('You do not have permission to update this onboarding')
      }

      // Update progress
      const progress = onboarding.progress as Record<string, { completed: boolean; completed_at?: string; completed_by?: string }>
      if (progress[itemId]) {
        progress[itemId].completed = completed
        if (completed) {
          progress[itemId].completed_at = new Date().toISOString()
          progress[itemId].completed_by = this.user.id
        } else {
          delete progress[itemId].completed_at
          delete progress[itemId].completed_by
        }
      }

      // Check if all items are completed
      const allCompleted = Object.values(progress).every((item) => item.completed)
      const status: OnboardingStatus = allCompleted ? 'completed' : 'in_progress'

      const { data, error } = await supabase
        .from('employee_onboarding')
        .update({
          progress,
          status,
          completed_at: allCompleted ? new Date().toISOString() : null
        })
        .eq('id', onboardingId)
        .select()
        .single()

      if (error) {
        console.error('Error updating onboarding progress:', error)
        throw new Error(`Failed to update onboarding progress: ${error.message}`)
      }

      return data as EmployeeOnboarding
    } catch (error) {
      console.error('Error in updateOnboardingProgress:', error)
      throw error
    }
  }

  /**
   * Complete onboarding
   */
  async completeOnboarding(onboardingId: string): Promise<EmployeeOnboarding> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to complete onboarding')
      }

      const { data, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString()
        })
        .eq('id', onboardingId)
        .select()
        .single()

      if (error) {
        console.error('Error completing onboarding:', error)
        throw new Error(`Failed to complete onboarding: ${error.message}`)
      }

      return data as EmployeeOnboarding
    } catch (error) {
      console.error('Error in completeOnboarding:', error)
      throw error
    }
  }

  /**
   * Get employee onboarding
   */
  async getEmployeeOnboarding(userId: string): Promise<EmployeeOnboarding | null> {
    try {
      const { data, error } = await supabase
        .from('employee_onboarding')
        .select(
          `
          *,
          checklist_template:onboarding_checklists (*),
          user:users!employee_onboarding_user_id_fkey (id, name, email),
          assigned_hr:users!employee_onboarding_assigned_hr_id_fkey (id, name, email)
        `
        )
        .eq('user_id', userId)
        .in('status', ['pending', 'in_progress'])
        .single()

      if (error && error.code !== 'PGRST116') {
        // PGRST116 is "not found" error
        console.error('Error fetching employee onboarding:', error)
        throw new Error(`Failed to fetch employee onboarding: ${error.message}`)
      }

      return (data as EmployeeOnboarding) || null
    } catch (error) {
      console.error('Error in getEmployeeOnboarding:', error)
      throw error
    }
  }

  // ========== OFFBOARDING ==========

  /**
   * Get offboarding checklists for organization
   */
  async getOffboardingChecklists(organizationId: string): Promise<OffboardingChecklist[]> {
    try {
      const { data, error } = await supabase
        .from('offboarding_checklists')
        .select('*')
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true })

      if (error) {
        console.error('Error fetching offboarding checklists:', error)
        throw new Error(`Failed to fetch offboarding checklists: ${error.message}`)
      }

      return (data as OffboardingChecklist[]) || []
    } catch (error) {
      console.error('Error in getOffboardingChecklists:', error)
      throw error
    }
  }

  /**
   * Create offboarding checklist template (HR only)
   */
  async createOffboardingChecklist(
    organizationId: string,
    data: {
      name: string
      is_default?: boolean
      items: ChecklistItem[]
    }
  ): Promise<OffboardingChecklist> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to create offboarding checklists')
      }

      // If setting as default, unset other defaults
      if (data.is_default) {
        await supabase
          .from('offboarding_checklists')
          .update({ is_default: false })
          .eq('organization_id', organizationId)
          .eq('is_default', true)
      }

      const { data: checklist, error } = await supabase
        .from('offboarding_checklists')
        .insert({
          organization_id: organizationId,
          name: data.name,
          is_default: data.is_default || false,
          items: data.items
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating offboarding checklist:', error)
        throw new Error(`Failed to create offboarding checklist: ${error.message}`)
      }

      return checklist as OffboardingChecklist
    } catch (error) {
      console.error('Error in createOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Set offboarding checklist as default
   */
  async setDefaultOffboardingChecklist(organizationId: string, checklistId: string): Promise<void> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to update offboarding checklists')
      }

      await supabase
        .from('offboarding_checklists')
        .update({ is_default: false })
        .eq('organization_id', organizationId)
        .eq('is_default', true)

      const { error } = await supabase
        .from('offboarding_checklists')
        .update({ is_default: true })
        .eq('id', checklistId)

      if (error) {
        throw new Error(error.message || 'Failed to update default checklist')
      }
    } catch (error) {
      console.error('Error in setDefaultOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Update offboarding checklist
   */
  async updateOffboardingChecklist(
    checklistId: string,
    data: {
      name?: string
      is_default?: boolean
      items?: ChecklistItem[]
    }
  ): Promise<OffboardingChecklist> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to update offboarding checklists')
      }

      const { data: checklist, error } = await supabase
        .from('offboarding_checklists')
        .update(data)
        .eq('id', checklistId)
        .select()
        .single()

      if (error) {
        console.error('Error updating offboarding checklist:', error)
        throw new Error(`Failed to update offboarding checklist: ${error.message}`)
      }

      return checklist as OffboardingChecklist
    } catch (error) {
      console.error('Error in updateOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Delete offboarding checklist
   */
  async deleteOffboardingChecklist(checklistId: string): Promise<void> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('You do not have permission to delete offboarding checklists')
      }

      const { error } = await supabase
        .from('offboarding_checklists')
        .delete()
        .eq('id', checklistId)

      if (error) {
        console.error('Error deleting offboarding checklist:', error)
        throw new Error(`Failed to delete offboarding checklist: ${error.message}`)
      }
    } catch (error) {
      console.error('Error in deleteOffboardingChecklist:', error)
      throw error
    }
  }

  /**
   * Start offboarding for employee
   */
  async startOffboarding(
    userId: string,
    checklistTemplateId: string,
    exitDate: string,
    exitReason: string,
    assignedHrId: string
  ): Promise<EmployeeOffboarding> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to start offboarding')
      }

      // Get checklist template
      const { data: template, error: templateError } = await supabase
        .from('offboarding_checklists')
        .select('*')
        .eq('id', checklistTemplateId)
        .single()

      if (templateError || !template) {
        throw new Error('Offboarding checklist template not found')
      }

      // Initialize progress object
      const progress: Record<string, { completed: boolean; completed_at?: string; completed_by?: string }> = {}
      template.items.forEach((item: ChecklistItem) => {
        progress[item.id] = { completed: false }
      })

      const { data: offboarding, error } = await supabase
        .from('employee_offboarding')
        .insert({
          user_id: userId,
          checklist_template_id: checklistTemplateId,
          exit_date: exitDate,
          exit_reason: exitReason,
          status: 'pending',
          assigned_hr_id: assignedHrId,
          progress
        })
        .select()
        .single()

      if (error) {
        console.error('Error starting offboarding:', error)
        throw new Error(`Failed to start offboarding: ${error.message}`)
      }

      return offboarding as EmployeeOffboarding
    } catch (error) {
      console.error('Error in startOffboarding:', error)
      throw error
    }
  }

  /**
   * Update offboarding progress
   */
  async updateOffboardingProgress(
    offboardingId: string,
    itemId: string,
    completed: boolean
  ): Promise<EmployeeOffboarding> {
    try {
      // Get offboarding
      const { data: offboarding, error: fetchError } = await supabase
        .from('employee_offboarding')
        .select('*')
        .eq('id', offboardingId)
        .single()

      if (fetchError || !offboarding) {
        throw new Error('Offboarding not found')
      }

      // Check permissions
      if (
        this.user.role === 'agent' &&
        this.user.id !== offboarding.user_id &&
        this.user.id !== offboarding.assigned_hr_id
      ) {
        throw new Error('You do not have permission to update this offboarding')
      }

      // Update progress
      const progress = offboarding.progress as Record<string, { completed: boolean; completed_at?: string; completed_by?: string }>
      if (progress[itemId]) {
        progress[itemId].completed = completed
        if (completed) {
          progress[itemId].completed_at = new Date().toISOString()
          progress[itemId].completed_by = this.user.id
        } else {
          delete progress[itemId].completed_at
          delete progress[itemId].completed_by
        }
      }

      // Check if all items are completed
      const allCompleted = Object.values(progress).every((item) => item.completed)
      const status: OnboardingStatus = allCompleted ? 'completed' : 'in_progress'

      const { data, error } = await supabase
        .from('employee_offboarding')
        .update({
          progress,
          status,
          completed_at: allCompleted ? new Date().toISOString() : null
        })
        .eq('id', offboardingId)
        .select()
        .single()

      if (error) {
        console.error('Error updating offboarding progress:', error)
        throw new Error(`Failed to update offboarding progress: ${error.message}`)
      }

      return data as EmployeeOffboarding
    } catch (error) {
      console.error('Error in updateOffboardingProgress:', error)
      throw error
    }
  }

  /**
   * Complete offboarding
   */
  async completeOffboarding(offboardingId: string): Promise<EmployeeOffboarding> {
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to complete offboarding')
      }

      const { data, error } = await supabase
        .from('employee_offboarding')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString()
        })
        .eq('id', offboardingId)
        .select()
        .single()

      if (error) {
        console.error('Error completing offboarding:', error)
        throw new Error(`Failed to complete offboarding: ${error.message}`)
      }

      return data as EmployeeOffboarding
    } catch (error) {
      console.error('Error in completeOffboarding:', error)
      throw error
    }
  }

  /**
   * Get employee offboarding
   */
  async getEmployeeOffboarding(userId: string): Promise<EmployeeOffboarding | null> {
    try {
      const { data, error } = await supabase
        .from('employee_offboarding')
        .select(
          `
          *,
          checklist_template:offboarding_checklists (*),
          user:users!employee_offboarding_user_id_fkey (id, name, email),
          assigned_hr:users!employee_offboarding_assigned_hr_id_fkey (id, name, email)
        `
        )
        .eq('user_id', userId)
        .in('status', ['pending', 'in_progress'])
        .single()

      if (error && error.code !== 'PGRST116') {
        // PGRST116 is "not found" error
        console.error('Error fetching employee offboarding:', error)
        throw new Error(`Failed to fetch employee offboarding: ${error.message}`)
      }

      return (data as EmployeeOffboarding) || null
    } catch (error) {
      console.error('Error in getEmployeeOffboarding:', error)
      throw error
    }
  }
}

