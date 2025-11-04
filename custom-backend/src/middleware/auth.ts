import { Request, Response, NextFunction } from 'express';

export function extractUserFromHeaders(req: Request, res: Response, next: NextFunction): void {
  // Extract user info from headers (sent by frontend)
  const userId = req.headers['x-user-id'] as string | undefined;
  const userRole = req.headers['x-user-role'] as string | undefined;

  // Attach to request object for controllers to use
  (req as any).userId = userId || null;
  (req as any).userRole = userRole || null;

  next();
}