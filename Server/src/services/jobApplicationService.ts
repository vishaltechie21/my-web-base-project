import { supabase } from '../config/database.js';

interface JobApplicationData {
  organization_id: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone?: string | undefined;
  candidate_resume_url?: string | undefined;
  position_applied?: string | undefined;
  source?: string | undefined;
  web_page?: string | undefined;
}

interface JobApplicationRecord {
  id: string;
  organization_id: string;
  candidate_name: string;
  candidate_email: string;
  candidate_phone: string | null;
  candidate_resume_url: string | null;
  position_applied: string | null;
  source: string;
  web_page: string | null;
  assigned_hr_id: string | null;
  status: string;
  rejection_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  shortlisted_at: string | null;
}

type JobApplicationStatus = 'new' | 'telephonic' | 'screening' | 'shortlisted' | 'rejected' | 'on_hold';

// Valid status transitions — stages are optional, HR can skip ahead
const STATUS_TRANSITIONS: Record<string, string[]> = {
  new: ['telephonic', 'screening', 'shortlisted', 'rejected', 'on_hold'],
  telephonic: ['screening', 'shortlisted', 'rejected', 'on_hold'],
  screening: ['shortlisted', 'rejected', 'on_hold'],
  on_hold: ['new', 'telephonic', 'screening', 'shortlisted', 'rejected'],
  // shortlisted and rejected are terminal for job_applications
};

export class JobApplicationService {
  /**
   * Check if a candidate with the same email or phone already has a non-rejected
   * application in the given organization.
   *
   * Logic: find the most recent application (by created_at) matching the same
   * email OR phone. If it exists and its status is anything other than 'rejected',
   * block creation. Otherwise allow.
   */
  static async checkDuplicate(
    organizationId: string,
    email: string,
    phone?: string
  ): Promise<{ isDuplicate: boolean; existingApplication?: JobApplicationRecord }> {
    // Build OR conditions: match on email OR phone within the organization
    const orConditions: string[] = [`candidate_email.eq.${email.toLowerCase().trim()}`];
    if (phone?.trim()) {
      orConditions.push(`candidate_phone.eq.${phone.trim()}`);
    }

    // Fetch the most recent matching application
    const { data, error } = await supabase
      .from('job_applications')
      .select('*')
      .eq('organization_id', organizationId)
      .or(orConditions.join(','))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Error checking duplicate job application:', error);
      return { isDuplicate: false };
    }

    // No existing record → allow
    if (!data) {
      return { isDuplicate: false };
    }

    // Most recent record is rejected → allow fresh application
    if (data.status === 'rejected') {
      return { isDuplicate: false };
    }

