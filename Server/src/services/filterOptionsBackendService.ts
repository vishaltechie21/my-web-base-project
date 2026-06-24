import { supabase } from '../config/database.js'
import type { LeadAccessContext } from './leadAccess.js'
import { LeadAccessService } from './LeadAccessService.js'

export interface FilterOptions {
  lead_sources: string[]
  statuses: string[]
  priorities: string[]
  organizations: Array<{ id: string; name: string }>
  users: Array<{ id: string; name: string; email: string; role: string }>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyLeadsVisibility(q: any, ctx: LeadAccessContext, managerAssigneeIds: string[]): any {
  return LeadAccessService.applyLeadListVisibility(q, ctx, { managerAssigneeIds })
}

export class FilterOptionsBackendService {
  static async getAll(ctx: LeadAccessContext): Promise<FilterOptions> {
    let managerAssigneeIds: string[] = []
    if (ctx.userRole !== 'administrator' && ctx.userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
        ctx.userId,
        ctx.organizationId
      )
    }

    const [lead_sources, statuses, priorities, organizations, users] = await Promise.all([
      this.distinctColumn('lead_source', ctx, managerAssigneeIds),
      this.distinctColumn('status', ctx, managerAssigneeIds),
      this.distinctColumn('priority', ctx, managerAssigneeIds),
      this.getOrganizations(ctx),
      this.getUsers(ctx, managerAssigneeIds)
    ])

    return { lead_sources, statuses, priorities, organizations, users }
  }

  private static async distinctColumn(
    column: 'lead_source' | 'status' | 'priority',
    ctx: LeadAccessContext,
    managerAssigneeIds: string[]
  ): Promise<string[]> {
    const chunkSize = 1000
    const values = new Set<string>()
    let offset = 0
    let more = true
    while (more) {
      let q = supabase.from('leads').select(column).range(offset, offset + chunkSize - 1)
      q = applyLeadsVisibility(q, ctx, managerAssigneeIds)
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

  private static async getUsers(
    ctx: LeadAccessContext,
    managerAssigneeIds: string[]
  ): Promise<Array<{ id: string; name: string; email: string; role: string }>> {
    if (ctx.userRole === 'administrator') {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, role')
        .eq('status', 'active')
        .in('role', ['organization', 'manager', 'agent'])
        .order('name')
      if (error) {
        console.error('filter users', error)
        return []
      }
      return (data || []) as Array<{ id: string; name: string; email: string; role: string }>
    }

    if (ctx.userRole === 'organization') {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, role')
        .eq('status', 'active')
        .in('role', ['manager', 'agent'])
        .eq('organization_id', ctx.userId)
        .order('name')
      if (error) {
        console.error('filter users', error)
        return []
      }
      return (data || []) as Array<{ id: string; name: string; email: string; role: string }>
    }

    const teamIds = managerAssigneeIds.filter((id) => id !== ctx.userId)
    if (teamIds.length === 0) {
      return []
    }

    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role')
      .eq('status', 'active')
      .in('id', teamIds)
      .order('name')
    if (error) {
      console.error('filter users', error)
      return []
    }
    return (data || []) as Array<{ id: string; name: string; email: string; role: string }>
  }
}
