import type { Request, Response } from 'express';
import type { CustomRequest } from '../middleware/auth.js';
import { isServiceError, statusOf } from '../utils/serviceHelpers.js';
import { resolveOrganizationScope, type OrganizationScope } from '../utils/requestScope.js';

type Handler = (scope: OrganizationScope, req: Request, id: string) => Promise<unknown>;

/**
 * The two wrappers every controller of a module uses, so that each endpoint
 * finds its organization, answers `{ success, data }` and reports errors the
 * same way. `label` marks the module in the server log.
 */
export function moduleAnswer(label: string) {
  /** Runs the work and sends its result, or says what went wrong. */
  async function respond(req: Request, res: Response, work: () => Promise<unknown>, status = 200): Promise<void> {
    try {
      res.status(status).json({ success: true, data: await work() });
    } catch (error) {
      if (!isServiceError(error)) console.error(`[${label}]`, req.method, req.baseUrl + req.path, error);
      res.status(statusOf(error)).json({
        success: false,
        error: isServiceError(error) ? error.message : 'Something went wrong. Please try again.',
      });
    }
  }

  /** Finds who is asking and for which organization, then answers or explains. */
  function answer(handler: Handler, status = 200) {
    return async (req: Request, res: Response): Promise<void> => {
      const { userId, userRole, organizationId } = req as CustomRequest;
      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }
      await respond(
        req,
        res,
        async () => {
          const scope = resolveOrganizationScope(userRole, userId, organizationId, req.query['organizationId']);
          return handler(scope, req, String(req.params['id'] ?? ''));
        },
        status
      );
    };
  }

  return { respond, answer };
}
