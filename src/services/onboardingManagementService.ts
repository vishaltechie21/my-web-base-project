import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  OnboardingChecklist,
  EmployeeOnboarding,
  ChecklistItem,
  OnboardingStatus,
  CreateOnboardingData,
  OnboardingDashboardStats,
  OnboardingListItem,
  OnboardingUserInfo
} from '../types/hrms'
import { DocumentService } from './documentService'
import { createEmployeeTimelineEvent } from '../utils/employeeTimelineUtils'
import { NotificationService } from './notificationService'
import { hashPassword } from '../utils/hash'
import { validatePasswordLength } from '../utils/inputSanitizers'

interface RawOnboardingData extends Omit<EmployeeOnboarding, 'user'> {
  user: (OnboardingUserInfo & { password_hash?: string }) | null
}

interface OnboardingWithUser extends EmployeeOnboarding {
  user: OnboardingUserInfo
}

/**
 * Enhanced Onboarding Management Service
 * Handles complete onboarding workflow from candidate to active employee
 */
export class OnboardingManagementService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Get next available employee ID
   */
  async getNextEmployeeId(organizationId: string): Promise<string> {
    return this.generateEmployeeId(organizationId)
  }

  /**
   * Generate unique employee ID
   * Format: EMP-YYYYMMDD-XXX (e.g., EMP-20240115-001)
   */
  private async generateEmployeeId(organizationId: string): Promise<string> {
    try {
      const today = new Date()
      const datePrefix = `EMP-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`

      // Get count of employees created today with this prefix
      const { data: existingEmployees } = await supabase
        .from('users')
        .select('employee_id')
        .eq('organization_id', organizationId)
        .like('employee_id', `${datePrefix}%`)

      const count = (existingEmployees?.length || 0) + 1
      const sequence = String(count).padStart(3, '0')

      return `${datePrefix}-${sequence}`
    } catch (error) {
      console.error('Error generating employee ID:', error)
      // Fallback to timestamp-based ID
      return `EMP-${Date.now()}`
    }
  }

  /**
   * Upload resume to Supabase Storage
   */
  private async uploadResume(file: File, userId: string): Promise<string> {
    try {
      const documentService = new DocumentService(this.user)

      // Upload as document with type 'other' for resume
      const document = await documentService.uploadDocument(
        userId,
        file,
        'other',
        {
          title: 'Resume',
          is_confidential: false
        }
      )

      // Return the document ID as reference (we can also use file_path if available)
      return document.id
    } catch (error) {
      console.error('Error uploading resume:', error)
      throw new Error(`Failed to upload resume: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }

  /**
   * Create new onboarding (candidate → system user)
   */
  async createOnboarding(data: CreateOnboardingData): Promise<{
    user: CrmUserProfile
    onboarding: EmployeeOnboarding
  }> {
    try {
      // Check permissions - allow Organization, HR, and Administrators
      if (!['organization', 'hr', 'administrator'].includes(this.user.role)) {
        throw new Error('Only Organization, HR, and Administrators can create onboarding')
      }

      // Validate profile_type when role is "other"
      if (data.role === 'other' && !data.profile_type?.trim()) {
        throw new Error('Profile Type is required when role is "Other"')
      }

      const organizationId = this.user.organization_id || this.user.id

      // Check if email already exists
      const { data: existingUser } = await supabase
        .from('users')
        .select('id, email')
        .eq('email', data.email.toLowerCase().trim())
        .single()

      if (existingUser) {
        throw new Error('Email already exists in the system')
      }

      // Generate employee ID or use provided one
      let employeeId = data.employee_id?.trim()

      if (!employeeId) {
        employeeId = await this.generateEmployeeId(organizationId)
      } else {
        // Check if provided ID is unique
        const { data: existingId } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('employee_id', employeeId)
          .maybeSingle()

        if (existingId) {
          throw new Error(`Employee ID ${employeeId} already exists`)
        }
      }

      // Determine default features based on role
      let defaultFeatures: string[] | null = null
      if (data.role === 'other') {
        // "Other" role users get HRMS access by default
        defaultFeatures = ['hrms']
      }

      // Create user with inactive status
      const { data: newUser, error: userError } = await supabase
        .from('users')
        .insert({
          name: data.name.trim(),
          email: data.email.toLowerCase().trim(),
          phone: data.phone?.trim() || null,
          role: data.role || 'agent',
          status: 'inactive',
          onboarding_status: 'pending',
          source: data.source || null,
          organization_id: organizationId,
          parent_id: data.reporting_manager_id || organizationId,
          reporting_manager_id: data.reporting_manager_id || null,
          hr_manager_id: data.hr_manager_id,
          employee_id: employeeId,
          department: data.department.trim(),
          employment_type: data.employment_type,
          date_of_joining: data.date_of_joining,
          date_of_birth: data.date_of_birth || null,
          salary: data.salary || null,
          address: data.address?.trim() || null,
          aadhaar_number: data.aadhaar?.trim() || null,
          pan_number: data.pan?.trim() || null,
          bank_account_number: data.bank_account?.trim() || null,
          bank_ifsc: data.bank_ifsc?.trim() || null,
          emergency_contact_name: data.emergency_contact_name?.trim() || null,
          emergency_contact_phone: data.emergency_contact_phone?.trim() || null,
          emergency_contact_relation: data.emergency_contact_relation?.trim() || null,
          profile_type: data.role === 'other' && data.profile_type ? data.profile_type.trim() : null,
          features: defaultFeatures,
          preferences: { is_probation: data.is_probation || false },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single()

      if (userError || !newUser) {
        throw new Error(`Failed to create user: ${userError?.message || 'Unknown error'}`)
      }

      // Upload resume if provided
      let resumePath: string | null = null
      if (data.resume) {
        try {
          resumePath = await this.uploadResume(data.resume, newUser.id)

          // Update user with resume path
          await supabase
            .from('users')
            .update({ resume_path: resumePath })
            .eq('id', newUser.id)
        } catch (resumeError) {
          console.error('Error uploading resume, continuing without it:', resumeError)
          // Don't fail the entire onboarding if resume upload fails
        }
      }

      // Get default checklist template
      const { data: defaultChecklist } = await supabase
        .from('onboarding_checklists')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_default', true)
        .single()

      if (!defaultChecklist) {
        throw new Error('No default onboarding checklist found. Please create one first.')
      }

      // Initialize progress object
      const progress: Record<string, { completed: boolean; completed_at?: string; completed_by?: string }> = {}
      const checklistItems = defaultChecklist.items as ChecklistItem[]
      checklistItems.forEach((item: ChecklistItem) => {
        progress[item.id] = { completed: false }
      })

      // Create onboarding record
      const { data: onboarding, error: onboardingError } = await supabase
        .from('employee_onboarding')
        .insert({
          user_id: newUser.id,
          checklist_template_id: defaultChecklist.id,
          status: 'pending',
          assigned_hr_id: data.hr_manager_id,
          progress
        })
        .select()
        .single()

      if (onboardingError || !onboarding) {
        // Rollback: delete the user if onboarding creation fails
        await supabase.from('users').delete().eq('id', newUser.id)
        throw new Error(`Failed to create onboarding: ${onboardingError?.message || 'Unknown error'}`)
      }

      // 2.3 Update department strength
      try {
        const { data: deptData } = await supabase
          .from('departments')
          .select('current_strength')
          .eq('name', data.department.trim())
          .maybeSingle()

        if (deptData) {
          await supabase
            .from('departments')
            .update({ current_strength: (deptData.current_strength || 0) + 1 })
            .eq('name', data.department.trim())
        }
      } catch (deptErr) {
        console.error('Error updating department count:', deptErr)
      }

      // Create timeline event
      await createEmployeeTimelineEvent(this.user, {
        employee_id: newUser.id,
        event_type: 'employee_created',
        event_subtype: 'onboarding_created',
        title: 'Onboarding Created',
        description: `Onboarding process initiated for ${data.name}`,
        metadata: {
          onboarding_id: onboarding.id,
          assigned_hr_id: data.hr_manager_id,
          source: data.source || 'portal'
        }
      })

      // Send notifications
      try {
        // Notify HR Manager
        await NotificationService.createNotification({
          user_id: data.hr_manager_id,
          title: 'New Onboarding Assigned',
          body: `You have been assigned to onboard ${data.name}`,
          type: 'system_alert',
          organization_id: organizationId,
          metadata: {
            onboarding_id: onboarding.id,
            employee_id: newUser.id,
            employee_name: data.name
          }
        })

        // Notify Reporting Manager if assigned
        if (data.reporting_manager_id) {
          await NotificationService.createNotification({
            user_id: data.reporting_manager_id,
            title: 'New Team Member Onboarding',
            body: `${data.name} is being onboarded to your team`,
            type: 'system_alert',
            organization_id: organizationId,
            metadata: {
              onboarding_id: onboarding.id,
              employee_id: newUser.id,
              employee_name: data.name
            }
          })
        }
      } catch (notifError) {
        console.error('Error sending notifications:', notifError)
        // Don't fail onboarding if notifications fail
      }

      return {
        user: newUser as CrmUserProfile,
        onboarding: onboarding as EmployeeOnboarding
      }
    } catch (error) {
      console.error('Error in createOnboarding:', error)
      throw error
    }
  }

  /**
   * Start onboarding process
   */
  async startOnboarding(onboardingId: string): Promise<EmployeeOnboarding> {
    try {
      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*, user:users!employee_onboarding_user_id_fkey (id, name, email)')
        .eq('id', onboardingId)
        .single()

      if (fetchError || !onboarding) {
        throw new Error('Onboarding not found')
      }

      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to start onboarding')
      }

      if (this.user.role === 'hr' && this.user.id !== onboarding.assigned_hr_id) {
        throw new Error('You can only start onboarding assigned to you')
      }

      // Update status
      const { data: updated, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'in_progress',
          started_at: new Date().toISOString()
        })
        .eq('id', onboardingId)
        .select()
        .single()

      if (error) {
        throw new Error(`Failed to start onboarding: ${error.message}`)
      }

      // Update user onboarding status
      await supabase
        .from('users')
        .update({ onboarding_status: 'in_progress' })
        .eq('id', onboarding.user_id)

      // Create timeline event
      await createEmployeeTimelineEvent(this.user, {
        employee_id: onboarding.user_id,
        event_type: 'onboarding_completed',
        event_subtype: 'onboarding_started',
        title: 'Onboarding Started',
        description: 'Onboarding process has been initiated',
        metadata: {
          onboarding_id: onboardingId,
          started_by: this.user.id
        }
      })

      // Send notification to employee
      try {
        await NotificationService.createNotification({
          user_id: onboarding.user_id,
          title: 'Onboarding Started',
          body: 'Your onboarding process has been initiated. Please complete the required documents.',
          type: 'system_alert',
          organization_id: this.user.organization_id || this.user.id,
          metadata: {
            onboarding_id: onboardingId
          }
        })
      } catch (notifError) {
        console.error('Error sending notification:', notifError)
      }

      return updated as EmployeeOnboarding
    } catch (error) {
      console.error('Error in startOnboarding:', error)
      throw error
    }
  }

  /**
   * Complete checklist item
   */
  async completeChecklistItem(
    onboardingId: string,
    itemId: string,
    completed: boolean
  ): Promise<EmployeeOnboarding> {
    try {
      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*, checklist_template:onboarding_checklists (*)')
        .eq('id', onboardingId)
        .single()

      if (fetchError || !onboarding) {
        throw new Error('Onboarding not found')
      }

      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== onboarding.user_id) {
        throw new Error('You can only update your own onboarding checklist')
      }

      if (this.user.role === 'hr' && this.user.id !== onboarding.assigned_hr_id) {
        throw new Error('You can only update onboarding assigned to you')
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
      const checklistItems = (onboarding.checklist_template as OnboardingChecklist)?.items || []
      const allCompleted = checklistItems.every((item: ChecklistItem) => progress[item.id]?.completed === true)
      const status: OnboardingStatus = allCompleted ? 'completed' : 'in_progress'

      // Update onboarding
      const { data: updated, error } = await supabase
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
        throw new Error(`Failed to update checklist: ${error.message}`)
      }

      // If all completed, activate user
      if (allCompleted) {
        await supabase
          .from('users')
          .update({
            onboarding_status: 'completed',
            status: 'active'
          })
          .eq('id', onboarding.user_id)

        // Create timeline event
        await createEmployeeTimelineEvent(this.user, {
          employee_id: onboarding.user_id,
          event_type: 'onboarding_completed',
          event_subtype: 'onboarding_completed',
          title: 'Onboarding Completed',
          description: 'All onboarding checklist items have been completed',
          metadata: {
            onboarding_id: onboardingId,
            completed_by: this.user.id
          }
        })

        // Send notification
        try {
          await NotificationService.createNotification({
            user_id: onboarding.user_id,
            title: 'Onboarding Completed',
            body: 'Congratulations! Your onboarding is complete. You now have system access.',
            type: 'system_alert',
            organization_id: this.user.organization_id || this.user.id,
            metadata: {
              onboarding_id: onboardingId
            }
          })
        } catch (notifError) {
          console.error('Error sending notification:', notifError)
        }
      } else {
        // Create timeline event for item completion
        const item = checklistItems.find((i: ChecklistItem) => i.id === itemId)
        await createEmployeeTimelineEvent(this.user, {
          employee_id: onboarding.user_id,
          event_type: 'document_uploaded',
          event_subtype: 'checklist_item_completed',
          title: `Checklist Item Completed: ${item?.title || itemId}`,
          description: `Completed by ${this.user.name}`,
          metadata: {
            onboarding_id: onboardingId,
            item_id: itemId,
            completed_by: this.user.id
          }
        })
      }

      return updated as EmployeeOnboarding
    } catch (error) {
      console.error('Error in completeChecklistItem:', error)
      throw error
    }
  }

  /**
   * Approve onboarding
   * Takes a password to set for the employee and activates them
   */
  async approveOnboarding(onboardingId: string, password: string): Promise<EmployeeOnboarding> {
    try {
      // Get onboarding with user details
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select(`
          *,
          user:users!employee_onboarding_user_id_fkey (id, email, password_hash)
        `)
        .eq('id', onboardingId)
        .single()

      if (fetchError || !onboarding) {
        throw new Error('Onboarding not found')
      }

      // Check permissions
      if (this.user.role !== 'organization' && this.user.role !== 'hr' && this.user.role !== 'administrator') {
        throw new Error('Only Organization, HR, and Administrators can approve onboarding')
      }

      if (this.user.role === 'hr' && this.user.id !== onboarding.assigned_hr_id) {
        throw new Error('You can only approve onboarding assigned to you')
      }

      const user = (onboarding as unknown as OnboardingWithUser).user
      if (!user) {
        throw new Error('User not found for this onboarding')
      }

      // Validate password
      if (!password || validatePasswordLength(password)) {
        throw new Error('Password must be between 8 and 16 characters')
      }

      // Hash and set password
      const passwordHash = await hashPassword(password.trim())

      // Update user with password and activate
      const { error: userUpdateError } = await supabase
        .from('users')
        .update({
          password_hash: passwordHash,
          onboarding_status: 'completed',
          status: 'active'
        })
        .eq('id', onboarding.user_id)

      if (userUpdateError) {
        throw new Error(`Failed to set password: ${userUpdateError.message}`)
      }

      // Update onboarding status
      const { data: updated, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString()
        })
        .eq('id', onboardingId)
        .select()
        .single()

      if (error) {
        throw new Error(`Failed to approve onboarding: ${error.message}`)
      }

      // Create timeline event
      await createEmployeeTimelineEvent(this.user, {
        employee_id: onboarding.user_id,
        event_type: 'onboarding_completed',
        event_subtype: 'onboarding_approved',
        title: 'Onboarding Approved',
        description: `Onboarding approved by ${this.user.name}`,
        metadata: {
          onboarding_id: onboardingId,
          approved_by: this.user.id
        }
      })

      // Send notification
      try {
        await NotificationService.createNotification({
          user_id: onboarding.user_id,
          title: 'Onboarding Approved',
          body: 'Your onboarding has been approved. You can now login to the system.',
          type: 'system_alert',
          organization_id: this.user.organization_id || this.user.id,
          metadata: {
            onboarding_id: onboardingId
          }
        })
      } catch (notifError) {
        console.error('Error sending notification:', notifError)
      }

      return updated as EmployeeOnboarding
    } catch (error) {
      console.error('Error in approveOnboarding:', error)
      throw error
    }
  }

  /**
   * Reject onboarding
   */
  async rejectOnboarding(onboardingId: string, reason?: string): Promise<EmployeeOnboarding> {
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
      if (this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('Only Organization and HR can reject onboarding')
      }

      if (this.user.role === 'hr' && this.user.id !== onboarding.assigned_hr_id) {
        throw new Error('You can only reject onboarding assigned to you')
      }

      // Update status
      const { data: updated, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'rejected'
        })
        .eq('id', onboardingId)
        .select()
        .single()

      if (error) {
        throw new Error(`Failed to reject onboarding: ${error.message}`)
      }

      // Update user onboarding status (keep user inactive)
      await supabase
        .from('users')
        .update({ onboarding_status: 'rejected' })
        .eq('id', onboarding.user_id)

      // Create timeline event
      await createEmployeeTimelineEvent(this.user, {
        employee_id: onboarding.user_id,
        event_type: 'status_change',
        event_subtype: 'onboarding_rejected',
        title: 'Onboarding Rejected',
        description: reason || `Onboarding rejected by ${this.user.name}`,
        metadata: {
          onboarding_id: onboardingId,
          rejected_by: this.user.id,
          reason: reason || null
        }
      })

      // Send notification
      try {
        await NotificationService.createNotification({
          user_id: onboarding.user_id,
          title: 'Onboarding Rejected',
          body: reason || 'Your onboarding has been rejected. Please contact HR for more information.',
          type: 'system_alert',
          organization_id: this.user.organization_id || this.user.id,
          metadata: {
            onboarding_id: onboardingId,
            reason: reason || null
          }
        })
      } catch (notifError) {
        console.error('Error sending notification:', notifError)
      }

      return updated as EmployeeOnboarding
    } catch (error) {
      console.error('Error in rejectOnboarding:', error)
      throw error
    }
  }

  /**
   * Get onboarding dashboard statistics
   */
  async getDashboardStats(organizationId?: string): Promise<OnboardingDashboardStats> {
    try {
      // For administrators, use provided organizationId; for others, use user's organization_id
      const effectiveOrgId = this.user.role === 'administrator'
        ? (organizationId || null)
        : (this.user.organization_id || this.user.id)

      if (!effectiveOrgId && this.user.role !== 'administrator') {
        return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 }
      }

      // Build query based on role
      let query = supabase
        .from('employee_onboarding')
        .select('status', { count: 'exact' })

      if (this.user.role === 'hr') {
        // HR sees only assigned onboardings
        query = query.eq('assigned_hr_id', this.user.id)
      } else if (this.user.role === 'manager') {
        // Manager sees team onboardings
        const { data: teamMembers } = await supabase
          .from('users')
          .select('id')
          .eq('reporting_manager_id', this.user.id)

        const teamMemberIds = teamMembers?.map(m => m.id) || []
        if (teamMemberIds.length > 0) {
          query = query.in('user_id', teamMemberIds)
        } else {
          // No team members, return empty stats
          return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 }
        }
      } else if (this.user.role === 'administrator') {
        // Administrator sees all onboardings for selected organization
        if (effectiveOrgId) {
          const { data: orgUsers } = await supabase
            .from('users')
            .select('id')
            .eq('organization_id', effectiveOrgId)

          const orgUserIds = orgUsers?.map(u => u.id) || []
          if (orgUserIds.length > 0) {
            query = query.in('user_id', orgUserIds)
          } else {
            return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 }
          }
        } else {
          // No organization selected, return empty stats
          return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 }
        }
      } else {
        // Organization sees all
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', effectiveOrgId)

        const orgUserIds = orgUsers?.map(u => u.id) || []
        if (orgUserIds.length > 0) {
          query = query.in('user_id', orgUserIds)
        } else {
          return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 }
        }
      }

      const { data, error } = await query

      if (error) {
        throw new Error(`Failed to fetch stats: ${error.message}`)
      }

      const stats: OnboardingDashboardStats = {
        total: data?.length || 0,
        pending: data?.filter((d: { status: OnboardingStatus }) => d.status === 'pending').length || 0,
        in_progress: data?.filter((d: { status: OnboardingStatus }) => d.status === 'in_progress').length || 0,
        completed: data?.filter((d: { status: OnboardingStatus }) => d.status === 'completed').length || 0,
        rejected: data?.filter((d: { status: OnboardingStatus }) => d.status === 'rejected').length || 0
      }

      return stats
    } catch (error) {
      console.error('Error in getDashboardStats:', error)
      throw error
    }
  }

  /**
   * Get onboarding list with filters
   */
  async getOnboardingList(
    filters?: {
      status?: OnboardingStatus
      assigned_hr_id?: string
    },
    organizationId?: string
  ): Promise<OnboardingListItem[]> {
    try {
      // For administrators, use provided organizationId; for others, use user's organization_id
      const effectiveOrgId = this.user.role === 'administrator'
        ? (organizationId || null)
        : (this.user.organization_id || this.user.id)

      if (!effectiveOrgId && this.user.role !== 'administrator') {
        return []
      }

      // Build query
      let query = supabase
        .from('employee_onboarding')
        .select(`
          *,
          user:users!employee_onboarding_user_id_fkey (
            id,
            employee_id,
            name,
            email,
            phone,
            department,
            designation,
            role,
            profile_type,
            date_of_joining
          ),
          assigned_hr:users!employee_onboarding_assigned_hr_id_fkey (
            id,
            name,
            email
          ),
          checklist_template:onboarding_checklists (*)
        `)

      // Apply role-based filtering
      if (this.user.role === 'hr') {
        query = query.eq('assigned_hr_id', this.user.id)
      } else if (this.user.role === 'manager') {
        const { data: teamMembers } = await supabase
          .from('users')
          .select('id')
          .eq('reporting_manager_id', this.user.id)

        const teamMemberIds = teamMembers?.map(m => m.id) || []
        if (teamMemberIds.length > 0) {
          query = query.in('user_id', teamMemberIds)
        } else {
          return []
        }
      } else if (this.user.role === 'agent') {
        // Agent sees only their own
        query = query.eq('user_id', this.user.id)
      } else if (this.user.role === 'administrator') {
        // Administrator sees all onboardings for selected organization
        if (effectiveOrgId) {
          const { data: orgUsers } = await supabase
            .from('users')
            .select('id')
            .eq('organization_id', effectiveOrgId)

          const orgUserIds = orgUsers?.map(u => u.id) || []
          if (orgUserIds.length > 0) {
            query = query.in('user_id', orgUserIds)
          } else {
            return []
          }
        } else {
          // No organization selected, return empty list
          return []
        }
      } else {
        // Organization sees all in their org
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', effectiveOrgId)

        const orgUserIds = orgUsers?.map(u => u.id) || []
        if (orgUserIds.length > 0) {
          query = query.in('user_id', orgUserIds)
        } else {
          return []
        }
      }

      // Apply filters
      if (filters?.status) {
        query = query.eq('status', filters.status)
      }
      if (filters?.assigned_hr_id) {
        query = query.eq('assigned_hr_id', filters.assigned_hr_id)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) {
        throw new Error(`Failed to fetch onboarding list: ${error.message}`)
      }

      return (data || []).map((item: unknown) => {
        const rawItem = item as RawOnboardingData
        return {
          ...rawItem,
          employee_name: rawItem.user?.name,
          employee_email: rawItem.user?.email,
          employee_phone: rawItem.user?.phone,
          department: rawItem.user?.department,
          designation: rawItem.user?.designation,
          date_of_joining: rawItem.user?.date_of_joining
        }
      }) as OnboardingListItem[]
    } catch (error) {
      console.error('Error in getOnboardingList:', error)
      throw error
    }
  }

  /**
   * Get onboarding by ID
   */
  async getOnboardingById(onboardingId: string): Promise<OnboardingListItem | null> {
    try {
      const { data, error } = await supabase
        .from('employee_onboarding')
        .select(`
          *,
          user:users!employee_onboarding_user_id_fkey (
            id,
            employee_id,
            name,
            email,
            phone,
            department,
            designation,
            role,
            profile_type,
            date_of_joining,
            resume_path,
            source
          ),
          assigned_hr:users!employee_onboarding_assigned_hr_id_fkey (
            id,
            name,
            email
          ),
          checklist_template:onboarding_checklists (*)
        `)
        .eq('id', onboardingId)
        .single()

      if (error) {
        if (error.code === 'PGRST116') {
          return null
        }
        throw new Error(`Failed to fetch onboarding: ${error.message}`)
      }

      // Check permissions
      if (this.user.role === 'agent' && data.user_id !== this.user.id) {
        throw new Error('You can only view your own onboarding')
      }

      if (this.user.role === 'hr' && data.assigned_hr_id !== this.user.id) {
        throw new Error('You can only view onboarding assigned to you')
      }

      if (this.user.role === 'manager') {
        const { data: teamMember } = await supabase
          .from('users')
          .select('id')
          .eq('id', data.user_id)
          .eq('reporting_manager_id', this.user.id)
          .single()

        if (!teamMember) {
          throw new Error('You can only view onboarding for your team members')
        }
      }

      return {
        ...data,
        employee_name: data.user?.name,
        employee_email: data.user?.email,
        employee_phone: data.user?.phone,
        department: data.user?.department,
        designation: data.user?.designation,
        date_of_joining: data.user?.date_of_joining
      } as OnboardingListItem
    } catch (error) {
      console.error('Error in getOnboardingById:', error)
      throw error
    }
  }

  /**
   * Get employee's own onboarding status
   */
  async getMyOnboardingStatus(): Promise<OnboardingListItem | null> {
    try {
      if (this.user.role === 'agent' || this.user.role === 'manager') {
        const list = await this.getOnboardingList()
        return list.find(item => item.user_id === this.user.id) || null
      }
      return null
    } catch (error) {
      console.error('Error in getMyOnboardingStatus:', error)
      throw error
    }
  }

  /**
   * Set or reset employee password
   * Takes a custom password and sets it for the employee
   */
  async resetEmployeePassword(userId: string, password: string): Promise<void> {
    try {
      // Check permissions
      if (this.user.role !== 'organization' && this.user.role !== 'hr' && this.user.role !== 'administrator') {
        throw new Error('Only Organization, HR, and Administrators can reset passwords')
      }

      // Validate password
      if (!password || validatePasswordLength(password)) {
        throw new Error('Password must be between 8 and 16 characters')
      }

      // Get user details
      const { data: userData, error: fetchError } = await supabase
        .from('users')
        .select('id, email, name, organization_id, status')
        .eq('id', userId)
        .single()

      if (fetchError || !userData) {
        throw new Error('User not found')
      }

      // Verify user belongs to same organization (unless administrator)
      if (this.user.role !== 'administrator') {
        const userOrgId = userData.organization_id || userData.id
        const currentOrgId = this.user.organization_id || this.user.id
        if (userOrgId !== currentOrgId) {
          throw new Error('You can only reset passwords for users in your organization')
        }
      }

      // Hash the provided password
      const passwordHash = await hashPassword(password.trim())

      // Update password
      const { error: updateError } = await supabase
        .from('users')
        .update({
          password_hash: passwordHash,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId)

      if (updateError) {
        throw new Error(`Failed to reset password: ${updateError.message}`)
      }

      // Create timeline event
      await createEmployeeTimelineEvent(this.user, {
        employee_id: userId,
        event_type: 'profile_updated',
        event_subtype: 'password_reset',
        title: 'Password Reset',
        description: `Password reset by ${this.user.name}`,
        metadata: {
          reset_by: this.user.id
        }
      })

      // Send notification
      try {
        await NotificationService.createNotification({
          user_id: userId,
          title: 'Password Reset',
          body: 'Your password has been reset. Please contact HR if you need your new password.',
          type: 'system_alert',
          organization_id: this.user.organization_id || this.user.id,
          metadata: {
            reset_by: this.user.id
          }
        })
      } catch (notifError) {
        console.error('Error sending notification:', notifError)
      }
    } catch (error) {
      console.error('Error in resetEmployeePassword:', error)
      throw error
    }
  }
  /**
   * Delete onboarding record and associated user
   */
  async deleteOnboarding(onboardingId: string): Promise<void> {
    try {
      // Get onboarding to find user_id and status
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('user_id, status, assigned_hr_id')
        .eq('id', onboardingId)
        .single()

      if (fetchError || !onboarding) {
        throw new Error('Onboarding not found')
      }

      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        throw new Error('Only Administrator, Organization and HR can delete onboarding')
      }
      
      // Only rejected onboardings can be deleted for safety
      if (onboarding.status !== 'rejected') {
        throw new Error('Only rejected onboardings can be deleted')
      }

      // First delete the onboarding record
      const { error: deleteOnboardingError } = await supabase
        .from('employee_onboarding')
        .delete()
        .eq('id', onboardingId)

      if (deleteOnboardingError) {
        throw new Error(`Failed to delete onboarding: ${deleteOnboardingError.message}`)
      }

      // Then delete the unonboarded user record
      const { error: deleteUserError } = await supabase
        .from('users')
        .delete()
        .eq('id', onboarding.user_id)

      if (deleteUserError) {
        console.error('Failed to delete associated user:', deleteUserError)
        // We don't throw here as the main onboarding record is already deleted
      }

    } catch (error) {
      console.error('Error in deleteOnboarding:', error)
      throw error
    }
  }

  /**
   * Check if organization has a default checklist
   */
  async hasDefaultChecklist(type: 'onboarding' | 'offboarding', organizationId?: string): Promise<boolean> {
    try {
      // For administrators, use provided organizationId; for others, use user's organization_id
      const effectiveOrgId = this.user.role === 'administrator'
        ? (organizationId || null)
        : (this.user.organization_id || this.user.id)

      if (!effectiveOrgId && this.user.role !== 'administrator') return false

      const table = type === 'onboarding' ? 'onboarding_checklists' : 'offboarding_checklists'

      const { count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true })
        .eq('organization_id', effectiveOrgId)
        .eq('is_default', true)

      if (error) {
        // If table doesn't exist or other error, return false
        console.warn(`Error checking ${type} checklist:`, error)
        return false
      }

      return (count || 0) > 0
    } catch (error) {
      console.error(`Error in hasDefaultChecklist (${type}):`, error)
      return false
    }
  }
}

