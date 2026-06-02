import { supabase } from '../config/database.js';
import { OnboardingService } from './onboardingService.js';

interface RecruitmentApplicationRecord {
  id: string;
  job_application_id: string;
  organization_id: string;
  assigned_hr_id: string | null;
  current_stage_id: string | null;
  status: string;
  date_of_joining: string | null;
  rejection_reason: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

interface StageProgressRecord {
  id: string;
  recruitment_application_id: string;
  stage_id: string;
  status: string;
  notes: string | null;
  completed_at: string | null;
  completed_by: string | null;
  created_at: string;
}

interface RecruitmentListRecord extends RecruitmentApplicationRecord {
  job_application?: {
    candidate_email: string;
    candidate_phone: string | null;
  } | {
    candidate_email: string;
    candidate_phone: string | null;
  }[] | null;
}

export class RecruitmentService {
  /**
   * Get recruitment applications list with filters.
   */
  static async getList(
    userId: string,
    userRole: string,
    organizationId?: string,
    filters?: { status?: string | undefined; assigned_hr_id?: string | undefined }
  ): Promise<unknown[]> {
    let query = supabase
      .from('recruitment_applications')
      .select(`
        *,
        job_application:job_applications!recruitment_applications_job_app_fkey(
          id, candidate_name, candidate_email, candidate_phone, 
          position_applied, source, candidate_resume_url
        ),
        assigned_hr:users!recruitment_applications_assigned_hr_id_fkey(id, name, email),
        current_stage:recruitment_stage_configs!recruitment_applications_current_stage_id_fkey(id, stage_name, stage_order, is_mandatory)
      `);

    // Scope by role
    if (userRole === 'hr') {
      query = query.eq('assigned_hr_id', userId);
    } else if (userRole === 'organization') {
      query = query.eq('organization_id', userId);
    } else if (userRole === 'administrator') {
      if (organizationId) {
        query = query.eq('organization_id', organizationId);
      }
    } else {
      return [];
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
      throw new Error(`Failed to fetch recruitment applications: ${error.message}`);
    }

    if (!data || data.length === 0) return [];

    // Cross-check with onboarding: find candidates who exist in onboarding by email/phone
    await this.syncOnboardedStatus(data as RecruitmentListRecord[]);

    return data;
  }

  /**
   * Sync recruitment status to 'onboarded' for candidates who exist in the onboarding system.
   * Matches by email or phone from the job_application against users in employee_onboarding.
   */
  private static async syncOnboardedStatus(records: RecruitmentListRecord[]): Promise<void> {
    // Collect emails/phones of candidates NOT already marked as onboarded
    const candidatesNotOnboarded = records.filter(
      (r) => r.status !== 'onboarded' && r.status !== 'rejected' && r.job_application
    );

    if (candidatesNotOnboarded.length === 0) return;

    const emails = candidatesNotOnboarded
      .map((r) => {
        const ja = Array.isArray(r.job_application) ? r.job_application[0] : r.job_application;
        return ja?.candidate_email;
      })
      .filter(Boolean) as string[];

    if (emails.length === 0) return;

    // Find users from onboarding by matching email
    const { data: onboardedUsers } = await supabase
      .from('employee_onboarding')
      .select('user:users!employee_onboarding_user_id_fkey(email, phone)')
      .limit(500);

    if (!onboardedUsers || onboardedUsers.length === 0) return;

    const onboardedEmails = new Set<string>();
    for (const ou of onboardedUsers) {
      const user = ou.user as unknown as { email: string; phone?: string } | null;
      if (user?.email) onboardedEmails.add(user.email.toLowerCase());
    }

    // Update recruitment records that match onboarded candidates
    const idsToUpdate: string[] = [];
    for (const rec of candidatesNotOnboarded) {
      const ja = Array.isArray(rec.job_application) ? rec.job_application[0] : rec.job_application;
      if (!ja) continue;
      const email = ja.candidate_email?.toLowerCase();
      if (email && onboardedEmails.has(email)) {
        rec.status = 'onboarded';
        idsToUpdate.push(rec.id);
      }
    }

    // Batch update the DB so it stays in sync
    if (idsToUpdate.length > 0) {
      await supabase
        .from('recruitment_applications')
        .update({ status: 'onboarded', updated_at: new Date().toISOString() })
        .in('id', idsToUpdate);
    }
  }

