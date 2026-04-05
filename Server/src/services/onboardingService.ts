import { supabase } from '../config/database.js';
  

import crypto from 'crypto';
  
import crypto from 'crypto';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';
import { v4 as uuidv4 } from 'uuid';
 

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
  
  
    const tempPassword = generateTempPassword();
    const hashedPassword = await hashPassword(tempPassword);

 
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
  
        employee_id: employeeId,
        department: data.department,
        designation: data.profile_type || data.role || 'Employee',
        date_of_joining: data.date_of_joining,
        password: hashedPassword,
        reporting_manager_id: data.reporting_manager_id || null,
        features: defaultFeatures,
        resume_path: resumePath
 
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
  
    const { data: defaultChecklist, error: checklistError } = await supabase
      .from('onboarding_checklists')
      .select('id, items')
 
      .eq('organization_id', organizationId)
      .eq('is_default', true)
      .single();

  
    if (!defaultChecklist) {
  
    if (checklistError || !defaultChecklist) {
 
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
  
   * Get onboarding list
   */
  static async getOnboardingList(
    currentUser: OnboardingUser,
    filters: { status?: string; assigned_hr_id?: string },
    selectedOrganizationId?: string | null
  ): Promise<unknown[]> {
    // Determine the relevant organization ID
    let organizationId: string | null = null;
    
    if (currentUser.role === 'administrator') {
      organizationId = selectedOrganizationId || null;
    } else if (currentUser.role === 'organization') {
      organizationId = currentUser.id;
    } else {
      organizationId = currentUser.organization_id;
    }

    // Build query based on role
    // Using simple join syntax to avoid ambiguous relationship errors
    let query = supabase
      .from('employee_onboarding')
      .select(`
        *,
        user:users!user_id (id, name, email, phone, department, designation, date_of_joining),
        assigned_hr:users!assigned_hr_id (id, name, email),
        checklist_template:onboarding_checklists!checklist_template_id (*)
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
  
        return [];
      }
    } else if (currentUser.role === 'agent') {
      query = query.eq('user_id', currentUser.id);
    } else {
      if ((currentUser.role === 'administrator' || currentUser.role === 'organization') && !organizationId) {
        if (currentUser.role === 'administrator' && !selectedOrganizationId) {
           // Admin sees everything if no specific org selected
        } else {
           return [];
        }
      }

      if (organizationId) {
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', organizationId);
        
        const orgUserIds = orgUsers?.map(u => u.id) || [];
        if (currentUser.role === 'organization') orgUserIds.push(currentUser.id);
        
        if (orgUserIds.length > 0) {
          query = query.in('user_id', orgUserIds);
        } else {
          return [];
        }
      }
    }

    if (filters.status) query = query.eq('status', filters.status);
    if (filters.assigned_hr_id) query = query.eq('assigned_hr_id', filters.assigned_hr_id);

    const { data: list, error } = await query.order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch list: ${error.message}`);
    }

    // Map data to include employee fields expected by frontend
    const mappedList = (list || []).map((item: any) => {
      // Ensure we extract from the user object correctly
      const userData = Array.isArray(item.user) ? item.user[0] : item.user;
      
      return {
        ...item,
        employee_name: userData?.name || "Unknown",
        employee_email: userData?.email || "N/A",
        employee_phone: userData?.phone || "N/A",
        department: userData?.department || "N/A",
        designation: userData?.designation || "N/A",
        date_of_joining: userData?.date_of_joining || "N/A"
      };
    });

    return mappedList;
  }

  /**
   * Get onboarding by ID
   */
  static async getOnboardingById(userId: string, id: string): Promise<unknown> {
    const { data: onboarding, error } = await supabase
      .from('employee_onboarding')
      .select(`
        *,
        user:users!user_id (id, name, email, phone, department, designation, date_of_joining, resume_path, source),
        assigned_hr:users!assigned_hr_id (id, name, email),
        checklist_template:onboarding_checklists!checklist_template_id (*)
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
  static async startOnboarding(userId: string, userRole: string, onboardingId: string): Promise<unknown> {
    const { data: onboarding, error: fetchError } = await supabase
      .from('employee_onboarding')
      .select('*, assigned_hr_id')
      .eq('id', onboardingId)
      .single();

    if (fetchError || !onboarding) throw new Error('Onboarding not found');

    if (userRole === 'agent' && onboarding.user_id !== userId) throw new Error('Not authorized');

    const { data, error } = await supabase
      .from('employee_onboarding')
      .update({
        status: 'in_progress',
        started_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', onboardingId)
      .select()
      .single();

    if (error) throw new Error(`Failed to start onboarding: ${error.message}`);
    return data;
  }

  /**
   * Complete onboarding
   */
  static async completeOnboarding(onboardingId: string): Promise<unknown> {
    const { data, error } = await supabase
      .from('employee_onboarding')
      .update({
        status: 'completed',
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', onboardingId)
      .select()
      .single();

    if (error) throw new Error(`Failed to complete onboarding: ${error.message}`);
    await supabase.from('users').update({ status: 'active', onboarding_status: 'completed' }).eq('id', data.user_id);
    return data;
  }

  /**
   * Approve onboarding
   */
  static async approveOnboarding(userId: string, userRole: string, onboardingId: string): Promise<unknown> {
    return this.completeOnboarding(onboardingId);
  }

  /**
   * Reject onboarding
   */
  static async rejectOnboarding(userId: string, userRole: string, onboardingId: string): Promise<unknown> {
    const { data, error } = await supabase
      .from('employee_onboarding')
      .update({
        status: 'rejected',
        updated_at: new Date().toISOString()
      })
      .eq('id', onboardingId)
      .select()
      .single();

    if (error) throw new Error(`Failed to reject onboarding: ${error.message}`);
    await supabase.from('users').update({ status: 'rejected' }).eq('id', data.user_id);
    return data;
  }

  /**
   * Complete a single checklist item
   */
  static async completeChecklistItem(
    userId: string, 
    userRole: string, 
    onboardingId: string, 
    itemId: string, 
    completed: boolean
  ): Promise<unknown> {
    const { data: onboarding, error: fetchErr } = await supabase
      .from('employee_onboarding')
      .select('progress, user_id, assigned_hr_id')
      .eq('id', onboardingId)
      .single();
      
    if (fetchErr || !onboarding) throw new Error('Onboarding not found');
    
    // Auth check
    if (userRole === 'agent' && onboarding.user_id !== userId) {
      throw new Error('Not authorized');
    }
    
    const progress = onboarding.progress || {};
    if (progress[itemId]) {
      progress[itemId].completed = completed;
    } else {
      progress[itemId] = { completed };
    }
    
    const { data, error } = await supabase
      .from('employee_onboarding')
      .update({ progress, updated_at: new Date().toISOString() })
      .eq('id', onboardingId)
      .select('*, checklist_template:onboarding_checklists!checklist_template_id (*)')
      .single();
      
    if (error) throw new Error(`Failed to update checklist item: ${error.message}`);
    return data;
  }

  /**
   * Check if default checklist exists
   */
  static async hasDefaultChecklist(organizationId: string, type: 'onboarding' | 'offboarding'): Promise<boolean> {
    const table = type === 'offboarding' ? 'offboarding_checklists' : 'onboarding_checklists';
    const { data, error } = await supabase
      .from(table)
      .select('id')
      .eq('organization_id', organizationId)
      .eq('is_default', true)
      .limit(1);
    
    if (error) {
      console.error(`Error checking for default ${type} checklist:`, error);
      return false;
    }
    return (data && data.length > 0);
  }

  /**
   * Get dashboard stats
   */
  static async getDashboardStats(currentUser: OnboardingUser, selectedOrganizationId: string | null): Promise<unknown> {
    try {
      const list = await this.getOnboardingList(currentUser, {}, selectedOrganizationId) as Array<{ status: string }>;
      const total = list.length;
      const pending = list.filter(l => l.status === 'pending').length;
      const inProgress = list.filter(l => l.status === 'in_progress').length;
      const completed = list.filter(l => l.status === 'completed').length;
      return { total, pending, in_progress: inProgress, completed };
    } catch(err) {
      console.error('Error fetching dashboard stats:', err);
      return { total: 0, pending: 0, in_progress: 0, completed: 0 };
    }
  }

  /**
   * Get current user's onboarding status
   */
  static async getMyOnboardingStatus(userId: string, userRole: string): Promise<unknown> {
    const { data: onboarding, error } = await supabase
      .from('employee_onboarding')
      .select('*, checklist_template:onboarding_checklists!checklist_template_id (*)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();
      
    if (error && error.code !== 'PGRST116') throw error;
    return onboarding || null;
  }

  /**
   * Reset employee password manually
   */
  static async resetEmployeePassword(
    userId: string, 
    userRole: string, 
    targetUserId: string, 
    password?: string
  ): Promise<{ success: boolean; message: string }> {
    if (userRole === 'agent') throw new Error('Not authorized');
    
    const newPass = password || generateTempPassword();
    const hashed = await hashPassword(newPass);
    
    const { error } = await supabase
      .from('users')
      .update({ password: hashed })
      .eq('id', targetUserId);
      
    if (error) throw new Error(`Failed to reset password: ${error.message}`);
    return { success: true, message: 'Password reset successfully' };
 
  }
}

