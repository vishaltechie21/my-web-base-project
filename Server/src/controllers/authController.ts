import { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { supabase } from '../config/database.js'
import { verifyPassword } from '../utils/passwordHash.js'
import geoip from 'geoip-lite'
import { UAParser } from 'ua-parser-js'

const JWT_SECRET = process.env.JWT_SECRET || 'your-default-secret-change-me-in-production'

function getDeviceInfo(userAgent: string): { browser: string; device: string; os: string } {
  const parser = new UAParser()
  parser.setUA(userAgent)
  const result = parser.getResult()

  const browser = result.browser.name || 'Unknown'
  const device = result.device.type === 'mobile' ? 'Mobile' : 'Desktop'
  const os = result.os.name ? `${result.os.name} ${result.os.version || ''}`.trim() : 'Unknown'

  return { browser, device, os: os || 'Unknown' }
}

function getLocationFromIp(ip: string): { city: string | null; country: string | null } {
  // Handle localhost/loopback IPs
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    return { city: 'Local', country: 'Local' }
  }

  // Handle IPv6 localhost
  if (ip.startsWith('::ffff:')) {
    ip = ip.replace('::ffff:', '')
  }

  const geo = geoip.lookup(ip)
  if (geo) {
    return {
      city: geo.city || null,
      country: geo.country || null
    }
  }
  return { city: null, country: null }
}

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
      const ipAddress = req.ip || req.socket?.remoteAddress || 'Unknown'
      const { city, country } = getLocationFromIp(ipAddress)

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
            login_at: new Date().toISOString()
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

      // 7. Return user info and token
      res.json({
        success: true,
        token,
        sessionId,
        user: {
          user_id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          status: user.status,
          permissions: user.permissions || [],
          organization_id: user.organization_id
        }
      })
    } catch (error) {
      console.error('Login error:', error)
      res.status(500).json({ success: false, error: 'Internal server error' })
    }
  }

  /**
   * Get current session info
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

      res.json({
        success: true,
        user: {
          user_id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          status: user.status,
          permissions: user.permissions || [],
          organization_id: user.organization_id
        }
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
}
