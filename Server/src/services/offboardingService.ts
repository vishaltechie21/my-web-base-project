import { supabase } from '../config/database.js'

type UserRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent'

type OnboardingStatus = 'pending' | 'in_progress' | 'completed' | 'rejected'

interface ChecklistItem {
  id: string
  title: string
  description?: string | null
  required?: boolean | null
  assignee_role?: string | null
}

interface DbUser {
  id: string
  name: string | null
  email: string | null
  role: UserRole
  organization_id: string | null
  parent_id: string | null
  hr_manager_id: string | null
  status: 'active' | 'inactive' | 'suspended'
  token_active: boolean | null
  employment_status: string | null
}

interface OffboardingRecord {
  id: string
  user_id: string
  checklist_template_id: string
  exit_date: string
  exit_reason: string
  status: OnboardingStatus
  assigned_hr_id: string
  progress: Record<
    string,
    {
      completed: boolean
      completed_at?: string | null
      completed_by?: string | null
    }
  >
  created_at: string
  updated_at: string
  checklist_template?: {
    id: string
    name: string
    items: ChecklistItem[]
  }
  user?: DbUser & {
    department?: string | null
    designation?: string | null
    reporting_manager_id?: string | null
  }
  assigned_hr?: {
    id: string
    name: string | null
    email: string | null
  } | null
}

interface CreateOffboardingPayload {
  userId: string
  checklistTemplateId: string
  exitDate: string
  exitReason: string
  assignedHrId?: string
}

interface CompleteChecklistPayload {
  offboardingId: string
  itemId: string
  completed?: boolean
}

const ACTIVE_STATUSES: OnboardingStatus[] = ['pending', 'in_progress']

export class OffboardingService {
  /**
   * Create a new offboarding request
   */
  static async createOffboarding(requestUserId: string, requestRole: UserRole, payload: CreateOffboardingPayload) {
    this.ensureAuthenticated(requestUserId, requestRole)

    if (!['organization', 'hr', 'administrator'].includes(requestRole)) {
      throw new Error('Only Organization or HR can create offboarding')
    }

    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    const organizationId = currentUser.organization_id || currentUser.id
    const employee = await this.getUser(payload.userId)
    if (!employee || employee.organization_id !== organizationId) {
      throw new Error('Employee not found in your organization')
    }

    if (employee.role === 'administrator' || employee.role === 'organization') {
      throw new Error('You cannot offboard this role')
    }

    if (requestRole === 'hr' && employee.hr_manager_id !== currentUser.id) {
      throw new Error('You can only offboard employees assigned to you')
    }

    // Ensure no active offboarding exists
    const { data: existing } = await supabase
      .from('employee_offboarding')
      .select('id')
      .eq('user_id', payload.userId)
      .in('status', ACTIVE_STATUSES)
      .maybeSingle()

    if (existing) {
      throw new Error('This employee already has an active offboarding')
    }

    // Load checklist template
    const template = await this.getChecklistTemplate(payload.checklistTemplateId, organizationId)
    if (!template) {
      throw new Error('Checklist template not found')
    }

    const assignedHrId =
      requestRole === 'hr'
        ? currentUser.id
        : await this.validateHrAssignment(payload.assignedHrId, organizationId)

    const progress = this.buildInitialProgress(template.items || [])

    const { data: offboarding, error } = await supabase
      .from('employee_offboarding')
      .insert({
        user_id: payload.userId,
        checklist_template_id: template.id,
        exit_date: payload.exitDate,
        exit_reason: payload.exitReason,
        status: 'pending',
        assigned_hr_id: assignedHrId,
        progress
      })
      .select(
        `
        *,
        user:users!employee_offboarding_user_id_fkey (id, name, email, organization_id, parent_id, hr_manager_id, role),
        assigned_hr:users!employee_offboarding_assigned_hr_id_fkey (id, name, email),
        checklist_template:offboarding_checklists (*)
      `
      )
      .single()

    if (error || !offboarding) {
      throw new Error(error?.message || 'Failed to create offboarding')
    }

    await this.logTimelineEvent({
      employeeId: payload.userId,
      organizationId,
      createdBy: currentUser.id,
      event_type: 'offboarding_initiated',
      title: 'Offboarding Created',
      description: `Offboarding initiated with exit date ${payload.exitDate}`,
      metadata: {
        offboarding_id: offboarding.id,
        exit_reason: payload.exitReason
      }
    })

    return offboarding as OffboardingRecord
  }

