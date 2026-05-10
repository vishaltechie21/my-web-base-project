import { supabase } from '../config/database.js'
import type { LeadAccessContext } from './leadAccess.js'
import { getManagerAgentIds } from './leadAccess.js'

export interface FilterOptions {
  lead_sources: string[]
  statuses: string[]
  priorities: string[]
  organizations: Array<{ id: string; name: string }>
  users: Array<{ id: string; name: string; email: string; role: string }>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyLeadsVisibility(q: any, ctx: LeadAccessContext, managerAgentIds: string[]): any {
  const { userRole, userId } = ctx
  if (userRole === 'administrator') return q
  if (userRole === 'organization') return q.eq('organization_id', userId)
  if (userRole === 'manager') {
    const allowed = [userId, ...managerAgentIds]
    return q.in('assigned_to', allowed)
  }
  if (userRole === 'agent' || userRole === 'independent_agent' || userRole === 'channel_partner') {
    return q.eq('assigned_to', userId)
  }
  return q.eq('id', '00000000-0000-0000-0000-000000000000')
}

export class FilterOptionsBackendService {
  static async getAll(ctx: LeadAccessContext): Promise<FilterOptions> {
    let managerAgentIds: string[] = []
    if (ctx.userRole === 'manager') {
      managerAgentIds = await getManagerAgentIds(ctx.userId)
    }

    const [lead_sources, statuses, priorities, organizations, users] = await Promise.all([
      this.distinctColumn('lead_source', ctx, managerAgentIds),
      this.distinctColumn('status', ctx, managerAgentIds),
      this.distinctColumn('priority', ctx, managerAgentIds),
      this.getOrganizations(ctx),
      this.getUsers(ctx)
    ])

    return { lead_sources, statuses, priorities, organizations, users }
  }

  private static async distinctColumn(
    column: 'lead_source' | 'status' | 'priority',
    ctx: LeadAccessContext,
    managerAgentIds: string[]
  ): Promise<string[]> {
    const chunkSize = 1000
    const values = new Set<string>()
    let offset = 0
    let more = true
    while (more) {
      let q = supabase.from('leads').select(column).range(offset, offset + chunkSize - 1)
      q = applyLeadsVisibility(q, ctx, managerAgentIds)
      if (column === 'lead_source') {
        q = q.not('lead_source', 'is', null).not('lead_source', 'eq', '')
      } else if (column === 'status') {
        q = q.not('status', 'is', null).not('status', 'eq', '')
      } else {
        q = q.not('priority', 'is', null).not('priority', 'eq', '')
      }
      const { data, error } = await q
      if (error) {
        console.error(`filter options ${column}`, error)
        break
      }
      if (!data?.length) {
        more = false
        break
      }
      for (const row of data as Record<string, string | null>[]) {
        const v = row[column]
        if (v) values.add(v)
      }
      offset += chunkSize
      more = data.length === chunkSize
    }
    return Array.from(values).sort()
  }

  private static async getOrganizations(ctx: LeadAccessContext): Promise<Array<{ id: string; name: string }>> {
    if (ctx.userRole !== 'administrator') {
      return []
    }
    const { data, error } = await supabase
      .from('users')
      .select('id, name')
      .eq('role', 'organization')
      .order('name')
    if (error) {
      console.error('filter orgs', error)
      return []
    }
    return data || []
  }

  private static async getUsers(ctx: LeadAccessContext): Promise<Array<{ id: string; name: string; email: string; role: string }>> {
    let q = supabase.from('users').select('id, name, email, role').eq('status', 'active')

    switch (ctx.userRole) {
      case 'administrator':
        q = q.in('role', ['organization', 'manager', 'agent'])
        break
      case 'organization':
        q = q.in('role', ['manager', 'agent']).eq('organization_id', ctx.userId)
        break
      case 'manager':
        q = q.eq('role', 'agent').eq('parent_id', ctx.userId)
        break
      case 'agent':
      case 'independent_agent':
      case 'channel_partner':
        return []
      default:
        return []
    }

    const { data, error } = await q.order('name')
    if (error) {
      console.error('filter users', error)
      return []
    }
    return (data || []) as Array<{ id: string; name: string; email: string; role: string }>
  }
}
