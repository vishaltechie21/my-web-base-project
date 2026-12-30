import type { Response, NextFunction } from 'express';
import type { CustomRequest } from '../../middleware/auth.js';
import {
  loadAuthContext,
  getOrganizationAuthMode,
  getOrganizationBlockedPermissions,
} from '../authContextLoader.js';
import { AuthorizationService } from '../AuthorizationService.js';
import { shouldEnforceNewAuthorization } from '../authMode.js';
import { getLegacyPermissionsForModuleAction, hasModuleActionMapping } from '../moduleActionMap.js';

export interface AuthorizeOptions {
  /**
   * Check permissions even for organizations still in a legacy auth mode, where
   * `authorize` otherwise lets every signed-in user through.
   */
  alwaysEnforce?: boolean;
}

const SWITCHED_OFF_MESSAGE = 'This is switched off for your organization. Ask the administrator.';

/**
 * True when an administrator switched off every way into these actions for the
 * organization. That counts in the legacy auth modes too, which check nothing else.
 */
async function isSwitchedOff(
  req: CustomRequest,
  organizationId: string | null,
  actions: Array<{ module: string; action: string }>
): Promise<boolean> {
  if (req.userRole === 'administrator') return false;
  const blocked = await getOrganizationBlockedPermissions(organizationId);
  if (blocked.length === 0) return false;
  return actions.every(({ module, action }) => {
    const permissions = getLegacyPermissionsForModuleAction(module, action);
    return permissions.length > 0 && permissions.every((permission) => blocked.includes(permission));
  });
}

export function authorize(module: string, action: string, options: AuthorizeOptions = {}) {
  return async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.userId || !req.userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (!options.alwaysEnforce) {
        const orgId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);
        const mode = await getOrganizationAuthMode(orgId ?? null);

        if (!shouldEnforceNewAuthorization(mode)) {
          if (await isSwitchedOff(req, orgId ?? null, [{ module, action }])) {
            res.status(403).json({ success: false, error: SWITCHED_OFF_MESSAGE });
            return;
          }
          next();
          return;
        }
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

/** Passes when the user can perform any of the listed module.action checks (dual-mode safe). */
export function authorizeAny(
  modules: Array<{ module: string; action: string }>,
  options: AuthorizeOptions = {}
) {
  return async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.userId || !req.userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (!options.alwaysEnforce) {
        const orgId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);
        const mode = await getOrganizationAuthMode(orgId ?? null);

        if (!shouldEnforceNewAuthorization(mode)) {
          if (await isSwitchedOff(req, orgId ?? null, modules)) {
            res.status(403).json({ success: false, error: SWITCHED_OFF_MESSAGE });
            return;
          }
          next();
          return;
        }
      }

      const mapped = modules.filter(({ module, action }) => hasModuleActionMapping(module, action));
      if (mapped.length === 0) {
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

      for (const { module, action } of mapped) {
        const allowed = await AuthorizationService.can(ctx, module, action);
        if (allowed) {
          next();
          return;
        }
      }

      res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' });
    } catch (error) {
      console.error('[authorizeAny] Error:', error);
      res.status(500).json({ success: false, error: 'Authorization check failed' });
    }
  };
}

export function authorizeProfileUpdate() {
  return async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.userId || !req.userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const orgId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);
      const mode = await getOrganizationAuthMode(orgId ?? null);

      const ctx =
        req.authContext ?? (await loadAuthContext(req.userId, req.userRole, req.organizationId));

      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      req.authContext = ctx;

      const isOwnProfile = req.params.id === req.userId;

      // 1. Check general update employees permission ('edit_employees') first
      const allowedGeneral = await AuthorizationService.can(ctx, 'users', 'update');
      if (allowedGeneral) {
        next();
        return;
      }

      // 2. Otherwise, they must be editing their own profile AND have 'edit_profile' permission
      if (!isOwnProfile) {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions to edit other profiles' });
        return;
      }

      const allowedOwn = await AuthorizationService.can(ctx, 'hrms', 'employees.edit_profile');
      if (!allowedOwn) {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' });
        return;
      }

      // Strip restricted fields for self-service edits
      const allowedKeys = [
        'name',
        'phone',
        'address',
        'city',
        'state',
        'pincode',
        'date_of_birth',
        'profile_image',
        'password',
      ];

      if (req.body && typeof req.body === 'object') {
        const bodyKeys = Object.keys(req.body);
        for (const key of bodyKeys) {
          if (!allowedKeys.includes(key)) {
            delete req.body[key];
          }
        }
      }

      next();
    } catch (error) {
      console.error('[authorizeProfileUpdate] Error:', error);
      res.status(500).json({ success: false, error: 'Authorization check failed' });
    }
  };
}

export function authorizeTimelineCreate() {
  return async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.userId || !req.userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const orgId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);
      const mode = await getOrganizationAuthMode(orgId ?? null);

      const ctx =
        req.authContext ?? (await loadAuthContext(req.userId, req.userRole, req.organizationId));

      if (!ctx) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      req.authContext = ctx;

      // 1. Check general employees edit permission ('edit_employees') first
      const allowedGeneral = await AuthorizationService.can(ctx, 'hrms', 'employees.edit');
      if (allowedGeneral) {
        next();
        return;
      }

      // 2. Otherwise, check if they are creating an event for their own timeline AND have 'edit_profile'
      const isOwnTimeline = req.body && req.body.employee_id === req.userId;
      if (isOwnTimeline) {
        const allowedOwn = await AuthorizationService.can(ctx, 'hrms', 'employees.edit_profile');
        if (allowedOwn) {
          next();
          return;
        }
      }

      res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions to create timeline event' });
    } catch (error) {
      console.error('[authorizeTimelineCreate] Error:', error);
      res.status(500).json({ success: false, error: 'Authorization check failed' });
    }
  };
}