  /**
   * Start an offboarding (moves to in_progress)
   */
  static async startOffboarding(requestUserId: string, requestRole: UserRole, offboardingId: string) {
    this.ensureAuthenticated(requestUserId, requestRole)
    const record = await this.getOffboardingWithUser(offboardingId)
    if (!record) {
      throw new Error('Offboarding not found')
    }

    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    this.assertCanMutate(record, currentUser, requestRole, { allowOrganization: true })

    if (record.status !== 'pending') {
      throw new Error('Only pending offboarding can be started')
    }

    const { error } = await supabase
      .from('employee_offboarding')
      .update({
        status: 'in_progress',
        started_at: new Date().toISOString()
      })
      .eq('id', offboardingId)

    if (error) {
      throw new Error(error.message || 'Failed to start offboarding')
    }

    await this.logTimelineEvent({
      employeeId: record.user_id,
      organizationId: record.user?.organization_id || currentUser.organization_id || currentUser.id,
      createdBy: currentUser.id,
      event_type: 'status_change',
      event_subtype: 'offboarding_started',
      title: 'Offboarding Started',
      description: 'Offboarding process moved to in-progress',
      metadata: {
        offboarding_id: record.id
      }
    })

    return { id: record.id, status: 'in_progress' as OnboardingStatus }
  }

  /**
   * Complete a single checklist item
   */
  static async completeChecklistItem(requestUserId: string, requestRole: UserRole, payload: CompleteChecklistPayload) {
    this.ensureAuthenticated(requestUserId, requestRole)
    const record = await this.getOffboardingWithUser(payload.offboardingId, true)
    if (!record) {
      throw new Error('Offboarding not found')
    }

    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    this.assertCanMutate(record, currentUser, requestRole, { allowOrganization: false })

    if (record.status !== 'in_progress') {
      throw new Error('Checklist can only be updated while in progress')
    }

    const templateItems = record.checklist_template?.items || []
    const targetItem = templateItems.find((item) => item.id === payload.itemId)
    if (!targetItem) {
      throw new Error('Checklist item not found in template')
    }

    const updatedProgress = { ...(record.progress || {}) }
    updatedProgress[payload.itemId] = {
      completed: payload.completed ?? true,
      completed_at: payload.completed ?? true ? new Date().toISOString() : null,
      completed_by: payload.completed ?? true ? currentUser.id : null
    }

    const { error } = await supabase
      .from('employee_offboarding')
      .update({
        progress: updatedProgress
      })
      .eq('id', record.id)

    if (error) {
      throw new Error(error.message || 'Failed to update checklist')
    }

    await this.logTimelineEvent({
      employeeId: record.user_id,
      organizationId: record.user?.organization_id || currentUser.organization_id || currentUser.id,
      createdBy: currentUser.id,
      event_type: 'note',
      event_subtype: 'offboarding_checklist',
      title: `Checklist item ${payload.completed === false ? 'reopened' : 'completed'}`,
      description: targetItem.title,
      metadata: {
        offboarding_id: record.id,
        item_id: targetItem.id,
        completed: payload.completed ?? true
      }
    })

    return { id: record.id, progress: updatedProgress }
  }

  /**
   * Finalize offboarding
   */
  static async finalizeOffboarding(requestUserId: string, requestRole: UserRole, offboardingId: string) {
    this.ensureAuthenticated(requestUserId, requestRole)
    if (!['organization', 'hr', 'administrator'].includes(requestRole)) {
      throw new Error('Only Organization or HR can finalize offboarding')
    }

    const record = await this.getOffboardingWithUser(offboardingId, true)
    if (!record) {
      throw new Error('Offboarding not found')
    }

    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    this.assertCanMutate(record, currentUser, requestRole, { allowOrganization: true })

    if (record.status !== 'in_progress') {
      throw new Error('Offboarding must be in progress before finalizing')
    }

    this.ensureRequiredItemsComplete(record)

    const now = new Date().toISOString()
    const { error } = await supabase
      .from('employee_offboarding')
      .update({
        status: 'completed',
        completed_at: now
      })
      .eq('id', record.id)

    if (error) {
      throw new Error(error.message || 'Failed to finalize offboarding')
    }

    // Auto deactivate user
    await supabase
      .from('users')
      .update({
        status: 'inactive',
        token_active: false,
        employment_status: 'terminated',
        updated_at: now
      })
      .eq('id', record.user_id)

    await this.logTimelineEvent({
      employeeId: record.user_id,
      organizationId: record.user?.organization_id || currentUser.organization_id || currentUser.id,
      createdBy: currentUser.id,
      event_type: 'offboarding_completed',
      title: 'Offboarding Finalized',
      description: 'Employee access revoked and marked as inactive',
      metadata: {
        offboarding_id: record.id
      }
    })

    return { id: record.id, status: 'completed' as OnboardingStatus }
  }