    // Most recent record is in any other status → block
    return { isDuplicate: true, existingApplication: data as JobApplicationRecord };
  }

  /**
   * Auto-assign to an HR user with 'recruitment' permission using simple round-robin.
   */
  static async autoAssignToHr(organizationId: string): Promise<string | null> {
    try {
      // Get all active HR users with 'recruitment' permission for this organization
      const { data: hrUsers, error } = await supabase
        .from('users')
        .select('id, name, permissions')
        .eq('organization_id', organizationId)
        .eq('role', 'hr')
        .eq('status', 'active')
        .contains('permissions', ['recruitment']);

      if (error || !hrUsers || hrUsers.length === 0) {
        console.warn('⚠️ No HR users with recruitment permission found for org:', organizationId);
        return null;
      }

      // Simple round-robin: Get count of current assignments per HR
      const hrIds = hrUsers.map(hr => hr.id);

      const assignmentCounts = await Promise.all(
        hrIds.map(async (hrId) => {
          const { count, error: countError } = await supabase
            .from('job_applications')
            .select('*', { count: 'exact', head: true })
            .eq('assigned_hr_id', hrId)
            .not('status', 'eq', 'rejected');

          return {
            hrId,
            count: countError ? 0 : (count || 0),
          };
        })
      );

      // Pick the HR with the fewest active assignments
      assignmentCounts.sort((a, b) => a.count - b.count);
      return assignmentCounts[0]?.hrId || null;
    } catch (err) {
      console.error('Error auto-assigning HR:', err);
      return null;
    }
  }

  /**
   * Create a new job application from a webhook submission.
   */
  static async createFromWebhook(
    data: JobApplicationData,
    assignedHrId?: string | null
  ): Promise<JobApplicationRecord> {
    const { data: application, error } = await supabase
      .from('job_applications')
      .insert({
        organization_id: data.organization_id,
        candidate_name: data.candidate_name.trim(),
        candidate_email: data.candidate_email.toLowerCase().trim(),
        candidate_phone: data.candidate_phone?.trim() || null,
        candidate_resume_url: data.candidate_resume_url || null,
        position_applied: data.position_applied || null,
        source: data.source || 'Career Page',
        web_page: data.web_page || null,
        assigned_hr_id: assignedHrId || null,
        status: 'new',
      })
      .select()
      .single();

    if (error || !application) {
      throw new Error(`Failed to create job application: ${error?.message || 'Unknown error'}`);
    }

    return application as JobApplicationRecord;
  }

  /**
   * Get job applications list with filters.
   */
  static async getList(
    userId: string,
    userRole: string,
    organizationId?: string,
    filters?: { status?: string | undefined; assigned_hr_id?: string | undefined }
  ): Promise<JobApplicationRecord[]> {
    let query = supabase
      .from('job_applications')
      .select(`
        *,
        assigned_hr:users!job_applications_assigned_hr_id_fkey(id, name, email, phone)
      `);

    // Scope by role
    if (userRole === 'hr') {
      // HR sees only their assigned applications
      query = query.eq('assigned_hr_id', userId);
    } else if (userRole === 'organization') {
      query = query.eq('organization_id', userId);
    } else if (userRole === 'administrator') {
      if (organizationId) {
        query = query.eq('organization_id', organizationId);
      }
      // Admin without org filter sees all
    } else {
      return []; // Other roles don't have access
    }

    // Apply filters
    if (filters?.status) {
      query = query.eq('status', filters.status);
    }
    if (filters?.assigned_hr_id) {
      query = query.eq('assigned_hr_id', filters.assigned_hr_id);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch job applications: ${error.message}`);
    }

    return (data || []) as JobApplicationRecord[];
  }

  /**
   * Get a single job application by ID.
   */
  static async getById(id: string, userId: string, userRole: string): Promise<JobApplicationRecord> {
    const { data, error } = await supabase
      .from('job_applications')
      .select(`
        *,
        assigned_hr:users!job_applications_assigned_hr_id_fkey(id, name, email, phone),
        recruitment:recruitment_applications(id, status, current_stage_id, date_of_joining)
      `)
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new Error('Job application not found');
    }

    // Access control
    if (userRole === 'hr' && data.assigned_hr_id !== userId) {
      throw new Error('You can only view your assigned applications');
    }

    return data as unknown as JobApplicationRecord;
  }

  /**
   * Update job application status. Only the assigned HR can change status.
   */
  static async updateStatus(
    id: string,
    userId: string,
    userRole: string,
    newStatus: JobApplicationStatus,
    reason?: string
  ): Promise<JobApplicationRecord> {
    // Fetch current application
    const { data: application, error: fetchError } = await supabase
      .from('job_applications')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !application) {
      throw new Error('Job application not found');
    }

    // Only assigned HR or organization can update status
    if (userRole === 'hr' && application.assigned_hr_id !== userId) {
      throw new Error('Only the assigned recruiter can update this application');
    }

    // Validate status transition
    const currentStatus = application.status;
    const allowedTransitions = STATUS_TRANSITIONS[currentStatus];
    if (!allowedTransitions || !allowedTransitions.includes(newStatus)) {
      throw new Error(`Cannot transition from "${currentStatus}" to "${newStatus}"`);
    }

    // Build update payload
    const updatePayload: Record<string, unknown> = {
      status: newStatus,
      updated_at: new Date().toISOString(),
    };

    // Always store the description/reason as notes
    if (reason) {
      updatePayload.notes = reason;
    }

    if (newStatus === 'rejected') {
      updatePayload.rejection_reason = reason || 'Rejected by recruiter';
    }

    if (newStatus === 'shortlisted') {
      updatePayload.shortlisted_at = new Date().toISOString();
    }

    const { data: updated, error: updateError } = await supabase
      .from('job_applications')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (updateError || !updated) {
      throw new Error(`Failed to update status: ${updateError?.message || 'Unknown error'}`);
    }

    // Write timeline event for the status change
    try {
      // Get user name for the timeline event
      const { data: userData } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();

      const statusLabels: Record<string, string> = {
        new: 'New',
        telephonic: 'Telephonic',
        screening: 'Screening',
        shortlisted: 'Shortlisted',
        rejected: 'Rejected',
        on_hold: 'On Hold',
      };

      await supabase.from('timeline_events').insert({
        lead_id: id,
        entity_type: 'job_application',
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: `Status changed to "${statusLabels[newStatus] || newStatus}"`,
        description: reason || `Status updated from "${statusLabels[currentStatus] || currentStatus}" to "${statusLabels[newStatus] || newStatus}"`,
        metadata: {
          old_status: currentStatus,
          new_status: newStatus,
          changed_by_name: userData?.name || 'Unknown',
        },
        agent_id: userId,
        organization_id: application.organization_id,
      });
    } catch (timelineErr) {
      // Don't fail the status update if timeline write fails
      console.error('Failed to write timeline event for job application status change:', timelineErr);
    }

    // If shortlisted, auto-promote to recruitment
    if (newStatus === 'shortlisted') {
      await this.promoteToRecruitment(updated as JobApplicationRecord, userId);
    }

    return updated as JobApplicationRecord;
  }

  /**
   * Promote a shortlisted job application to the recruitment phase.
   */
  private static async promoteToRecruitment(
    application: JobApplicationRecord,
    promotedBy: string
  ): Promise<void> {
    try {
      // Get the first active recruitment stage for this organization
      const { data: stages, error: stagesError } = await supabase
        .from('recruitment_stage_configs')
        .select('id')
        .eq('organization_id', application.organization_id)
        .eq('is_active', true)
        .order('stage_order', { ascending: true })
        .limit(1);

      const firstStageId = stages?.[0]?.id || null;

      // Create recruitment application
      const { data: recruitment, error: recruitmentError } = await supabase
        .from('recruitment_applications')
        .insert({
          job_application_id: application.id,
          organization_id: application.organization_id,
          assigned_hr_id: application.assigned_hr_id,
          current_stage_id: firstStageId,
          status: 'in_progress',
        })
        .select()
        .single();

      if (recruitmentError || !recruitment) {
        console.error('Failed to create recruitment application:', recruitmentError);
        return;
      }

      // Create stage progress entries for all active stages
      if (!stagesError && stages) {
        const { data: allStages } = await supabase
          .from('recruitment_stage_configs')
          .select('id')
          .eq('organization_id', application.organization_id)
          .eq('is_active', true)
          .order('stage_order', { ascending: true });

        if (allStages && allStages.length > 0) {
          const progressEntries = allStages.map((stage) => ({
            recruitment_application_id: recruitment.id,
            stage_id: stage.id,
            status: 'pending',
          }));

          await supabase.from('recruitment_stage_progress').insert(progressEntries);
        }
      }

      console.log(`✅ Job application ${application.id} promoted to recruitment ${recruitment.id}`);
    } catch (err) {
      console.error('Error promoting to recruitment:', err);
    }
  }

  /**
   * Reassign a job application to a different HR user. Organization only.
   */
  static async reassign(
    id: string,
    newHrId: string,
    userId: string,
    userRole: string
  ): Promise<JobApplicationRecord> {
    if (userRole !== 'organization' && userRole !== 'administrator') {
      throw new Error('Only organizations can reassign job applications');
    }

    // Verify the new HR exists and has recruitment permission
    const { data: hrUser, error: hrError } = await supabase
      .from('users')
      .select('id, role, permissions')
      .eq('id', newHrId)
      .eq('role', 'hr')
      .single();

    if (hrError || !hrUser) {
      throw new Error('Target HR user not found');
    }

    const { data: updated, error } = await supabase
      .from('job_applications')
      .update({
        assigned_hr_id: newHrId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !updated) {
      throw new Error(`Failed to reassign: ${error?.message || 'Unknown error'}`);
    }

    // Also update recruitment_applications if exists
    await supabase
      .from('recruitment_applications')
      .update({ assigned_hr_id: newHrId, updated_at: new Date().toISOString() })
      .eq('job_application_id', id);

    return updated as JobApplicationRecord;
  }

  /**
   * Update editable fields of a job application.
   * Only the assigned HR, organization owner, or administrator can update.
   */
  static async updateDetails(
    id: string,
    userId: string,
    userRole: string,
    updates: {
      candidate_name?: string;
      candidate_email?: string;
      candidate_phone?: string | null;
      position_applied?: string | null;
      source?: string;
      notes?: string | null;
    }
  ): Promise<JobApplicationRecord> {
    // Fetch current application
    const { data: application, error: fetchError } = await supabase
      .from('job_applications')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !application) {
      throw new Error('Job application not found');
    }

    // Access control: assigned HR, organization, or administrator
    if (userRole === 'hr' && application.assigned_hr_id !== userId) {
      throw new Error('Only the assigned recruiter can update this application');
    }

    // Build update payload — only include fields that were provided
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (updates.candidate_name !== undefined) {
      updatePayload.candidate_name = updates.candidate_name.trim();
    }
    if (updates.candidate_email !== undefined) {
      updatePayload.candidate_email = updates.candidate_email.toLowerCase().trim();
    }
    if (updates.candidate_phone !== undefined) {
      updatePayload.candidate_phone = updates.candidate_phone?.trim() || null;
    }
    if (updates.position_applied !== undefined) {
      updatePayload.position_applied = updates.position_applied?.trim() || null;
    }
    if (updates.source !== undefined) {
      updatePayload.source = updates.source.trim();
    }
    if (updates.notes !== undefined) {
      updatePayload.notes = updates.notes?.trim() || null;
    }

    const { data: updated, error: updateError } = await supabase
      .from('job_applications')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();

    if (updateError || !updated) {
      throw new Error(`Failed to update application: ${updateError?.message || 'Unknown error'}`);
    }

    // Write timeline event
    try {
      const { data: userData } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();

      await supabase.from('timeline_events').insert({
        lead_id: id,
        entity_type: 'job_application',
        event_type: 'note',
        event_subtype: 'details_updated',
        title: 'Application details updated',
        description: `Details were updated by ${userData?.name || 'Unknown'}`,
        metadata: {
          updated_fields: Object.keys(updates).filter(k => (updates as Record<string, unknown>)[k] !== undefined),
          changed_by_name: userData?.name || 'Unknown',
        },
        agent_id: userId,
        organization_id: application.organization_id,
      });
    } catch (timelineErr) {
      console.error('Failed to write timeline event for application update:', timelineErr);
    }

    return updated as JobApplicationRecord;
  }

  /**
   * Get dashboard stats for job applications.
   */
  static async getDashboardStats(
    userId: string,
    userRole: string,
    organizationId?: string
  ): Promise<Record<string, number>> {
    const list = await this.getList(userId, userRole, organizationId);

    return {
      total: list.length,
      new: list.filter(a => a.status === 'new').length,
      telephonic: list.filter(a => a.status === 'telephonic').length,
      screening: list.filter(a => a.status === 'screening').length,
      shortlisted: list.filter(a => a.status === 'shortlisted').length,
      rejected: list.filter(a => a.status === 'rejected').length,
      on_hold: list.filter(a => a.status === 'on_hold').length,
    };
  }

  /**
   * Seed default recruitment stages for an organization (called once).
   */
  static async seedDefaultStages(organizationId: string): Promise<void> {
    // Check if stages already exist
    const { data: existing } = await supabase
      .from('recruitment_stage_configs')
      .select('id')
      .eq('organization_id', organizationId)
      .limit(1);

    if (existing && existing.length > 0) {
      return; // Already seeded
    }

    const defaultStages = [
      { stage_name: 'Interview', stage_order: 1, is_mandatory: true },
      { stage_name: 'HR Interview', stage_order: 2, is_mandatory: true },
      { stage_name: 'Background Verification', stage_order: 3, is_mandatory: false },
      { stage_name: 'Salary Negotiation', stage_order: 4, is_mandatory: true },
      { stage_name: 'Offer Letter', stage_order: 5, is_mandatory: true },
    ];

    const entries = defaultStages.map(stage => ({
      organization_id: organizationId,
      ...stage,
      is_active: true,
    }));

    const { error } = await supabase.from('recruitment_stage_configs').insert(entries);
    if (error) {
      console.error('Error seeding default recruitment stages:', error);
    }
  }

  /**
   * Create a single job application manually from a form submission.
   */
  static async createManual(
    userId: string,
    userRole: string,
    organizationId: string,
    data: {
      candidate_name: string;
      candidate_email: string;
      candidate_phone?: string | null;
      candidate_resume_url?: string | null;
      position_applied?: string | null;
      source?: string;
      notes?: string | null;
      assigned_hr_id?: string | null;
    }
  ): Promise<JobApplicationRecord> {
    if (!['organization', 'hr', 'administrator'].includes(userRole)) {
      throw new Error('You do not have permission to create applications');
    }

    if (!data.candidate_name?.trim() || !data.candidate_email?.trim()) {
      throw new Error('Candidate name and email are required');
    }

    // Duplicate check
    const { isDuplicate } = await this.checkDuplicate(
      organizationId,
      data.candidate_email,
      data.candidate_phone || undefined
    );

    if (isDuplicate) {
      throw new Error('A candidate with this email or phone already has an active application');
    }

    // Auto-assign HR if not specified
    let assignedHrId = data.assigned_hr_id || null;
    if (!assignedHrId) {
      assignedHrId = await this.autoAssignToHr(organizationId);
    }

    // Seed default stages
    await this.seedDefaultStages(organizationId);

    const { data: application, error } = await supabase
      .from('job_applications')
      .insert({
        organization_id: organizationId,
        candidate_name: data.candidate_name.trim(),
        candidate_email: data.candidate_email.toLowerCase().trim(),
        candidate_phone: data.candidate_phone?.trim() || null,
        candidate_resume_url: data.candidate_resume_url || null,
        position_applied: data.position_applied?.trim() || null,
        source: data.source?.trim() || 'Manual Entry',
        notes: data.notes?.trim() || null,
        assigned_hr_id: assignedHrId,
        status: 'new',
      })
      .select()
      .single();

    if (error || !application) {
      throw new Error(`Failed to create job application: ${error?.message || 'Unknown error'}`);
    }

    // Write timeline event
    try {
      const { data: userData } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();

      await supabase.from('timeline_events').insert({
        lead_id: application.id,
        entity_type: 'job_application',
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: 'Application created manually',
        description: `Application created by ${userData?.name || 'Unknown'} for ${data.candidate_name.trim()}`,
        metadata: {
          new_status: 'new',
          changed_by_name: userData?.name || 'Unknown',
          source: data.source || 'Manual Entry',
        },
        agent_id: userId,
        organization_id: organizationId,
      });
    } catch (timelineErr) {
      console.error('Failed to write timeline event for manual application creation:', timelineErr);
    }

    return application as JobApplicationRecord;
  }
}
