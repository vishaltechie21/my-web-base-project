import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import type { CustomRequest } from '../middleware/auth.js';
import { OnboardingService, type CreateOnboardingRequest } from '../services/onboardingService.js';

type AuthenticatedRequest = Request & {
  userId?: string | null;
  userRole?: string | null;
}

function selectedOrganizationFromRequest(req: Request): string | undefined {
  const fromReq = (req as CustomRequest).organizationId;
  const raw = fromReq ?? (req.headers['x-organization-id'] as string | undefined);
  const t = raw?.trim();
  return t || undefined;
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

      const { data: currentUser } = await supabase
        .from('users')
        .select('id, name, email, role, organization_id')
        .eq('id', userId)
        .single();

      if (!currentUser || !userId) {
        res.status(401).json({ success: false, error: 'User not found' });
        return;
      }

      const onboardingData = {
        ...req.body,
        resume_file: req.file
      };

      const result = await OnboardingService.createOnboarding(currentUser as unknown as { id: string; name: string; email: string; role: string; organization_id: string | null }, onboardingData);
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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

      const filters = {
        status: req.query.status as string,
        assigned_hr_id: req.query.assigned_hr_id as string
      };

      const selectedOrgId = selectedOrganizationFromRequest(req);

      const data = await OnboardingService.getOnboardingList(currentUser as unknown as { id: string; name: string; email: string; role: string; organization_id: string | null }, filters, selectedOrgId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const data = await OnboardingService.getOnboardingById(userId, req.params.id as string);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const { onboarding_id } = req.body;
      const data = await OnboardingService.startOnboarding(userId, userRole, onboarding_id);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const { onboarding_id } = req.body;
      const result = await OnboardingService.approveOnboarding(userId, userRole, onboarding_id);
      res.json({ success: true, ...(result as any) });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const { onboarding_id } = req.body;
      const data = await OnboardingService.rejectOnboarding(userId, userRole, onboarding_id);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete onboarding
   * DELETE /api/onboarding/:id
   */
  static async deleteOnboarding(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const onboardingId = req.params.id;
      if (!onboardingId) {
        res.status(400).json({ success: false, error: 'Onboarding ID is required' });
        return;
      }
      await OnboardingService.deleteOnboarding(userId, userRole, onboardingId);
      res.json({ success: true, message: 'Onboarding deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Complete checklist item
   * POST /api/onboarding/complete-checklist-item
   */
  static async completeChecklistItem(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const { onboarding_id, item_id, completed } = req.body;
      const data = await OnboardingService.completeChecklistItem(userId, userRole, onboarding_id, item_id, completed);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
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
      const selectedOrg = currentUser.role === 'administrator' ? selectedOrganizationFromRequest(req) : undefined;
      const data = await OnboardingService.getDashboardStats(currentUser, selectedOrg ?? null);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get employee's own onboarding status
   * GET /api/onboarding/my-status
   */
  static async getMyOnboardingStatus(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const data = await OnboardingService.getMyOnboardingStatus(userId, userRole);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Reset employee password
   * POST /api/onboarding/reset-password
   */
  static async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const { user_id, password } = req.body;
      const result = await (OnboardingService as any).resetEmployeePassword(userId, userRole, user_id, password);
      res.json({ success: true, ...result });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Check if organization has a default checklist
   * GET /api/onboarding/has-default-checklist
   */
  static async hasDefaultChecklist(req: Request, res: Response): Promise<void> {
    try {
      const { userRole } = getRequestContext(req);
      if (!userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = req.query.organizationId as string;
      const type = (req.query.type as 'onboarding' | 'offboarding') || 'onboarding';

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      const hasDefault = await OnboardingService.hasDefaultChecklist(organizationId, type);
      res.json({ success: true, hasDefault });
    } catch (error) {
       res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get onboarding checklists for organization
   */
  static async getChecklists(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { data, error } = await supabase
        .from('onboarding_checklists')
        .select('*')
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create onboarding checklist
   */
  static async createChecklist(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, ...checklistData } = req.body;
      
      // If setting as default, unset other defaults
      if (checklistData.is_default) {
        await supabase
          .from('onboarding_checklists')
          .update({ is_default: false })
          .eq('organization_id', organization_id)
          .eq('is_default', true);
      }

      const { data, error } = await supabase
        .from('onboarding_checklists')
        .insert({ organization_id, ...checklistData })
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update onboarding checklist
   */
  static async updateChecklist(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { data, error } = await supabase
        .from('onboarding_checklists')
        .update(req.body)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete onboarding checklist
   */
  static async deleteChecklist(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('onboarding_checklists')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Checklist deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Set onboarding checklist as default
   */
  static async setDefaultChecklist(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { organizationId } = req.body;

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      await supabase
        .from('onboarding_checklists')
        .update({ is_default: false })
        .eq('organization_id', organizationId)
        .eq('is_default', true);

      const { error } = await supabase
        .from('onboarding_checklists')
        .update({ is_default: true })
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Default checklist updated' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}