  /**
   * Reject/cancel an offboarding
   */
  static async rejectOffboarding(requestUserId: string, requestRole: UserRole, offboardingId: string, reason?: string) {
    this.ensureAuthenticated(requestUserId, requestRole)
    if (!['organization', 'hr', 'administrator'].includes(requestRole)) {
      throw new Error('Only Organization or HR can reject offboarding')
    }

    const record = await this.getOffboardingWithUser(offboardingId)
    if (!record) {
      throw new Error('Offboarding not found')
    }

    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    this.assertCanMutate(record, currentUser, requestRole, { allowOrganization: true })

    if (!['pending', 'in_progress'].includes(record.status)) {
      throw new Error('Only pending or in-progress offboarding can be rejected')
    }

    const { error } = await supabase
      .from('employee_offboarding')
      .update({
        status: 'rejected'
      })
      .eq('id', record.id)

    if (error) {
      throw new Error(error.message || 'Failed to reject offboarding')
    }

    await this.logTimelineEvent({
      employeeId: record.user_id,
      organizationId: record.user?.organization_id || currentUser.organization_id || currentUser.id,
      createdBy: currentUser.id,
      event_type: 'status_change',
      event_subtype: 'offboarding_rejected',
      title: 'Offboarding Rejected',
      description: reason || 'Offboarding process was cancelled',
      metadata: {
        offboarding_id: record.id,
        rejection_reason: reason || null
      }
    })

    return { id: record.id, status: 'rejected' as OnboardingStatus }
  }

  /**
   * Fetch list respecting role guards
   */
  static async getOffboardingList(requestUserId: string, requestRole: UserRole, status?: OnboardingStatus) {
    this.ensureAuthenticated(requestUserId, requestRole)
    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    const accessibleUserIds = await this.getAccessibleUserIds(currentUser, requestRole)
    if (accessibleUserIds.length === 0) {
      return []
    }

    let query = supabase
      .from('employee_offboarding')
      .select(
        `
        *,
        user:users!employee_offboarding_user_id_fkey (
          id, name, email, organization_id, parent_id, hr_manager_id, department, designation, role
        ),
        assigned_hr:users!employee_offboarding_assigned_hr_id_fkey (id, name, email),
        checklist_template:offboarding_checklists (*)
      `
      )
      .in('user_id', accessibleUserIds)
      .order('created_at', { ascending: false })

    if (status) {
      query = query.eq('status', status)
    }

    const { data, error } = await query
    if (error) {
      throw new Error(error.message || 'Failed to load offboarding list')
    }

    return (data || []) as OffboardingRecord[]
  }

  /**
   * Fetch single record with guards
   */
  static async getOffboardingById(requestUserId: string, requestRole: UserRole, offboardingId: string) {
    this.ensureAuthenticated(requestUserId, requestRole)
    const record = await this.getOffboardingWithUser(offboardingId, true)
    if (!record) {
      throw new Error('Offboarding not found')
    }

    const currentUser = await this.getUser(requestUserId)
    if (!currentUser) {
      throw new Error('User context not found')
    }

    const accessibleUserIds = await this.getAccessibleUserIds(currentUser, requestRole)
    if (!accessibleUserIds.includes(record.user_id)) {
      throw new Error('You do not have permission to view this offboarding')
    }

    if (requestRole === 'hr' && record.assigned_hr_id !== currentUser.id) {
      throw new Error('You do not have permission to view this offboarding')
    }

    return record
  }

  /**
   * Fetch agent's own offboarding
   */
  static async getMyOffboarding(requestUserId: string) {
    const { data, error } = await supabase
      .from('employee_offboarding')
      .select(
        `
        *,
        user:users!employee_offboarding_user_id_fkey (id, name, email, organization_id, department, designation),
        assigned_hr:users!employee_offboarding_assigned_hr_id_fkey (id, name, email),
        checklist_template:offboarding_checklists (*)
      `
      )
      .eq('user_id', requestUserId)
      .in('status', ACTIVE_STATUSES)
      .single()

    if (error && error.code !== 'PGRST116') {
      throw new Error(error.message || 'Failed to load offboarding')
    }

    return (data as OffboardingRecord) || null
  }

  // ===== Helper functions =====

  private static ensureAuthenticated(userId: string | null | undefined, role: string | null | undefined) {
    if (!userId || !role) {
      throw new Error('Unauthorized')
    }
  }

  private static async getUser(userId: string): Promise<DbUser | null> {
    const { data } = await supabase
      .from('users')
      .select(
        'id, name, email, role, organization_id, parent_id, hr_manager_id, status, token_active, employment_status'
      )
      .eq('id', userId)
      .maybeSingle()

    return (data as DbUser) || null
  }

