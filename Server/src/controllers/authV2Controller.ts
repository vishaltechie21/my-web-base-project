import type { Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { loadAuthContext } from '../authorization/authContextLoader.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { getOrganizationAuthMode } from '../authorization/authContextLoader.js';

export class AuthV2Controller {
  static async getPermissions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      if (!userId || !req.userRole) {
        res.status(401).json({ success: false, error: 'Not authenticated' });
        return;
      }

      const ctx = await loadAuthContext(userId, req.userRole, req.organizationId);
      if (!ctx) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }

      const orgId = ctx.legacyRole === 'organization' ? ctx.userId : ctx.organizationId;
      const authMode = await getOrganizationAuthMode(orgId ?? null);
      const permissions = await AuthorizationService.getEffectivePermissions(ctx);

      res.json({
        success: true,
        data: {
          auth_mode: authMode,
          system_role: ctx.systemRole,
          account_class: ctx.accountClass,
          designation_id: ctx.designationId,
          permissions,
          legacy_permissions: ctx.permissions,
        },
      });
    } catch (error) {
      console.error('[AuthV2] getPermissions error:', error);
      res.status(500).json({ success: false, error: 'Failed to load permissions' });
    }
  }
}
