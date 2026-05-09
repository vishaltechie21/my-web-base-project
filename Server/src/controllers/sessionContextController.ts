import type { Request, Response } from 'express';
import { SessionContextService } from '../services/sessionContextService.js';

type AuthReq = Request & { userId?: string };

function getUserId(req: Request): string | null {
  const id = (req as AuthReq).userId ?? (req.headers['x-user-id'] as string | undefined);
  const trimmed = id?.trim();
  return trimmed || null;
}

export class SessionContextController {
  static async getOrganizationProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = getUserId(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = req.params.organizationId?.trim();
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      const profile = await SessionContextService.getOrganizationProfile(organizationId, userId);
      res.json({ success: true, data: profile });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load organization';
      if (message === 'Unauthorized') {
        res.status(401).json({ success: false, error: message });
        return;
      }
      if (message === 'Forbidden') {
        res.status(403).json({ success: false, error: message });
        return;
      }
      res.status(500).json({ success: false, error: message });
    }
  }

  static async getOrganizationsCount(req: Request, res: Response): Promise<void> {
    try {
      const userId = getUserId(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const count = await SessionContextService.countOrganizations(userId);
      res.json({ success: true, data: { count } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to count organizations';
      if (message === 'Forbidden') {
        res.status(403).json({ success: false, error: message });
        return;
      }
      res.status(500).json({ success: false, error: message });
    }
  }

  static async listOrganizations(req: Request, res: Response): Promise<void> {
    try {
      const userId = getUserId(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizations = await SessionContextService.listOrganizationsSummary(userId);
      res.json({ success: true, data: { organizations } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to list organizations';
      if (message === 'Forbidden') {
        res.status(403).json({ success: false, error: message });
        return;
      }
      res.status(500).json({ success: false, error: message });
    }
  }

  static async getOrganizationPermissions(req: Request, res: Response): Promise<void> {
    try {
      const userId = getUserId(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = req.params.organizationId?.trim();
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      const permissions = await SessionContextService.getOrganizationPermissionsColumn(organizationId, userId);
      res.json({ success: true, data: { permissions } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load permissions';
      if (message === 'Unauthorized') {
        res.status(401).json({ success: false, error: message });
        return;
      }
      if (message === 'Forbidden') {
        res.status(403).json({ success: false, error: message });
        return;
      }
      res.status(500).json({ success: false, error: message });
    }
  }

  static async getOrganizationFeatures(req: Request, res: Response): Promise<void> {
    try {
      const userId = getUserId(req);
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      const organizationId = req.params.organizationId?.trim();
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      const features = await SessionContextService.getOrganizationFeaturesColumn(organizationId, userId);
      res.json({ success: true, data: { features } });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to load features';
      if (message === 'Unauthorized') {
        res.status(401).json({ success: false, error: message });
        return;
      }
      if (message === 'Forbidden') {
        res.status(403).json({ success: false, error: message });
        return;
      }
      res.status(500).json({ success: false, error: message });
    }
  }
}
