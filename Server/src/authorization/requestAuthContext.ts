import type { CustomRequest } from '../middleware/auth.js';
import { loadAuthContext } from './authContextLoader.js';

export async function getRequestAuthContext(req: CustomRequest) {
  if (req.authContext) {
    return req.authContext;
  }

  if (!req.userId || !req.userRole) {
    return null;
  }

  const ctx = await loadAuthContext(req.userId, req.userRole, req.organizationId);
  if (ctx) {
    req.authContext = ctx;
  }
  return ctx;
}
