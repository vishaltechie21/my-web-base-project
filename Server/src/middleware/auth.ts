  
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
  
import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'your-default-secret-change-me-in-production'

export interface CustomRequest extends Request {
  userId?: string | undefined;
  userRole?: string | undefined;
  organizationId?: string | undefined;
  user?: { 
    id: string; 
    role: string; 
    organizationId?: string | undefined 
  } | undefined;
}

/**
 * Validates JWT token and extracts user info
 */
export function authenticateJWT(req: CustomRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization

  if (!authHeader) {
    // Fallback to legacy headers (x-user-id, x-user-role) ONLY in dev if token is missing
    // or if we're gradually migrating. But for security, we should ONLY trust JWT.
    const userId = req.headers['x-user-id'] as string | undefined
    const userRole = req.headers['x-user-role'] as string | undefined
    const organizationId = req.headers['x-organization-id'] as string | undefined

    if (process.env.NODE_ENV === 'production') {
      res.status(401).json({ success: false, error: 'Unauthorized: Access token is required' })
      return
    } else if (userId && userRole) {
      req.userId = userId
      req.userRole = userRole
      req.organizationId = organizationId
      req.user = { id: userId, role: userRole, organizationId }
      return next()
    } else {
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }
  }

  const token = (authHeader.split(' ')[1] || '').trim()

  if (!token) {
    res.status(401).json({ success: false, error: 'Unauthorized: missing or malformed token. Please log in again.' })
    return
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      userId: string
      userRole: string
      role: string
      organizationId: string
    }

    req.userId = decoded.userId
    req.userRole = decoded.role || decoded.userRole
    req.organizationId = decoded.organizationId
    req.user = { 
        id: decoded.userId, 
        role: decoded.role || decoded.userRole, 
        organizationId: decoded.organizationId 
    }

    next()
  } catch (err) {
    console.error('JWT verification error:', err)
    res.status(403).json({ success: false, error: 'Invalid or expired token' })
  }
}

/**
 * Checks if the user has the required roles
 */
export function authorizeRole(roles: string[]) {
  return (req: CustomRequest, res: Response, next: NextFunction) => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
      return
    }
    next()
  }
}

/** Alias used by API routes; same behavior as JWT/header auth extraction. */
export const extractUserFromHeaders = authenticateJWT
export const protect = authenticateJWT
 
