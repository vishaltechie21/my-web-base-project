import type { Request, Response } from 'express';
import {
  OrganizationAdminError,
  OrganizationAdminService,
  cleanAccess,
} from '../services/organizationAdminService.js';

function fail(res: Response, error: unknown): void {
  if (error instanceof OrganizationAdminError) {
    res.status(error.statusCode).json({ success: false, error: error.message });
    return;
  }
  console.error('[OrganizationAdmin]', error);
  res.status(500).json({ success: false, error: 'The request could not be completed. Try again.' });
}

/** Administrator-only; the role is checked on the routes. */
export class OrganizationAdminController {
  static async list(_req: Request, res: Response): Promise<void> {
    try {
      res.json({ success: true, data: await OrganizationAdminService.list() });
    } catch (error) {
      fail(res, error);
    }
  }

  static async updateDetails(req: Request, res: Response): Promise<void> {
    try {
      await OrganizationAdminService.updateDetails(String(req.params.id), req.body ?? {});
      res.json({ success: true });
    } catch (error) {
      fail(res, error);
    }
  }

  static async updateAccess(req: Request, res: Response): Promise<void> {
    try {
      const access = await OrganizationAdminService.updateAccess(String(req.params.id), cleanAccess(req.body ?? {}));
      res.json({ success: true, data: access });
    } catch (error) {
      fail(res, error);
    }
  }

  static async createToken(req: Request, res: Response): Promise<void> {
    try {
      res.json({ success: true, data: { token: await OrganizationAdminService.createToken(String(req.params.id)) } });
    } catch (error) {
      fail(res, error);
    }
  }
}
