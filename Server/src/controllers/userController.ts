import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import type { CustomRequest } from '../middleware/auth.js';
import { isEmail } from '../utils/inputChecks.js';
import { hashPassword, generateTempPassword } from '../utils/passwordHash.js';
import crypto from 'crypto';
import { UserProvisioningService } from '../authorization/UserProvisioningService.js';
import { ReportingClosureService } from '../authorization/ReportingClosureService.js';
import { HierarchyService } from '../authorization/HierarchyService.js';
import { HierarchyVisibilityService } from '../authorization/HierarchyVisibilityService.js';
import { loadAuthContext, getOrganizationAuthMode } from '../authorization/authContextLoader.js';
import { AuthorizationService } from '../authorization/AuthorizationService.js';
import { LegacyPermissionEvaluator } from '../authorization/LegacyPermissionEvaluator.js';
import { shouldEnforceNewAuthorization } from '../authorization/authMode.js';
import { ProjectAgentController } from './projectAgentController.js';
import { userCanReceiveLeadTransfers } from '../authorization/leadAuthorization.js';
import { canAssignHrmsTeamOnly } from '../authorization/hrmsTeamOnly.js';
import { stripPermissionsForFeatures } from '../authorization/roleEntitlementDefaults.js';
import {
  callerOrganization,
  canEditAccount,
  isKnownRole,
  normalizeRole,
  refuseAssignment,
} from '../authorization/userAssignment.js';

interface CreateOrganizationRequest {
  name: string;
  email: string;
  password?: string;
  permissions?: string[];
  features?: string[];
  profileImage?: string;
  designation?: string;
}

interface CreateManagerRequest {
  name: string;
  email: string;
  password?: string;
  phone: string;
  organizationId: string;
  initialAgents?: InitialAgentRequest[];
  profileImage?: string;
  designation?: string;
}

interface InitialAgentRequest {
  name: string;
  email: string;
  password: string;
  phone: string;
  profileImage?: string | null;
}

interface CreateAgentRequest {
  name: string;
  email: string;
  password?: string;
  phone?: string;
  managerId: string;
  organizationId: string;
  profileImage?: string;
  callerdesk_member_id?: string;
  callerdesk_extension?: string;
  can_call?: boolean;
  agent_type?: 'human' | 'ai';
  designation?: string;
}

const MAX_PROFILE_IMAGE_BYTES = 250 * 1024;

async function resolveManagerCreationAccess(
  req: CustomRequest,
  organizationId: string
): Promise<{ allowed: boolean; parentManagerId: string }> {
  const creatorId = req.userId;
  const creatorRole = req.userRole;

  if (!creatorId || !creatorRole) {
    return { allowed: false, parentManagerId: organizationId };
  }

  if (creatorRole === 'administrator') {
    return { allowed: true, parentManagerId: organizationId };
  }

  if (creatorRole === 'organization' && creatorId === organizationId) {
    return { allowed: true, parentManagerId: organizationId };
  }

  const ctx = await loadAuthContext(creatorId, creatorRole, req.organizationId ?? undefined);
  if (!ctx || ctx.organizationId !== organizationId) {
    return { allowed: false, parentManagerId: organizationId };
  }

  const mode = await getOrganizationAuthMode(organizationId);
  const hasAddManagersPermission = shouldEnforceNewAuthorization(mode)
    ? await AuthorizationService.can(ctx, 'users', 'add_managers')
    : LegacyPermissionEvaluator.hasLegacyPermission(ctx, 'add_managers');

  if (!hasAddManagersPermission) {
    return { allowed: false, parentManagerId: organizationId };
  }

  return { allowed: true, parentManagerId: creatorId };
}

const getApproxImageSizeFromDataUrl = (dataUrl: string | null | undefined): number | null => {
  if (!dataUrl) {
    return null;
  }

  // If it's a URL (starts with http), it's already uploaded, so size is negligible for DB
  if (dataUrl.startsWith('http')) {
    return 0;
  }

  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) {
    // If no comma and not a URL, it might be a raw base64 string or something else
    // But usually base64 for images has a prefix.
    // We'll return the length for safety or 0 if we assume it's a URL.
    return dataUrl.length > 500 ? dataUrl.length : 0;
  }

  const base64Part = dataUrl.slice(commaIndex + 1);
  const normalized = base64Part.replace(/[\r\n]/g, '').replace(/=+$/, '');

  if (!normalized) {
    return 0;
  }

  const length = normalized.length;
  return Math.floor((length * 3) / 4);
};

/** For single-user reads, where the HR screens show the temporary password. */
function withoutPasswordHash<T extends Record<string, any>>(user: T): Omit<T, 'password_hash'> {
  const { password_hash, ...safe } = user;
  return safe;
}

