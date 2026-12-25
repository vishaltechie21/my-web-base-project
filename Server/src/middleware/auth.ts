import { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { supabase } from '../config/database.js'
import type { AuthContext } from '../authorization/types.js'
import { getOrganizationAuthMode } from '../authorization/authContextLoader.js'
import { shouldEnforceNewAuthorization } from '../authorization/authMode.js'
import { subscriptionGuard } from './subscriptionGuard.js'

import { JWT_SECRET } from '../config/jwt.js'
import { TtlCache } from '../utils/ttlCache.js'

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
  id?: string | undefined;
  is_active: boolean;
}

const SESSION_CACHE_TTL_MS = 45 * 1000; // 45 seconds TTL
const sessionCache = new TtlCache<CachedSession>(SESSION_CACHE_TTL_MS);

async function loadSession(token: string, userId: string): Promise<CachedSession> {
  // limit(1) because a token stored twice must still be checked, not error.
  const { data, error } = await supabase
    .from('user_sessions')
    .select('id, is_active')
    .eq('session_token', token)
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  // No row means the session is not tracked, which is allowed.
  return data ? { id: data.id, is_active: data.is_active !== false } : { is_active: true };
}

/** Invalidate cached session (e.g. on logout or revocation) */
export function invalidateSessionCache(token?: string, userId?: string): void {
  if (token) sessionCache.deleteWhere((key) => key.startsWith(`${token}:`));
  if (userId) sessionCache.deleteWhere((key) => key.endsWith(`:${userId}`));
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
    try {
      const session = await sessionCache.get(`${token}:${decoded.userId}`, () =>
        loadSession(token, decoded.userId)
      );
      if (!session.is_active) {
        res.status(403).json({ success: false, error: 'Session has been revoked. Please log in again.' });
        return;
      }
      currentSessionId = session.id;
    } catch (dbError) {
      console.warn('Session tracking query failed, allowing request:', dbError instanceof Error ? dbError.message : dbError);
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
