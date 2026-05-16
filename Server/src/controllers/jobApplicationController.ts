import { Request, Response } from 'express';
import { JobApplicationService } from '../services/jobApplicationService.js';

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

export class JobApplicationController {
  /**
   * Get job applications list.
   * GET /api/job-applications/list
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

      const data = await JobApplicationService.getList(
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
   * Get a single job application by ID.
   * GET /api/job-applications/:id
   */
  static async getById(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params.id as string;
      const data = await JobApplicationService.getById(id, userId, userRole);
      res.json({ success: true, data });
    } catch (error) {
      res.status(error instanceof Error && error.message.includes('not found') ? 404 : 500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Update job application status.
   * PUT /api/job-applications/:id/status
   */
  static async updateStatus(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { status, reason } = req.body;
      if (!status) {
        res.status(400).json({ success: false, error: 'Status is required' });
        return;
      }

      const id = req.params.id as string;
      const data = await JobApplicationService.updateStatus(id, userId, userRole, status, reason);
      res.json({ success: true, data });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update status',
      });
    }
  }

  /**
   * Update job application details (editable fields).
   * PUT /api/job-applications/:id
   */
  static async updateDetails(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const id = req.params.id as string;
      const { candidate_name, candidate_email, candidate_phone, position_applied, source, notes } = req.body;

      const data = await JobApplicationService.updateDetails(id, userId, userRole, {
        candidate_name,
        candidate_email,
        candidate_phone,
        position_applied,
        source,
        notes,
      });

      res.json({ success: true, data });
    } catch (error) {
      res.status(error instanceof Error && error.message.includes('not found') ? 404 : 400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update application',
      });
    }
  }

  /**
   * Reassign job application to a different HR.
   * POST /api/job-applications/:id/reassign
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
      const data = await JobApplicationService.reassign(id, hr_id, userId, userRole);
      res.json({ success: true, data });
    } catch (error) {
      res.status(error instanceof Error && error.message.includes('Only organizations') ? 403 : 400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to reassign',
      });
    }
  }

  /**
   * Get job application dashboard stats.
   * GET /api/job-applications/dashboard-stats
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

      const data = await JobApplicationService.getDashboardStats(userId, userRole, selectedOrgId);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Seed default recruitment stages for an organization.
   * POST /api/job-applications/seed-stages
   */
  static async seedStages(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'organization' && userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Only organizations can seed stages' });
        return;
      }

      const organizationId: string = userRole === 'organization' ? userId : (req.body.organization_id as string);
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

      await JobApplicationService.seedDefaultStages(organizationId);
      res.json({ success: true, message: 'Default recruitment stages seeded' });
    } catch (error) {
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  /**
   * Create a single job application manually.
   * POST /api/job-applications/create
   */
  static async create(req: Request, res: Response): Promise<void> {
    try {
      const { userId, userRole } = getRequestContext(req);
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const organizationId = (req as any).organizationId as string;
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization context missing' });
        return;
      }

      const {
        candidate_name,
        candidate_email,
        candidate_phone,
        candidate_resume_url,
        position_applied,
        source,
        notes,
        assigned_hr_id,
      } = req.body;

      if (!candidate_name || !candidate_email) {
        res.status(400).json({ success: false, error: 'Name and email are required' });
        return;
      }

      const data = await JobApplicationService.createManual(userId, userRole, organizationId, {
        candidate_name,
        candidate_email,
        candidate_phone,
        candidate_resume_url,
        position_applied,
        source,
        notes,
        assigned_hr_id,
      });

      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create application',
      });
    }
  }
}
