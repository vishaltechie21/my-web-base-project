import { Request, Response } from 'express'
import { supabase } from '../config/database.js'
import { CustomRequest } from '../middleware/auth.js'

export class SessionManagementController {
  /**
   * Get all user sessions - Admin only
   * Returns all active and inactive sessions with user info
   */
  static async getAllSessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id
      const userRole = req.user?.role

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      // Only administrator role can access all sessions
      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
        return
      }

      // Fetch all sessions with user profile info
      const { data: sessions, error } = await supabase
        .from('user_sessions')
        .select(`
          *,
          profiles:user_id (
            id,
            name,
            email,
            role
          )
        `)
        .order('login_at', { ascending: false })

      if (error) {
        console.error('Error fetching sessions:', error)
        res.status(500).json({ success: false, error: 'Failed to fetch sessions' })
        return
      }

      res.json({
        success: true,
        data: sessions || []
      })
    } catch (error) {
      console.error('Unexpected error in getAllSessions:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Get sessions for a specific user - Administrator only
   */
  static async getUserSessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id
      const userRole = req.user?.role
      const { userId: targetUserId } = req.params

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
        return
      }

      if (!targetUserId) {
        res.status(400).json({ success: false, error: 'Target user ID is required' })
        return
      }

      const { data: sessions, error } = await supabase
        .from('user_sessions')
        .select(`
          *,
          profiles:user_id (
            id,
            name,
            email,
            role
          )
        `)
        .eq('user_id', targetUserId)
        .order('login_at', { ascending: false })

      if (error) {
        console.error('Error fetching user sessions:', error)
        res.status(500).json({ success: false, error: 'Failed to fetch user sessions' })
        return
      }

      res.json({
        success: true,
        data: sessions || []
      })
    } catch (error) {
      console.error('Unexpected error in getUserSessions:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Revoke a specific session - Administrator only
   * Sets is_active to false and sets logout_at timestamp
   */
  static async revokeSession(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id
      const userRole = req.user?.role
      const { sessionId } = req.params

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
        return
      }

      if (!sessionId) {
        res.status(400).json({ success: false, error: 'Session ID is required' })
        return
      }

      // Check if session exists
      const { data: session, error: fetchError } = await supabase
        .from('user_sessions')
        .select('id, user_id, is_active, login_at')
        .eq('id', sessionId)
        .single()

      if (fetchError || !session) {
        res.status(404).json({ success: false, error: 'Session not found' })
        return
      }

      if (!session.is_active) {
        res.status(400).json({ success: false, error: 'Session is already revoked' })
        return
      }

      // Calculate active duration before updating
      const loginTime = new Date(session.login_at)
      const logoutTime = new Date()
      const durationHours = (logoutTime.getTime() - loginTime.getTime()) / (1000 * 60 * 60)

      // Update session to revoked state
      const { error: updateError } = await supabase
        .from('user_sessions')
        .update({
          is_active: false,
          logout_at: logoutTime.toISOString(),
          active_duration: parseFloat(durationHours.toFixed(2))
        })
        .eq('id', sessionId)

      if (updateError) {
        console.error('Error revoking session:', updateError)
        res.status(500).json({ success: false, error: 'Failed to revoke session' })
        return
      }

      res.json({
        success: true,
        message: 'Session revoked successfully'
      })
    } catch (error) {
      console.error('Unexpected error in revokeSession:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Revoke all sessions for a specific user - Administrator only
   */
  static async revokeAllUserSessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id
      const userRole = req.user?.role
      const { userId: targetUserId } = req.params

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      if (userRole !== 'administrator') {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
        return
      }

      if (!targetUserId) {
        res.status(400).json({ success: false, error: 'Target user ID is required' })
        return
      }

      const logoutTime = new Date().toISOString()

      // Update all active sessions for the user
      const { error: updateError } = await supabase
        .from('user_sessions')
        .update({
          is_active: false,
          logout_at: logoutTime
        })
        .eq('user_id', targetUserId)
        .eq('is_active', true)

      if (updateError) {
        console.error('Error revoking all user sessions:', updateError)
        res.status(500).json({ success: false, error: 'Failed to revoke sessions' })
        return
      }

      res.json({
        success: true,
        message: 'All sessions revoked successfully'
      })
    } catch (error) {
      console.error('Unexpected error in revokeAllUserSessions:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Get active sessions count for a user
   */
  static async getActiveSessionCount(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id
      const userRole = req.user?.role

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      let targetUserId = userId

      // Only administrator can check any user's active sessions
      if (userRole === 'administrator') {
        targetUserId = (req.query.user_id as string) || userId
      }

      const { data: sessions, error } = await supabase
        .from('user_sessions')
        .select('id', { count: 'exact' })
        .eq('user_id', targetUserId)
        .eq('is_active', true)

      if (error) {
        console.error('Error counting active sessions:', error)
        res.status(500).json({ success: false, error: 'Failed to count sessions' })
        return
      }

      res.json({
        success: true,
        activeSessionCount: sessions?.length || 0
      })
    } catch (error) {
      console.error('Unexpected error in getActiveSessionCount:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }
}