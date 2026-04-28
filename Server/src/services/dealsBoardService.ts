import { supabase } from '../config/database.js'
import { getManagerAgentIds } from './leadAccess.js'

export type DealsViewType = 'all' | 'won' | 'lost' | 'reopen'

type ProfileLike = {
  id: string
  role: string
  organization_id?: string | null
}

function leadSelectWithJoins() {
  return `
    *,
    organization:users!leads_organization_id_fkey(name, email),
    assigned_user:users!leads_assigned_to_fkey(name, email)
  `
}

export class DealsBoardService {
  static async fetchReopenRequestRows(profile: ProfileLike): Promise<unknown[]> {
    let timelineQuery = supabase
      .from('timeline_events')
      .select(
        `
        id,
        event_date,
        organization_id,
        metadata,
        lead:leads (
          *,
          organization:users!leads_organization_id_fkey(name, email),
          assigned_user:users!leads_assigned_to_fkey(name, email)
        )
      `
      )
      .eq('title', 'Deal Reopen Request')
      .eq('event_type', 'status_change')
      .contains('metadata', { request_type: 'reopen_deal', status: 'pending' })
      .order('event_date', { ascending: false })

    if (profile.role === 'organization') {
      timelineQuery = timelineQuery.eq('organization_id', profile.id)
    } else if (profile.role === 'manager') {
      timelineQuery = timelineQuery.eq(
        'organization_id',
        profile.organization_id || profile.id
      )
    } else if (profile.role === 'agent') {
      timelineQuery = timelineQuery.contains('metadata', { requested_by_id: profile.id })
    } else if (profile.role === 'administrator' && profile.organization_id) {
      timelineQuery = timelineQuery.eq('organization_id', profile.organization_id)
    }

    const { data: timelineData, error: timelineError } = await timelineQuery

    if (timelineError) throw timelineError

    let managerAgentIds: string[] = []
    if (profile.role === 'manager') {
      managerAgentIds = await getManagerAgentIds(profile.id)
    }

    const mappedRows = (timelineData ?? [])
      .map((event: Record<string, unknown>) => {
        const lead = event.lead as Record<string, unknown> | null
        if (!lead || lead.is_deal !== true) {
          return null
        }

        const metadata = (event.metadata && typeof event.metadata === 'object'
          ? event.metadata
          : {}) as Record<string, unknown>

        const requestedStage =
          typeof metadata.requested_stage === 'string'
            ? metadata.requested_stage
            : (lead.deal_stage as string) || 'Qualified'

        const requestedBy = typeof metadata.requested_by === 'string' ? metadata.requested_by : 'Unknown'

        const requestedByRole =
          typeof metadata.requested_by_role === 'string' ? metadata.requested_by_role : 'agent'

        const requestedById =
          typeof metadata.requested_by_id === 'string' ? metadata.requested_by_id : null

        const reason = typeof metadata.reason === 'string' ? metadata.reason : ''

        const requestedAt =
          typeof metadata.timestamp === 'string'
            ? metadata.timestamp
            : ((event.event_date as string) ?? new Date().toISOString())

        return {
          ...lead,
          reopenRequest: {
            eventId: event.id,
            requestedStage,
            requestedBy,
            requestedByRole,
            requestedById,
            reason,
            requestedAt
          }
        } as Record<string, unknown>
      })
      .filter((row): row is Record<string, unknown> => row !== null)
      .filter((row) => ['Closed Lost', 'Closed Won'].includes((row.deal_stage as string) || ''))
      .filter((row) => {
        if (profile.role === 'manager') {
          if (managerAgentIds.length === 0) return false
          const rr = row.reopenRequest as { requestedById?: string | null }
          return Boolean(rr?.requestedById && managerAgentIds.includes(rr.requestedById))
        }
        return true
      })

    return mappedRows
  }

