import { Request, Response, NextFunction } from 'express';

export interface CustomRequest extends Request {
  userId?: string | undefined;
  userRole?: string | undefined;
  organizationId?: string | undefined;
}

export function extractUserFromHeaders(req: CustomRequest, res: Response, next: NextFunction): void {
  // Extract user info from headers (sent by frontend)
  const userId = req.headers['x-user-id'] as string | undefined;
  const userRole = req.headers['x-user-role'] as string | undefined;

  const organizationId = req.headers['x-organization-id'] as string | undefined;

  // Attach to request object for controllers to use
  req.userId = userId;
  req.userRole = userRole;
  req.organizationId = organizationId;

  next();
}