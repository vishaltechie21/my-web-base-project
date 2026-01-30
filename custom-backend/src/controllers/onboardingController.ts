import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { OnboardingService, type CreateOnboardingRequest } from '../services/onboardingService.js';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';

type AuthenticatedRequest = Request & {
  userId?: string | null;
  userRole?: string | null;
}

function getRequestContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as AuthenticatedRequest;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null
  };
}

export class OnboardingController {
  /**
   * Create new onboarding
   * POST /api/onboarding/create
   */
  static async createOnboarding(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'organization' && userRole !== 'hr' && userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Only Organization, HR, and Administrators can create onboarding' });
        return;
      }

      // Get user details from database
      const { data: currentUser } = await supabase
        .from('users')
        .select('id, name, email, role, organization_id')
        .eq('id', userId)
        .single();

      if (!currentUser) {
        res.status(401).json({ success: false, error: 'User not found' });
        return;
      }

      const {
        name,
        email,
        phone,
        department,
        employment_type,
        salary,
        hr_manager_id,
        reporting_manager_id,
        date_of_joining,
        address,
        aadhaar,
        pan,
        bank_account,
        bank_ifsc,
        emergency_contact_name,
        emergency_contact_phone,
        emergency_contact_relation,
        source,
        role,
        profile_type
      } = req.body;

