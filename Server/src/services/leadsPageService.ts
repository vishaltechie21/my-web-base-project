import { supabase } from '../config/database.js'
import type { LeadAccessContext } from './leadAccess.js'
import { effectiveOrganizationId } from './leadAccess.js'
import { LeadAccessService } from './LeadAccessService.js'
import { LeadSourceTrackingService } from './leadSourceTrackingService.js'

const LEAD_SELECT = `
  *,
  organization:users!leads_organization_id_fkey(name, email),
  assigned_user:users!leads_assigned_to_fkey(name, email)
`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyVisibilityToQuery(query: any, ctx: LeadAccessContext, managerAssigneeIds: string[], agentViewId?: string | null): any {
  return LeadAccessService.applyLeadListVisibility(query, ctx, {
    managerAssigneeIds,
    agentViewId,
  })
}

export class LeadsPageService {
  static async fetchPageLeads(
    ctx: LeadAccessContext,
    agentViewId?: string | null
  ): Promise<{ leads: unknown[]; organizations: { id: string; name: string }[] }> {
    const { userRole, userId } = ctx
    if (agentViewId && userRole !== 'administrator') {
      const ok = await LeadAccessService.verifyAgentVisibleToOrgOrManager(agentViewId, ctx)
      if (!ok) {
        throw new Error('Agent not found')
      }
    }

    let managerAssigneeIds: string[] = []
    if (userRole !== 'administrator' && userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
        userId,
        ctx.organizationId
      )
    }

    const chunkSize = 1000
    const allLeads: unknown[] = []
    let offset = 0
    let hasMore = true

    while (hasMore) {
      let q = supabase.from('leads').select(LEAD_SELECT).order('created_at', { ascending: false })
      if (userRole === 'administrator' && !agentViewId) {
        // no filter
      } else {
        q = applyVisibilityToQuery(q, ctx, managerAssigneeIds, agentViewId)
      }
      const { data, error } = await q.range(offset, offset + chunkSize - 1)
      if (error) throw error
      if (data && data.length > 0) {
        allLeads.push(...data)
        offset += chunkSize
        hasMore = data.length === chunkSize
      } else {
        hasMore = false
      }
    }

    let organizations: { id: string; name: string }[] = []
    if (userRole === 'administrator') {
      const { data: orgData, error: orgError } = await supabase
        .from('users')
        .select('id, name')
        .eq('role', 'organization')
        .order('name')
      if (!orgError && orgData) {
        organizations = orgData
      }
    }

    const leadsWithTracking = await LeadSourceTrackingService.attachTrackingToLeads(
      allLeads as Record<string, unknown>[]
    )

