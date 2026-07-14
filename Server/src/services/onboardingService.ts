import { supabase } from '../config/database.js';
import * as crypto from 'crypto';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';
import { v4 as uuidv4 } from 'uuid';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';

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
      // Use the Cloudinary URL from the file object
      resumePath = (data.resume_file as any).path || (data.resume_file as any).secure_url || null;
    }

    // Create user
    const tempPassword = generateTempPassword();
    const hashedPassword = await hashPassword(tempPassword);

    // Determine parent_id based on role to satisfy database constraints
    const userRole = data.role || 'agent';
    let parentId: string | null = null;
    
    if (userRole === 'agent') {
      parentId = data.reporting_manager_id || organizationId; // Fallback to org if reporting manager not specified, though constraint might fail if org is not manager/channel_partner
    } else if (userRole === 'manager') {
      parentId = organizationId;
    } else {
      parentId = organizationId;
    }

    const { data: newUser, error: userError } = await supabase
      .from('users')
      .insert({
        name: data.name.trim(),
        email: data.email.toLowerCase().trim(),
        phone: data.phone?.trim() || null,
        role: userRole,
        parent_id: parentId,
        status: 'active',
        onboarding_status: 'pending',
        source: data.source || null,
        organization_id: organizationId,
        employee_id: employeeId,
        department: data.department,
        designation: data.profile_type || userRole || 'Employee',
        date_of_joining: data.date_of_joining,
        password_hash: hashedPassword,
        reporting_manager_id: data.reporting_manager_id || null,
        features: defaultFeatures,
        resume_path: resumePath
      })
      .select()
      .single();

    if (userError || !newUser) {
      throw new Error(`Failed to create user: ${userError?.message || 'Unknown error'}`);
    }

    // Provision default features, permissions, and designations immediately
    try {
      await UserProvisioningService.afterUserCreated({
        userId: newUser.id,
        legacyRole: userRole,
        organizationId: organizationId,
        managerId: parentId,
        designationName: data.profile_type || userRole || 'Employee',
        permissions: null,
        features: null,
      });
    } catch (provisionError) {
      console.error('Error provisioning user after creation via onboarding:', provisionError);
    }

    // If there was a resume, also create a record in hrms_documents so it shows up in Manage Documents
    if (resumePath && data.resume_file) {
      try {
        await supabase.from('hrms_documents').insert({
          user_id: newUser.id,
          document_type: 'other', // Or 'resume' if you add it to the enum
          title: `Resume - ${data.name}`,
          file_path: resumePath,
          file_name: data.resume_file.originalname,
          file_size: data.resume_file.size,
          mime_type: data.resume_file.mimetype,
          uploaded_by: currentUser.id,
          is_confidential: false,
          metadata: { onboarding_resume: true }
        });
      } catch (docError) {
        console.error('Error creating hrms_document record for resume:', docError);
        // We don't throw here as the user was created successfully
      }
    }

    // Get default checklist
    const { data: defaultChecklist, error: checklistError } = await supabase
      .from('onboarding_checklists')
      .select('id, items')
      .eq('organization_id', organizationId)
      .eq('is_default', true)
      .single();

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
        user:users!user_id (id, name, email, phone, role, profile_type, department, designation, date_of_joining, resume_path, source),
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

    // Map data to include employee fields expected by frontend
    const rawUser = (onboarding as any).user;
    const userData = Array.isArray(rawUser) ? rawUser[0] : rawUser;
    
    return {
      ...onboarding,
      employee_name: userData?.name || "Unknown Agent",
      employee_email: userData?.email || "N/A",
      employee_phone: userData?.phone || "N/A",
      department: userData?.department || "N/A",
      designation: userData?.designation || userData?.profile_type || userData?.role || "N/A",
      date_of_joining: userData?.date_of_joining || "N/A"
    };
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
   * Delete an onboarding record and the associated user
   */
  static async deleteOnboarding(userId: string, userRole: string, onboardingId: string): Promise<void> {
    // Check permissions - only hr, manager, admin, org can delete
    if (userRole === 'agent') {
      throw new Error('Not authorized to delete onboardings');
    }

    const { data: onboarding, error: fetchErr } = await supabase
      .from('employee_onboarding')
      .select('user_id, status')
      .eq('id', onboardingId)
      .single();
      
    if (fetchErr || !onboarding) {
      throw new Error('Onboarding not found');
    }

    // Usually, we only want to delete rejected onboardings from the UI, but we'll leave that logic to the frontend
    // The cascade on employee_onboarding.user_id will automatically delete the onboarding record when the user is deleted
    const { error: deleteError } = await supabase
      .from('users')
      .delete()
      .eq('id', onboarding.user_id);

    if (deleteError) {
      throw new Error(`Failed to delete user: ${deleteError.message}`);
    }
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
      .update({ password_hash: hashed })
      .eq('id', targetUserId);
      
    if (error) throw new Error(`Failed to reset password: ${error.message}`);
    return { success: true, message: 'Password reset successfully' };
  }
}

