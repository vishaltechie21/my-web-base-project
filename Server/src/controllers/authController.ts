  
import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { verifyPassword } from '../utils/passwordHash.js';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'maxpine_crm_secret_key_2024';
const JWT_EXPIRES_IN = '7d';
  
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
  
      const { email, password } = req.body;

      if (!email || !password) {
        res.status(400).json({
          success: false,
          error: 'Email and password are required'
        });
        return;
      }

      // Fetch user from database
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('id, email, name, password_hash, role, status, organization_id, permissions')
        .eq('email', email)
        .single();

      if (userError || !user) {
        res.status(401).json({
          success: false,
          error: 'Invalid email or password'
        });
        return;
      }

      // Check if user is active
      if (user.status !== 'active') {
        res.status(403).json({
          success: false,
          error: `Account is ${user.status}. Please contact administrator.`
        });
        return;
      }

      // Verify password
      const isValid = verifyPassword(password, user.password_hash);
      if (!isValid) {
        res.status(401).json({
          success: false,
          error: 'Invalid email or password'
        });
        return;
      }

      // Generate JWT
      const token = jwt.sign(
        { 
          userId: user.id, 
          email: user.email, 
          role: user.role,
          organizationId: user.organization_id 
        },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
      );

      res.status(200).json({
        success: true,
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          organizationId: user.organization_id,
          permissions: user.permissions || []
        }
      });

    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({
        success: false,
        error: 'Internal server error'
      });
  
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
  
   * Verify token and return user data
   */
  static async me(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as Request & { userId?: string }).userId;
      
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
  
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
  
        .select('id, email, name, role, status, organization_id, permissions')
        .eq('id', userId)
        .single();

      if (error || !user) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }

      res.status(200).json({
        success: true,
        user
      });
    } catch (_error) {
      res.status(500).json({ success: false, error: 'Internal server error' });
  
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