  private static async getChecklistTemplate(templateId: string, organizationId: string) {
    const { data } = await supabase
      .from('offboarding_checklists')
      .select('*')
      .eq('id', templateId)
      .eq('organization_id', organizationId)
      .maybeSingle()

    return data as { id: string; name: string; items: ChecklistItem[] } | null
  }

  private static buildInitialProgress(items: ChecklistItem[]) {
    const progress: Record<string, { completed: boolean }> = {};
    items.forEach((item) => {
      if (item.id) {
        progress[item.id] = { completed: false }
      }
    })
    return progress
  }

  private static async validateHrAssignment(hrId: string | undefined, organizationId: string) {
    if (!hrId) {
      throw new Error('Assigned HR is required')
    }

    const { data } = await supabase
      .from('users')
      .select('id')
      .eq('id', hrId)
      .eq('role', 'hr')
      .eq('organization_id', organizationId)
      .maybeSingle()

    if (!data) {
      throw new Error('Assigned HR not found in organization')
    }

    return data.id as string
  }

  private static async getOffboardingWithUser(id: string, includeTemplate = false): Promise<OffboardingRecord | null> {
    const selectFields = [
      '*',
      'user:users!employee_offboarding_user_id_fkey (id, name, email, organization_id, parent_id, hr_manager_id, department, designation, role)',
      'assigned_hr:users!employee_offboarding_assigned_hr_id_fkey (id, name, email)'
    ]

    if (includeTemplate) {
      selectFields.push('checklist_template:offboarding_checklists (*)')
    }

      const { data, error } = await supabase
        .from('employee_offboarding')
        .select(selectFields.join(','))
        .eq('id', id)
        .maybeSingle()

    if (error && error.code !== 'PGRST116') {
      throw new Error(error.message || 'Failed to load offboarding')
    }

    return data ? (data as unknown as OffboardingRecord) : null
  }

  private static async getAccessibleUserIds(currentUser: DbUser, role: UserRole) {
    if (role === 'organization' || role === 'administrator') {
      const organizationId = currentUser.organization_id || currentUser.id
      const { data } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
      return (data || []).map((row) => row.id as string)
    }

    if (role === 'hr') {
      const { data } = await supabase
        .from('users')
        .select('id')
        .eq('hr_manager_id', currentUser.id)
      return (data || []).map((row) => row.id as string)
    }

    if (role === 'manager') {
      const { data } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', currentUser.id)
      return (data || []).map((row) => row.id as string)
    }

    if (role === 'agent') {
      return [currentUser.id]
    }

    return []
  }

  private static assertCanMutate(
    record: OffboardingRecord,
    currentUser: DbUser,
    role: UserRole,
    options: { allowOrganization: boolean }
  ) {
    if (role === 'organization' || role === 'administrator') {
      if (!options.allowOrganization) {
        throw new Error('Only assigned HR can update checklist items')
      }
      const organizationId = currentUser.organization_id || currentUser.id
      if (record.user?.organization_id !== organizationId) {
        throw new Error('You cannot modify offboarding outside your organization')
      }
      return
    }

    if (role === 'hr') {
      if (record.assigned_hr_id !== currentUser.id) {
        throw new Error('You are not assigned to this offboarding')
      }
      return
    }

    throw new Error('You do not have permission to modify this offboarding')
  }

  private static ensureRequiredItemsComplete(record: OffboardingRecord) {
    const templateItems = record.checklist_template?.items || []
    const requiredItems = templateItems.filter((item) => item.required)
    if (requiredItems.length === 0) {
      return
    }

    const progress = record.progress || {}
    const incomplete = requiredItems.filter((item) => !progress[item.id]?.completed)
    if (incomplete.length > 0) {
      const titles = incomplete.map((item) => item.title).join(', ')
      throw new Error(`Complete all required items before finalizing: ${titles}`)
    }
  }

  private static async logTimelineEvent(event: {
    employeeId: string
    organizationId: string
    createdBy: string
    event_type: 'offboarding_initiated' | 'status_change' | 'note' | 'offboarding_completed'
    event_subtype?: string
    title: string
    description?: string
    metadata?: Record<string, unknown>
  }) {
    try {
      await supabase.from('employee_timeline_events').insert({
        employee_id: event.employeeId,
        event_type: event.event_type,
        event_subtype: event.event_subtype || null,
        title: event.title,
        description: event.description || null,
        metadata: event.metadata || {},
        created_by: event.createdBy,
        organization_id: event.organizationId
      })
    } catch (timelineError) {
      console.error('Failed to create timeline event', timelineError)
    }
  }
}