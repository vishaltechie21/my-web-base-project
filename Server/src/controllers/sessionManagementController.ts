import { Response } from 'express'
import { supabase } from '../config/database.js'
import { CustomRequest } from '../middleware/auth.js'
import { NotificationSocketService } from '../services/notificationSocketService.js'
import {
  requireAuthContext,
  handleControllerAuthError,
  ControllerAuthError,
} from '../authorization/controllerAuthorization.js'
import {
  canRevokeSessions,
  canViewSessions,
  assertSessionUserInScope,
  resolveSessionAccessScope,
  type SessionAccessScope,
} from '../authorization/sessionScopeAuthorization.js'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applySessionScopeToQuery(query: any, scope: SessionAccessScope) {
  if (scope.type === 'organization') {
    return query.eq('profiles.organization_id', scope.organizationId)
  }

  if (scope.userIds.length === 0) {
    return query.eq('user_id', '00000000-0000-0000-0000-000000000000')
  }

  return query.in('user_id', scope.userIds)
}

export class SessionManagementController {
  /**
   * Get sessions visible to the caller (org-wide for organization role, self + team otherwise).
   */
  static async getAllSessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req)

      if (!(await canViewSessions(ctx))) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      const scope = await resolveSessionAccessScope(ctx)
      if (!scope) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      let query = supabase
        .from('user_sessions')
        .select(`
          *,
          profiles:user_id!inner (
            id,
            name,
            email,
            role,
            organization_id
          )
        `)
        .order('login_at', { ascending: false })

      query = applySessionScopeToQuery(query, scope)

      const { data: sessions, error } = await query

      if (error) {
        console.error('Error fetching sessions:', error)
        res.status(500).json({ success: false, error: 'Failed to fetch sessions' })
        return
      }

      res.json({
        success: true,
        data: sessions || [],
      })
    } catch (error) {
      handleControllerAuthError(res, error)
    }
  }

  /**
   * Get sessions for a specific user within the caller's visible scope.
   */
  static async getUserSessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req)
      const { userId: targetUserId } = req.params

      if (!(await canViewSessions(ctx))) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      if (!targetUserId) {
        res.status(400).json({ success: false, error: 'Target user ID is required' })
        return
      }

      await assertSessionUserInScope(ctx, targetUserId)

      let query = supabase
        .from('user_sessions')
        .select(`
          *,
          profiles:user_id!inner (
            id,
            name,
            email,
            role,
            organization_id
          )
        `)
        .eq('user_id', targetUserId)
        .order('login_at', { ascending: false })

      const scope = await resolveSessionAccessScope(ctx)
      if (scope) {
        query = applySessionScopeToQuery(query, scope)
      }

      const { data: sessions, error } = await query

      if (error) {
        console.error('Error fetching user sessions:', error)
        res.status(500).json({ success: false, error: 'Failed to fetch user sessions' })
        return
      }

      res.json({
        success: true,
        data: sessions || [],
      })
    } catch (error) {
      handleControllerAuthError(res, error)
    }
  }

  /**
   * Revoke a specific session when the session owner is in the caller's visible scope.
   */
  static async revokeSession(req: CustomRequest, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req)
      const { sessionId } = req.params

      if (!(await canRevokeSessions(ctx))) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      if (!sessionId) {
        res.status(400).json({ success: false, error: 'Session ID is required' })
        return
      }

      const { data: session, error: fetchError } = await supabase
        .from('user_sessions')
        .select(`
          id, user_id, is_active, login_at,
          profiles:user_id!inner(organization_id)
        `)
        .eq('id', sessionId)
        .single()

      if (fetchError || !session) {
        res.status(404).json({ success: false, error: 'Session not found' })
        return
      }

      await assertSessionUserInScope(ctx, session.user_id as string)

      if (!session.is_active) {
        res.status(400).json({ success: false, error: 'Session is already revoked' })
        return
      }

      const loginTime = new Date(session.login_at as string)
      const logoutTime = new Date()
      const durationHours = (logoutTime.getTime() - loginTime.getTime()) / (1000 * 60 * 60)

      const { error: updateError } = await supabase
        .from('user_sessions')
        .update({
          is_active: false,
          logout_at: logoutTime.toISOString(),
          active_duration: parseFloat(durationHours.toFixed(2)),
        })
        .eq('id', sessionId)

      if (updateError) {
        console.error('Error revoking session:', updateError)
        res.status(500).json({ success: false, error: 'Failed to revoke session' })
        return
      }

      NotificationSocketService.emitSessionRevoked(session.user_id as string, sessionId)

      res.json({
        success: true,
        message: 'Session revoked successfully',
      })
    } catch (error) {
      handleControllerAuthError(res, error)
    }
  }

  /**
   * Revoke all active sessions for a user within the caller's visible scope.
   */
  static async revokeAllUserSessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req)
      const { userId: targetUserId } = req.params

      if (!(await canRevokeSessions(ctx))) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      if (!targetUserId) {
        res.status(400).json({ success: false, error: 'Target user ID is required' })
        return
      }

      await assertSessionUserInScope(ctx, targetUserId)

      const logoutTime = new Date().toISOString()

      const { error: updateError } = await supabase
        .from('user_sessions')
        .update({
          is_active: false,
          logout_at: logoutTime,
        })
        .eq('user_id', targetUserId)
        .eq('is_active', true)

      if (updateError) {
        console.error('Error revoking all user sessions:', updateError)
        res.status(500).json({ success: false, error: 'Failed to revoke sessions' })
        return
      }

      NotificationSocketService.emitSessionRevoked(targetUserId, 'all')

      res.json({
        success: true,
        message: 'All sessions revoked successfully',
      })
    } catch (error) {
      handleControllerAuthError(res, error)
    }
  }

  /**
   * Get active sessions count within the caller's visible scope.
   */
  static async getActiveSessionCount(req: CustomRequest, res: Response): Promise<void> {
    try {
      const ctx = await requireAuthContext(req)

      if (!(await canViewSessions(ctx))) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      const scope = await resolveSessionAccessScope(ctx)
      if (!scope) {
        throw new ControllerAuthError(403, 'Forbidden: Insufficient permissions')
      }

      let query = supabase
        .from('user_sessions')
        .select('id, user_id, profiles:user_id!inner(organization_id)', { count: 'exact' })
        .eq('is_active', true)

      query = applySessionScopeToQuery(query, scope)

      if (req.query.user_id && typeof req.query.user_id === 'string') {
        await assertSessionUserInScope(ctx, req.query.user_id)
        query = query.eq('user_id', req.query.user_id)
      }

      const { data: sessions, error } = await query

      if (error) {
        console.error('Error counting active sessions:', error)
        res.status(500).json({ success: false, error: 'Failed to count sessions' })
        return
      }

      res.json({
        success: true,
        activeSessionCount: sessions?.length || 0,
      })
    } catch (error) {
      handleControllerAuthError(res, error)
    }
  }
}
