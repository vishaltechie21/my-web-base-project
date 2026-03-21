import { supabase } from '../config/database.js';
import crypto from 'crypto';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';

interface OnboardingUser {
  id: string;
  name: string;
  email: string;
  role: string;
  organization_id: string | null;
}

export interface CreateOnboardingRequest {
  name: string;
  email: string;
  phone?: string;
  department: string;
  employment_type: 'full_time' | 'part_time' | 'contract' | 'intern';
  salary?: number;
  hr_manager_id: string;
  reporting_manager_id?: string;
  date_of_joining: string;
  address?: string;
  aadhaar?: string;
  pan?: string;
  bank_account?: string;
  bank_ifsc?: string;
  emergency_contact_name?: string;
  emergency_contact_phone?: string;
  emergency_contact_relation?: string;
  source?: 'walk-in' | 'referral' | 'portal';
  role?: 'agent' | 'manager' | 'other';
  profile_type?: string;
  resume_file?: Express.Multer.File;
}

export class OnboardingService {
  /**
   * Generate unique employee ID
   */
  private static async generateEmployeeId(organizationId: string): Promise<string> {
    const today = new Date();
    const datePrefix = `EMP-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}`;

    const { data: existingEmployees } = await supabase
      .from('users')
      .select('employee_id')
      .eq('organization_id', organizationId)
      .like('employee_id', `${datePrefix}%`);

    const count = (existingEmployees?.length || 0) + 1;
    const sequence = String(count).padStart(3, '0');

    return `${datePrefix}-${sequence}`;
  }

  /**
   * Create new onboarding
   */
  static async createOnboarding(
    currentUser: OnboardingUser,
    data: CreateOnboardingRequest
  ): Promise<{ user: Record<string, unknown>; onboarding: Record<string, unknown> }> {
    const organizationId = currentUser.organization_id || currentUser.id;

    // Check if email exists
    const { data: existingUser } = await supabase
      .from('users')
      .select('id, email')
      .eq('email', data.email.toLowerCase().trim())
      .single();

    if (existingUser) {
      throw new Error('Email already exists in the system');
    }

    // Validate profile_type when role is "other"
    if (data.role === 'other' && !data.profile_type?.trim()) {
      throw new Error('Profile Type is required when role is "Other"');
    }

    // Generate employee ID
    const employeeId = await this.generateEmployeeId(organizationId);

    // Determine default features based on role
    let defaultFeatures: string[] | null = null;
    if (data.role === 'other') {
      // "Other" role users get HRMS access by default
      defaultFeatures = ['hrms'];
    }

    // Handle resume upload if provided (store as document)
    let resumePath: string | null = null;
    if (data.resume_file) {
      // For now, store resume reference - actual file storage would be handled by frontend
      resumePath = `resume_${crypto.randomUUID()}_${data.resume_file.originalname}`;
    }

    // Create user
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
        parent_id: data.reporting_manager_id || null,
        reporting_manager_id: data.reporting_manager_id || null,
        hr_manager_id: data.hr_manager_id,
        employee_id: employeeId,
        department: data.department.trim(),
        employment_type: data.employment_type,
        date_of_joining: data.date_of_joining,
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
        resume_path: resumePath,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (userError || !newUser) {
      throw new Error(`Failed to create user: ${userError?.message || 'Unknown error'}`);
    }

    // Get default checklist
    const { data: defaultChecklist } = await supabase
      .from('onboarding_checklists')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('is_default', true)
      .single();

    if (!defaultChecklist) {
      // Rollback user creation
      await supabase.from('users').delete().eq('id', newUser.id);
      throw new Error('No default onboarding checklist found. Please create one first.');
    }

    // Initialize progress
    const checklistItems = defaultChecklist.items as Array<{ id: string; [key: string]: unknown }>;
    const progress: Record<string, { completed: boolean }> = {};
    checklistItems.forEach((item: { id: string; [key: string]: unknown }) => {
      progress[item.id] = { completed: false };
    });

    // Create onboarding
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
      .single();

    if (onboardingError || !onboarding) {
      // Rollback
      await supabase.from('users').delete().eq('id', newUser.id);
      throw new Error(`Failed to create onboarding: ${onboardingError?.message || 'Unknown error'}`);
    }

    return { user: newUser, onboarding };
  }

