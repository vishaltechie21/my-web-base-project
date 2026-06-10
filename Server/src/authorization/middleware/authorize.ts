import type { Response, NextFunction } from 'express';
import type { CustomRequest } from '../../middleware/auth.js';
import { loadAuthContext, getOrganizationAuthMode } from '../authContextLoader.js';
import { AuthorizationService } from '../AuthorizationService.js';
import { shouldEnforceNewAuthorization } from '../authMode.js';
import { hasModuleActionMapping } from '../moduleActionMap.js';

export function authorize(module: string, action: string) {
  return async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.userId || !req.userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const orgId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);
      const mode = await getOrganizationAuthMode(orgId ?? null);

      if (!shouldEnforceNewAuthorization(mode)) {
        next();
        return;
      }

      if (!hasModuleActionMapping(module, action)) {
        next();
        return;
      }

      const ctx =
        req.authContext ?? (await loadAuthContext(req.userId, req.userRole, req.organizationId));

      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      req.authContext = ctx;

      const allowed = await AuthorizationService.can(ctx, module, action);
      if (!allowed) {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' });
        return;
      }

      next();
    } catch (error) {
      console.error('[authorize] Error:', error);
      res.status(500).json({ success: false, error: 'Authorization check failed' });
    }
  };
}
