import { supabase } from '../config/database.js';
import { HierarchyService } from '../authorization/HierarchyService.js';
import type { AuthContext } from '../authorization/types.js';
import { resolveLeadVisibilityTier } from '../authorization/leadScopeAuthorization.js';
import {
  userCanInitiateLeadAssignment,
  userHasAssignLeadPermission,
} from '../authorization/leadAuthorization.js';
import type { LeadAccessContext } from './leadAccess.js';
import { effectiveOrganizationId } from './leadAccess.js';

/**
 * Phase 2 lead visibility — shared by LeadsService and LeadsPageService.
 * Uses reporting_closure when available, falls back to parent_id (legacy).
 */
export class LeadAccessService {
  static async getManagerVisibleAssigneeIds(
    managerUserId: string,
    organizationId?: string | null
  ): Promise<string[]> {
    const orgId = organizationId ?? null;
    let descendantIds: string[] = [];

    if (orgId) {
      descendantIds = await HierarchyService.getVisibleTeamUserIds(orgId, managerUserId);
    } else {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', managerUserId);

      if (!error && data) {
        descendantIds = data.map((row) => String(row.id));
      }
    }

    return Array.from(new Set([managerUserId, ...descendantIds]));
  }

  /** @deprecated Use getManagerVisibleAssigneeIds — kept for callers still using the old name. */
  static async getManagerAgentIds(managerUserId: string, organizationId?: string | null): Promise<string[]> {
    const visible = await this.getManagerVisibleAssigneeIds(managerUserId, organizationId);
    return visible.filter((id) => id !== managerUserId);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static applyLeadListVisibility(query: any, ctx: LeadAccessContext, options?: {
    managerAssigneeIds?: string[] | undefined;
    agentViewId?: string | null | undefined;
  }): any {
    const { userRole, userId } = ctx;
    const agentViewId = options?.agentViewId ?? null;
    const managerIds = options?.managerAssigneeIds ?? [];

    if (userRole === 'administrator') {
      return query;
    }
    if (userRole === 'organization') {
      if (agentViewId) {
        return query.eq('assigned_to', agentViewId);
      }
      const orgId = effectiveOrganizationId(ctx);
      if (orgId) {
        return query.eq('organization_id', orgId);
      }
      return query;
    }

    // Restriction for below-level users who have assign_lead but not access_leads/access_leads_readonly
    const hasFullAccess = ctx.permissions?.includes('access_leads') || ctx.permissions?.includes('access_leads_readonly');
    if (!hasFullAccess && ctx.permissions?.includes('assign_lead')) {
      return query.eq('assigned_to', userId);
    }

    const allowed = managerIds.length > 0 ? managerIds : [userId];

    if (agentViewId) {
      if (allowed.includes(agentViewId)) {
        return query.eq('assigned_to', agentViewId);
      }
      return query.eq('id', '00000000-0000-0000-0000-000000000000');
    }

    if (allowed.length === 1) {
      return query.eq('assigned_to', userId);
    }

    return query.in('assigned_to', allowed);
  }

  /** Permission-aware list visibility (Phase 2). Falls back to legacy role rules when tier matches. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static async applyLeadListVisibilityFromAuth(
    query: any,
    authCtx: AuthContext,
    leadCtx: LeadAccessContext,
    options?: {
      managerAssigneeIds?: string[];
      agentViewId?: string | null;
    }
  ): Promise<any> {
    const tier = await resolveLeadVisibilityTier(authCtx);
    if (tier === 'platform') {
      return query;
    }
    if (tier === 'organization') {
      const agentViewId = options?.agentViewId ?? null;
      if (agentViewId) {
        return query.eq('assigned_to', agentViewId);
      }
      const orgId = effectiveOrganizationId(leadCtx);
      if (orgId) {
        return query.eq('organization_id', orgId);
      }
      return query;
    }
    return this.applyLeadListVisibility(query, leadCtx, options);
  }

  static assertCanViewLead(
    lead: { organization_id?: string | null; assigned_to?: string | null },
    ctx: LeadAccessContext,
    managerAssigneeIds?: string[]
  ): void {
    const { userRole, userId } = ctx;

    if (userRole === 'administrator') {
      return;
    }
    if (userRole === 'organization') {
      if (lead.organization_id !== userId) {
        throw new Error('Unauthorized to access this lead');
      }
      return;
    }


    // Restriction for below-level users who have assign_lead but not access_leads/access_leads_readonly
    const hasFullAccess = ctx.permissions?.includes('access_leads') || ctx.permissions?.includes('access_leads_readonly');
    if (!hasFullAccess && ctx.permissions?.includes('assign_lead')) {
      if (lead.assigned_to !== userId) {
        throw new Error('Unauthorized to access this lead');
      }
      return;
    }

    const allowed = managerAssigneeIds && managerAssigneeIds.length > 0
      ? managerAssigneeIds
      : [userId];
    const assignedTo = lead.assigned_to as string | null;
    if (!assignedTo || !allowed.includes(assignedTo)) {
      throw new Error('Unauthorized to access this lead');
    }
  }

  static async verifyAgentVisibleToOrgOrManager(
    agentId: string,
    ctx: LeadAccessContext
  ): Promise<boolean> {
    const { userRole, userId } = ctx;

    if (userRole === 'organization') {
      const { data, error } = await supabase
        .from('users')
        .select('id')
        .eq('id', agentId)
        .eq('organization_id', userId)
        .maybeSingle();
      return !error && Boolean(data);
    }

    const visible = await this.getManagerVisibleAssigneeIds(userId, ctx.organizationId);
    return visible.includes(agentId);
  }

  static async assertCanAssignLeadTo(
    assignee: {
      id: string;
      role: string;
      organization_id: string | null;
      parent_id?: string | null;
      permissions?: string[] | null;
    },
    ctx: LeadAccessContext,
    leadOrganizationId?: string | null
  ): Promise<void> {
    const { userRole, userId } = ctx;
    const assigneePermissions = assignee.permissions ?? null;

    if (!userHasAssignLeadPermission(assigneePermissions)) {
      throw new Error('Assignee must have Assign Lead permission');
    }

    if (assignee.role === 'organization') {
      const perms = Array.isArray(assigneePermissions) ? assigneePermissions : [];
      if (!perms.includes('assign_leads_to_organization') || perms.includes('assign_leads_to_organization:false')) {
        throw new Error('Leads cannot be assigned to this Organization');
      }
    }

    const leadOrgId = leadOrganizationId ?? effectiveOrganizationId(ctx);

    if (userRole === 'organization') {
      if (assignee.organization_id !== userId) {
        throw new Error('You can only assign to users in your organization');
      }
      return;
    }

    if (userRole === 'administrator') {
      if (leadOrgId && assignee.organization_id !== leadOrgId) {
        throw new Error('Assignee must belong to the lead organization');
      }
      return;
    }

    if (!userCanInitiateLeadAssignment(ctx.permissions)) {
      throw new Error('Forbidden: Insufficient permissions to assign leads');
    }

    if (!leadOrgId || assignee.organization_id !== leadOrgId) {
      throw new Error('Assignee must belong to the same organization');
    }

    const isInSubtree = await HierarchyService.isVisibleTeamMember(leadOrgId, userId, assignee.id);
    if (!isInSubtree) {
      throw new Error('You can only assign to users in your visible team');
    }
  }
}
