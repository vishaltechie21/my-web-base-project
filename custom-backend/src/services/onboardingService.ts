import { supabase } from '../config/database.js';

import crypto from 'crypto';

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
   * Get onboarding dashboard stats
   */
  static async getDashboardStats(
    currentUser: OnboardingUser
  ): Promise<{ total: number; pending: number; in_progress: number; completed: number; rejected: number }> {
    const organizationId = currentUser.organization_id || currentUser.id;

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
      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId);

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
}

