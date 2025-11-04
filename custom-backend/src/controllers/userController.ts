import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';
import crypto from 'crypto';

interface CreateOrganizationRequest {
  name: string;
  email: string;
  password?: string;
  permissions?: string[];
  features?: string[];
}

interface CreateManagerRequest {
  name: string;
  email: string;
  password?: string;
  organizationId: string;
}

interface CreateAgentRequest {
  name: string;
  email: string;
  password?: string;
  managerId: string;
  organizationId: string;
}

export class UserController {
  /**
   * Create a new organization
   * Requires: Authenticated Administrator
   */
  static async createOrganization(req: Request, res: Response): Promise<void> {
    try {
      const {
        name,
        email,
        password,
        permissions,
        features
      }: CreateOrganizationRequest = req.body;

      // Validate required fields
      if (!name || !email) {
        res.status(400).json({
          success: false,
          error: 'Name and email are required'
        });
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        res.status(400).json({
          success: false,
          error: 'Invalid email format'
        });
        return;
      }

      // Get creator info from request (should be set by auth middleware)
      const creatorId = (req as any).userId || null;
      const creatorRole = (req as any).userRole || null;

      // Verify creator is administrator
      if (creatorRole !== 'administrator') {
        res.status(403).json({
          success: false,
          error: 'Only administrators can create organizations'
        });
        return;
      }

      // Check if email already exists
      const { data: existingUser } = await supabase
        .from('users')
        .select('id, email')
        .eq('email', email)
        .single();

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Email already exists'
        });
        return;
      }

      // Generate organization ID
      const organizationId = crypto.randomUUID();
      
      // Generate password if not provided
      const plainPassword = password || generateTempPassword();
      
      // Hash password on backend
      const passwordHash = hashPassword(plainPassword);

      // Create organization
      const { data: insertedOrg, error: insertError } = await supabase
        .from('users')
        .insert({
          id: organizationId,
          name,
          email,
          password_hash: passwordHash,
          role: 'organization',
          parent_id: creatorId,
          organization_id: organizationId,
          status: 'active',
          permissions: permissions || [],
          features: features || [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (insertError) {
        console.error('Error creating organization:', insertError);
        res.status(500).json({
          success: false,
          error: insertError.message || 'Failed to create organization'
        });
        return;
      }

      res.status(201).json({
        success: true,
        organization: {
          id: insertedOrg.id,
          name: insertedOrg.name,
          email: insertedOrg.email,
          role: insertedOrg.role,
          status: insertedOrg.status,
          // Don't send password hash back
        },
        // Include temp password if generated
        tempPassword: !password ? plainPassword : undefined,
        message: 'Organization created successfully'
      });

    } catch (error) {
      console.error('Error in createOrganization:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Create a new manager
   * Requires: Authenticated Organization or Administrator
   */
  static async createManager(req: Request, res: Response): Promise<void> {
    try {
      const {
        name,
        email,
        password,
        organizationId
      }: CreateManagerRequest = req.body;

      // Validate required fields
      if (!name || !email || !organizationId) {
        res.status(400).json({
          success: false,
          error: 'Name, email, and organizationId are required'
        });
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        res.status(400).json({
          success: false,
          error: 'Invalid email format'
        });
        return;
      }

      // Get creator info
      const creatorId = (req as any).userId || null;
      const creatorRole = (req as any).userRole || null;

      // Verify organization exists and creator has permission
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('id', organizationId)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        res.status(404).json({
          success: false,
          error: 'Organization not found'
        });
        return;
      }

      // Verify creator is administrator or the organization itself
      if (creatorRole !== 'administrator' && creatorId !== organizationId) {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to create managers for this organization'
        });
        return;
      }

      // Check if email already exists
      const { data: existingUser } = await supabase
        .from('users')
        .select('id, email')
        .eq('email', email)
        .single();

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Email already exists'
        });
        return;
      }

      // Generate password if not provided
      const plainPassword = password || generateTempPassword();
      
      // Hash password on backend
      const passwordHash = hashPassword(plainPassword);

      // Create manager
      const { data: insertedManager, error: insertError } = await supabase
        .from('users')
        .insert({
          name,
          email,
          password_hash: passwordHash,
          role: 'manager',
          parent_id: organizationId,
          organization_id: organizationId,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (insertError) {
        console.error('Error creating manager:', insertError);
        res.status(500).json({
          success: false,
          error: insertError.message || 'Failed to create manager'
        });
        return;
      }

      res.status(201).json({
        success: true,
        manager: {
          id: insertedManager.id,
          name: insertedManager.name,
          email: insertedManager.email,
          role: insertedManager.role,
          status: insertedManager.status,
        },
        tempPassword: !password ? plainPassword : undefined,
        message: 'Manager created successfully'
      });

    } catch (error) {
      console.error('Error in createManager:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * Create a new agent
   * Requires: Authenticated Manager or Organization
   */
  static async createAgent(req: Request, res: Response): Promise<void> {
    try {
      const {
        name,
        email,
        password,
        managerId,
        organizationId
      }: CreateAgentRequest = req.body;

      // Validate required fields
      if (!name || !email || !managerId || !organizationId) {
        res.status(400).json({
          success: false,
          error: 'Name, email, managerId, and organizationId are required'
        });
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        res.status(400).json({
          success: false,
          error: 'Invalid email format'
        });
        return;
      }

      // Get creator info
      const creatorId = (req as any).userId || null;
      const creatorRole = (req as any).userRole || null;

      // Verify manager exists
      const { data: manager, error: managerError } = await supabase
        .from('users')
        .select('id, name, role, organization_id')
        .eq('id', managerId)
        .eq('role', 'manager')
        .single();

      if (managerError || !manager) {
        res.status(404).json({
          success: false,
          error: 'Manager not found'
        });
        return;
      }

      // Verify organization matches
      if (manager.organization_id !== organizationId) {
        res.status(400).json({
          success: false,
          error: 'Manager does not belong to the specified organization'
        });
        return;
      }

      // Verify creator has permission (manager, organization, or administrator)
      if (creatorRole !== 'administrator' && 
          creatorRole !== 'organization' && 
          creatorRole !== 'manager') {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to create agents'
        });
        return;
      }

      if (creatorRole === 'manager' && creatorId !== managerId) {
        res.status(403).json({
          success: false,
          error: 'Managers can only create agents under themselves'
        });
        return;
      }

      if (creatorRole === 'organization' && creatorId !== organizationId) {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to create agents for this organization'
        });
        return;
      }

      // Check if email already exists
      const { data: existingUser } = await supabase
        .from('users')
        .select('id, email')
        .eq('email', email)
        .single();

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Email already exists'
        });
        return;
      }

      // Generate password if not provided
      const plainPassword = password || generateTempPassword();
      
      // Hash password on backend
      const passwordHash = hashPassword(plainPassword);

      // Create agent
      const { data: insertedAgent, error: insertError } = await supabase
        .from('users')
        .insert({
          name,
          email,
          password_hash: passwordHash,
          role: 'agent',
          parent_id: managerId,
          organization_id: organizationId,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (insertError) {
        console.error('Error creating agent:', insertError);
        res.status(500).json({
          success: false,
          error: insertError.message || 'Failed to create agent'
        });
        return;
      }

      res.status(201).json({
        success: true,
        agent: {
          id: insertedAgent.id,
          name: insertedAgent.name,
          email: insertedAgent.email,
          role: insertedAgent.role,
          status: insertedAgent.status,
        },
        tempPassword: !password ? plainPassword : undefined,
        message: 'Agent created successfully'
      });

    } catch (error) {
      console.error('Error in createAgent:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }
}