  /**
   * Get onboarding list
   */
  static async getOnboardingList(
    currentUser: OnboardingUser,
    filters: { status?: string; assigned_hr_id?: string },
    selectedOrganizationId?: string | null
  ): Promise<any[]> {
    const organizationId =
      currentUser.role === 'administrator'
        ? (selectedOrganizationId || null)
        : (currentUser.organization_id || currentUser.id);

    // Build query based on role
    let query = supabase
      .from('employee_onboarding')
      .select(`
        *,
        user:users!employee_onboarding_user_id_fkey (id, name, email, phone, department, designation, date_of_joining),
        assigned_hr:users!employee_onboarding_assigned_hr_id_fkey (id, name, email),
        checklist_template:onboarding_checklists (*)
      `);

    if (currentUser.role === 'hr') {
      query = query.eq('assigned_hr_id', currentUser.id);
    } else if (currentUser.role === 'manager') {
      const { data: teamMembers } = await supabase
        .from('users')
        .select('id')
        .eq('reporting_manager_id', currentUser.id);
      const teamMemberIds = teamMembers?.map(m => m.id) || [];
      if (teamMemberIds.length > 0) {
        query = query.in('user_id', teamMemberIds);
      } else {
        return [];
      }
    } else if (currentUser.role === 'agent') {
      query = query.eq('user_id', currentUser.id);
    } else {
      if (currentUser.role === 'administrator' && !organizationId) {
        return [];
      }
      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId as string);
      const orgUserIds = orgUsers?.map(u => u.id) || [];
      if (orgUserIds.length > 0) {
        query = query.in('user_id', orgUserIds);
      } else {
        return [];
      }
    }

    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.assigned_hr_id) {
      query = query.eq('assigned_hr_id', filters.assigned_hr_id);
    }

    const { data: list, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch list: ${error.message}`);
    }

    return list || [];
  }

  /**
   * Get onboarding by ID
   */
  static async getOnboardingById(userId: string, id: string): Promise<any> {
    const { data: onboarding, error } = await supabase
      .from('employee_onboarding')
      .select(`
        *,
        user:users!employee_onboarding_user_id_fkey (id, name, email, phone, department, designation, date_of_joining, resume_path, source),
        assigned_hr:users!employee_onboarding_assigned_hr_id_fkey (id, name, email),
        checklist_template:onboarding_checklists (*)
      `)
      .eq('id', id)
      .single();

    if (error || !onboarding) {
      throw new Error('Onboarding not found');
    }

    // Check permissions
    const { data: currentUser } = await supabase
      .from('users')
      .select('id, role')
      .eq('id', userId)
      .single();

    if (currentUser?.role === 'agent' && onboarding.user_id !== userId) {
      throw new Error('You can only view your own onboarding');
    }

    return onboarding;
  }

  /**
   * Start onboarding
   */
  static async startOnboarding(userId: string, userRole: string, onboardingId: string): Promise<any> {
    // Get onboarding
    const { data: onboarding, error: fetchError } = await supabase
      .from('employee_onboarding')
      .select('*, assigned_hr_id')
      .eq('id', onboardingId)
      .single();

    if (fetchError || !onboarding) {
      throw new Error('Onboarding not found');
    }

    // Check permissions
    if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
      throw new Error('You can only start onboarding assigned to you');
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
      .single();

    if (error) {
      throw new Error(`Failed to start onboarding: ${error.message}`);
    }

    // Update user onboarding status
    await supabase
      .from('users')
      .update({ onboarding_status: 'in_progress' })
      .eq('id', onboarding.user_id);

    return updated;
  }

  /**
   * Approve onboarding
   */
  static async approveOnboarding(userId: string, userRole: string, onboardingId: string): Promise<{ updated: any; tempPassword?: string | undefined }> {
    // Get onboarding
    const { data: onboarding, error: fetchError } = await supabase
      .from('employee_onboarding')
      .select('*, user_id, assigned_hr_id')
      .eq('id', onboardingId)
      .single();

    if (fetchError || !onboarding) {
      throw new Error('Onboarding not found');
    }

    // Check permissions
    if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
      throw new Error('You can only approve onboarding assigned to you');
    }

    // Update status
    const { data: updated, error } = await supabase
      .from('employee_onboarding')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString()
      })
      .eq('id', onboardingId)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to approve onboarding: ${error.message}`);
    }

    // Get user details to check if password exists
    const { data: userData } = await supabase
      .from('users')
      .select('id, email, password_hash')
      .eq('id', onboarding.user_id)
      .single();

    // Generate temporary password if user doesn't have one
    let tempPassword: string | undefined
    if (!userData?.password_hash) {
      tempPassword = generateTempPassword();
      const passwordHash = hashPassword(tempPassword);

      // Update user with password and activate
      await supabase
        .from('users')
        .update({
          password_hash: passwordHash,
          onboarding_status: 'completed',
          status: 'active'
        })
        .eq('id', onboarding.user_id);
    } else {
      // Just activate user
      await supabase
        .from('users')
        .update({
          onboarding_status: 'completed',
          status: 'active'
        })
        .eq('id', onboarding.user_id);
    }

    return { updated, tempPassword };
  }

  /**
   * Reject onboarding
   */
  static async rejectOnboarding(userId: string, userRole: string, onboardingId: string): Promise<any> {
    // Get onboarding
    const { data: onboarding, error: fetchError } = await supabase
      .from('employee_onboarding')
      .select('*, user_id, assigned_hr_id')
      .eq('id', onboardingId)
      .single();

    if (fetchError || !onboarding) {
      throw new Error('Onboarding not found');
    }

    // Check permissions
    if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
      throw new Error('You can only reject onboarding assigned to you');
    }

    // Update status
    const { data: updated, error } = await supabase
      .from('employee_onboarding')
      .update({
        status: 'rejected'
      })
      .eq('id', onboardingId)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to reject onboarding: ${error.message}`);
    }

    // Update user onboarding status (keep inactive)
    await supabase
      .from('users')
      .update({ onboarding_status: 'rejected' })
      .eq('id', onboarding.user_id);

    return updated;
  }

  /**
   * Complete checklist item
   */
  static async completeChecklistItem(userId: string, userRole: string, onboardingId: string, itemId: string, completed: boolean): Promise<any> {
    // Get onboarding
    const { data: onboarding, error: fetchError } = await supabase
      .from('employee_onboarding')
      .select('*, checklist_template:onboarding_checklists (*)')
      .eq('id', onboardingId)
      .single();

    if (fetchError || !onboarding) {
      throw new Error('Onboarding not found');
    }

    // Check permissions
    if (userRole === 'agent' && onboarding.user_id !== userId) {
      throw new Error('You can only update your own onboarding checklist');
    }

    if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
      throw new Error('You can only update onboarding assigned to you');
    }

    // Update progress
    const progress = onboarding.progress as Record<string, Record<string, unknown>>;
    if (progress[itemId]) {
      progress[itemId].completed = completed;
      if (completed) {
        progress[itemId].completed_at = new Date().toISOString();
        progress[itemId].completed_by = userId;
      } else {
        delete progress[itemId].completed_at;
        delete progress[itemId].completed_by;
      }
    }

    // Check if all items completed
    const checklistTemplate = onboarding.checklist_template as { items?: Array<{ id: string }> } | null;
    const checklistItems = checklistTemplate?.items || [];
    const allCompleted = checklistItems.every((item: { id: string }) => progress[item.id]?.completed === true);
    const status = allCompleted ? 'completed' : 'in_progress';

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
      .single();

    if (error) {
      throw new Error(`Failed to update checklist: ${error.message}`);
    }

    // If all completed, activate user
    if (allCompleted) {
      await supabase
        .from('users')
        .update({
          onboarding_status: 'completed',
          status: 'active'
        })
        .eq('id', onboarding.user_id);
    }

    return updated;
  }

  /**
   * Get onboarding dashboard stats
   */
  static async getDashboardStats(
    currentUser: OnboardingUser,
    selectedOrganizationId?: string | null
  ): Promise<{ total: number; pending: number; in_progress: number; completed: number; rejected: number }> {
    const organizationId =
      currentUser.role === 'administrator'
        ? (selectedOrganizationId || null)
        : (currentUser.organization_id || currentUser.id);

    let query = supabase
      .from('employee_onboarding')
      .select('status', { count: 'exact' });

    if (currentUser.role === 'hr') {
      query = query.eq('assigned_hr_id', currentUser.id);
    } else if (currentUser.role === 'manager') {
      const { data: teamMembers } = await supabase
        .from('users')
        .select('id')
        .eq('reporting_manager_id', currentUser.id);

      const teamMemberIds = teamMembers?.map(m => m.id) || [];
      if (teamMemberIds.length > 0) {
        query = query.in('user_id', teamMemberIds);
      } else {
        return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 };
      }
    } else {
      if (currentUser.role === 'administrator' && !organizationId) {
        return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 };
      }
      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId as string);

      const orgUserIds = orgUsers?.map(u => u.id) || [];
      if (orgUserIds.length > 0) {
        query = query.in('user_id', orgUserIds);
      } else {
        return { total: 0, pending: 0, in_progress: 0, completed: 0, rejected: 0 };
      }
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(`Failed to fetch stats: ${error.message}`);
    }

    return {
      total: data?.length || 0,
      pending: data?.filter((d: { status: string }) => d.status === 'pending').length || 0,
      in_progress: data?.filter((d: { status: string }) => d.status === 'in_progress').length || 0,
      completed: data?.filter((d: { status: string }) => d.status === 'completed').length || 0,
      rejected: data?.filter((d: { status: string }) => d.status === 'rejected').length || 0
    };
  }

  /**
   * Get employee's own onboarding status
   */
  static async getMyOnboardingStatus(userId: string, userRole: string): Promise<any> {
    if (userRole !== 'agent' && userRole !== 'manager') {
      return null;
    }

    const { data: onboarding } = await supabase
      .from('employee_onboarding')
      .select(`
        *,
        user:users!employee_onboarding_user_id_fkey (id, name, email, phone, department, designation, date_of_joining),
        assigned_hr:users!employee_onboarding_assigned_hr_id_fkey (id, name, email),
        checklist_template:onboarding_checklists (*)
      `)
      .eq('user_id', userId)
      .single();

    return onboarding;
  }

  /**
   * Reset employee password
   */
  static async resetEmployeePassword(userId: string, userRole: string, employeeUserId: string, password?: string): Promise<{ success: boolean; tempPassword?: string | undefined }> {
    // Check permissions
    if (userRole !== 'organization' && userRole !== 'hr' && userRole !== 'administrator') {
      throw new Error('Only Organization, HR, and Administrators can reset passwords');
    }

    // Get user details
    const { data: userData, error: fetchError } = await supabase
      .from('users')
      .select('id, email, name, organization_id')
      .eq('id', employeeUserId)
      .single();

    if (fetchError || !userData) {
      throw new Error('User not found');
    }

    // Hash the password
    const plainPassword = password || generateTempPassword();
    const passwordHash = hashPassword(plainPassword);

    // Update password
    const { error: updateError } = await supabase
      .from('users')
      .update({
        password_hash: passwordHash,
        updated_at: new Date().toISOString()
      })
      .eq('id', employeeUserId);

    if (updateError) {
      throw new Error(`Failed to reset password: ${updateError.message}`);
    }

    return { 
      success: true, 
      tempPassword: !password ? plainPassword : undefined 
    };
  }

  /**
   * Check if organization has a default checklist
   */
  static async hasDefaultChecklist(organizationId: string, type: 'onboarding' | 'offboarding'): Promise<boolean> {
    const table = type === 'onboarding' ? 'onboarding_checklists' : 'offboarding_checklists';

    const { count, error } = await supabase
      .from(table)
      .select('*', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('is_default', true);

    if (error) return false;
    return (count || 0) > 0;
  }
}