      // Validate required fields
      if (!name || !email || !department || !employment_type || !hr_manager_id || !date_of_joining) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields: name, email, department, employment_type, hr_manager_id, date_of_joining'
        });
        return;
      }

      // Validate profile_type when role is "other"
      if (role === 'other' && !profile_type?.trim()) {
        res.status(400).json({
          success: false,
          error: 'Profile Type is required when role is "Other"'
        });
        return;
      }

      const resumeFile = (req as { file?: Express.Multer.File }).file;
      const onboardingData: CreateOnboardingRequest = {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        department: department.trim(),
        employment_type,
        hr_manager_id,
        date_of_joining,
        role: role || 'agent',
        ...(phone?.trim() ? { phone: phone.trim() } : {}),
        ...(salary ? { salary: parseFloat(salary) } : {}),
        ...(reporting_manager_id ? { reporting_manager_id } : {}),
        ...(address?.trim() ? { address: address.trim() } : {}),
        ...(aadhaar?.trim() ? { aadhaar: aadhaar.trim() } : {}),
        ...(pan?.trim() ? { pan: pan.trim() } : {}),
        ...(bank_account?.trim() ? { bank_account: bank_account.trim() } : {}),
        ...(bank_ifsc?.trim() ? { bank_ifsc: bank_ifsc.trim() } : {}),
        ...(emergency_contact_name?.trim() ? { emergency_contact_name: emergency_contact_name.trim() } : {}),
        ...(emergency_contact_phone?.trim() ? { emergency_contact_phone: emergency_contact_phone.trim() } : {}),
        ...(emergency_contact_relation?.trim() ? { emergency_contact_relation: emergency_contact_relation.trim() } : {}),
        ...(source ? { source } : {}),
        ...(profile_type?.trim() ? { profile_type: profile_type.trim() } : {}),
        ...(resumeFile ? { resume_file: resumeFile } : {})
      };

      const result = await OnboardingService.createOnboarding(currentUser, onboardingData);

      res.status(201).json({
        success: true,
        user: {
          id: result.user.id,
          name: result.user.name,
          email: result.user.email,
          employee_id: result.user.employee_id
        },
        onboarding: {
          id: result.onboarding.id,
          status: result.onboarding.status
        },
        message: 'Onboarding created successfully'
      });
    } catch (error) {
      console.error('Error in createOnboarding:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Get onboarding list
   * GET /api/onboarding/list
   */
  static async getOnboardingList(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { data: currentUser } = await supabase
        .from('users')
        .select('id, name, email, role, organization_id')
        .eq('id', userId)
        .single();

      if (!currentUser) {
        res.status(401).json({ success: false, error: 'User not found' });
        return;
      }

      const { status, assigned_hr_id } = req.query;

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
          res.json({ success: true, data: [] });
          return;
        }
      } else if (currentUser.role === 'agent') {
        query = query.eq('user_id', currentUser.id);
      } else {
        const orgId = currentUser.organization_id || currentUser.id;
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', orgId);
        const orgUserIds = orgUsers?.map(u => u.id) || [];
        if (orgUserIds.length > 0) {
          query = query.in('user_id', orgUserIds);
        } else {
          res.json({ success: true, data: [] });
          return;
        }
      }

      if (status) {
        query = query.eq('status', status);
      }
      if (assigned_hr_id) {
        query = query.eq('assigned_hr_id', assigned_hr_id);
      }

      const { data: list, error } = await query.order('created_at', { ascending: false });

      if (error) {
        throw new Error(`Failed to fetch list: ${error.message}`);
      }

      res.status(200).json({
        success: true,
        data: list || []
      });
    } catch (error) {
      console.error('Error in getOnboardingList:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Get onboarding by ID
   * GET /api/onboarding/:id
   */
  static async getOnboardingById(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { id } = req.params;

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
        res.status(404).json({
          success: false,
          error: 'Onboarding not found'
        });
        return;
      }

      // Check permissions
      const { data: currentUser } = await supabase
        .from('users')
        .select('id, role')
        .eq('id', userId)
        .single();

      if (currentUser?.role === 'agent' && onboarding.user_id !== userId) {
        res.status(403).json({ success: false, error: 'You can only view your own onboarding' });
        return;
      }

      if (!onboarding) {
        res.status(404).json({
          success: false,
          error: 'Onboarding not found'
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: onboarding
      });
    } catch (error) {
      console.error('Error in getOnboardingById:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Start onboarding
   * POST /api/onboarding/start
   */
  static async startOnboarding(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole === 'agent') {
        res.status(403).json({ success: false, error: 'You do not have permission to start onboarding' });
        return;
      }

      const { onboarding_id } = req.body;

      if (!onboarding_id) {
        res.status(400).json({
          success: false,
          error: 'onboarding_id is required'
        });
        return;
      }

      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*, assigned_hr_id')
        .eq('id', onboarding_id)
        .single();

      if (fetchError || !onboarding) {
        res.status(404).json({ success: false, error: 'Onboarding not found' });
        return;
      }

      // Check permissions
      if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
        res.status(403).json({ success: false, error: 'You can only start onboarding assigned to you' });
        return;
      }

      // Update status
      const { data: updated, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'in_progress',
          started_at: new Date().toISOString()
        })
        .eq('id', onboarding_id)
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

      res.status(200).json({
        success: true,
        data: updated,
        message: 'Onboarding started successfully'
      });
    } catch (error) {
      console.error('Error in startOnboarding:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Approve onboarding
   * POST /api/onboarding/approve
   */
  static async approveOnboarding(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Only Organization and HR can approve onboarding' });
        return;
      }

      const { onboarding_id } = req.body;

      if (!onboarding_id) {
        res.status(400).json({
          success: false,
          error: 'onboarding_id is required'
        });
        return;
      }

      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*, user_id, assigned_hr_id')
        .eq('id', onboarding_id)
        .single();

      if (fetchError || !onboarding) {
        res.status(404).json({ success: false, error: 'Onboarding not found' });
        return;
      }

      // Check permissions
      if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
        res.status(403).json({ success: false, error: 'You can only approve onboarding assigned to you' });
        return;
      }

      // Update status
      const { data: updated, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'completed',
          completed_at: new Date().toISOString()
        })
        .eq('id', onboarding_id)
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

      res.status(200).json({
        success: true,
        data: updated,
        tempPassword,
        message: tempPassword 
          ? 'Onboarding approved successfully. Employee can login with the temporary password.'
          : 'Onboarding approved successfully'
      });
    } catch (error) {
      console.error('Error in approveOnboarding:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Reject onboarding
   * POST /api/onboarding/reject
   */
  static async rejectOnboarding(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Only Organization and HR can reject onboarding' });
        return;
      }

      const { onboarding_id } = req.body;

      if (!onboarding_id) {
        res.status(400).json({
          success: false,
          error: 'onboarding_id is required'
        });
        return;
      }

      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*, user_id, assigned_hr_id')
        .eq('id', onboarding_id)
        .single();

      if (fetchError || !onboarding) {
        res.status(404).json({ success: false, error: 'Onboarding not found' });
        return;
      }

      // Check permissions
      if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
        res.status(403).json({ success: false, error: 'You can only reject onboarding assigned to you' });
        return;
      }

      // Update status
      const { data: updated, error } = await supabase
        .from('employee_onboarding')
        .update({
          status: 'rejected'
        })
        .eq('id', onboarding_id)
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

      res.status(200).json({
        success: true,
        data: updated,
        message: 'Onboarding rejected'
      });
    } catch (error) {
      console.error('Error in rejectOnboarding:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Complete checklist item
   * POST /api/onboarding/complete-checklist-item
   */
  static async completeChecklistItem(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { onboarding_id, item_id, completed } = req.body;

      if (!onboarding_id || !item_id || typeof completed !== 'boolean') {
        res.status(400).json({
          success: false,
          error: 'onboarding_id, item_id, and completed (boolean) are required'
        });
        return;
      }

      // Get onboarding
      const { data: onboarding, error: fetchError } = await supabase
        .from('employee_onboarding')
        .select('*, checklist_template:onboarding_checklists (*)')
        .eq('id', onboarding_id)
        .single();

      if (fetchError || !onboarding) {
        res.status(404).json({ success: false, error: 'Onboarding not found' });
        return;
      }

      // Check permissions
      if (userRole === 'agent' && onboarding.user_id !== userId) {
        res.status(403).json({ success: false, error: 'You can only update your own onboarding checklist' });
        return;
      }

      if (userRole === 'hr' && onboarding.assigned_hr_id !== userId) {
        res.status(403).json({ success: false, error: 'You can only update onboarding assigned to you' });
        return;
      }

      // Update progress
      const progress = onboarding.progress as Record<string, Record<string, unknown>>;
      if (progress[item_id]) {
        progress[item_id].completed = completed;
        if (completed) {
          progress[item_id].completed_at = new Date().toISOString();
          progress[item_id].completed_by = userId;
        } else {
          delete progress[item_id].completed_at;
          delete progress[item_id].completed_by;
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
        .eq('id', onboarding_id)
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

      res.status(200).json({
        success: true,
        data: updated,
        message: 'Checklist item updated successfully'
      });
    } catch (error) {
      console.error('Error in completeChecklistItem:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Get dashboard statistics
   * GET /api/onboarding/dashboard-stats
   */
  static async getDashboardStats(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req);
      
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { data: currentUser } = await supabase
        .from('users')
        .select('id, name, email, role, organization_id')
        .eq('id', userId)
        .single();

      if (!currentUser) {
        res.status(401).json({ success: false, error: 'User not found' });
        return;
      }

      const stats = await OnboardingService.getDashboardStats(currentUser);

      res.status(200).json({
        success: true,
        data: stats
      });
    } catch (error) {
      console.error('Error in getDashboardStats:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Get employee's own onboarding status
   * GET /api/onboarding/my-status
   */
  static async getMyOnboardingStatus(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'agent' && userRole !== 'manager') {
        res.json({ success: true, data: null });
        return;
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

      res.status(200).json({
        success: true,
        data: onboarding
      });
    } catch (error) {
      console.error('Error in getMyOnboardingStatus:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }
}

