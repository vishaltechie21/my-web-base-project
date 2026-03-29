import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'maxpine_crm_secret_key_2024';


interface CustomRequest extends Request {
  userId?: string | null;
  userRole?: string | null;
  organizationId?: string | null;
}

export function extractUserFromHeaders(req: CustomRequest, res: Response, next: NextFunction): void {
  // Extract user info from headers (sent by frontend)
  const userId = req.headers['x-user-id'] as string | undefined;
  const userRole = req.headers['x-user-role'] as string | undefined;

  // Attach to request object for controllers to use
  req.userId = userId || null;
  req.userRole = userRole || null;

  next();
}

/**
 * JWT-based auth for mobile app
 */
export function verifyJWT(req: CustomRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // If no JWT, try legacy headers as fallback
    if (req.headers['x-user-id']) {
      return extractUserFromHeaders(req, res, next);
    }
    res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });
    return;
  }

  const token = authHeader.split(' ')[1];
  
  if (!token) {
    res.status(401).json({ success: false, error: 'Unauthorized: No token provided' });
    return;
  }

  try {
    const secret: string = JWT_SECRET as string;
    const decoded = jwt.verify(token, secret) as {
      userId: string;
      role: string;
      organizationId?: string | null;
    };
    
    req.userId = decoded.userId;
    req.userRole = decoded.role;
    req.organizationId = decoded.organizationId || null;
    
    next();
  } catch (error) {
    console.error('JWT verification error:', error);
    res.status(401).json({ success: false, error: 'Unauthorized: Invalid token' });
  }
}