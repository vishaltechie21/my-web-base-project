import { UserService } from '@shared/api/userService'
import { bulkAssignLeadsApi, fetchLeadsPageList } from '@shared/api/leadsServerApi'
import { mapToCrmUserProfile, type CrmUserProfile } from '@shared/types/user'

/**
 * The team of an organization and its leads, read and changed through the server.
 * The browser's own database connection is not allowed to see these tables.
 */

const LEADS_PER_REQUEST = 100

export async function listTeam(organizationId: string): Promise<CrmUserProfile[]> {
  const users = await UserService.listUsers({ organization_id: organizationId })
  return users.map((user) => mapToCrmUserProfile(user)).filter((user): user is CrmUserProfile => user !== null)
}

export const agentsOf = (team: CrmUserProfile[], managerId: string) =>
  team.filter((user) => user.role === 'agent' && user.parent_id === managerId)

/** Agents of a manager who may be given leads. */
export const agentsTakingLeads = (team: CrmUserProfile[], managerId: string) =>
  agentsOf(team, managerId).filter((agent) => agent.status === 'active' && agent.permissions?.includes('assign_lead'))

export async function leadsOfAgent<Lead>(agentId: string): Promise<Lead[]> {
  return (await fetchLeadsPageList(agentId)).leads as Lead[]
}

/** Leads of the organization that nobody works on yet. */
export async function unassignedLeads<Lead>(organizationId: string, limit: number): Promise<Lead[]> {
  const { leads } = await fetchLeadsPageList()
  return (leads as Array<{ organization_id: string | null; assigned_to: string | null }>)
    .filter((lead) => lead.organization_id === organizationId && !lead.assigned_to)
    .slice(0, limit) as Lead[]
}

/** Gives each lead (key) to an agent (value). */
export async function assignLeads(agentByLead: Record<string, string>): Promise<void> {
  const leadsByAgent = new Map<string, string[]>()
  for (const [leadId, agentId] of Object.entries(agentByLead)) {
    leadsByAgent.set(agentId, [...(leadsByAgent.get(agentId) ?? []), leadId])
  }
  for (const [agentId, leadIds] of leadsByAgent) {
    for (let from = 0; from < leadIds.length; from += LEADS_PER_REQUEST) {
      await bulkAssignLeadsApi(leadIds.slice(from, from + LEADS_PER_REQUEST), agentId)
    }
  }
}
