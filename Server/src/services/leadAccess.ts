import { supabase } from '../config/database.js'
import { LeadAccessService } from './LeadAccessService.js'

export type LeadAccessContext = {
  userId: string
  userRole: string
  /** From JWT; may be undefined for organization-role users (org id === userId). */
  organizationId?: string | null | undefined
  permissions?: string[] | null | undefined
}

export function effectiveOrganizationId(ctx: LeadAccessContext): string | null {
  if (ctx.userRole === 'organization') {
    return ctx.userId
  }
  return ctx.organizationId ?? null
}

/** @deprecated Use LeadAccessService.getManagerAgentIds */
export async function getManagerAgentIds(managerUserId: string): Promise<string[]> {
  return LeadAccessService.getManagerAgentIds(managerUserId)
}

export function assertCanViewLead(
  lead: { organization_id?: string | null; assigned_to?: string | null },
  ctx: LeadAccessContext,
  managerAgentIds?: string[]
): void {
  const assigneeIds =
    managerAgentIds && managerAgentIds.length > 0
      ? Array.from(new Set([ctx.userId, ...managerAgentIds]))
      : undefined;
  LeadAccessService.assertCanViewLead(lead, ctx, assigneeIds);
}

export async function verifyAgentVisibleToOrgOrManager(
  agentId: string,
  ctx: LeadAccessContext
): Promise<boolean> {
  return LeadAccessService.verifyAgentVisibleToOrgOrManager(agentId, ctx);
}