  /**
   * Get a single recruitment application by ID with full stage progress.
   */
  static async getById(id: string, userId: string, userRole: string): Promise<unknown> {
    const { data, error } = await supabase
      .from('recruitment_applications')
      .select(`
        *,
        job_application:job_applications!recruitment_applications_job_app_fkey(
          id, candidate_name, candidate_email, candidate_phone,
          position_applied, source, candidate_resume_url, web_page,
          status, created_at
        ),
        assigned_hr:users!recruitment_applications_assigned_hr_id_fkey(id, name, email),
        current_stage:recruitment_stage_configs!recruitment_applications_current_stage_id_fkey(id, stage_name, stage_order, is_mandatory),
        stage_progress:recruitment_stage_progress(
          id, stage_id, status, notes, completed_at, completed_by,
          stage:recruitment_stage_configs!recruitment_stage_progress_stage_fkey(id, stage_name, stage_order, is_mandatory)
        )
      `)
      .eq('id', id)
      .single();

    if (error || !data) {
      throw new Error('Recruitment application not found');
    }

    // Cast to any to bypass strict Supabase type inference on complex joins
    const record = data as any;

    // Access control
    if (userRole === 'hr' && record.assigned_hr_id !== userId) {
      throw new Error('You can only view your assigned recruitment applications');
    }

    // Sort stage_progress by stage_order
    if (record.stage_progress && Array.isArray(record.stage_progress)) {
      record.stage_progress.sort((a: any, b: any) => {
        const aOrder = a.stage?.stage_order || 0;
        const bOrder = b.stage?.stage_order || 0;
        return aOrder - bOrder;
      });
    }

    // Sync onboarded status if not already marked
    if (record.status !== 'onboarded' && record.status !== 'rejected') {
      const ja = Array.isArray(record.job_application) ? record.job_application[0] : record.job_application;
      if (ja?.candidate_email) {
        const { data: onboardMatch } = await supabase
          .from('employee_onboarding')
          .select('user:users!employee_onboarding_user_id_fkey(email)')
          .limit(500);

        if (onboardMatch) {
          const isOnboarded = onboardMatch.some((om: any) => {
            const user = om.user as { email: string } | null;
            return user?.email?.toLowerCase() === ja.candidate_email.toLowerCase();
          });
          if (isOnboarded) {
            record.status = 'onboarded';
            await supabase
              .from('recruitment_applications')
              .update({ status: 'onboarded', updated_at: new Date().toISOString() })
              .eq('id', id);
          }
        }
      }
    }

    return record;
  }