  static async fetchDealsList(
    profile: ProfileLike,
    options: {
      viewType: DealsViewType
      stageFilterValue: string | null
      stageFilter: string
    }
  ): Promise<unknown[]> {
    const { viewType, stageFilterValue, stageFilter } = options

    if (viewType === 'reopen') {
      return this.fetchReopenRequestRows(profile)
    }

    let query = supabase.from('leads').select(leadSelectWithJoins()).eq('is_deal', true).order('created_at', {
      ascending: false
    })

    if (stageFilterValue) {
      query = query.eq('deal_stage', stageFilterValue)
    } else if (stageFilter === 'Qualified') {
      query = query.or('deal_stage.eq.Qualified,deal_stage.is.null')
    } else if (stageFilter !== 'all' && stageFilter !== 'Other') {
      query = query.eq('deal_stage', stageFilter)
    } else if (stageFilter === 'Other') {
      query = query.in('deal_stage', ['Closed Won', 'Closed Lost'])
    }

    if (profile.role === 'organization') {
      query = query.eq('organization_id', profile.id)
    } else if (profile.role === 'manager') {
      // Match Client/src/pages/deals/Deals.tsx: list only deals assigned to manager's agents (not manager's own assignee slot).
      const agentIds = await getManagerAgentIds(profile.id)
      if (agentIds.length > 0) {
        query = query.in('assigned_to', agentIds)
      } else {
        query = query.eq('id', 'no-deals-for-manager')
      }
    } else if (profile.role === 'agent') {
      query = query.eq('assigned_to', profile.id)
    }

    const { data, error } = await query
    if (error) throw error

    const rows = (data ?? []) as unknown as Record<string, unknown>[]
    return rows.map((deal) => ({
      ...deal,
      reopenRequest: null
    }))
  }

  static async fetchStageCounts(profile: ProfileLike): Promise<{
    totalDealsCount: number
    qualifiedCount: number
    siteVisitCount: number
    quotationCount: number
    negotiationCount: number
    otherDealsCount: number
  }> {
    const buildBaseQuery = () => {
      let q = supabase.from('leads').select('id', { count: 'exact', head: true }).eq('is_deal', true)

      if (profile.role === 'organization') {
        q = q.eq('organization_id', profile.id)
      } else if (profile.role === 'agent') {
        q = q.eq('assigned_to', profile.id)
      }
      return q
    }

    if (profile.role === 'manager') {
      const agentIds = await getManagerAgentIds(profile.id)
      const allowedAssignees = [profile.id, ...agentIds]

      const mk = () =>
        supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('is_deal', true)
          .in('assigned_to', allowedAssignees)

      const { count: totalCountManager } = await mk()
      const { count: qualifiedManager } = await mk().or('deal_stage.eq.Qualified,deal_stage.is.null')
      const { count: siteVisitManager } = await mk().eq('deal_stage', 'Site Visit')
      const { count: quotationManager } = await mk().eq('deal_stage', 'Quotation')
      const { count: negotiationManager } = await mk().eq('deal_stage', 'Negotiation')
      const { count: otherDealsManager } = await mk().in('deal_stage', ['Closed Won', 'Closed Lost'])

      return {
        totalDealsCount: totalCountManager || 0,
        qualifiedCount: qualifiedManager || 0,
        siteVisitCount: siteVisitManager || 0,
        quotationCount: quotationManager || 0,
        negotiationCount: negotiationManager || 0,
        otherDealsCount: otherDealsManager || 0
      }
    }

    const { count: totalCount } = await buildBaseQuery()
    const { count: qualified } = await buildBaseQuery().or('deal_stage.eq.Qualified,deal_stage.is.null')
    const { count: siteVisit } = await buildBaseQuery().eq('deal_stage', 'Site Visit')
    const { count: quotation } = await buildBaseQuery().eq('deal_stage', 'Quotation')
    const { count: negotiation } = await buildBaseQuery().eq('deal_stage', 'Negotiation')
    const { count: otherDeals } = await buildBaseQuery().in('deal_stage', ['Closed Won', 'Closed Lost'])

    return {
      totalDealsCount: totalCount || 0,
      qualifiedCount: qualified || 0,
      siteVisitCount: siteVisit || 0,
      quotationCount: quotation || 0,
      negotiationCount: negotiation || 0,
      otherDealsCount: otherDeals || 0
    }
  }

  static async bulkDeleteDeals(ids: string[]): Promise<void> {
    // 1. Delete call logs
    const { error: callLogsError } = await supabase
      .from('call_logs')
      .delete()
      .in('lead_id', ids)

    if (callLogsError) {
      console.error('Error deleting call logs:', callLogsError)
      throw new Error('Failed to delete related call logs')
    }

    // 2. Delete timeline events
    const { error: timelineError } = await supabase
      .from('timeline_events')
      .delete()
      .in('lead_id', ids)

    if (timelineError) {
      console.error('Error deleting timeline events:', timelineError)
      throw new Error('Failed to delete related timeline events')
    }

    // 3. Delete tasks
    const { error: tasksError } = await supabase
      .from('tasks')
      .delete()
      .in('lead_id', ids)

    if (tasksError) {
      console.log('Note: Error deleting tasks (might not be linked or exist):', tasksError)
    }

    // 4. Delete leads
    const { error: deleteError } = await supabase
      .from('leads')
      .delete()
      .in('id', ids)

    if (deleteError) {
      console.error('Error deleting deals:', deleteError)
      throw new Error('Failed to delete selected deals')
    }
  }
}
