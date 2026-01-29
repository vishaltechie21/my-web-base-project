import { Request, Response, NextFunction } from 'express';

declare global {
  namespace Express {
    interface Request {
      userId?: string | null;
      userRole?: string | null;
    }
  }
}

export function extractUserFromHeaders(req: Request, res: Response, next: NextFunction): void {
  // Extract user info from headers (sent by frontend)
  const userId = req.headers['x-user-id'] as string | undefined;
  const userRole = req.headers['x-user-role'] as string | undefined;

  // Attach to request object for controllers to use
  req.userId = userId || null;
  req.userRole = userRole || null;

  next();
}