import type { Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { DealStageService } from '../services/dealStageService.js';
import { resolveOrganizationScope } from '../utils/requestScope.js';
import { sendError } from '../utils/sendError.js';
import { ServiceError } from '../utils/serviceHelpers.js';

/** The company in the address, when it is the caller's own. An administrator may open every one. */
function companyOf(req: CustomRequest): string {
  const asked = req.params['organizationId'];
  const { organizationId } = resolveOrganizationScope(req.userRole, req.userId ?? '', req.organizationId, asked);
  if (!organizationId || organizationId !== asked) throw new ServiceError('You can only open the stages of your own company', 403);
  return organizationId;
}

export class DealStageController {
  static async get(req: CustomRequest, res: Response): Promise<void> {
    try {
      res.json({ success: true, data: await DealStageService.getSettings(companyOf(req)) });
    } catch (error) {
      sendError(res, error);
    }
  }

  static async put(req: CustomRequest, res: Response): Promise<void> {
    try {
      const company = companyOf(req);
      if (req.userRole !== 'administrator' && req.userRole !== 'organization') {
        throw new ServiceError('Only the login of the company can change the stages', 403);
      }
      res.json({ success: true, data: await DealStageService.save(company, String(req.userId), req.body ?? {}) });
    } catch (error) {
      sendError(res, error);
    }
  }
}
