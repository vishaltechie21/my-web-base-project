import { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { supabase } from '../config/database.js'
import { verifyPassword } from '../utils/passwordHash.js'
import { getDeviceInfo, getLocationFromIp, getClientIp, isPrivateIp, cleanIpPrefix, getCountryName } from '../utils/sessionUtils.js'
import { LegacyCompatLayer } from '../authorization/LegacyCompatLayer.js'

const JWT_SECRET = process.env.JWT_SECRET || 'your-default-secret-change-me-in-production'

export class AuthController {
  /**
   * Login user and return JWT
   */
  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body

      if (!email || !password) {
        res.status(400).json({ success: false, error: 'Email and password are required' })
        return
      }

      // 1. Fetch user from database
      const { data: user, error } = await supabase
        .from('users')
        .select('id, email, name, role, status, permissions, organization_id, password_hash')
        .eq('email', email)
        .single()

      if (error || !user) {
        res.status(401).json({ success: false, error: 'Invalid email or password' })
        return
      }

      // 2. Validate status
      if (user.status !== 'active') {
        res.status(403).json({ success: false, error: `Account is ${user.status}` })
        return
      }

      // 3. Verify password
      const isValid = verifyPassword(password, user.password_hash)
      if (!isValid) {
        res.status(401).json({ success: false, error: 'Invalid email or password' })
        return
      }

      // 4. Check if organization is suspended
      if ((user.role === 'manager' || user.role === 'agent') && user.organization_id) {
        const { data: orgData } = await supabase
          .from('users')
          .select('status')
          .eq('id', user.organization_id)
          .eq('role', 'organization')
          .single()

        if (orgData?.status === 'suspended') {
          res.status(403).json({ success: false, error: 'Organization is suspended' })
          return
        }
      }

      // 5. Generate JWT
      const token = jwt.sign(
        {
          userId: user.id,
          email: user.email,
          role: user.role,
          organizationId: user.organization_id
        },
        JWT_SECRET,
        { expiresIn: '24h' }
      )

      // 6. Create user session record with the JWT token (optional - only if table exists)
      const userAgent = req.headers['user-agent'] || ''
      const { browser, device, os } = getDeviceInfo(userAgent)

      // Robust IP detection using sessionUtils
      // Prioritize client-provided IP if server-detected IP is private (local testing)
      let ipAddress = getClientIp(req)
      const providedIp = req.body.clientIp ? cleanIpPrefix(req.body.clientIp) : null;

      if (providedIp && isPrivateIp(ipAddress)) {
        ipAddress = providedIp;
      }

      // Get location details, prioritizing client-provided city and country
      const geoLoc = getLocationFromIp(ipAddress)
      const city = req.body.clientCity || geoLoc.city
      const country = req.body.clientCountry
        ? (req.body.clientCountry.length === 2 ? getCountryName(req.body.clientCountry) : req.body.clientCountry)
        : geoLoc.country

      let sessionId: string | null = null;
      try {
        const { data: sessionData } = await supabase
          .from('user_sessions')
          .insert({
            user_id: user.id,
            session_token: token,
            ip_address: ipAddress,
            browser,
            device,
            os,
            location_city: city,
            location_country: country,
            user_agent: userAgent,
            is_active: true,
            login_at: new Date().toISOString(),
            last_activity_at: new Date().toISOString()
          })
          .select('id')
          .single()

        if (sessionData) {
          sessionId = sessionData.id;
        }
      } catch (sessionError) {
        // Session tracking is optional - log but don't fail login
        console.log('⚠️ Could not create session record (table may not exist):', sessionError instanceof Error ? sessionError.message : 'Unknown error');
      }

      // 7. Return user info and token (additive fields via LegacyCompatLayer; ERP-Mobile / web clients unchanged)
      const baseUser = {
        user_id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        permissions: user.permissions || [],
        organization_id: user.organization_id,
      }
      const enrichedUser = await LegacyCompatLayer.enrichUserResponse(baseUser)

      res.json({
        success: true,
        token,
        sessionId,
        user: enrichedUser,
      })
    } catch (error) {
      console.error('Login error:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Get current session info
   * NOTE: This endpoint validates the session but does NOT update last_activity_at
   * Only /api/auth/activity should update last_activity_at based on genuine user interactions
   */
  static async getSession(req: Request & { userId?: string }, res: Response): Promise<void> {
    try {
      const userId = req.userId

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      const { data: user, error } = await supabase
        .from('users')
        .select('id, email, name, role, status, permissions, organization_id')
        .eq('id', userId)
        .single()

      if (error || !user) {
        res.status(404).json({ success: false, error: 'User not found' })
        return
      }

      if (user.status !== 'active') {
        res.status(403).json({ success: false, error: `Account is ${user.status}` })
        return
      }

      const baseUser = {
        user_id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        status: user.status,
        permissions: user.permissions || [],
        organization_id: user.organization_id,
      }
      const enrichedUser = await LegacyCompatLayer.enrichUserResponse(baseUser)

      res.json({
        success: true,
        user: enrichedUser,
      })
    } catch (error) {
      console.error('Session fetch error:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Logout user session
   */
  static async logout(req: Request & { userId?: string }, res: Response): Promise<void> {
    try {
      const { sessionId } = req.body
      const userId = req.userId

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' })
        return
      }

      if (sessionId) {
        // Find session
        const { data: session } = await supabase
          .from('user_sessions')
          .select('id, login_at, is_active')
          .eq('id', sessionId)
          .eq('user_id', userId)
          .single()

        if (session && session.is_active) {
          const loginTime = new Date(session.login_at)
          const logoutTime = new Date()
          const durationHours = (logoutTime.getTime() - loginTime.getTime()) / (1000 * 60 * 60)

          await supabase
            .from('user_sessions')
            .update({
              is_active: false,
              logout_at: logoutTime.toISOString(),
              active_duration: parseFloat(durationHours.toFixed(2))
            })
            .eq('id', sessionId)
        }
      }

      res.json({ success: true, message: 'Logged out successfully' })
    } catch (error) {
      console.error('Logout error:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Update last activity timestamp for current session
   * CRITICAL: This endpoint should ONLY be called by the client when there is genuine user interaction
   * (mouse, keyboard, touch). Background requests must NOT call this endpoint.
   */
  static async updateActivity(req: Request & { userId?: string; user?: { sessionId?: string } }, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false })
        return
      }

      const authHeader = req.headers.authorization
      const token = authHeader?.replace('Bearer ', '').trim()

      if (!token) {
        res.status(401).json({ success: false })
        return
      }

      const now = new Date();
      console.log(`\n✅ [Activity Update] User activity detected at ${now.toLocaleTimeString()}`);
      console.log(`   User ID: ${userId.substring(0, 8)}...`);
      console.log(`   Token (first 20 chars): ${token.substring(0, 20)}...`);
      console.log(`   Updating last_activity_at timestamp`);

      // CRITICAL: Update ONLY the session that matches BOTH token AND user_id
      // This prevents accidental updates to other sessions
      const { data: updatedSessions, error, count } = await supabase
        .from('user_sessions')
        .update({ last_activity_at: now.toISOString() })
        .eq('session_token', token)
        .eq('user_id', userId)  // ADDED: Extra safety check
        .eq('is_active', true)
        .select('id, user_id');

      if (error) {
        console.error(`❌ [Activity Update] Database error:`, error);
        res.status(500).json({ success: false });
        return;
      }

      if (!updatedSessions || updatedSessions.length === 0) {
        console.warn(`⚠️  [Activity Update] No sessions updated - token might not match any active session`);
        console.warn(`   This could mean the session was already revoked or doesn't exist`);
        res.status(404).json({ success: false, error: 'Session not found' });
        return;
      }

      if (updatedSessions.length > 1) {
        console.error(`🚨🚨🚨 [Activity Update] CRITICAL BUG: ${updatedSessions.length} sessions updated!`);
        console.error(`   This should NEVER happen - each token should be unique!`);
        console.error(`   Updated session IDs:`, updatedSessions.map(s => s.id.substring(0, 8)).join(', '));
        console.error(`   All updated for user:`, updatedSessions[0]?.user_id?.substring(0, 8) || 'unknown');
        console.error(`   ACTION REQUIRED: Check database for duplicate tokens!`);
        // Still return success but log the error
      } else {
        console.log(`✅ [Activity Update] Session ${updatedSessions[0]?.id?.substring(0, 8) || 'unknown'}... updated successfully`);
      }

      console.log(`✅ [Activity Update] Timestamp updated successfully - Session kept alive`);

      res.json({ success: true })
    } catch (error) {
      console.error('❌ [Activity Update] Error updating activity:', error)
      res.status(500).json({ success: false })
    }
  }
}
