import { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { supabase } from '../config/database.js'
import { verifyPassword } from '../utils/passwordHash.js'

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

      // 6. Return user info and token
      res.json({
        success: true,
        token,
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
}
