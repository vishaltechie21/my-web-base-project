import { Response } from 'express'
import { supabase } from '../config/database.js'
import { CustomRequest } from '../middleware/auth.js'
import { getLocationFromIp, getClientIp } from '../utils/sessionUtils.js'

export class ActivityLogController {
  /**
   * Log a new activity
   */
  static async logActivity(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { activity_type, activity_name, details } = req.body
      const userId = req.userId
      const sessionId = req.sessionId

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      if (!activity_type || !activity_name) {
        res.status(400).json({ success: false, error: 'Activity type and name are required' })
        return
      }

      if (req.userRole === 'administrator' || req.userRole === 'organization') {
        res.status(201).json({ success: true, message: 'Logging skipped for administrative roles' })
        return
      }

      const userAgent = req.headers['user-agent'] || ''
      const ipAddress = getClientIp(req)

      const { data, error } = await supabase
        .from('user_activity_logs')
        .insert({
          user_id: userId,
          session_id: sessionId || null,
          activity_type,
          activity_name,
          details: details || {},
          ip_address: ipAddress,
          user_agent: userAgent,
          created_at: new Date().toISOString()
        })
        .select()
        .single()

      if (error) {
        console.error('Error logging activity:', error)
        res.status(500).json({ success: false, error: 'Failed to log activity' })
        return
      }

      res.status(201).json({
        success: true,
        data
      })
    } catch (error) {
      console.error('Unexpected error in logActivity:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Log multiple activities in a batch
   */
  static async logBatch(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { activities } = req.body
      const userId = req.userId
      const sessionId = req.sessionId

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      if (!activities || !Array.isArray(activities) || activities.length === 0) {
        res.status(400).json({ success: false, error: 'Activities array is required' })
        return
      }

      if (req.userRole === 'administrator' || req.userRole === 'organization') {
        res.status(201).json({ success: true, count: 0, message: 'Logging skipped for administrative roles' })
        return
      }

      const userAgent = req.headers['user-agent'] || ''
      const ipAddress = getClientIp(req)

      const logsToInsert = activities.map(activity => ({
        user_id: userId,
        session_id: sessionId || null,
        activity_type: activity.activity_type || 'action',
        activity_name: activity.activity_name,
        details: activity.details || {},
        ip_address: ipAddress,
        user_agent: userAgent,
        created_at: activity.timestamp || new Date().toISOString()
      }))

      const { data, error } = await supabase
        .from('user_activity_logs')
        .insert(logsToInsert)
        .select()

      if (error) {
        console.error('Error logging activity batch:', error)
        res.status(500).json({ success: false, error: 'Failed to log activity batch' })
        return
      }

      res.status(201).json({
        success: true,
        count: data?.length || 0
      })
    } catch (error) {
      console.error('Unexpected error in logBatch:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Get activity logs - Admin only
   */
  static async getActivityLogs(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userRole = req.userRole

      if (userRole !== 'organization') {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
        return
      }

      const { user_id, session_id, limit = 50, offset = 0 } = req.query

      let query = supabase
        .from('user_activity_logs')
        .select(`
          *,
          profiles:user_id!inner (
            id,
            name,
            email,
            role,
            organization_id
          )
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(Number(offset), Number(offset) + Number(limit) - 1)

      if (userRole === 'organization') {
        query = query.eq('profiles.organization_id', req.userId)
      }

      if (user_id) {
        query = query.eq('user_id', user_id)
      }

      if (session_id) {
        query = query.eq('session_id', session_id)
      }

      const { data, error, count } = await query

      if (error) {
        console.error('Error fetching activity logs:', error)
        res.status(500).json({ success: false, error: 'Failed to fetch activity logs' })
        return
      }

      res.json({
        success: true,
        data: data || [],
        total: count
      })
    } catch (error) {
      console.error('Unexpected error in getActivityLogs:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Get activity logs for a specific session - Admin only
   */
  static async getSessionActivityLogs(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userRole = req.userRole
      const { sessionId } = req.params

      if (userRole !== 'organization') {
        res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' })
        return
      }

      if (!sessionId) {
        res.status(400).json({ success: false, error: 'Session ID is required' })
        return
      }

      let query = supabase
        .from('user_activity_logs')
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
        .eq('session_id', sessionId)
        .order('created_at', { ascending: true })

      if (userRole === 'organization') {
        query = query.eq('profiles.organization_id', req.userId)
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching session activity logs:', error)
        res.status(500).json({ success: false, error: 'Failed to fetch activity logs' })
        return
      }

      res.json({
        success: true,
        data: data || []
      })
    } catch (error) {
      console.error('Unexpected error in getSessionActivityLogs:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }
}