  /**
   * Update a recruitment stage status (complete or skip).
   * Only assigned HR can do this.
   */
  static async updateStageStatus(
    recruitmentId: string,
    stageId: string,
    userId: string,
    userRole: string,
    newStatus: 'completed' | 'skipped',
    notes?: string,
    dateOfJoining?: string,
    feedback?: Record<string, unknown>
  ): Promise<unknown> {
    // Fetch the recruitment application
    const { data: recruitment, error: fetchError } = await supabase
      .from('recruitment_applications')
      .select('*, stage_progress:recruitment_stage_progress(*)')
      .eq('id', recruitmentId)
      .single();

    if (fetchError || !recruitment) {
      throw new Error('Recruitment application not found');
    }

    // Auth check
    if (userRole === 'hr' && recruitment.assigned_hr_id !== userId) {
      throw new Error('Only the assigned recruiter can update stages');
    }

    // Verify the stage exists and is applicable
    const { data: stageConfig, error: stageError } = await supabase
      .from('recruitment_stage_configs')
      .select('*')
      .eq('id', stageId)
      .single();

    if (stageError || !stageConfig) {
      throw new Error('Stage not found');
    }

    // Cannot skip mandatory stages
    if (newStatus === 'skipped' && stageConfig.is_mandatory) {
      throw new Error(`Stage "${stageConfig.stage_name}" is mandatory and cannot be skipped`);
    }

    // Update stage progress
    const { error: updateError } = await supabase
      .from('recruitment_stage_progress')
      .update({
        status: newStatus,
        notes: notes || null,
        completed_at: new Date().toISOString(),
        completed_by: userId,
      })
      .eq('recruitment_application_id', recruitmentId)
      .eq('stage_id', stageId);

    if (updateError) {
      throw new Error(`Failed to update stage: ${updateError.message}`);
    }

    // ─── Write timeline event for stage completion/skip ───
    try {
      const { data: userData } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();

      const actionLabel = newStatus === 'completed' ? 'completed' : 'skipped';

      await supabase.from('timeline_events').insert({
        lead_id: recruitmentId,
        entity_type: 'recruitment',
        event_type: 'status_change',
        event_subtype: `stage_${actionLabel}`,
        title: `Stage "${stageConfig.stage_name}" ${actionLabel}`,
        description: notes || `Stage "${stageConfig.stage_name}" was ${actionLabel} by ${userData?.name || 'Unknown'}`,
        metadata: {
          stage_id: stageId,
          stage_name: stageConfig.stage_name,
          stage_order: stageConfig.stage_order,
          action: actionLabel,
          changed_by_name: userData?.name || 'Unknown',
          ...(feedback && Object.keys(feedback).length > 0 ? { feedback } : {}),
        },
        agent_id: userId,
        organization_id: recruitment.organization_id,
      });
    } catch (timelineErr) {
      console.error('Failed to write timeline event for stage update:', timelineErr);
    }

    // Advance current_stage_id to next pending stage
    const { data: nextPending } = await supabase
      .from('recruitment_stage_progress')
      .select('stage_id, stage:recruitment_stage_configs!recruitment_stage_progress_stage_fkey(stage_order)')
      .eq('recruitment_application_id', recruitmentId)
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(1);

    const nextStageId = nextPending?.[0]?.stage_id || null;

    await supabase
      .from('recruitment_applications')
      .update({
        current_stage_id: nextStageId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', recruitmentId);

    // Check if this was the "Offer Letter" stage (last mandatory stage)
    const isOfferLetterStage = stageConfig.stage_name === 'Offer Letter';

    if (isOfferLetterStage && newStatus === 'completed') {
      // Check if all mandatory stages are completed
      const allMandatoryDone = await this.areAllMandatoryStagesDone(recruitmentId, recruitment.organization_id);

      if (allMandatoryDone) {
        // Mark recruitment as completed
        await supabase
          .from('recruitment_applications')
          .update({
            status: 'completed',
            completed_at: new Date().toISOString(),
            date_of_joining: dateOfJoining || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', recruitmentId);

        // Write timeline event for recruitment completion
        try {
          const { data: userData2 } = await supabase
            .from('users')
            .select('name')
            .eq('id', userId)
            .single();

          await supabase.from('timeline_events').insert({
            lead_id: recruitmentId,
            entity_type: 'recruitment',
            event_type: 'status_change',
            event_subtype: 'recruitment_completed',
            title: 'Recruitment completed — All stages done',
            description: dateOfJoining
              ? `All mandatory stages completed. Date of joining: ${dateOfJoining}. Completed by ${userData2?.name || 'Unknown'}`
              : `All mandatory stages completed by ${userData2?.name || 'Unknown'}`,
            metadata: {
              new_status: 'completed',
              date_of_joining: dateOfJoining || null,
              changed_by_name: userData2?.name || 'Unknown',
            },
            agent_id: userId,
            organization_id: recruitment.organization_id,
          });
        } catch (timelineErr2) {
          console.error('Failed to write timeline event for recruitment completion:', timelineErr2);
        }

        // If date_of_joining is provided, trigger onboarding
        if (dateOfJoining) {
          await this.triggerOnboarding(recruitmentId, dateOfJoining, userId);
        }
      }
    }

    return this.getById(recruitmentId, userId, userRole);
  }

  /**
   * Check if all mandatory stages are completed for a recruitment application.
   */
  private static async areAllMandatoryStagesDone(
    recruitmentId: string,
    organizationId: string
  ): Promise<boolean> {
    // Get all mandatory stages for the organization
    const { data: mandatoryStages } = await supabase
      .from('recruitment_stage_configs')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('is_mandatory', true)
      .eq('is_active', true);

    if (!mandatoryStages || mandatoryStages.length === 0) return true;

    const mandatoryIds = mandatoryStages.map(s => s.id);

    // Check progress for each mandatory stage
    const { data: progress } = await supabase
      .from('recruitment_stage_progress')
      .select('stage_id, status')
      .eq('recruitment_application_id', recruitmentId)
      .in('stage_id', mandatoryIds);

    if (!progress) return false;

    return mandatoryIds.every(id => {
      const p = progress.find(pr => pr.stage_id === id);
      return p && p.status === 'completed';
    });
  }

  /**
   * Trigger onboarding when recruitment is complete and DOJ is set.
   */
  private static async triggerOnboarding(
    recruitmentId: string,
    dateOfJoining: string,
    triggeredBy: string
  ): Promise<void> {
    try {
      // Get the full recruitment data with job application details
      const { data: recruitment } = await supabase
        .from('recruitment_applications')
        .select(`
          *,
          job_application:job_applications!recruitment_applications_job_app_fkey(
            candidate_name, candidate_email, candidate_phone, 
            position_applied, candidate_resume_url
          )
        `)
        .eq('id', recruitmentId)
        .single();

      if (!recruitment || !recruitment.job_application) {
        console.error('Cannot trigger onboarding: recruitment data not found');
        return;
      }

      const jobApp = Array.isArray(recruitment.job_application)
        ? recruitment.job_application[0]
        : recruitment.job_application;

      // Get the HR user who will manage onboarding
      const hrId = recruitment.assigned_hr_id;

      // Get the current user context
      const { data: currentUser } = await supabase
        .from('users')
        .select('id, name, email, role, organization_id')
        .eq('id', triggeredBy)
        .single();

      if (!currentUser) {
        console.error('Cannot trigger onboarding: user not found');
        return;
      }

      // Create onboarding using the existing OnboardingService
      const onboardingData = {
        name: jobApp.candidate_name,
        email: jobApp.candidate_email,
        phone: jobApp.candidate_phone || undefined,
        department: jobApp.position_applied || 'General',
        employment_type: 'full_time' as const,
        hr_manager_id: hrId || triggeredBy,
        date_of_joining: dateOfJoining,
        source: 'portal' as const,
        role: 'agent' as const,
      };

      await OnboardingService.createOnboarding(
        currentUser as unknown as { id: string; name: string; email: string; role: string; organization_id: string | null },
        onboardingData
      );

      // Update recruitment status to onboarded
      await supabase
        .from('recruitment_applications')
        .update({ status: 'onboarded', updated_at: new Date().toISOString() })
        .eq('id', recruitmentId);

      console.log(`✅ Recruitment ${recruitmentId} → Onboarding triggered for ${jobApp.candidate_name}`);
    } catch (err) {
      console.error('Error triggering onboarding from recruitment:', err);
      // Don't throw — the recruitment update succeeded, onboarding is a bonus
    }
  }

  /**
   * Reassign a recruitment application to a different HR. Organization only.
   */
  static async reassign(
    id: string,
    newHrId: string,
    userId: string,
    userRole: string
  ): Promise<unknown> {
    if (userRole !== 'organization' && userRole !== 'administrator') {
      throw new Error('Only organizations can reassign recruitment applications');
    }

    const { data, error } = await supabase
      .from('recruitment_applications')
      .update({
        assigned_hr_id: newHrId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to reassign: ${error?.message || 'Unknown error'}`);
    }

    // Also update the parent job_application
    await supabase
      .from('job_applications')
      .update({ assigned_hr_id: newHrId, updated_at: new Date().toISOString() })
      .eq('id', data.job_application_id);

    return data;
  }

  /**
   * Reject a recruitment application.
   */
  static async reject(
    id: string,
    userId: string,
    userRole: string,
    reason?: string
  ): Promise<unknown> {
    const { data: recruitment, error: fetchError } = await supabase
      .from('recruitment_applications')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !recruitment) {
      throw new Error('Recruitment application not found');
    }

    if (userRole === 'hr' && recruitment.assigned_hr_id !== userId) {
      throw new Error('Only the assigned recruiter can reject this application');
    }

    const { data, error } = await supabase
      .from('recruitment_applications')
      .update({
        status: 'rejected',
        rejection_reason: reason || 'Rejected during recruitment',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to reject: ${error?.message || 'Unknown error'}`);
    }

    // Write timeline event for rejection
    try {
      const { data: userData } = await supabase
        .from('users')
        .select('name')
        .eq('id', userId)
        .single();

      await supabase.from('timeline_events').insert({
        lead_id: id,
        entity_type: 'recruitment',
        event_type: 'status_change',
        event_subtype: 'recruitment_rejected',
        title: 'Candidate rejected during recruitment',
        description: reason || `Candidate was rejected by ${userData?.name || 'Unknown'}`,
        metadata: {
          new_status: 'rejected',
          rejection_reason: reason || 'Rejected during recruitment',
          changed_by_name: userData?.name || 'Unknown',
        },
        agent_id: userId,
        organization_id: recruitment.organization_id,
      });
    } catch (timelineErr) {
      console.error('Failed to write timeline event for recruitment rejection:', timelineErr);
    }

    // Sync rejection to the parent job_application so it also shows 'rejected'
    const { error: syncError } = await supabase
      .from('job_applications')
      .update({
        status: 'rejected',
        rejection_reason: reason || 'Rejected during recruitment',
        updated_at: new Date().toISOString(),
      })
      .eq('id', recruitment.job_application_id);

    if (syncError) {
      console.error('Failed to sync rejection to job_applications:', syncError.message);
    } else {
      console.log(`Synced rejection to job_application ${recruitment.job_application_id}`);
    }

    return data;
  }

  /**
   * Get recruitment stage configurations for an organization.
   */
  static async getStageConfigs(organizationId: string): Promise<unknown[]> {
    const { data, error } = await supabase
      .from('recruitment_stage_configs')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_active', true)
      .order('stage_order', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch stage configs: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Create a custom recruitment stage.
   */
  static async createStageConfig(
    organizationId: string,
    stageName: string,
    stageOrder: number,
    isMandatory: boolean
  ): Promise<unknown> {
    const { data, error } = await supabase
      .from('recruitment_stage_configs')
      .insert({
        organization_id: organizationId,
        stage_name: stageName,
        stage_order: stageOrder,
        is_mandatory: isMandatory,
        is_active: true,
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create stage: ${error?.message || 'Unknown error'}`);
    }

    return data;
  }

  /**
   * Update a recruitment stage configuration.
   */
  static async updateStageConfig(
    id: string,
    updates: { stage_name?: string; stage_order?: number; is_mandatory?: boolean; is_active?: boolean }
  ): Promise<unknown> {
    const { data, error } = await supabase
      .from('recruitment_stage_configs')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to update stage: ${error?.message || 'Unknown error'}`);
    }

    return data;
  }

  /**
   * Get dashboard stats for recruitment applications.
   */
  static async getDashboardStats(
    userId: string,
    userRole: string,
    organizationId?: string
  ): Promise<Record<string, number>> {
    const list = await this.getList(userId, userRole, organizationId) as Array<{ status: string }>;

    return {
      total: list.length,
      in_progress: list.filter(a => a.status === 'in_progress').length,
      completed: list.filter(a => a.status === 'completed').length,
      offer_accepted: list.filter(a => a.status === 'offer_accepted').length,
      onboarded: list.filter(a => a.status === 'onboarded').length,
      rejected: list.filter(a => a.status === 'rejected').length,
    };
  }
}