/** For lists and related users, which never need either credential. */
function withoutCredentials<T extends Record<string, any>>(user: T) {
  const { password_hash, temp_password, ...safe } = user;
  return safe;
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
        features,
        profileImage,
        designation,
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

      if (profileImage) {
        const approxBytes = getApproxImageSizeFromDataUrl(profileImage);
        if (approxBytes !== null && approxBytes > MAX_PROFILE_IMAGE_BYTES) {
          res.status(400).json({
            success: false,
            error: 'Profile image must be 250KB or smaller.'
          });
          return;
        }
      }

      // Get creator info from request (should be set by auth middleware)
      const creatorId = (req as { userId?: string }).userId || null;
      const creatorRole = (req as { userRole?: string }).userRole || null;

      // Verify creator is administrator
      if (creatorRole !== 'administrator') {
        res.status(403).json({
          success: false,
          error: 'Only administrators can create organizations'
        });
        return;
      }

      // Check if email already exists in users or clients
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Email already exists in users'
        });
        return;
      }

      const { data: existingClient } = await supabase
        .from('clients')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existingClient) {
        res.status(409).json({
          success: false,
          error: 'Email already exists in clients'
        });
        return;
      }

      // Generate organization ID
      const organizationId = crypto.randomUUID();

      // Generate password if not provided
      const plainPassword = password || generateTempPassword();

      // Hash password on backend
      const passwordHash = hashPassword(plainPassword);

      const sanitizedPermissions = stripPermissionsForFeatures(permissions || [], features || []);

      const organizationAuthFields = await UserProvisioningService.buildUserInsertFields(
        {
          userId: organizationId,
          legacyRole: 'organization',
          organizationId,
          permissions: sanitizedPermissions,
          features: features || [],
          designationName: designation ?? null,
        },
        { linkDesignation: false }
      );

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
          profile_image: profileImage || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...organizationAuthFields,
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

      await UserProvisioningService.afterUserCreated(
        {
          userId: organizationId,
          legacyRole: 'organization',
          organizationId,
          permissions: permissions || [],
          features: features || [],
          designationName: designation ?? null,
        },
        {
          organizationName: name,
          organizationToken: insertedOrg.organization_token,
          organizationStatus: insertedOrg.status,
        }
      );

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
        phone,
        organizationId,
        initialAgents,
        profileImage,
        designation,
      }: CreateManagerRequest = req.body;

      // Validate required fields
      if (!name || !email || !phone || !organizationId) {
        res.status(400).json({
          success: false,
          error: 'Name, email, phone, and organizationId are required'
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

      if (profileImage) {
        const approxBytes = getApproxImageSizeFromDataUrl(profileImage);
        if (approxBytes !== null && approxBytes > MAX_PROFILE_IMAGE_BYTES) {
          res.status(400).json({
            success: false,
            error: 'Profile image must be 250KB or smaller.'
          });
          return;
        }
      }

      const agentsPayload = Array.isArray(initialAgents) ? initialAgents : [];

      if (agentsPayload.length === 0) {
        res.status(400).json({
          success: false,
          error: 'At least one agent is required when creating a manager'
        });
        return;
      }

      const trimmedAgents = agentsPayload.map(agent => ({
        name: agent?.name?.trim() ?? '',
        email: agent?.email?.trim() ?? '',
        password: agent?.password?.trim() ?? '',
        phone: agent?.phone?.trim() ?? '',
        profileImage: agent?.profileImage ?? null
      }));

      for (const agentCandidate of agentsPayload) {
        if (agentCandidate?.profileImage) {
          const approxBytes = getApproxImageSizeFromDataUrl(agentCandidate.profileImage);
          if (approxBytes !== null && approxBytes > MAX_PROFILE_IMAGE_BYTES) {
            res.status(400).json({
              success: false,
              error: 'Agent profile images must be 250KB or smaller.'
            });
            return;
          }
        }
      }

      const invalidAgent = trimmedAgents.find(agentCandidate => {
        return !agentCandidate.name || !agentCandidate.email || !agentCandidate.phone;
      });

      if (invalidAgent) {
        res.status(400).json({
          success: false,
          error: 'Each agent must include a name, email address, and phone number'
        });
        return;
      }

      const weakPasswordAgent = trimmedAgents.find(agentCandidate => agentCandidate.password.length < 8);
      if (weakPasswordAgent) {
        res.status(400).json({
          success: false,
          error: 'Agent passwords must be at least 8 characters long'
        });
        return;
      }

      const duplicateAgentEmail = (() => {
        const seen = new Set<string>();
        for (const agentCandidate of trimmedAgents) {
          const lowerEmail = agentCandidate.email.toLowerCase();
          if (seen.has(lowerEmail)) {
            return true;
          }
          seen.add(lowerEmail);
        }
        return false;
      })();

      if (duplicateAgentEmail) {
        res.status(400).json({
          success: false,
          error: 'Duplicate agent email addresses are not allowed'
        });
        return;
      }

      if (trimmedAgents.some(agentCandidate => !emailRegex.test(agentCandidate.email))) {
        res.status(400).json({
          success: false,
          error: 'One or more agent email addresses are invalid'
        });
        return;
      }

      if (trimmedAgents.some(agentCandidate => agentCandidate.email.toLowerCase() === email.toLowerCase())) {
        res.status(400).json({
          success: false,
          error: 'Manager and agent email addresses must be unique'
        });
        return;
      }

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

      const creationAccess = await resolveManagerCreationAccess(req as CustomRequest, organizationId);
      if (!creationAccess.allowed) {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to create managers for this organization'
        });
        return;
      }

      const parentManagerId = creationAccess.parentManagerId;

      // Check if email already exists in users or clients
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Email already exists in users'
        });
        return;
      }

      const { data: existingClient } = await supabase
        .from('clients')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existingClient) {
        res.status(409).json({
          success: false,
          error: 'Email already exists in clients'
        });
        return;
      }

      // Check if manager phone number already exists
      if (phone) {
        const { data: existingPhoneUser } = await supabase
          .from('users')
          .select('id, phone, name')
          .eq('phone', phone)
          .single();

        if (existingPhoneUser) {
          res.status(409).json({
            success: false,
            error: `Phone number already exists (used by ${existingPhoneUser.name || 'another user'})`
          });
          return;
        }
      }

      const agentEmails = trimmedAgents.map(agentCandidate => agentCandidate.email.toLowerCase());

      const { data: existingAgents } = await supabase
        .from('users')
        .select('email')
        .in('email', agentEmails);

      if (existingAgents && existingAgents.length > 0) {
        res.status(409).json({
          success: false,
          error: 'One or more agent email addresses already exist in users'
        });
        return;
      }

      const { data: existingClientAgents } = await supabase
        .from('clients')
        .select('email')
        .in('email', agentEmails);

      if (existingClientAgents && existingClientAgents.length > 0) {
        res.status(409).json({
          success: false,
          error: 'One or more agent email addresses already exist in clients'
        });
        return;
      }

      // Check for duplicate agent phone numbers
      const agentPhones = trimmedAgents
        .map(agentCandidate => agentCandidate.phone?.trim())
        .filter((phone): phone is string => Boolean(phone));

      if (agentPhones.length > 0) {
        const { data: existingAgentPhones } = await supabase
          .from('users')
          .select('phone, name')
          .in('phone', agentPhones);

        if (existingAgentPhones && existingAgentPhones.length > 0) {
          const duplicatePhone = existingAgentPhones[0];
          if (duplicatePhone) {
            res.status(409).json({
              success: false,
              error: `Agent phone number ${duplicatePhone.phone} already exists (used by ${duplicatePhone.name || 'another user'})`
            });
            return;
          }
        }

        // Check for duplicate phone numbers within the agents being created
        const phoneSet = new Set<string>();
        for (const agentPhone of agentPhones) {
          if (phoneSet.has(agentPhone)) {
            res.status(409).json({
              success: false,
              error: 'Duplicate phone numbers found in the agents list. Each agent must have a unique phone number.'
            });
            return;
          }
          phoneSet.add(agentPhone);
        }

        // Check if any agent phone matches the manager phone
        if (phone && agentPhones.includes(phone)) {
          res.status(409).json({
            success: false,
            error: 'Manager phone number cannot be the same as an agent phone number'
          });
          return;
        }
      }

      // Generate password if not provided
      const plainPassword = password || generateTempPassword();

      // Hash password on backend
      const passwordHash = hashPassword(plainPassword);

      const managerAuthFields = await UserProvisioningService.buildUserInsertFields({
        userId: '',
        legacyRole: 'manager',
        organizationId,
        managerId: parentManagerId,
        designationName: designation ?? null,
      });

      // Create manager
      const { data: insertedManager, error: insertError } = await supabase
        .from('users')
        .insert({
          name,
          email,
          phone,
          password_hash: passwordHash,
          role: 'manager',
          parent_id: parentManagerId,
          reporting_manager_id: parentManagerId,
          organization_id: organizationId,
          status: 'active',
          profile_image: profileImage || null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...managerAuthFields,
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

      const createdAgents: Array<{
        id: string;
        name: string;
        email: string;
        role: string;
        status: string;
        tempPassword?: string;
      }> = [];
      const createdAgentIds: string[] = [];

      const agentAuthFields = await UserProvisioningService.buildUserInsertFields({
        userId: '',
        legacyRole: 'agent',
        organizationId,
        managerId: insertedManager.id,
      });

      for (const agentCandidate of trimmedAgents) {
        const agentPlainPassword = agentCandidate.password;
        const agentPasswordHash = hashPassword(agentPlainPassword);

        const { data: insertedAgent, error: insertAgentError } = await supabase
          .from('users')
          .insert({
            name: agentCandidate.name,
            email: agentCandidate.email,
            phone: agentCandidate.phone,
            password_hash: agentPasswordHash,
            role: 'agent',
            parent_id: insertedManager.id,
            reporting_manager_id: insertedManager.id,
            organization_id: organizationId,
            status: 'active',
            profile_image: agentCandidate.profileImage || null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...agentAuthFields,
          })
          .select()
          .single();

        if (insertAgentError || !insertedAgent) {
          console.error('Error creating agent while creating manager:', insertAgentError);

          if (createdAgentIds.length > 0) {
            await supabase
              .from('users')
              .delete()
              .in('id', createdAgentIds);
          }

          await supabase
            .from('users')
            .delete()
            .eq('id', insertedManager.id);

          res.status(500).json({
            success: false,
            error: insertAgentError?.message || 'Failed to create required agent for manager'
          });
          return;
        }

        createdAgentIds.push(insertedAgent.id);
        createdAgents.push({
          id: insertedAgent.id,
          name: insertedAgent.name,
          email: insertedAgent.email,
          role: insertedAgent.role,
          status: insertedAgent.status
        });
      }

      await UserProvisioningService.afterUserCreated(
        {
          userId: insertedManager.id,
          legacyRole: 'manager',
          organizationId,
          managerId: organizationId,
          designationName: designation ?? null,
        },
        { rebuildReportingClosure: false }
      );

      for (const createdAgent of createdAgents) {
        await UserProvisioningService.afterUserCreated(
          {
            userId: createdAgent.id,
            legacyRole: 'agent',
            organizationId,
            managerId: insertedManager.id,
          },
          { rebuildReportingClosure: false }
        );
      }

      await ReportingClosureService.rebuildForOrganization(organizationId);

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
        agents: createdAgents,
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
        phone,
        managerId,
        organizationId,
        profileImage,
        callerdesk_member_id,
        callerdesk_extension,
        can_call,
        agent_type,
        designation,
      }: CreateAgentRequest = req.body;

      const normalizedName = String(name || '').trim();
      const normalizedEmail = String(email || '').trim().toLowerCase();
      const normalizedManagerId = String(managerId || '').trim();
      const normalizedOrganizationId = String(organizationId || '').trim();
      const normalizedPhone = phone ? String(phone).trim() : undefined;
      const normalizedAgentType = agent_type === 'ai' ? 'ai' : 'human';

      // Validate required fields
      if (!normalizedName || !normalizedEmail || !normalizedManagerId || !normalizedOrganizationId) {
        res.status(400).json({
          success: false,
          error: 'Name, email, managerId, and organizationId are required'
        });
        return;
      }

      if (normalizedAgentType === 'human' && !normalizedPhone) {
        res.status(400).json({
          success: false,
          error: 'Phone is required for human agents'
        });
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(normalizedEmail)) {
        res.status(400).json({
          success: false,
          error: 'Invalid email format'
        });
        return;
      }

      if (profileImage) {
        const approxBytes = getApproxImageSizeFromDataUrl(profileImage);
        if (approxBytes !== null && approxBytes > MAX_PROFILE_IMAGE_BYTES) {
          res.status(400).json({
            success: false,
            error: 'Profile image must be 250KB or smaller.'
          });
          return;
        }
      }

      // Get creator info
      const creatorId = (req as { userId?: string }).userId || null;
      const creatorRole = (req as { userRole?: string }).userRole || null;

      // Verify manager exists
      const { data: manager, error: managerError } = await supabase
        .from('users')
        .select('id, name, role, organization_id')
        .eq('id', normalizedManagerId)
        .eq('organization_id', normalizedOrganizationId)
        .maybeSingle();

      if (managerError || !manager) {
        res.status(404).json({
          success: false,
          error: 'Manager not found'
        });
        return;
      }

      const normalizedManagerRole = String(manager.role || '').trim().toLowerCase();
      if (!['manager', 'channel_partner'].includes(normalizedManagerRole)) {
        res.status(400).json({
          success: false,
          error: 'Selected parent user is not a manager'
        });
        return;
      }

      // Verify organization matches
      if (manager.organization_id !== normalizedOrganizationId) {
        res.status(400).json({
          success: false,
          error: 'Manager does not belong to the specified organization'
        });
        return;
      }

      // Verify creator has permission (manager, organization, administrator, or channel partner)
      if (creatorRole !== 'administrator' &&
        creatorRole !== 'organization' &&
        creatorRole !== 'manager' &&
        creatorRole !== 'channel_partner') {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to create agents'
        });
        return;
      }

      if (creatorRole === 'manager' || creatorRole === 'channel_partner') {
        const canAssignUnderManager =
          creatorId === normalizedManagerId ||
          (creatorId
            ? await HierarchyService.isDescendantOf(
                normalizedOrganizationId,
                creatorId,
                normalizedManagerId
              )
            : false);

        if (!canAssignUnderManager) {
          res.status(403).json({
            success: false,
            error: 'Managers can only create agents under themselves or managers in their team'
          });
          return;
        }
      }

      if (creatorRole === 'organization' && creatorId !== normalizedOrganizationId) {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to create agents for this organization'
        });
        return;
      }

      // Check if email already exists in users or clients
      const { data: existingUser } = await supabase
        .from('users')
        .select('id, email')
        .eq('email', normalizedEmail)
        .maybeSingle();

      if (existingUser) {
        res.status(409).json({
          success: false,
          error: 'Email already exists in users'
        });
        return;
      }

      const { data: existingClient } = await supabase
        .from('clients')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (existingClient) {
        res.status(409).json({
          success: false,
          error: 'Email already exists in clients'
        });
        return;
      }

      // Check if phone number already exists
      if (normalizedPhone) {
        const { data: existingPhoneUser } = await supabase
          .from('users')
          .select('id, phone, name')
          .eq('phone', normalizedPhone)
          .maybeSingle();

        if (existingPhoneUser) {
          res.status(409).json({
            success: false,
            error: `Phone number already exists (used by ${existingPhoneUser.name || 'another user'})`
          });
          return;
        }
      }

      // Generate password if not provided
      const plainPassword = password || generateTempPassword();

      // Hash password on backend
      const passwordHash = hashPassword(plainPassword);

      const agentAuthFields = await UserProvisioningService.buildUserInsertFields({
        userId: '',
        legacyRole: 'agent',
        organizationId: normalizedOrganizationId,
        managerId: normalizedManagerId,
        designationName: designation ?? null,
      });

      // Create agent
      const { data: insertedAgent, error: insertError } = await supabase
        .from('users')
        .insert({
          name: normalizedName,
          email: normalizedEmail,
          phone: normalizedPhone,
          password_hash: passwordHash,
          role: 'agent',
          agent_type: normalizedAgentType,
          parent_id: normalizedManagerId,
          reporting_manager_id: normalizedManagerId,
          organization_id: normalizedOrganizationId,
          status: 'active',
          profile_image: profileImage || null,
          callerdesk_member_id: callerdesk_member_id || null,
          callerdesk_extension: callerdesk_extension || null,
          is_available_for_calls: can_call === true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          ...agentAuthFields,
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

      await UserProvisioningService.afterUserCreated({
        userId: insertedAgent.id,
        legacyRole: 'agent',
        organizationId: normalizedOrganizationId,
        managerId: normalizedManagerId,
        designationName: designation ?? null,
      });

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

  static async updateCallerdeskMemberId(req: Request, res: Response): Promise<void> {
    const { memberId } = req.body;
    const userId = (req as any).user.id;

    if (!userId || !memberId) {
      res.status(400).json({ error: 'User ID and Member ID are required' });
      return;
    }

    try {
      const { error } = await supabase
        .from('users')
        .update({ callerdesk_member_id: Number(memberId) })
        .eq('id', userId);

      if (error) {
        throw error;
      }

      res.status(200).json({ message: 'CallerDesk Member ID updated successfully' });
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  static async listAgents(req: Request, res: Response): Promise<void> {
    try {
      const creatorId = (req as { userId?: string }).userId || null;
      const creatorRole = (req as { userRole?: string }).userRole || null;

      if (!creatorId || creatorRole !== 'channel_partner') {
        res.status(403).json({
          success: false,
          error: 'Unauthorized to view agents'
        });
        return;
      }

      const { data: agents, error } = await supabase
        .from('users')
        .select('id, name, email, phone, status, profile_image, created_at')
        .eq('parent_id', creatorId)
        .eq('role', 'agent')
        .order('created_at', { ascending: false });

      if (error) {
        res.status(500).json({
          success: false,
          error: error.message || 'Failed to fetch agents'
        });
        return;
      }

      res.status(200).json({
        success: true,
        agents: agents || []
      });
    } catch (error) {
      console.error('Error in listAgents:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error'
      });
    }
  }

  /**
   * General purpose user creation
   * POST /api/users
   */
  static async createUser(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as any;
      const callerId = typed.userId;
      const callerRole = typed.userRole;
      const {
        name,
        email,
        password,
        role: requestedRole,
        organization_id,
        reporting_manager_id,
        designation,
        permissions,
        features,
        projectIds,
        ...extra
      } = req.body;
      const role = normalizeRole(requestedRole);

      if (!callerId || !callerRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      // Permissions check
      if (callerRole !== 'administrator' && callerRole !== 'organization' && callerRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      // Organization ID determination
      const caller = { userId: callerId, role: callerRole, organizationId: typed.organizationId };
      const refusal = refuseAssignment(caller, { role, organizationId: organization_id });
      if (refusal) {
        res.status(403).json({ success: false, error: refusal });
        return;
      }
      const orgId = organization_id || callerOrganization(caller) || typed.organizationId;

      /**
       * Validate before touching the values.
       *
       * `email.toLowerCase()` and `name.trim()` used to run unguarded, so a
       * body missing either field threw a TypeError and the caller got a 500
       * with no indication of what was wrong, rather than a 400 naming it.
       */
      if (typeof name !== 'string' || !name.trim()) {
        res.status(400).json({ success: false, error: 'Name is required' });
        return;
      }
      if (typeof email !== 'string' || !email.trim()) {
        res.status(400).json({ success: false, error: 'Email is required' });
        return;
      }
      const normalizedEmail = email.toLowerCase().trim();
      if (!isEmail(normalizedEmail)) {
        res.status(400).json({ success: false, error: 'Enter a valid email address' });
        return;
      }
      if (role && !isKnownRole(role)) {
        res.status(400).json({ success: false, error: 'Choose the role from the list' });
        return;
      }

      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('email', normalizedEmail)
        .single();
      if (existing) {
        res.status(409).json({ success: false, error: 'Email already exists' });
        return;
      }

      const trimmedPassword = typeof password === 'string' ? password.trim() : '';
      if (!trimmedPassword) {
        res.status(400).json({ success: false, error: 'Password is required' });
        return;
      }
      if (trimmedPassword.length < 8 || trimmedPassword.length > 16) {
        res.status(400).json({
          success: false,
          error: 'Password must be between 8 and 16 characters',
        });
        return;
      }

      const plainPassword = trimmedPassword;
      const passwordHash = hashPassword(plainPassword);

      const hrmsTeamOnlyRequested = extra.hrms_team_only === true;
      if (
        hrmsTeamOnlyRequested &&
        !canAssignHrmsTeamOnly({
          role: role || 'agent',
          permissions: Array.isArray(permissions) ? permissions : [],
        })
      ) {
        res.status(400).json({
          success: false,
          error:
            'Team-only HRMS mode is only available for managers or users with team attendance/leave permissions',
        });
        return;
      }

      const r_manager_id = reporting_manager_id || null;
      const hierarchyParentId = r_manager_id ?? orgId;
      let systemRoleValue = 'user';
      if (role === 'administrator') systemRoleValue = 'administrator';
      else if (role === 'organization') systemRoleValue = 'organization';

      /**
       * Columns the server decides, removed from whatever else the client sent.
       *
       * `extra` is every property of the body that was not destructured above,
       * and it is spread into this insert. `system_role` is NOT one of the
       * destructured names, so before this guard a caller holding the `hr`
       * role — which `authorizeRole` lets reach this endpoint — could post
       * `system_role: 'administrator'` and mint a platform administrator, or
       * pass `password_hash` and choose the new account's credentials outright.
       *
       * Belt and braces: the authoritative fields are also written AFTER the
       * spread, so a key missed by this list still cannot win.
       */
      const PROTECTED_COLUMNS = [
        'id',
        'system_role',
        'password_hash',
        'role',
        'organization_id',
        'parent_id',
        'manager_id',
        'reporting_manager_id',
        'created_at',
        'updated_at',
      ];
      const safeExtra: Record<string, unknown> = { ...extra };
      for (const column of PROTECTED_COLUMNS) delete safeExtra[column];

      const { data: user, error: insertError } = await supabase
        .from('users')
        .insert({
          // A default the caller may still override.
          status: 'active',
          ...safeExtra,
          // Server-decided from here down; order matters.
          name: name.trim(),
          email: normalizedEmail,
          password_hash: passwordHash,
          role: role || 'agent',
          organization_id: orgId,
          reporting_manager_id: r_manager_id,
          parent_id: hierarchyParentId,
          manager_id: hierarchyParentId,
          system_role: systemRoleValue,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (insertError) throw insertError;

      // Invoke provisioning service for permissions, features, designation, and closure trees
      await UserProvisioningService.afterUserCreated({
        userId: user.id,
        legacyRole: role || 'agent',
        organizationId: orgId,
        managerId: hierarchyParentId,
        designationName: designation || null,
        permissions: Array.isArray(permissions) ? permissions : null,
        features: Array.isArray(features) ? features : null,
        explicitEntitlements: Array.isArray(permissions) && Array.isArray(features),
      });

      // Rebuild reporting closure so the new user appears in their supervisor's hierarchy immediately.
      // Fire-and-forget — non-blocking so we don't delay the response.
      if (orgId) {
        ReportingClosureService.rebuildForOrganization(String(orgId)).catch((err) =>
          console.error('[UserController] closure rebuild error after createUser:', err)
        );
      }

      // Synchronize project assignments if passed
      if (Array.isArray(projectIds)) {
        await UserController.syncUserProjectAssignments(user.id, projectIds);
      }

      // Query the fully populated user row
      const { data: updatedUser, error: fetchError } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .single();

      if (fetchError) throw fetchError;

      res.status(201).json({
        success: true,
        data: withoutPasswordHash(updatedUser),
      });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * List users with filters
   * GET /api/users
   */
  static async listUsers(req: CustomRequest, res: Response): Promise<void> {
    try {
      const typed = req as any;
      const callerId = typed.userId;
      const callerRole = typed.userRole;

      const allowedRoles = new Set([
        'administrator',
        'super_admin',
        'sub_admin',
        'user',
        'organization',
        'manager',
        'agent',
        'hr',
        'other',
        'channel_partner',
        'independent_agent'
      ]);

      const normalizeRequestedRole = (value: unknown): string | null => {
        const roleValue = String(value || '').trim().toLowerCase();
        if (!roleValue) return null;

        if (roleValue === 'subadmin') return 'sub_admin';
        if (roleValue === 'employee' || roleValue === 'hr_manager') return 'user';

        return allowedRoles.has(roleValue) ? roleValue : null;
      };

      if (!callerId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const {
        role,
        organization_id,
        organizationId,
        reporting_manager_id,
        hr_manager_id,
        status,
        search,
        permission,
        for_hrms_roster,
        allOrgUsers,
      } = req.query;

      let query = supabase.from('users').select('*');
      const wantsAllOrgUsers = allOrgUsers === 'true';
      const authContext =
        wantsAllOrgUsers && callerId
          ? req.authContext ?? (await loadAuthContext(callerId, callerRole, req.organizationId))
          : null;
      const canSeeAllOrgUsers =
        callerRole === 'administrator' ||
        callerRole === 'organization' ||
        (authContext?.permissions ?? []).includes('access_all_org_agents_booked_by');

      if (wantsAllOrgUsers && canSeeAllOrgUsers) {
        const targetOrgId =
          callerRole === 'administrator'
            ? (organization_id || organizationId || authContext?.organizationId || null)
            : (callerRole === 'organization'
                ? callerId
                : (typed.organizationId || authContext?.organizationId || null));

        if (targetOrgId) {
          query = query.eq('organization_id', targetOrgId);
        } else if (callerRole !== 'administrator') {
          query = query.eq('id', callerId);
        }
      } else if (callerRole === 'administrator') {
        // Admins see all users or filtered by org
        const targetOrgId = organization_id || organizationId;
        if (targetOrgId) {
          query = query.eq('organization_id', targetOrgId);
        }
      } else if (callerRole === 'organization') {
        query = query.eq('organization_id', callerId);
      } else if (callerRole === 'hr') {
        const orgId = typed.organizationId;
        if (orgId) {
          query = query.eq('organization_id', orgId);
        }
      } else {
        const orgId = typed.organizationId || (callerRole === 'organization' ? callerId : null);
        let visibleTeamIds: string[] = [];
        if (orgId) {
          visibleTeamIds = await HierarchyService.getVisibleTeamUserIds(orgId, callerId);
        } else {
          const { data: legacyDescendants } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', callerId);
          visibleTeamIds = (legacyDescendants || []).map((u) => u.id);
        }

        if (role === 'administrator') {
          // System administrators are global, allow query
        } else if (role === 'manager' && orgId) {
          query = query.eq('organization_id', orgId);
        } else if (visibleTeamIds.length > 0) {
          const allowedIds = [callerId, ...visibleTeamIds];
          query = query.in('id', allowedIds);
        } else {
          query = query.eq('id', callerId);
        }
      }

      if (search && typeof search === 'string') {
        query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`);
      }

      if (role) {
        if (Array.isArray(role)) {
          const roleList = Array.from(new Set(
            role
              .map((r) => normalizeRequestedRole(r))
              .filter((r): r is string => Boolean(r))
          ));
          if (roleList.length > 0) {
            query = query.in('role', roleList);
          }
        } else {
          const normalizedRole = normalizeRequestedRole(role);
          if (normalizedRole) {
            query = query.eq('role', normalizedRole);
          }
        }
      }
      if (status) query = query.eq('status', status);
      if (reporting_manager_id) query = query.eq('reporting_manager_id', reporting_manager_id);
      if (hr_manager_id) query = query.eq('hr_manager_id', hr_manager_id);
      if (permission && typeof permission === 'string') {
        query = query.contains('permissions', [permission]);
      }

      if (for_hrms_roster === 'true') {
        query = query.neq('hrms_team_only', true);
      }

      const { data, error } = await query.order('name');
      if (error) throw error;

      res.json({ success: true, data: (data ?? []).map(withoutCredentials) });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get employee profile
   * GET /api/users/profile/:id
   */
  static async getEmployeeProfile(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { data, error } = await supabase
        .from('users')
        .select(`
          employee_id,
          date_of_joining,
          date_of_birth,
          department,
          designation,
          employment_type,
          employment_status,
          salary,
          bank_account_number,
          bank_ifsc,
          pan_number,
          aadhaar_number,
          emergency_contact_name,
          emergency_contact_phone,
          emergency_contact_relation,
          address,
          city,
          state,
          pincode,
          reporting_manager_id,
          hr_manager_id,
          biometric_id,
          last_attendance_sync
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update employee profile
   * PUT /api/users/profile/:id
   */
  static async updateEmployeeProfile(req: Request, res: Response): Promise<void> {
    try {
      const { id: userId } = req.params;
      if (!userId) {
        res.status(400).json({ success: false, error: 'User id is required' });
        return;
      }

      const {
        documents,
        password,
        permissions: sentPermissions,
        features: sentFeatures,
        designation,
        reporting_manager_id,
        hr_manager_id,
        role,
        projectIds,
        hrms_team_only,
        // Exclude virtual/computed properties from going to supabase update payload
        is_supervisor,
        descendant_ids,
        visible_team_ids,
        has_team_visibility,
        organization_token_inherited,
        full_name,
        system_role,
        created_at,
        updated_at,
        id,
        // Only ever set from `password` below, never taken as sent.
        password_hash,
        temp_password,
        ...updateFields
      } = req.body;

      if (updateFields.email && !isEmail(String(updateFields.email).trim())) {
        res.status(400).json({ success: false, error: 'Enter a valid email address' });
        return;
      }

      const { data: existingUser, error: existingError } = await supabase
        .from('users')
        .select('id, role, organization_id, reporting_manager_id, permissions, features, designation')
        .eq('id', userId)
        .single();

      if (existingError || !existingUser) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }

      const callerRole = (req as any).userRole || (req as any).user?.role;
      const caller = {
        userId: (req as any).userId,
        role: callerRole,
        organizationId: (req as any).organizationId,
      };
      if (!canEditAccount(caller, existingUser)) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }
      // The edit form posts every field back, so only an actual change of role
      // or organization counts as an assignment.
      // An owner must not give its own organization more than the administrator did.
      const mayChangeAccess = callerRole === 'administrator' || existingUser.role !== 'organization';
      const permissions = mayChangeAccess ? sentPermissions : undefined;
      const features = mayChangeAccess ? sentFeatures : undefined;
      const roleChanged =
        role !== undefined && normalizeRole(role) !== normalizeRole(existingUser.role);
      const organizationChanged =
        updateFields.organization_id !== undefined &&
        (updateFields.organization_id || null) !== (existingUser.organization_id ?? null);
      if (organizationChanged && callerRole !== 'administrator') {
        res.status(403).json({
          success: false,
          error: 'Only an administrator can move a user to another organization',
        });
        return;
      }
      if (roleChanged) {
        const refusal = refuseAssignment(caller, { role });
        if (refusal) {
          res.status(403).json({ success: false, error: refusal });
          return;
        }
      }

      // Server-side profile edit rules enforcement (Correction 5)
      // When caller is an employee or updating own self without admin/HR role, enforce portal_settings workflows
      const isCallerAdminOrHr = callerRole === 'administrator' || callerRole === 'organization' || callerRole === 'hr';
      if (!isCallerAdminOrHr && existingUser.organization_id) {
        let directFields = ['phone', 'emergency_contact_name', 'emergency_contact_phone', 'emergency_contact_relation', 'address', 'city', 'state', 'pincode'];
        let approvalFields = ['name', 'bank_account_number', 'bank_ifsc', 'bank_name', 'pan_number', 'aadhaar_number', 'designation', 'department', 'date_of_birth', 'role'];

        try {
          const { data: settingRow } = await supabase
            .from('portal_settings')
            .select('value')
            .eq('organization_id', existingUser.organization_id)
            .eq('key', 'profile_workflows')
            .single();

          if (settingRow?.value) {
            const val = settingRow.value as { direct_edit_fields?: string[]; approval_required_fields?: string[] };
            if (Array.isArray(val.direct_edit_fields)) directFields = val.direct_edit_fields;
            if (Array.isArray(val.approval_required_fields)) approvalFields = val.approval_required_fields;
          }
        } catch (_err) {
          // Use default workflow constraints
        }

        const keysBeingUpdated = Object.keys(updateFields);
        if (designation !== undefined) keysBeingUpdated.push('designation');
        if (role !== undefined) keysBeingUpdated.push('role');

        for (const key of keysBeingUpdated) {
          if (approvalFields.includes(key)) {
            res.status(403).json({
              success: false,
              error: `Modification of field '${key}' requires management and HR approval. Please submit a change request.`,
              requires_approval: true,
              field: key,
            });
            return;
          }
          if (!directFields.includes(key)) {
            res.status(403).json({
              success: false,
              error: `Modification of field '${key}' is restricted by organization policy.`,
              restricted_field: key,
            });
            return;
          }
        }
      }

      const resolvedRole = (role ?? existingUser.role ?? 'other').toLowerCase();
      const resolvedReportingManagerId =
        reporting_manager_id === '' ? null : (reporting_manager_id ?? existingUser.reporting_manager_id ?? null);
      const resolvedHrManagerId = hr_manager_id === '' ? null : hr_manager_id ?? null;

      const updateData: Record<string, unknown> = {
        ...updateFields,
        updated_at: new Date().toISOString(),
      };

      if (role !== undefined) {
        updateData.role = resolvedRole;
      }
      if (reporting_manager_id !== undefined) {
        const hierarchyParentId = resolvedReportingManagerId ?? existingUser.organization_id;
        updateData.reporting_manager_id = resolvedReportingManagerId;
        updateData.parent_id = hierarchyParentId;
        updateData.manager_id = hierarchyParentId;
      }
      if (hr_manager_id !== undefined) {
        updateData.hr_manager_id = resolvedHrManagerId;
      }
      if (designation !== undefined) {
        updateData.designation = designation;
      }

      if (hrms_team_only !== undefined) {
        const requestedTeamOnly = hrms_team_only === true;
        const effectivePermissions = Array.isArray(permissions)
          ? permissions
          : (existingUser.permissions as string[] | null);
        if (
          requestedTeamOnly &&
          !canAssignHrmsTeamOnly({
            role: resolvedRole,
            permissions: effectivePermissions,
          })
        ) {
          res.status(400).json({
            success: false,
            error:
              'Team-only HRMS mode is only available for managers or users with team attendance/leave permissions',
          });
          return;
        }
        updateData.hrms_team_only = requestedTeamOnly;
      }

      const uuidFields = [
        'parent_id',
        'reporting_manager_id',
        'hr_manager_id',
        'organization_id',
        'shift_id',
        'working_day_plan_id',
        'manager_id',
      ];
      uuidFields.forEach((field) => {
        if (updateData[field] === '') {
          updateData[field] = null;
        }
      });

      if (password) {
        updateData.password_hash = await hashPassword(password);
        updateData.temp_password = password;
      }

      const { error } = await supabase.from('users').update(updateData).eq('id', userId);

      if (error) {
        console.error(`[UserController] Error updating profile ${userId}:`, error);
        throw error;
      }

      // Rebuild closure immediately when reporting_manager_id changes
      // so My Team pages reflect the updated hierarchy without waiting for the next cache expiry.
      const reportingManagerChanged = reporting_manager_id !== undefined &&
        resolvedReportingManagerId !== (existingUser.reporting_manager_id ?? null);
      if (reportingManagerChanged && existingUser.organization_id) {
        ReportingClosureService.rebuildForOrganization(String(existingUser.organization_id)).catch((err) =>
          console.error('[UserController] closure rebuild error (reporting manager changed):', err)
        );

        // If reporting manager changed, check all active projects of this user and assign them to the new manager recursively
        if (resolvedReportingManagerId) {
          try {
            const { data: userProjects } = await supabase
              .from('project_agents')
              .select('project_id')
              .eq('agent_id', userId)
              .eq('is_active', true);
            
            if (userProjects && userProjects.length > 0) {
              const projectIds = userProjects.map(up => up.project_id);
              await ProjectAgentController.ensureSupervisorHasProjectsForManager(resolvedReportingManagerId, projectIds);
            }
          } catch (err) {
            console.error('[UserController] Error auto-assigning projects to supervisor on manager change:', err);
          }
        }
      }

      const shouldProvision =
        Array.isArray(permissions) ||
        Array.isArray(features) ||
        role !== undefined ||
        designation !== undefined ||
        reporting_manager_id !== undefined;

      if (shouldProvision) {
        const resolvedPermissions = Array.isArray(permissions)
          ? permissions
          : (existingUser.permissions as string[] | null);
        const resolvedFeatures = Array.isArray(features)
          ? features
          : (existingUser.features as string[] | null);
        const resolvedDesignation =
          designation !== undefined ? designation : (existingUser.designation as string | null);

        await UserProvisioningService.afterUserCreated({
          userId,
          legacyRole: resolvedRole,
          organizationId: existingUser.organization_id ?? null,
          managerId: resolvedReportingManagerId ?? existingUser.organization_id ?? null,
          designationName: resolvedDesignation,
          permissions: resolvedPermissions,
          features: resolvedFeatures,
          explicitEntitlements: Array.isArray(permissions) && Array.isArray(features),
        });
      }

      // Rebuild closure if reporting chain changed — ensures the transitive hierarchy stays accurate.
      if (reporting_manager_id !== undefined && existingUser.organization_id) {
        ReportingClosureService.rebuildForOrganization(String(existingUser.organization_id)).catch((err) =>
          console.error('[UserController] closure rebuild error after updateUser:', err)
        );
      }

      // Synchronize project assignments if passed
      if (Array.isArray(projectIds)) {
        await UserController.syncUserProjectAssignments(userId, projectIds);
      }

      const { data, error: fetchError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (fetchError) {
        throw fetchError;
      }

      res.json({ success: true, data: withoutPasswordHash(data) });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Bulk transfer users to a new reporting manager
   * POST /api/users/transfer
   */
  static async transferUsers(req: Request, res: Response): Promise<void> {
    try {
      const { userIds, newManagerId } = req.body;
      if (!Array.isArray(userIds) || userIds.length === 0) {
        res.status(400).json({ success: false, error: 'userIds array is required' });
        return;
      }

      // If newManagerId is empty string, convert to null
      const targetManagerId = newManagerId === '' ? null : newManagerId;

      // Get organization id from the first user
      const { data: firstUser, error: firstUserError } = await supabase
        .from('users')
        .select('organization_id')
        .eq('id', userIds[0])
        .single();

      if (firstUserError || !firstUser) {
        res.status(404).json({ success: false, error: 'User(s) not found' });
        return;
      }

      const orgId = firstUser.organization_id;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'Users must belong to an organization' });
        return;
      }

      // If targetManagerId is provided, verify scope and cycles
      if (targetManagerId) {
        const { data: targetManager, error: targetError } = await supabase
          .from('users')
          .select('id, organization_id, system_role, role')
          .eq('id', targetManagerId)
          .single();

        if (targetError || !targetManager) {
          res.status(404).json({ success: false, error: 'Target manager not found' });
          return;
        }

        if (targetManager.system_role === 'administrator' || targetManager.role === 'administrator') {
          res.status(400).json({ success: false, error: 'Target manager cannot be an administrator' });
          return;
        }

        if (targetManager.organization_id !== orgId) {
          res.status(400).json({ success: false, error: 'Target manager must belong to the same organization' });
          return;
        }

        // Cycle check: target manager cannot be in userIds or their descendants
        const { data: descendants, error: closureError } = await supabase
          .from('reporting_closure')
          .select('descendant_id')
          .in('ancestor_id', userIds)
          .eq('organization_id', orgId);

        if (!closureError && descendants) {
          const descendantIds = descendants.map((d) => d.descendant_id);
          if (userIds.includes(targetManagerId) || descendantIds.includes(targetManagerId)) {
            res.status(400).json({ success: false, error: 'Cycle detected: target manager cannot report to their own descendants' });
            return;
          }
        }
      }

      // Update in Supabase
      const { error: updateError } = await supabase
        .from('users')
        .update({
          reporting_manager_id: targetManagerId,
          manager_id: targetManagerId,
          parent_id: targetManagerId ?? orgId,
          updated_at: new Date().toISOString()
        })
        .in('id', userIds);

      if (updateError) {
        throw updateError;
      }

      // Rebuild closure tree once
      await ReportingClosureService.rebuildForOrganization(orgId);

      // Auto-assign projects of transferred users to the new manager recursively
      if (targetManagerId) {
        try {
          const { data: userProjects } = await supabase
            .from('project_agents')
            .select('project_id')
            .in('agent_id', userIds)
            .eq('is_active', true);

          if (userProjects && userProjects.length > 0) {
            const projectIds = Array.from(new Set(userProjects.map(up => up.project_id)));
            await ProjectAgentController.ensureSupervisorHasProjectsForManager(targetManagerId, projectIds);
          }
        } catch (err) {
          console.error('[UserController] Error auto-assigning projects to supervisor on transferUsers:', err);
        }
      }

      res.json({ success: true });
    } catch (error) {
      console.error('[UserController] Error in transferUsers:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  static async deleteAndTransferUser(req: Request, res: Response): Promise<void> {
    try {
      const { id: userIdToDelete } = req.params;
      const { transferToId } = req.body;

      if (!userIdToDelete) {
        res.status(400).json({ success: false, error: 'User ID to delete is required' });
        return;
      }

      if (!transferToId) {
        res.status(400).json({ success: false, error: 'Recipient User ID is required' });
        return;
      }

      if (userIdToDelete === transferToId) {
        res.status(400).json({ success: false, error: 'Cannot delete and transfer to the same user' });
        return;
      }

      // 1. Fetch user to delete
      const { data: userToDelete, error: userError } = await supabase
        .from('users')
        .select('id, organization_id, role')
        .eq('id', userIdToDelete)
        .single();

      if (userError || !userToDelete) {
        res.status(404).json({ success: false, error: 'User to delete not found' });
        return;
      }

      const orgId = userToDelete.organization_id;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'User to delete must belong to an organization' });
        return;
      }

      // Check hierarchy/role access permissions
      const customReq = req as CustomRequest;
      const reqRole = customReq.userRole;
      const reqUserId = customReq.userId;

      if (reqRole !== 'administrator') {
        if (reqRole === 'organization') {
          if (customReq.organizationId !== orgId) {
            res.status(403).json({ success: false, error: 'Forbidden: Cannot delete user from another organization' });
            return;
          }
        } else if (reqRole === 'manager') {
          // Verify that userIdToDelete is a descendant of the manager reqUserId
          const { data: closureData, error: closureError } = await supabase
            .from('reporting_closure')
            .select('descendant_id')
            .eq('ancestor_id', reqUserId)
            .eq('descendant_id', userIdToDelete)
            .eq('organization_id', orgId)
            .single();

          if (closureError || !closureData) {
            res.status(403).json({ success: false, error: 'Forbidden: You can only delete users reporting to you' });
            return;
          }
        } else {
          res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions to delete users' });
          return;
        }
      }

      // 2. Fetch target recipient user
      const { data: recipientUser, error: recipientError } = await supabase
        .from('users')
        .select('id, organization_id, status, role, permissions')
        .eq('id', transferToId)
        .single();

      if (recipientError || !recipientUser) {
        res.status(404).json({ success: false, error: 'Recipient user not found' });
        return;
      }

      if (recipientUser.organization_id !== orgId) {
        res.status(400).json({ success: false, error: 'Recipient user must belong to the same organization' });
        return;
      }

      if (recipientUser.status !== 'active') {
        res.status(400).json({ success: false, error: 'Recipient user must be active' });
        return;
      }

      if (!userCanReceiveLeadTransfers(recipientUser)) {
        res.status(400).json({
          success: false,
          error: 'Recipient user must have Assign Lead permission',
        });
        return;
      }

      // 3. Reassign active leads
      const { error: leadsError } = await supabase
        .from('leads')
        .update({
          assigned_to: transferToId,
          updated_at: new Date().toISOString()
        })
        .eq('assigned_to', userIdToDelete);

      if (leadsError) {
        throw new Error(`Failed to transfer leads: ${leadsError.message}`);
      }

      // 4. Reassign active hrms_tasks / tasks
      try {
        await supabase
          .from('hrms_tasks')
          .update({
            assigned_to: transferToId,
            updated_at: new Date().toISOString()
          })
          .eq('assigned_to', userIdToDelete);
      } catch (e) {
        console.warn('hrms_tasks table not available or error:', e);
      }

      try {
        await supabase
          .from('tasks')
          .update({
            assigned_to: transferToId,
            updated_at: new Date().toISOString()
          })
          .eq('assigned_to', userIdToDelete);
      } catch (e) {
        console.warn('tasks table not available or error:', e);
      }

      // 5. Reassign reporting team members (depth 1)
      const { data: subagents, error: subagentsError } = await supabase
        .from('users')
        .select('id')
        .or(`parent_id.eq.${userIdToDelete},reporting_manager_id.eq.${userIdToDelete}`);

      if (!subagentsError && subagents && subagents.length > 0) {
        const subagentIds = subagents.map(s => s.id);
        const { error: reassignError } = await supabase
          .from('users')
          .update({
            reporting_manager_id: transferToId,
            manager_id: transferToId,
            parent_id: transferToId,
            updated_at: new Date().toISOString()
          })
          .in('id', subagentIds);

        if (reassignError) {
          throw new Error(`Failed to transfer reporting agents: ${reassignError.message}`);
        }

        // Auto-assign projects of transferred agents to the new manager recursively
        try {
          const { data: userProjects } = await supabase
            .from('project_agents')
            .select('project_id')
            .in('agent_id', subagentIds)
            .eq('is_active', true);

          if (userProjects && userProjects.length > 0) {
            const projectIds = Array.from(new Set(userProjects.map(up => up.project_id)));
            await ProjectAgentController.ensureSupervisorHasProjectsForManager(transferToId, projectIds);
          }
        } catch (projErr) {
          console.error('[UserController] Error auto-assigning projects during deleteAndTransfer:', projErr);
        }
      }

      // 6. Clear remaining user references that block deletion
      try {
        await supabase
          .from('hrms_tasks')
          .update({
            assigned_by: transferToId,
            updated_at: new Date().toISOString(),
          })
          .eq('assigned_by', userIdToDelete);
      } catch (e) {
        console.warn('hrms_tasks assigned_by cleanup not available or error:', e);
      }

      try {
        await supabase
          .from('call_logs')
          .update({ agent_id: null })
          .eq('agent_id', userIdToDelete);
      } catch (e) {
        console.warn('call_logs agent_id cleanup not available or error:', e);
      }

      // 7. Permanently delete the user
      const { error: deleteError } = await supabase
        .from('users')
        .delete()
        .eq('id', userIdToDelete);

      if (deleteError) {
        throw new Error(`Failed to delete user: ${deleteError.message}`);
      }

      // 8. Rebuild closure tree once
      await ReportingClosureService.rebuildForOrganization(orgId);

      res.json({ success: true });
    } catch (error) {
      console.error('[UserController] Error in deleteAndTransferUser:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get employee hierarchy
   * GET /api/users/hierarchy/:id
   */
  static async getEmployeeHierarchy(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const { data: employee, error: employeeError } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .single();

      if (employeeError) throw employeeError;

      const loadManager = async (managerId: string | null) => {
        if (!managerId) return null;
        const { data } = await supabase.from('users').select('*').eq('id', managerId).single();
        return data ? withoutCredentials(data) : null;
      };
      const [reportingManager, hrManager] = await Promise.all([
        loadManager(employee.reporting_manager_id),
        loadManager(employee.hr_manager_id),
      ]);

      res.json({
        success: true,
        data: {
          employee: withoutCredentials(employee),
          reportingManager,
          hrManager
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get departments
   * GET /api/users/departments
   */
  static async getDepartments(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as any;
      const orgId = typed.organizationId || req.query.organizationId;

      const { data, error } = await supabase
        .from('users')
        .select('department')
        .eq('organization_id', orgId)
        .not('department', 'is', null);

      if (error) throw error;

      const departments = Array.from(new Set(data.map((d: any) => d.department))).sort();
      res.json({ success: true, data: departments });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get designations
   * GET /api/users/designations
   */
  static async getDesignations(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as any;
      const orgId = typed.organizationId || req.query.organizationId;

      const { data, error } = await supabase
        .from('users')
        .select('designation')
        .eq('organization_id', orgId)
        .not('designation', 'is', null);

      if (error) throw error;

      const designations = Array.from(new Set(data.map((d: any) => d.designation))).sort();
      res.json({ success: true, data: designations });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get the authenticated user's own profile (no users.view permission required).
   * GET /api/users/me
   */
  static async getCurrentUserProfile(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const userId = typed.userId;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Not authenticated' });
        return;
      }

      const { data, error } = await supabase.from('users').select('*').eq('id', userId).single();
      if (error || !data) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }

      const orgId = data.organization_id || (data.role === 'organization' ? data.id : null);
      let structuralDescendants: string[] = [];
      let visibleTeamIds: string[] = [];
      if (orgId) {
        [structuralDescendants, visibleTeamIds] = await Promise.all([
          HierarchyService.getDescendantUserIds(orgId, userId),
          HierarchyService.getVisibleTeamUserIds(orgId, userId),
        ]);
      } else {
        const { data: legacyDescendants } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', userId);
        structuralDescendants = (legacyDescendants || []).map((u) => u.id);
        visibleTeamIds = structuralDescendants;
      }

      const is_supervisor = structuralDescendants.length > 0;
      const has_team_visibility = visibleTeamIds.length > 0;
      const responseData = {
        ...withoutPasswordHash(data),
        is_supervisor,
        has_team_visibility,
        descendant_ids: structuralDescendants,
        visible_team_ids: visibleTeamIds,
      };

      res.json({ success: true, data: responseData });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get the calling user's full transitive team (all descendants, any role).
   * Role-agnostic: whoever has parent_id pointing up to the caller at any depth is included.
   * GET /api/users/my-team
   */
  static async getMyTeam(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const callerId: string = typed.userId ?? '';
      if (!callerId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      let orgId: string | null =
        typed.organizationId ?? (typed.userRole === 'organization' ? callerId : null);

      if (!orgId) {
        const { data: callerRow } = await supabase
          .from('users')
          .select('organization_id, role')
          .eq('id', callerId)
          .maybeSingle();

        if (callerRow) {
          orgId =
            (callerRow.organization_id as string | null) ??
            (callerRow.role === 'organization' ? callerId : null);
        }
      }

      const descendantIds = orgId
        ? await HierarchyService.getVisibleTeamUserIds(orgId, callerId)
        : await HierarchyService.getDescendantUserIdsRecursive(callerId);

      if (descendantIds.length === 0) {
        res.json({ success: true, data: [] });
        return;
      }

      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, role, designation, status, profile_image, parent_id, reporting_manager_id, organization_id, features, permissions, created_at')
        .in('id', descendantIds)
        .order('name');

      if (error) throw error;

      res.json({ success: true, data: data ?? [] });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get user by ID
   * GET /api/users/:id
   */
  static async getUserById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const typed = req as any;
      const callerId = typed.userId;
      const callerRole = typed.userRole;
      const callerOrgId = typed.organizationId;

      if (!callerId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { data, error } = await supabase.from('users').select('*').eq('id', id).single();
      if (error) {
        res.status(404).json({ success: false, error: 'User not found' });
        return;
      }

      // Enforce organization boundaries
      if (callerRole !== 'administrator') {
        const isSelf = callerId === data.id;
        const isOrgMatch = callerOrgId && (callerOrgId === data.organization_id || id === callerOrgId);
        const isUserOrg = callerRole === 'organization' && data.organization_id === callerId;
        
        if (!isSelf && !isOrgMatch && !isUserOrg) {
          res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions' });
          return;
        }
      }

      res.json({ success: true, data: withoutPasswordHash(data) });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Get permissions for a role within an organization
   * GET /api/users/permissions/:role
   */
  static async getRolePermissions(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as any;
      const userId = typed.userId;
      const userRole = typed.userRole;
      const organizationId = typed.organizationId;

      const { role } = req.params;
      const { userId: queryUserId } = req.query;

      // Only organization, administrator, manager, and other role can view permissions
      if (!['organization', 'administrator', 'manager', 'other'].includes(userRole)) {
        res.status(403).json({ success: false, error: 'Unauthorized to view role permissions' });
        return;
      }

      // If queryUserId is provided, get permissions for that specific user
      if (queryUserId && typeof queryUserId === 'string') {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('permissions')
          .eq('id', queryUserId)
          .single();

        if (userError && userError.code !== 'PGRST116') {
          throw userError;
        }

        const permissions = userData?.permissions || [];
        res.json({ success: true, data: { role: 'other', permissions } });
        return;
      }

      // Determine which organization to query
      let targetOrgId = organizationId;
      if (userRole === 'administrator') {
        // Admin can view any org's permissions - use query param or default
        targetOrgId = req.query.organizationId as string || null;
      }

      if (!targetOrgId && userRole !== 'administrator') {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

      // Query users of the specified role within the organization
      const { data, error } = await supabase
        .from('users')
        .select('permissions')
        .eq('role', role)
        .eq('organization_id', targetOrgId)
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') { // PGRST116 = no rows found
        throw error;
      }

      const permissions = data?.permissions || [];
      res.json({ success: true, data: { role, permissions } });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Failed to get role permissions' });
    }
  }

  /**
   * Update permissions for a role within an organization
   * PUT /api/users/permissions/:role
   */
  static async updateRolePermissions(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as any;
      const userId = typed.userId;
      const userRole = typed.userRole;
      const organizationId = typed.organizationId;

      const { role } = req.params;
      const { permissions }: { permissions?: string[] } = req.body;

      // Only organization, administrator, or the role itself can update permissions
      const allowedRoles = ['organization', 'administrator', 'other'];
      if (!allowedRoles.includes(userRole)) {
        res.status(403).json({ success: false, error: 'Unauthorized to update role permissions' });
        return;
      }

      // Determine which organization to update
      let targetOrgId = organizationId;
      if (userRole === 'administrator') {
        targetOrgId = req.query.organizationId as string || null;
      }

      if (!targetOrgId && userRole !== 'administrator') {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

      if (!Array.isArray(permissions)) {
        res.status(400).json({ success: false, error: 'Permissions must be an array' });
        return;
      }

      const { userId: queryUserId } = req.query;
      if (!targetOrgId && !queryUserId) {
        res.status(400).json({ success: false, error: 'Choose a user first' });
        return;
      }

      // Update all users of the specified role within the organization, 
      // or a specific user if userId is provided
      let query = supabase
        .from('users')
        .update({ permissions, updated_at: new Date().toISOString() });

      if (queryUserId && typeof queryUserId === 'string') {
        query = query.eq('id', queryUserId);
      } else {
        query = query.eq('role', role).eq('organization_id', targetOrgId);
      }
      if (userRole !== 'administrator') {
        // Only its own team, and never the owner: that is up to the administrator.
        query = query.eq('organization_id', targetOrgId).neq('role', 'organization');
      }

      const { data, error } = await query.select('id, name, email, role, permissions');

      if (error) throw error;

      res.json({
        success: true,
        data: { role, permissions, updatedCount: data?.length || 0 },
        message: `Permissions updated for ${data?.length || 0} user(s)`
      });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Failed to update role permissions' });
    }
  }

  /**
   * Check if email is available (not in users or clients)
   */
  static async checkEmailAvailability(req: Request, res: Response): Promise<void> {
    try {
      const { email } = req.query;

      if (!email || typeof email !== 'string') {
        res.status(400).json({ success: false, error: 'Email is required' });
        return;
      }

      // Check users
      const { data: userData } = await supabase
        .from('users')
        .select('id')
        .eq('email', email.toLowerCase())
        .maybeSingle();

      if (userData) {
        res.status(200).json({
          success: true,
          available: false,
          reason: 'Email already exists in users'
        });
        return;
      }

      // Check clients
      const { data: clientData } = await supabase
        .from('clients')
        .select('id')
        .eq('email', email.toLowerCase())
        .maybeSingle();

      if (clientData) {
        res.status(200).json({
          success: true,
          available: false,
          reason: 'Email already exists in clients'
        });
        return;
      }

      res.status(200).json({ success: true, available: true });
    } catch (error) {
      console.error('Error checking email availability:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  static async syncUserProjectAssignments(userId: string, projectIds: string[]): Promise<void> {
    // 1. Get existing assignments
    const { data: existingAssignments, error: getError } = await supabase
      .from('project_agents')
      .select('project_id')
      .eq('agent_id', userId);

    if (getError) throw getError;

    const existingProjectIds = new Set((existingAssignments || []).map(a => a.project_id));
    const projectsToDeactivate = Array.from(existingProjectIds).filter(id => !projectIds.includes(id));

    if (projectsToDeactivate.length > 0) {
      const { error: deactivateError } = await supabase
        .from('project_agents')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('agent_id', userId)
        .in('project_id', projectsToDeactivate);

      if (deactivateError) throw deactivateError;

      for (const projectId of projectsToDeactivate) {
        await ProjectAgentController.reconcileSupervisorProjectAccessAfterRemoval(projectId, userId);
      }
    }

    if (projectIds.length > 0) {
      const assignments = projectIds.map((projectId: string) => ({
        project_id: projectId,
        agent_id: userId,
        is_active: true
      }));

      const { error: upsertError } = await supabase
        .from('project_agents')
        .upsert(assignments, { onConflict: 'project_id,agent_id' });

      if (upsertError) throw upsertError;

      // Ensure they are all set to active if they already existed but were inactive
      const { error: activateError } = await supabase
        .from('project_agents')
        .update({ is_active: true, updated_at: new Date().toISOString() })
        .eq('agent_id', userId)
        .in('project_id', projectIds);

      if (activateError) throw activateError;
    }

    // Ensure supervisor recursively has these projects
    if (projectIds.length > 0) {
      try {
        const { data: user } = await supabase
          .from('users')
          .select('reporting_manager_id, parent_id')
          .eq('id', userId)
          .single();
        
        if (user) {
          const supervisorId = user.reporting_manager_id || user.parent_id;
          if (supervisorId) {
            await ProjectAgentController.ensureSupervisorHasProjectsForManager(supervisorId, projectIds);
          }
        }
      } catch (err) {
        console.error('[UserController] Error in syncUserProjectAssignments supervisor check:', err);
      }
    }
  }

  /**
   * List hierarchy visibility grants for the organization.
   * GET /api/users/hierarchy-visibility
   */
  static async listHierarchyVisibilityGrants(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const callerId = typed.userId;
      const callerRole = typed.userRole;

      if (!callerId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const orgId =
        typed.organizationId ??
        (callerRole === 'organization' ? callerId : null);

      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization context required' });
        return;
      }

      if (callerRole !== 'administrator' && callerRole !== 'organization') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const grants = await HierarchyVisibilityService.listGrantsForOrganization(orgId);
      res.json({ success: true, data: grants });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create a hierarchy visibility grant (viewer can see anchor's team).
   * POST /api/users/hierarchy-visibility
   */
  static async createHierarchyVisibilityGrant(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const callerId = typed.userId;
      const callerRole = typed.userRole;

      if (!callerId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { viewerId, anchorId, includeSubtree, notes } = req.body as {
        viewerId?: string;
        anchorId?: string;
        includeSubtree?: boolean;
        notes?: string;
      };

      if (!viewerId || !anchorId) {
        res.status(400).json({ success: false, error: 'viewerId and anchorId are required' });
        return;
      }

      if (viewerId === anchorId) {
        res.status(400).json({ success: false, error: 'Viewer and anchor must be different users' });
        return;
      }

      const orgId =
        typed.organizationId ??
        (callerRole === 'organization' ? callerId : null);

      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization context required' });
        return;
      }

      if (callerRole !== 'administrator' && callerRole !== 'organization') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const { data: participants, error: participantsError } = await supabase
        .from('users')
        .select('id, organization_id')
        .in('id', [viewerId, anchorId]);

      if (participantsError || !participants || participants.length !== 2) {
        res.status(400).json({ success: false, error: 'Viewer and anchor must exist in the organization' });
        return;
      }

      for (const user of participants) {
        if (user.organization_id !== orgId) {
          res.status(400).json({ success: false, error: 'Viewer and anchor must belong to the same organization' });
          return;
        }
      }

      const grant = await HierarchyVisibilityService.createGrant({
        organizationId: orgId,
        viewerId,
        anchorId,
        includeSubtree: includeSubtree ?? true,
        grantedBy: callerId,
        notes: notes ?? null,
      });

      HierarchyService.clearCacheForUser(orgId, viewerId);

      res.status(201).json({ success: true, data: grant });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete a hierarchy visibility grant.
   * DELETE /api/users/hierarchy-visibility/:grantId
   */
  static async deleteHierarchyVisibilityGrant(req: Request, res: Response): Promise<void> {
    try {
      const typed = req as CustomRequest;
      const callerId = typed.userId;
      const callerRole = typed.userRole;
      const { grantId } = req.params;

      if (!callerId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (!grantId) {
        res.status(400).json({ success: false, error: 'Grant id is required' });
        return;
      }

      const orgId =
        typed.organizationId ??
        (callerRole === 'organization' ? callerId : null);

      if (!orgId) {
        res.status(400).json({ success: false, error: 'Organization context required' });
        return;
      }

      if (callerRole !== 'administrator' && callerRole !== 'organization') {
        res.status(403).json({ success: false, error: 'Forbidden' });
        return;
      }

      const { viewerId } = await HierarchyVisibilityService.deleteGrant(orgId, grantId);
      HierarchyService.clearCacheForUser(orgId, viewerId);

      res.json({ success: true });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error';
      const status = message === 'Grant not found' ? 404 : 500;
      res.status(status).json({ success: false, error: message });
    }
  }

  /**
   * Delete user and perform cleanups (call logs, documents, etc.)
   * DELETE /api/users/:id
   */
  static async deleteUser(req: Request, res: Response): Promise<void> {
    try {
      const { id: userIdToDelete } = req.params;

      if (!userIdToDelete) {
        res.status(400).json({ success: false, error: 'User ID to delete is required' });
        return;
      }

      // 1. Fetch user to delete
      const { data: userToDelete, error: userError } = await supabase
        .from('users')
        .select('id, organization_id, role')
        .eq('id', userIdToDelete)
        .single();

      if (userError || !userToDelete) {
        res.status(404).json({ success: false, error: 'User to delete not found' });
        return;
      }

      const orgId = userToDelete.organization_id;
      if (!orgId) {
        res.status(400).json({ success: false, error: 'User to delete must belong to an organization' });
        return;
      }

      // Check hierarchy/role access permissions (same as deleteAndTransferUser)
      const customReq = req as CustomRequest;
      const reqRole = customReq.userRole;
      const reqUserId = customReq.userId;

      if (reqRole !== 'administrator') {
        if (reqRole === 'organization') {
          if (customReq.organizationId !== orgId) {
            res.status(403).json({ success: false, error: 'Forbidden: Cannot delete user from another organization' });
            return;
          }
        } else if (reqRole === 'manager') {
          // Verify that userIdToDelete is a descendant of the manager reqUserId
          const { data: closureData, error: closureError } = await supabase
            .from('reporting_closure')
            .select('descendant_id')
            .eq('ancestor_id', reqUserId)
            .eq('descendant_id', userIdToDelete)
            .eq('organization_id', orgId)
            .single();

          if (closureError || !closureData) {
            res.status(403).json({ success: false, error: 'Forbidden: You can only delete users reporting to you' });
            return;
          }
        } else {
          res.status(403).json({ success: false, error: 'Forbidden: Insufficient permissions to delete users' });
          return;
        }
      }

      // 2. Clear remaining user references that block deletion in call_logs
      const { error: callLogsError } = await supabase
        .from('call_logs')
        .update({ agent_id: null })
        .eq('agent_id', userIdToDelete);

      if (callLogsError) {
        throw new Error(`Failed to unassign call logs: ${callLogsError.message}`);
      }

      // 3. Delete documents uploaded by this user
      const { error: docsError } = await supabase
        .from('hrms_documents')
        .delete()
        .eq('uploaded_by', userIdToDelete);

      if (docsError) {
        throw new Error(`Failed to delete user documents: ${docsError.message}`);
      }

      // 4. Permanently delete the user
      const { error: deleteError } = await supabase
        .from('users')
        .delete()
        .eq('id', userIdToDelete);

      if (deleteError) {
        throw new Error(`Failed to delete user: ${deleteError.message}`);
      }

      // 5. Rebuild closure tree
      await ReportingClosureService.rebuildForOrganization(orgId);

      res.json({ success: true });
    } catch (error) {
      console.error('[UserController] Error in deleteUser:', error);
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}
