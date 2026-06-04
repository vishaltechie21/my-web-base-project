import { supabase } from '../config/database.js'
import type { LeadAccessContext } from './leadAccess.js'
import { effectiveOrganizationId } from './leadAccess.js'
import { AssignmentService } from './assignmentService.js'

const VALID_AGENT_STATUSES = new Set(['active', 'available', 'pending'])

function resolveImportOrganizationId(ctx: LeadAccessContext): string | null {
  if (ctx.userRole === 'organization') return ctx.userId
  return effectiveOrganizationId(ctx)
}

async function assertRuleInOrganization(ruleId: string, organizationId: string): Promise<void> {
  const { data, error } = await supabase
    .from('assignment_rules')
    .select('id, organization_id')
    .eq('id', ruleId)
    .single()
  if (error || !data) throw new Error('Assignment rule not found')
  if (data.organization_id !== organizationId) {
    throw new Error('Assignment rule does not belong to this organization')
  }
}

async function assertCanAssignImportedLeads(ctx: LeadAccessContext, organizationId: string): Promise<void> {
  if (ctx.userRole === 'administrator') return
  if (ctx.userRole === 'organization' && organizationId === ctx.userId) return
  if (
    (ctx.userRole === 'manager' || ctx.userRole === 'agent' || ctx.userRole === 'channel_partner') &&
    ctx.organizationId === organizationId
  ) {
    return
  }
  throw new Error('Unauthorized to assign leads for this organization')
}

interface RuleAgentRow {
  agent_id: string
  users?: unknown
}

function extractAgentName(users: unknown): string {
  const user = Array.isArray(users) ? users[0] : users
  if (!user || typeof user !== 'object') return 'Unknown Agent'
  const name = (user as { name?: string }).name
  return name?.trim() || 'Unknown Agent'
}

function isValidRuleAgent(item: RuleAgentRow): boolean {
  const user = Array.isArray(item.users) ? item.users[0] : item.users
  if (!user || typeof user !== 'object') return false
  const u = user as { role?: string; status?: string }
  const normalizedRole = (u.role || '').toLowerCase()
  const normalizedStatus = (u.status || 'active').toLowerCase()
  const isValidRole =
    normalizedRole === 'agent' ||
    normalizedRole === 'independent_agent' ||
    normalizedRole === 'channel_partner'
  return isValidRole && VALID_AGENT_STATUSES.has(normalizedStatus)
}