    return { leads: leadsWithTracking, organizations }
  }

  static async getAssignableUsersForLeadsList(
    ctx: LeadAccessContext,
    forOrganizationId?: string | null
  ): Promise<
    { id: string; name: string; email: string; role: string; organization_id: string | null; phone?: string | null }[]
  > {
    const { userRole, userId } = ctx

    let q = supabase
      .from('users')
      .select('id, name, email, role, organization_id, phone')
      .eq('status', 'active')
      .contains('permissions', ['assign_lead'])
      .order('name')

    const orgId =
      userRole === 'organization' ? userId : (ctx.organizationId ?? null)

    if (userRole === 'organization') {
      q = q.eq('organization_id', userId)
    } else if (userRole === 'administrator') {
      if (forOrganizationId) {
        q = q.eq('organization_id', forOrganizationId)
      }
    } else if (orgId) {
      const descendantIds = await LeadAccessService.getManagerVisibleAssigneeIds(userId, orgId)
      if (descendantIds.length === 0) {
        return []
      }
      q = q.in('id', descendantIds)
    } else {
      return []
    }

    const { data, error } = await q
    if (error) throw error
    return (data || []) as {
      id: string
      name: string
      email: string
      role: string
      organization_id: string | null
      phone?: string | null
    }[]
  }

  static async getUserForAssignmentLookup(
    ctx: LeadAccessContext,
    targetUserId: string
  ): Promise<{
    id: string
    name: string
    email: string
    role: string
    organization_id: string | null
    phone?: string | null
    profile_type?: string | null
    agent_type?: string | null
    preferences?: Record<string, unknown> | null
  }> {
    const { data: target, error } = await supabase
      .from('users')
      .select(
        'id, name, email, role, organization_id, phone, status, parent_id, profile_type, agent_type, preferences'
      )
      .eq('id', targetUserId)
      .single()

    if (error || !target) {
      throw new Error('User not found')
    }
    if ((target.status || 'active').toLowerCase() !== 'active') {
      throw new Error('User not found')
    }

    const t = target as {
      id: string
      name: string
      email: string
      role: string
      organization_id: string | null
      phone?: string | null
      parent_id?: string | null
      profile_type?: string | null
      agent_type?: string | null
      preferences?: Record<string, unknown> | null
    }

    const buildResult = () => ({
      id: t.id,
      name: t.name,
      email: t.email,
      role: t.role,
      organization_id: t.organization_id,
      phone: t.phone ?? null,
      profile_type: t.profile_type ?? null,
      agent_type: t.agent_type ?? null,
      preferences: t.preferences ?? null
    })

    if (ctx.userId === targetUserId) {
      return buildResult()
    }

    if (ctx.userRole === 'organization') {
      if (t.organization_id !== ctx.userId) {
        throw new Error('Forbidden')
      }
    } else if (ctx.userRole === 'manager' || ctx.userRole === 'channel_partner') {
      await LeadAccessService.assertCanAssignLeadTo(
        { id: t.id, role: t.role, organization_id: t.organization_id, parent_id: t.parent_id ?? null },
        ctx
      )
    } else if (ctx.userRole === 'administrator') {
      // administrators may look up assignees across orgs
    } else {
      await LeadAccessService.assertCanAssignLeadTo(
        { id: t.id, role: t.role, organization_id: t.organization_id, parent_id: t.parent_id ?? null },
        ctx
      )
    }

    return buildResult()
  }

  static async getAgentRowForView(
    agentId: string,
    ctx: LeadAccessContext
  ): Promise<{ id: string; name: string; email: string; role: string } | null> {
    const visible = await LeadAccessService.verifyAgentVisibleToOrgOrManager(agentId, ctx)
    if (!visible) {
      return null
    }

    const { data, error } = await supabase
      .from('users')
      .select('id, name, email, role')
      .eq('id', agentId)
      .maybeSingle()

    if (error || !data) return null
    return data as { id: string; name: string; email: string; role: string }
  }

  static async fetchTotalLeadCount(ctx: LeadAccessContext, agentViewId?: string | null): Promise<number> {
    let managerAssigneeIds: string[] = []
    if (ctx.userRole !== 'administrator' && ctx.userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
        ctx.userId,
        ctx.organizationId
      )
    }
    let q = supabase
      .from('leads')
      .select('id', { count: 'exact', head: true })
      .or('is_deal.is.null,is_deal.eq.false')

    if (agentViewId && ctx.userRole !== 'administrator') {
      q = q.eq('assigned_to', agentViewId)
    } else if (ctx.userRole === 'administrator') {
      // all
    } else {
      q = applyVisibilityToQuery(q, ctx, managerAssigneeIds, null)
    }

    const { count, error } = await q
    if (error) throw error
    return count || 0
  }

  static async fetchStatusCounts(
    ctx: LeadAccessContext,
    agentViewId?: string | null
  ): Promise<{ notContacted: number; contacted: number; other: number }> {
    let managerAssigneeIds: string[] = []
    if (ctx.userRole !== 'administrator' && ctx.userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
        ctx.userId,
        ctx.organizationId
      )
    }

    const buildBase = () => {
      let q = supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .or('is_deal.is.null,is_deal.eq.false')
      if (agentViewId && ctx.userRole !== 'administrator') {
        q = q.eq('assigned_to', agentViewId)
      } else if (ctx.userRole === 'administrator') {
        // all
      } else {
        q = applyVisibilityToQuery(q, ctx, managerAssigneeIds, null)
      }
      return q
    }

    const buildStatus = (statusFilter: 'Not Contacted' | 'Contacted' | 'Other') => {
      let q = buildBase()
      if (statusFilter === 'Not Contacted') {
        q = q.eq('status', 'Not Contacted')
      } else if (statusFilter === 'Contacted') {
        q = q.eq('status', 'Contacted')
      } else {
        q = q.or('status.is.null,status.neq.Not Contacted').or('status.is.null,status.neq.Contacted')
      }
      return q
    }

    const [notContactedResult, contactedResult, otherResult] = await Promise.all([
      buildStatus('Not Contacted'),
      buildStatus('Contacted'),
      buildStatus('Other')
    ])

    return {
      notContacted: notContactedResult.error ? 0 : notContactedResult.count || 0,
      contacted: contactedResult.error ? 0 : contactedResult.count || 0,
      other: otherResult.error ? 0 : otherResult.count || 0
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  static applyDashboardFilters(
    query: any,
    params: {
      statusFilter: string
      organizationFilter: string
      leadSourceFilter: string
    }
  ): any {
    let q: any = query
    const { statusFilter, organizationFilter, leadSourceFilter } = params

    if (statusFilter === 'deals') {
      q = q.eq('is_deal', true)
    } else if (statusFilter && statusFilter !== 'all' && statusFilter !== '') {
      if (statusFilter === 'Other') {
        q = q
          .or('is_deal.is.null,is_deal.eq.false')
          .or('status.is.null,status.neq.Not Contacted')
          .or('status.is.null,status.neq.Contacted')
      } else {
        q = q.eq('status', statusFilter).or('is_deal.is.null,is_deal.eq.false')
      }
    } else {
      q = q.or('is_deal.is.null,is_deal.eq.false')
    }

    if (organizationFilter && organizationFilter !== 'all') {
      q = q.eq('organization_id', organizationFilter)
    }

    if (leadSourceFilter && leadSourceFilter !== 'all') {
      if (leadSourceFilter === 'Website') {
        q = q.eq('ad_platform', 'website')
      } else if (leadSourceFilter === 'Google') {
        q = q
          .or('lead_source.ilike.%google%,lead_source.ilike.%ads%')
          .not('lead_source', 'ilike', '%facebook%')
          .not('lead_source', 'ilike', '%meta%')
      } else if (leadSourceFilter === 'Meta') {
        q = q.or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%')
      } else if (leadSourceFilter === 'Manual Entry') {
        q = q.or(
          'lead_source.ilike.%chat%,lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research'
        )
      } else if (leadSourceFilter === 'Excel Import') {
        q = q.or(
          'lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%'
        )
      } else if (leadSourceFilter === 'Other') {
        q = q.neq('ad_platform', 'website')
        q = q.not('lead_source', 'eq', 'Google')
        q = q.not('lead_source', 'eq', 'Meta')
        q = q.not('lead_source', 'ilike', '%ivrwale%')
        q = q.not('lead_source', 'ilike', '%ivrwala%')
        q = q.not('lead_source', 'ilike', '%ivr wale%')
        q = q.not('lead_source', 'ilike', '%ivr wala%')
        q = q.not('lead_source', 'ilike', '%housing%')
        q = q.not('lead_source', 'ilike', '%manual%')
        q = q.not('lead_source', 'eq', 'Manual Entry')
        q = q.not('lead_source', 'eq', 'Cold Call')
        q = q.not('lead_source', 'eq', 'External Referral')
        q = q.not('lead_source', 'eq', 'Web Research')
        q = q.not('lead_source', 'ilike', '%chat%')
        q = q.not('lead_source', 'ilike', '%excel import%')
        q = q.not('lead_source', 'ilike', '%import%')
        q = q.not('lead_source', 'ilike', '%excel%')
        q = q.not('lead_source', 'ilike', '%csv%')
        q = q.not('lead_source', 'ilike', '%upload%')
      } else if (leadSourceFilter === 'Tata Tele' || leadSourceFilter === 'IVRWale') {
        q = q.or('lead_source.ilike.%ivrwale%,lead_source.ilike.%ivrwala%,lead_source.ilike.%ivr wale%,lead_source.ilike.%ivr wala%')
        q = q.not('description', 'ilike', '%callerdesk%')
        q = q.not('lead_source', 'ilike', '%callerdesk%')
        q = q.not('id', 'ilike', 'cd_%')
      } else if (leadSourceFilter === 'CallerDesk') {
        q = q.or('lead_source.ilike.%callerdesk%,description.ilike.%callerdesk%,id.ilike.cd_%')
      } else if (leadSourceFilter === 'Housing' || leadSourceFilter === 'Housing.com') {
        q = q.or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%')
        q = q.neq('ad_platform', 'website')
      }
    }

    return q
  }

  static async fetchFilteredCount(
    ctx: LeadAccessContext,
    params: {
      statusFilter: string
      organizationFilter: string
      leadSourceFilter: string
      agentViewId?: string | null
    }
  ): Promise<number> {
    let managerAssigneeIds: string[] = []
    if (ctx.userRole !== 'administrator' && ctx.userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
        ctx.userId,
        ctx.organizationId
      )
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let q: any = supabase.from('leads').select('id', { count: 'exact', head: true })

    if (params.agentViewId && ctx.userRole !== 'administrator') {
      q = q.eq('assigned_to', params.agentViewId)
    } else if (ctx.userRole === 'administrator') {
      // all
    } else {
      q = applyVisibilityToQuery(q, ctx, managerAssigneeIds, null)
    }

    q = this.applyDashboardFilters(q, params)

    const { count, error } = await q
    if (error) throw error
    return count || 0
  }

  static async checkDuplicatePhones(
    organizationId: string,
    phones: string[],
    ctx: LeadAccessContext
  ): Promise<Map<string, unknown>> {
    const phoneMap = new Map<string, unknown>()
    if (!organizationId || phones.length === 0) return phoneMap

    if (ctx.userRole === 'administrator') {
      // may check any org
    } else if (ctx.userRole === 'organization' && organizationId !== ctx.userId) {
      throw new Error('Unauthorized')
    } else if (
      (ctx.userRole === 'manager' || ctx.userRole === 'agent' || ctx.userRole === 'channel_partner') &&
      organizationId !== (ctx.organizationId || '')
    ) {
      throw new Error('Unauthorized')
    }

    const CHUNK = 50
    for (let i = 0; i < phones.length; i += CHUNK) {
      const chunk = phones.slice(i, i + CHUNK)
      const { data, error } = await supabase
        .from('leads')
        .select(
          `
        id,
        full_name,
        phone,
        email,
        assigned_user:users!leads_assigned_to_fkey(name, email)
      `
        )
        .eq('organization_id', organizationId)
        .in('phone', chunk)

      if (error) {
        console.error('duplicate check error', error)
        continue
      }
      for (const lead of data || []) {
        const row = lead as {
          phone: string | null
          assigned_user?: unknown
          id: string
          full_name: string | null
          email: string | null
        }
        if (!row.phone) continue
        let assignedUser = null
        if (row.assigned_user) {
          const user = Array.isArray(row.assigned_user) ? row.assigned_user[0] : row.assigned_user
          if (user && typeof user === 'object' && 'name' in user) {
            const u = user as { name: string; email: string | null }
            assignedUser = { name: u.name, email: u.email }
          }
        }
        phoneMap.set(row.phone, {
          id: row.id,
          full_name: row.full_name,
          phone: row.phone,
          email: row.email,
          assigned_user: assignedUser
        })
      }
    }
    return phoneMap
  }
}
