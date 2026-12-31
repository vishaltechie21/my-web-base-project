import type { NextFunction, Response } from 'express';
import type { CustomRequest } from './auth.js';
import { OrgSubscriptionService } from '../services/orgSubscriptionService.js';
import { getOrganizationFeatures } from '../authorization/authContextLoader.js';
import {
  isOpenToEveryModule,
  isOpenToSingleModule,
  singleModuleLabel,
  singleModuleOf,
} from '../authorization/singleModuleAccess.js';

const SELF_SERVICE_SUBSCRIPTION_PATHS = [
  '/api/subscriptions/my-subscription',
  '/api/subscriptions/my-requests',
];

const AUTH_PATHS_ALLOWED_WHEN_FROZEN = [
  '/api/auth/logout',
  '/api/auth/session',
  '/api/v2/auth/logout',
  '/api/v2/auth/session',
];

function shouldSkipFrozenBlock(path: string): boolean {
  return SELF_SERVICE_SUBSCRIPTION_PATHS.some((prefix) => path.startsWith(prefix)) ||
    AUTH_PATHS_ALLOWED_WHEN_FROZEN.some((prefix) => path.startsWith(prefix));
}

export async function subscriptionGuard(
  req: CustomRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (req.userRole === 'administrator') {
      next();
      return;
    }

    const organizationId =
      req.userRole === 'organization'
        ? req.userId
        : req.organizationId;

    if (!organizationId) {
      next();
      return;
    }

    if (!isOpenToEveryModule(req.originalUrl)) {
      const module = singleModuleOf(await getOrganizationFeatures(organizationId));
      if (module && !isOpenToSingleModule(module, req.originalUrl)) {
        res.status(403).json({
          success: false,
          error: `Your organization has access to the ${singleModuleLabel(module)} module only.`,
        });
        return;
      }
    }

    const subscription = await OrgSubscriptionService.getOrgSubscriptionCached(organizationId);
    if (!subscription) {
      next();
      return;
    }

    if (subscription.status === 'grace') {
      res.setHeader('X-Subscription-Grace', 'true');
      if (subscription.grace_end_date) {
        res.setHeader('X-Subscription-Grace-End', subscription.grace_end_date);
      }
    }

    if (subscription.status === 'frozen' && !shouldSkipFrozenBlock(req.path)) {
      res.status(403).json({
        success: false,
        error: 'ACCOUNT_FROZEN',
        message: 'Your organization account has been frozen. Contact administrator.',
      });
      return;
    }

    next();
  } catch (error) {
    console.error('[subscriptionGuard] Error:', error);
    res.status(500).json({ success: false, error: 'Subscription access check failed' });
  }
}
