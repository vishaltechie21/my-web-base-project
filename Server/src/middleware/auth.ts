import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { supabase } from '../config/database.js'
import type { AuthContext } from '../authorization/types.js'
import { getOrganizationAuthMode } from '../authorization/authContextLoader.js'
import { shouldEnforceNewAuthorization } from '../authorization/authMode.js'
import { subscriptionGuard } from './subscriptionGuard.js'

import { JWT_SECRET } from '../config/jwt.js'

export interface CustomRequest extends Request {
  userId?: string | undefined;
  userRole?: string | undefined;
  organizationId?: string | undefined;
  sessionId?: string | undefined;
  authContext?: AuthContext | undefined;
  user?: {
    id: string;
    role: string;
    organizationId?: string | undefined;
    sessionId?: string | undefined;
  } | undefined;
}

interface CachedSession {
  id?: string;
  is_active: boolean;
  expiresAt: number;
}

const SESSION_CACHE_TTL_MS = 45 * 1000; // 45 seconds TTL
const sessionCache = new Map<string, CachedSession>();

/** Invalidate cached session (e.g. on logout or revocation) */
export function invalidateSessionCache(token?: string, userId?: string): void {
  if (token) {
    sessionCache.delete(token);
    const prefix = `${token}:`;
    for (const key of sessionCache.keys()) {
      if (key.startsWith(prefix)) {
        sessionCache.delete(key);
      }
    }
  }
  if (userId) {
    for (const key of sessionCache.keys()) {
      if (key.endsWith(`:${userId}`)) {
        sessionCache.delete(key);
      }
    }
  }
}

/**
 * Validates JWT token and extracts user info
 * Also checks if the session has been revoked (is_active = false in user_sessions) with 45s in-memory caching
 */
export async function authenticateJWT(req: CustomRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization
  let token = ''

  if (authHeader) {
    token = (authHeader.split(' ')[1] || '').trim()
  } else if (req.query.token) {
    token = String(req.query.token).trim()
  }

  if (!token) {
    // Fallback to legacy headers (x-user-id, x-user-role) ONLY in dev if token is missing
    const userId = req.headers['x-user-id'] as string | undefined
    const userRole = req.headers['x-user-role'] as string | undefined
    const organizationId = req.headers['x-organization-id'] as string | undefined

    if (process.env.NODE_ENV === 'production') {
      console.log('❌ Auth failed: No authorization token in production');
      res.status(401).json({ success: false, error: 'Unauthorized: Access token is required' })
      return
    } else if (userId && userRole) {
      console.log('✅ Using fallback headers (dev mode):', { userId, userRole });
      req.userId = userId
      req.userRole = userRole
      req.organizationId = organizationId
      req.user = { id: userId, role: userRole, organizationId }
      return subscriptionGuard(req, res, next)
    } else {
      console.log('❌ Auth failed: No authorization token and no fallback headers');
      res.status(401).json({ success: false, error: 'Unauthorized' })
      return
    }
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      userId: string
      userRole: string
      role: string
      organizationId: string
    }

    let currentSessionId: string | undefined;
    const cacheKey = `${token}:${decoded.userId}`;
    const cachedSession = sessionCache.get(cacheKey);

    if (cachedSession && cachedSession.expiresAt > Date.now()) {
      if (!cachedSession.is_active) {
        console.log('❌ Session has been revoked (cached):', { userId: decoded.userId });
        res.status(403).json({ success: false, error: 'Session has been revoked. Please log in again.' });
        return;
      }
      currentSessionId = cachedSession.id;
    } else {
      // Check if the session has been revoked (is_active = false in user_sessions)
      try {
        const { data: sessionData } = await supabase
          .from('user_sessions')
          .select('id, is_active')
          .eq('session_token', token)
          .eq('user_id', decoded.userId)
          .single()

        if (sessionData) {
          currentSessionId = sessionData.id;
          sessionCache.set(cacheKey, {
            id: sessionData.id,
            is_active: sessionData.is_active !== false,
            expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
          });

          if (sessionData.is_active === false) {
            console.log('❌ Session has been revoked:', { userId: decoded.userId });
            res.status(403).json({ success: false, error: 'Session has been revoked. Please log in again.' })
            return
          }
        } else {
          sessionCache.set(cacheKey, {
            is_active: true,
            expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
          });
        }
      } catch (dbError) {
        console.log('⚠️ Session tracking query failed (table may not exist), allowing request:', dbError instanceof Error ? dbError.message : 'Unknown error');
      }
    }

    req.userId = decoded.userId
    req.userRole = decoded.role || decoded.userRole
    req.organizationId = decoded.organizationId
    req.sessionId = currentSessionId
    req.user = {
      id: decoded.userId,
      role: decoded.role || decoded.userRole,
      organizationId: decoded.organizationId,
      sessionId: currentSessionId
    }

    return subscriptionGuard(req, res, next)
  } catch (err) {
    console.error('❌ JWT verification error:', {
      error: err instanceof Error ? err.message : String(err),
      tokenStart: token.substring(0, 20),
      jwtSecret: JWT_SECRET.substring(0, 10) + '***'
    });
    res.status(403).json({ success: false, error: 'Invalid or expired token' })
  }
}

export interface AuthorizeRoleOptions {
  /** When true, role check always applies (e.g. administrator-only system routes). */
  alwaysEnforce?: boolean;
}

/**
 * Legacy role gate. On dual/new_only orgs, defers to authz middleware unless alwaysEnforce is set.
 */
export function authorizeRole(roles: string[], options?: AuthorizeRoleOptions) {
  return async (req: CustomRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!options?.alwaysEnforce && req.userId && req.userRole) {
      const orgId =
        req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);
      const mode = await getOrganizationAuthMode(orgId ?? null);
      if (shouldEnforceNewAuthorization(mode)) {
        next();
        return;
      }
    }

    if (!req.userRole || !roles.includes(req.userRole)) {
      res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' });
      return;
    }
    next();
  };
}

/** Alias used by API routes; same behavior as JWT/header auth extraction. */
export const extractUserFromHeaders = authenticateJWT
export const protect = authenticateJWT
