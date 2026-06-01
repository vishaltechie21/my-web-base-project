import { Request, Response } from 'express';
import { RecruitmentService } from '../services/recruitmentService.js';

type AuthenticatedRequest = Request & {
  userId?: string | null;
  userRole?: string | null;
};

function getRequestContext(req: Request): { userId: string | null; userRole: string | null } {
  const typed = req as AuthenticatedRequest;
  return {
    userId: typed.userId ?? null,
    userRole: typed.userRole ?? null,
  };
}

function selectedOrganizationFromRequest(req: Request): string | undefined {
  const raw = req.headers['x-organization-id'] as string | undefined;
  const t = raw?.trim();
  return t || undefined;
}

export class RecruitmentController {
  /**
   * Get recruitment applications list.
   * GET /api/recruitment/list
   */
  static async getList(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const statusFilter = (req.query.status as string) || undefined;
      const hrFilter = (req.query.assigned_hr_id as string) || undefined;

      const selectedOrgId = userRole === 'administrator'
        ? selectedOrganizationFromRequest(req)
        : undefined;

      const data = await RecruitmentService.getList(
        userId, userRole, selectedOrgId,
        { status: statusFilter, assigned_hr_id: hrFilter }
      );
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Get a single recruitment application by ID with stage progress.
   * GET /api/recruitment/:id
   */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params.id as string;
      const data = await RecruitmentService.getById(id, userId, userRole);
      res.json({ success: true, data });
    } catch (error) {
      res.status(error instanceof Error && error.message.includes('not found') ? 404 : 500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Update a recruitment stage status (complete or skip).
   * PUT /api/recruitment/:id/stage
   */
  static async updateStage(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { stage_id, status, notes, date_of_joining, feedback } = req.body;
      if (!stage_id || !status) {
        res.status(400).json({ success: false, error: 'stage_id and status are required' });
        return;
      }

      if (!['completed', 'skipped'].includes(status)) {
        res.status(400).json({ success: false, error: 'Status must be "completed" or "skipped"' });
        return;
      }

      const id = req.params.id as string;
      const data = await RecruitmentService.updateStageStatus(
        id, stage_id as string, userId, userRole, status, notes as string | undefined, date_of_joining as string | undefined, feedback as Record<string, unknown> | undefined
      );
      res.json({ success: true, data });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update stage',
      });
    }
  }

  /**
   * Reject a recruitment application.
   * POST /api/recruitment/:id/reject
   */
  static async reject(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params.id as string;
      const { reason } = req.body;
      const data = await RecruitmentService.reject(id, userId, userRole, reason as string | undefined);
      res.json({ success: true, data });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reject',
      });
    }
  }

  /**
   * Reassign a recruitment application.
   * POST /api/recruitment/:id/reassign
   */
  static async reassign(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { hr_id } = req.body;
      if (!hr_id) {
        res.status(400).json({ success: false, error: 'hr_id is required' });
        return;
      }

      const id = req.params.id as string;
      const data = await RecruitmentService.reassign(id, hr_id as string, userId, userRole);
      res.json({ success: true, data });
    } catch (error) {
      res.status(error instanceof Error && error.message.includes('Only organizations') ? 403 : 400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reassign',
      });
    }
  }

  /**
   * Get recruitment stage configs for an organization.
   * GET /api/recruitment/stages/:organizationId
   */
  static async getStageConfigs(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const orgId = req.params.organizationId as string;
      const data = await RecruitmentService.getStageConfigs(orgId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Create a custom recruitment stage config.
   * POST /api/recruitment/stages
   */
  static async createStageConfig(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'organization' && userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Only organizations can create stages' });
        return;
      }

      const { organization_id, stage_name, stage_order, is_mandatory } = req.body;
      const orgId: string = userRole === 'organization' ? userId : (organization_id as string);

      if (!orgId || !stage_name || stage_order === undefined) {
        res.status(400).json({ success: false, error: 'Missing required fields' });
        return;
      }

      const data = await RecruitmentService.createStageConfig(
        orgId, stage_name as string, stage_order as number, (is_mandatory as boolean) ?? true
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create stage',
      });
    }
  }

  /**
   * Update a recruitment stage config.
   * PUT /api/recruitment/stages/:id
   */
  static async updateStageConfig(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'organization' && userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Only organizations can update stages' });
        return;
      }

      const id = req.params.id as string;
      const data = await RecruitmentService.updateStageConfig(id, req.body);
      res.json({ success: true, data });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update stage',
      });
    }
  }

  /**
   * Get recruitment dashboard stats.
   * GET /api/recruitment/dashboard-stats
   */
  static async getDashboardStats(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const selectedOrgId = userRole === 'administrator'
        ? selectedOrganizationFromRequest(req)
        : undefined;

      const data = await RecruitmentService.getDashboardStats(userId, userRole, selectedOrgId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }
}