export class LeadImportAssignmentService {
  /**
   * Bulk-assign imported leads using AssignmentService (same algorithms as integrations).
   */
  static async assignImportedLeadsToRule(params: {
    ctx: LeadAccessContext
    organizationId: string
    leadIds: string[]
    ruleId: string
    performedByUserId: string
    performedByName: string
  }): Promise<{ assignedCount: number; assignedLeadIds: string[] }> {
    const { ctx, organizationId, leadIds, ruleId, performedByUserId, performedByName } = params
    if (!leadIds.length) return { assignedCount: 0, assignedLeadIds: [] }

    await assertCanAssignImportedLeads(ctx, organizationId)
    await assertRuleInOrganization(ruleId, organizationId)

    const { data: ruleData, error: ruleError } = await supabase
      .from('assignment_rules')
      .select('rule_name, is_active, assignment_target')
      .eq('id', ruleId)
      .single()

    if (ruleError || !ruleData) {
      throw new Error('Rule not found')
    }
    if (ruleData.is_active === false) {
      throw new Error('Rule is inactive')
    }
    if (ruleData.assignment_target === 'job_application') {
      throw new Error(
        'This rule is for job applications. Use recruitment workflows to assign applications.'
      )
    }

    const { data: ruleAgents, error: agentsError } = await supabase
      .from('assignment_rule_agents')
      .select(
        `
        agent_id,
        users!assignment_rule_agents_agent_id_fkey(id, name, role, status)
      `
      )
      .eq('rule_id', ruleId)
      .eq('is_active', true)

    if (agentsError || !ruleAgents?.length) {
      throw new Error('No agents configured for this rule')
    }

    const agentNameById = new Map<string, string>()
    for (const item of ruleAgents as RuleAgentRow[]) {
      if (!isValidRuleAgent(item)) continue
      agentNameById.set(item.agent_id, extractAgentName(item.users))
    }

    if (agentNameById.size === 0) {
      throw new Error('No valid active agents in rule')
    }

    const timelineEvents: Record<string, unknown>[] = []
    const notificationsMap = new Map<
      string,
      {
        agentId: string
        agentName: string
        count: number
      }
    >()

    const CHUNK_SIZE = 50
    const assignedLeadIds: string[] = []

    for (let i = 0; i < leadIds.length; i += CHUNK_SIZE) {
      const chunkIds = leadIds.slice(i, i + CHUNK_SIZE)

      const { data: leadsChunk } = await supabase
        .from('leads')
        .select(
          'id, first_name, last_name, full_name, company, lead_source, phone, email, city, state, street, organization_id'
        )
        .in('id', chunkIds)
        .eq('organization_id', organizationId)

      if (!leadsChunk?.length) continue

      const updatesForChunk: PromiseLike<unknown>[] = []

      for (const lead of leadsChunk) {
        const assignedAgentId = await AssignmentService.assignLeadToRule(
          lead as Record<string, unknown>,
          organizationId,
          ruleId
        )

        if (!assignedAgentId) continue

        const agentName = agentNameById.get(assignedAgentId) ?? 'Unknown Agent'

        updatesForChunk.push(
          supabase.from('leads').update({ assigned_to: assignedAgentId }).eq('id', lead.id)
        )

        const leadName =
          lead.full_name ||
          `${lead.first_name || ''} ${lead.last_name || ''}`.trim() ||
          'Unknown Lead'
        timelineEvents.push({
          lead_id: lead.id,
          organization_id: organizationId,
          event_type: 'assignment',
          event_subtype: 'lead_assigned',
          title: 'Lead Created & Assigned',
          description: `Lead "${leadName}" was imported and assigned to ${agentName} via rule "${ruleData.rule_name}"`,
          metadata: {
            assigned_to: assignedAgentId,
            assigned_to_name: agentName,
            assigned_by: performedByUserId,
            assigned_by_name: performedByName,
            assignment_rule_id: ruleId,
            assignment_rule_name: ruleData.rule_name,
            imported: true,
          },
        })

        const notif = notificationsMap.get(assignedAgentId) || {
          agentId: assignedAgentId,
          agentName,
          count: 0,
        }
        notif.count++
        notificationsMap.set(assignedAgentId, notif)

        assignedLeadIds.push(lead.id)
      }

      await Promise.all(updatesForChunk)
    }

    if (timelineEvents.length > 0) {
      const TIMELINE_CHUNK = 100
      for (let j = 0; j < timelineEvents.length; j += TIMELINE_CHUNK) {
        await supabase.from('timeline_events').insert(timelineEvents.slice(j, j + TIMELINE_CHUNK))
      }
    }

    const notificationPromises = Array.from(notificationsMap.values()).map((data) =>
      supabase.from('notifications').insert({
        user_id: data.agentId,
        organization_id: organizationId,
        title: 'New Leads Assigned',
        body: `You have been assigned ${data.count} new leads via bulk import.`,
        type: 'lead_assigned',
        action_type: 'bulk_assignment',
        metadata: {
          count: data.count,
          assigned_by: performedByName,
          assignment_timestamp: new Date().toISOString(),
        },
      })
    )

    await Promise.allSettled(notificationPromises)

    return { assignedCount: assignedLeadIds.length, assignedLeadIds }
  }

  static resolveOrganizationIdForImport(ctx: LeadAccessContext): string | null {
    return resolveImportOrganizationId(ctx)
  }
}
