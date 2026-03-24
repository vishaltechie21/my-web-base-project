import { Request, Response, NextFunction } from 'express';

interface CustomRequest extends Request {
  userId?: string | null;
  userRole?: string | null;
}

export function extractUserFromHeaders(req: CustomRequest, res: Response, next: NextFunction): void {
  const userId = req.headers['x-user-id'] as string | undefined;
  const userRole = req.headers['x-user-role'] as string | undefined;

  // Clean headers - sometimes they might come with literal "null" or "undefined" as strings
  const cleanHeader = (val: string | undefined): string | null => {
    if (!val) return null;
    const trimmed = val.trim();
    if (trimmed === 'null' || trimmed === 'undefined' || trimmed === '') return null;
    return trimmed;
  };

  // Attach to request object for controllers to use
  req.userId = cleanHeader(userId);
  req.userRole = cleanHeader(userRole);

  next();
}