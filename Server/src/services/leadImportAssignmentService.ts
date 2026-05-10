import { supabase } from '../config/database.js'
import type { LeadAccessContext } from './leadAccess.js'
import { effectiveOrganizationId } from './leadAccess.js'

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

export class LeadImportAssignmentService {
  /**
   * Mirrors Client ImportLeads.assignLeadsToRule: bulk-assign imported leads using a rule algorithm.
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
      .select('rule_name, assignment_method, is_active')
      .eq('id', ruleId)
      .single()

    if (ruleError || !ruleData) {
      throw new Error('Rule not found')
    }
    if (ruleData.is_active === false) {
      throw new Error('Rule is inactive')
    }

    const { data: ruleAgents, error: agentsError } = await supabase
      .from('assignment_rule_agents')
      .select(
        `
        agent_id,
        assignment_order,
        users!assignment_rule_agents_agent_id_fkey(id, name, email, role, status, address, city, state)
      `
      )
      .eq('rule_id', ruleId)
      .eq('is_active', true)

    if (agentsError || !ruleAgents?.length) {
      throw new Error('No agents configured for this rule')
    }

    const validAgents = ruleAgents
      .filter((item: { users?: unknown }) => {
        const row = item as { users?: unknown }
        const user = Array.isArray(row.users) ? row.users[0] : row.users
        if (!user || typeof user !== 'object') return false
        const u = user as { role?: string; status?: string }
        const normalizedRole = (u.role || '').toLowerCase()
        const normalizedStatus = (u.status || 'active').toLowerCase()
        const isValidRole =
          normalizedRole === 'agent' ||
          normalizedRole === 'independent_agent' ||
          normalizedRole === 'channel_partner'
        return isValidRole && VALID_AGENT_STATUSES.has(normalizedStatus)
      })
      .map(
        (item: {
          agent_id: string
          assignment_order: number | null
          users?: unknown
        }) => {
          const user = Array.isArray(item.users) ? item.users[0] : item.users
          return {
            agent_id: item.agent_id,
            assignment_order: item.assignment_order || 0,
            user: user as { name: string; email?: string; address?: string | null; city?: string | null; state?: string | null }
          }
        }
      )

    if (!validAgents.length) {
      throw new Error('No valid active agents in rule')
    }

    validAgents.sort((a, b) => a.assignment_order - b.assignment_order)

    let maxOrder = 0
    validAgents.forEach((a) => {
      if (a.assignment_order > maxOrder) maxOrder = a.assignment_order
    })

    const { data: maxOrderData } = await supabase
      .from('assignment_rule_agents')
      .select('assignment_order')
      .eq('rule_id', ruleId)
      .order('assignment_order', { ascending: false })
      .limit(1)

    if (maxOrderData?.[0]?.assignment_order != null && maxOrderData[0].assignment_order > maxOrder) {
      maxOrder = maxOrderData[0].assignment_order
    }

    const maxOrderAgentIndex = validAgents.findIndex((a) => a.assignment_order === maxOrder)
    let nextAgentIndex = (maxOrderAgentIndex + 1) % validAgents.length
    const isLocationBased = ruleData.assignment_method === 'location_based'
    const locationRoundRobinMap = new Map<string, number>()

    const normalizeLocation = (value?: string | null) =>
      (value || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()

    const escapeRegExp = (value: string) => value.replace(/[.*+?^$()|[\]\\]/g, '\\$&')
    const wordBoundaryMatch = (value: string, text: string) =>
      value && text ? new RegExp(`\\b${escapeRegExp(value)}\\b`, 'i').test(text) : false

    const buildLeadParts = (lead: Record<string, unknown>) => ({
      city: normalizeLocation(lead.city as string),
      state: normalizeLocation(lead.state as string),
      street: normalizeLocation(lead.street as string)
    })

    const buildAgentParts = (agent: {
      user: { address?: string | null; city?: string | null; state?: string | null }
    }) => ({
      city: normalizeLocation(agent.user.city || ''),
      state: normalizeLocation(agent.user.state || ''),
      address: normalizeLocation(agent.user.address || '')
    })

    const locationMatches = (
      leadParts: { city: string; state: string; street: string },
      agentParts: { city: string; state: string; address: string }
    ) => {
      if (leadParts.city && agentParts.city) {
        if (leadParts.city === agentParts.city) return true
        return (
          wordBoundaryMatch(leadParts.city, agentParts.city) ||
          wordBoundaryMatch(agentParts.city, leadParts.city)
        )
      }
      if (leadParts.city && !agentParts.city && agentParts.address) {
        return wordBoundaryMatch(leadParts.city, agentParts.address)
      }
      if (!leadParts.city && leadParts.state && agentParts.state) {
        return leadParts.state === agentParts.state
      }
      if (!leadParts.city && !leadParts.state && leadParts.street && agentParts.address) {
        return wordBoundaryMatch(leadParts.street, agentParts.address)
      }
      return false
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
        .select('id, first_name, last_name, full_name, company, lead_source, phone, email, city, state, street, organization_id')
        .in('id', chunkIds)
        .eq('organization_id', organizationId)

      if (!leadsChunk?.length) continue

      const updatesForChunk: PromiseLike<unknown>[] = []

      for (const lead of leadsChunk) {
        let agent = validAgents[nextAgentIndex]
        if (isLocationBased) {
          const leadParts = buildLeadParts(lead as Record<string, unknown>)
          const locationKey = leadParts.city || leadParts.state || leadParts.street
          if (!locationKey) continue
          const matchingAgents = validAgents.filter((item) =>
            locationMatches(leadParts, buildAgentParts(item))
          )
          if (matchingAgents.length === 0) continue
          const sortedMatching = [...matchingAgents].sort((a, b) => {
            if (a.assignment_order !== b.assignment_order) return a.assignment_order - b.assignment_order
            return a.agent_id.localeCompare(b.agent_id)
          })
          const currentIndex = locationRoundRobinMap.get(locationKey) ?? 0
          agent = sortedMatching[currentIndex % sortedMatching.length]
          locationRoundRobinMap.set(locationKey, (currentIndex + 1) % sortedMatching.length)
        } else {
          nextAgentIndex = (nextAgentIndex + 1) % validAgents.length
        }

        if (!agent) continue

        updatesForChunk.push(
          supabase.from('leads').update({ assigned_to: agent.agent_id }).eq('id', lead.id)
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
          description: `Lead "${leadName}" was imported and assigned to ${agent.user.name} via rule "${ruleData.rule_name}"`,
          metadata: {
            assigned_to: agent.agent_id,
            assigned_to_name: agent.user.name,
            assigned_by: performedByUserId,
            assigned_by_name: performedByName,
            assignment_rule_id: ruleId,
            assignment_rule_name: ruleData.rule_name,
            imported: true
          }
        })

        const notif = notificationsMap.get(agent.agent_id) || {
          agentId: agent.agent_id,
          agentName: agent.user.name,
          count: 0
        }
        notif.count++
        notificationsMap.set(agent.agent_id, notif)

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

    const lastUsedIndex = (nextAgentIndex - 1 + validAgents.length) % validAgents.length
    const lastUsedAgent = validAgents[lastUsedIndex]
    const newMaxOrder = maxOrder >= 2100000000 ? 1 : maxOrder + 1

    if (lastUsedAgent) {
      await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: newMaxOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', lastUsedAgent.agent_id)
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
          assignment_timestamp: new Date().toISOString()
        }
      })
    )

    await Promise.allSettled(notificationPromises)

    return { assignedCount: assignedLeadIds.length, assignedLeadIds }
  }

  static resolveOrganizationIdForImport(ctx: LeadAccessContext): string | null {
    return resolveImportOrganizationId(ctx)
  }
}
