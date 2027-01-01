import { supabase } from '../config/database.js'
import type { LeadAccessContext } from './leadAccess.js'
import { LeadAccessService } from './LeadAccessService.js'
import { CLOSED_STAGES, DEFAULT_STAGES, FIRST_STAGE, isClosedStage } from './dealStageRules.js'
import { DealStageService } from './dealStageService.js'

export type DealsViewType = 'all' | 'won' | 'lost' | 'reopen'

type ProfileLike = {
  id: string
  role: string
  organization_id?: string | null
  permissions?: string[] | null
}

function toLeadAccessContext(profile: ProfileLike): LeadAccessContext {
  return {
    userId: profile.id,
    userRole: profile.role,
    organizationId: profile.organization_id ?? null,
    permissions: profile.permissions ?? null,
  }
}

async function resolveDealsScope(profile: ProfileLike): Promise<{ managerAssigneeIds: string[] }> {
  if (profile.role === 'administrator' || profile.role === 'organization') {
    return { managerAssigneeIds: [] }
  }

  const managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
    profile.id,
    profile.organization_id ?? null
  )
  return { managerAssigneeIds }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyDealsVisibilitySync(
  query: any,
  profile: ProfileLike,
  scope: { managerAssigneeIds: string[] }
): any {
  const ctx = toLeadAccessContext(profile)

  if (profile.role === 'administrator') {
    if (profile.organization_id) {
      return query.eq('organization_id', profile.organization_id)
    }
    return query
  }

  if (profile.role === 'organization') {
    return query.eq('organization_id', profile.id)
  }

  return LeadAccessService.applyLeadListVisibility(query, ctx, {
    managerAssigneeIds: scope.managerAssigneeIds,
  })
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
    } else if (profile.role === 'administrator' && profile.organization_id) {
      timelineQuery = timelineQuery.eq('organization_id', profile.organization_id)
    } else if (profile.role !== 'administrator') {
      timelineQuery = timelineQuery.eq(
        'organization_id',
        profile.organization_id || profile.id
      )
    }

    const { data: timelineData, error: timelineError } = await timelineQuery

    if (timelineError) throw timelineError

    const orgId = profile.organization_id || (profile.role === 'organization' ? profile.id : null);
    let allowedIds: string[] = [profile.id];
    if (orgId && profile.role !== 'organization' && profile.role !== 'administrator') {
      const visible = await LeadAccessService.getManagerVisibleAssigneeIds(profile.id, orgId);
      allowedIds = visible;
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
        if (profile.role === 'organization' || profile.role === 'administrator') {
          return true;
        }
        const rr = row.reopenRequest as { requestedById?: string | null }
        return Boolean(rr?.requestedById && allowedIds.includes(rr.requestedById))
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

    const dealsScope = await resolveDealsScope(profile)

    if (profile.role === 'administrator') {
      if (profile.organization_id) {
        query = query.eq('organization_id', profile.organization_id)
      }
    } else {
      query = applyDealsVisibilitySync(query, profile, dealsScope)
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
    /** Every open stage of the company, by its key. */
    stageCounts: Record<string, number>
  }> {
    const dealsScope = await resolveDealsScope(profile)

    const getBase = () => {
      let q = supabase.from('leads').select('id', { count: 'exact', head: true }).eq('is_deal', true)

      if (profile.role === 'administrator') {
        if (profile.organization_id) {
          q = q.eq('organization_id', profile.organization_id)
        }
      } else {
        q = applyDealsVisibilitySync(q, profile, dealsScope)
      }

      return q
    }

    const company = profile.organization_id || (profile.role === 'organization' ? profile.id : null)
    const stages = [...DEFAULT_STAGES, ...(await DealStageService.getStages(company)).filter(({ active }) => active)]
    const keys = [...new Set(stages.map(({ key }) => key))].filter((key) => !isClosedStage(key))
    const [total, closed, ...open] = await Promise.all([
      getBase(),
      getBase().in('deal_stage', CLOSED_STAGES),
      ...keys.map((key) =>
        // A deal without a stage counts as the first one.
        key === FIRST_STAGE ? getBase().or(`deal_stage.eq.${FIRST_STAGE},deal_stage.is.null`) : getBase().eq('deal_stage', key)
      ),
    ])
    const stageCounts = Object.fromEntries(keys.map((key, index) => [key, open[index]?.count ?? 0]))

    return {
      totalDealsCount: total?.count ?? 0,
      qualifiedCount: stageCounts[FIRST_STAGE] ?? 0,
      siteVisitCount: stageCounts['Site Visit'] ?? 0,
      quotationCount: stageCounts['Quotation'] ?? 0,
      negotiationCount: stageCounts['Negotiation'] ?? 0,
      otherDealsCount: closed?.count ?? 0,
      stageCounts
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
