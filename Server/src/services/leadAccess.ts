import { supabase } from '../config/database.js'

export type LeadAccessContext = {
  userId: string
  userRole: string
  /** From JWT; may be undefined for organization-role users (org id === userId). */
  organizationId?: string | null | undefined
}

export function effectiveOrganizationId(ctx: LeadAccessContext): string | null {
  if (ctx.userRole === 'organization') {
    return ctx.userId
  }
  return ctx.organizationId ?? null
}

export async function getManagerAgentIds(managerUserId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .eq('parent_id', managerUserId)
    .eq('role', 'agent')

  if (error) throw error
  return data?.map((a) => a.id) || []
}

export function assertCanViewLead(
  lead: { organization_id?: string | null; assigned_to?: string | null },
  ctx: LeadAccessContext,
  managerAgentIds?: string[]
): void {
  const { userRole, userId } = ctx
  if (userRole === 'administrator') {
    return
  }
  if (userRole === 'organization') {
    if (lead.organization_id !== userId) {
      throw new Error('Unauthorized to access this lead')
    }
    return
  }
  if (userRole === 'manager') {
    const ids = managerAgentIds || []
    const assignedTo = lead.assigned_to as string | null
    if (!assignedTo || (!ids.includes(assignedTo) && assignedTo !== userId)) {
      throw new Error('Unauthorized to access this lead')
    }
    return
  }
  if (userRole === 'agent' || userRole === 'independent_agent' || userRole === 'channel_partner') {
    if (lead.assigned_to !== userId) {
      throw new Error('Unauthorized to access this lead')
    }
    return
  }
  if (userRole === 'other') {
    if (lead.organization_id !== (ctx.organizationId ?? null)) {
      throw new Error('Unauthorized to access this lead')
    }
    return
  }
  throw new Error('Unauthorized to access this lead')
}

export async function verifyAgentVisibleToOrgOrManager(
  agentId: string,
  ctx: LeadAccessContext
): Promise<boolean> {
  const { userRole, userId } = ctx
  if (userRole === 'organization') {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('id', agentId)
      .eq('organization_id', userId)
      .maybeSingle()
    if (error) return false
    return Boolean(data)
  }
  if (userRole === 'manager') {
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('id', agentId)
      .eq('parent_id', userId)
      .eq('role', 'agent')
      .maybeSingle()
    if (error) return false
    return Boolean(data)
  }
  return false
}
