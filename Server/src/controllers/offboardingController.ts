import { Request, Response } from 'express'
import { supabase } from '../config/database.js'
import { OffboardingService } from '../services/offboardingService.js'

type RequestWithUser = Request & {
  userId?: string | null
  userRole?: string | null
}

type OffboardingStatus = 'pending' | 'in_progress' | 'completed' | 'rejected'
type UserRole = 'administrator' | 'organization' | 'hr' | 'manager' | 'agent'

function getRequestContext(req: RequestWithUser): { userId: string | null; userRole: string | null } {
  return {
    userId: req.userId ?? null,
    userRole: req.userRole ?? null
  }
}

function handleError(res: Response, error: unknown) {
  const message = error instanceof Error ? error.message : 'Internal server error'

  if (message === 'Unauthorized') {
    res.status(401).json({ success: false, error: message })
    return
  }

  res.status(error instanceof Error ? 400 : 500).json({
    success: false,
    error: message
  })
}

export class OffboardingController {
  static async create(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const {
        user_id: userIdToOffboard,
        checklist_template_id: checklistTemplateId,
        exit_date: exitDate,
        exit_reason: exitReason,
        assigned_hr_id: assignedHrId
      } = req.body

      if (!userIdToOffboard || !checklistTemplateId || !exitDate || !exitReason) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields'
        })
        return
      }

      const record = await OffboardingService.createOffboarding(userId!, (userRole as UserRole), {
        userId: userIdToOffboard,
        checklistTemplateId,
        exitDate,
        exitReason,
        assignedHrId
      })

      res.status(201).json({ success: true, data: record })
    } catch (error) {
      console.error('Error creating offboarding:', error)
      handleError(res, error)
    }
  }

  static async start(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const { offboarding_id: offboardingId } = req.body

      if (!offboardingId) {
        res.status(400).json({ success: false, error: 'offboarding_id is required' })
        return
      }

      const result = await OffboardingService.startOffboarding(userId!, (userRole as UserRole), offboardingId)
      res.json({ success: true, data: result })
    } catch (error) {
      console.error('Error starting offboarding:', error)
      handleError(res, error)
    }
  }

  static async completeChecklistItem(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const { offboarding_id: offboardingId, item_id: itemId, completed } = req.body

      if (!offboardingId || !itemId) {
        res.status(400).json({ success: false, error: 'offboarding_id and item_id are required' })
        return
      }

      const result = await OffboardingService.completeChecklistItem(userId!, (userRole as UserRole), {
        offboardingId,
        itemId,
        completed
      })

      res.json({ success: true, data: result })
    } catch (error) {
      console.error('Error updating offboarding checklist:', error)
      handleError(res, error)
    }
  }

  static async finalize(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const { offboarding_id: offboardingId } = req.body

      if (!offboardingId) {
        res.status(400).json({ success: false, error: 'offboarding_id is required' })
        return
      }

      const result = await OffboardingService.finalizeOffboarding(userId!, (userRole as UserRole), offboardingId)
      res.json({ success: true, data: result })
    } catch (error) {
      console.error('Error finalizing offboarding:', error)
      handleError(res, error)
    }
  }

  static async reject(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const { offboarding_id: offboardingId, reason } = req.body

      if (!offboardingId) {
        res.status(400).json({ success: false, error: 'offboarding_id is required' })
        return
      }

      const result = await OffboardingService.rejectOffboarding(userId!, (userRole as UserRole), offboardingId, reason)
      res.json({ success: true, data: result })
    } catch (error) {
      console.error('Error rejecting offboarding:', error)
      handleError(res, error)
    }
  }

  static async list(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const { status } = req.query
      let statusFilter: OffboardingStatus | undefined

      if (status && typeof status === 'string') {
        const normalized = status.toLowerCase() as OffboardingStatus
        if (!['pending', 'in_progress', 'completed', 'rejected'].includes(normalized)) {
          res.status(400).json({ success: false, error: 'Invalid status filter' })
          return
        }
        statusFilter = normalized
      }

      const records = await OffboardingService.getOffboardingList(userId!, (userRole as UserRole), statusFilter)
      res.json({ success: true, data: records })
    } catch (error) {
      console.error('Error loading offboarding list:', error)
      handleError(res, error)
    }
  }

  static async getById(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req)
      const { id } = req.params

      if (!id) {
        res.status(400).json({ success: false, error: 'Offboarding ID is required' })
        return
      }

      const record = await OffboardingService.getOffboardingById(userId!, (userRole as UserRole), id)
      res.json({ success: true, data: record })
    } catch (error) {
      console.error('Error loading offboarding:', error)
      handleError(res, error)
    }
  }

  static async getMyOffboarding(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { userId } = getRequestContext(req)
      const record = await OffboardingService.getMyOffboarding(userId!)
      res.json({ success: true, data: record })
    } catch (error) {
      console.error('Error loading my offboarding:', error)
      handleError(res, error)
    }
  }

  /**
   * Get offboarding checklists for organization
   */
  static async getChecklists(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;
      const { data, error } = await supabase
        .from('offboarding_checklists')
        .select('*')
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false })
        .order('name', { ascending: true });

      if (error) throw error;
      res.json({ success: true, data: data || [] });
    } catch (error) {
      handleError(res, error);
    }
  }

  /**
   * Create offboarding checklist
   */
  static async createChecklist(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { organization_id, ...checklistData } = req.body;
      
      // If setting as default, unset other defaults
      if (checklistData.is_default) {
        await supabase
          .from('offboarding_checklists')
          .update({ is_default: false })
          .eq('organization_id', organization_id)
          .eq('is_default', true);
      }

      const { data, error } = await supabase
        .from('offboarding_checklists')
        .insert({ organization_id, ...checklistData })
        .select()
        .single();

      if (error) throw error;
      res.status(201).json({ success: true, data });
    } catch (error) {
      handleError(res, error);
    }
  }

  /**
   * Update offboarding checklist
   */
  static async updateChecklist(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { data, error } = await supabase
        .from('offboarding_checklists')
        .update(req.body)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      handleError(res, error);
    }
  }

  /**
   * Delete offboarding checklist
   */
  static async deleteChecklist(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { error } = await supabase
        .from('offboarding_checklists')
        .delete()
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Checklist deleted successfully' });
    } catch (error) {
      handleError(res, error);
    }
  }

  /**
   * Set offboarding checklist as default
   */
  static async setDefaultChecklist(req: RequestWithUser, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { organizationId } = req.body;

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      await supabase
        .from('offboarding_checklists')
        .update({ is_default: false })
        .eq('organization_id', organizationId)
        .eq('is_default', true);

      const { error } = await supabase
        .from('offboarding_checklists')
        .update({ is_default: true })
        .eq('id', id);

      if (error) throw error;
      res.json({ success: true, message: 'Default checklist updated' });
    } catch (error) {
      handleError(res, error);
    }
  }
}

