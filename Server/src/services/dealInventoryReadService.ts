import { supabase } from '../config/database.js'
import { LeadsService } from './leadsService.js'

export class DealInventoryReadService {
  static async plotsByIds(
    plotIds: string[],
    userId: string,
    userRole: string,
    organizationId: string | null | undefined
  ): Promise<Record<string, unknown>[]> {
    if (!plotIds.length) return []

    const { data: plots, error } = await supabase
      .from('plots')
      .select('id, status, hold_by, plot_number, project_id, block_id, projects(organization_id)')
      .in('id', plotIds)

    if (error) throw error
    const rows = (plots || []) as Record<string, unknown>[]

    for (const row of rows) {
      const projects = row.projects as { organization_id?: string } | { organization_id?: string }[] | null
      const org = Array.isArray(projects) ? projects[0]?.organization_id : projects?.organization_id
      if (userRole === 'administrator') continue
      if (userRole === 'organization') {
        if (org !== userId) throw new Error('Access denied')
      } else if (organizationId && org !== organizationId) {
        throw new Error('Access denied')
      }
    }

    return rows.map((p) => {
      const { projects: _p, ...rest } = p
      return rest
    })
  }

  static async myAssignedLeadPlotIds(
    userId: string,
    userRole: string,
    orgOrganizationId: string | null | undefined
  ): Promise<string[]> {
    let query = supabase.from('leads').select('plot_id, primary_plot_id, plot_ids').eq('assigned_to', userId)

    if (userRole === 'organization') {
      query = query.eq('organization_id', userId)
    } else if (userRole !== 'administrator' && orgOrganizationId) {
      query = query.eq('organization_id', orgOrganizationId)
    }

    const { data, error } = await query
    if (error) throw error

    const out = new Set<string>()
    for (const lead of data || []) {
      const l = lead as Record<string, unknown>
      if (l.plot_id) out.add(l.plot_id as string)
      if (l.primary_plot_id) out.add(l.primary_plot_id as string)
      const pids = l.plot_ids as string[] | null
      pids?.forEach((id) => id && out.add(id))
    }
    return Array.from(out)
  }

  static async leadsLinkedToPlot(
    plotId: string,
    excludeLeadId: string,
    userId: string,
    userRole: string,
    organizationId: string | null | undefined
  ): Promise<{ id: string; full_name: string | null; deal_stage: string | null }[]> {
    await LeadsService.getLeadById(excludeLeadId, userRole, userId, organizationId ?? null)

    const { data: anchor } = await supabase.from('leads').select('organization_id').eq('id', excludeLeadId).single()
    const orgScope = anchor?.organization_id as string | undefined
    if (!orgScope) return []

    const { data: direct, error: dErr } = await supabase
      .from('leads')
      .select('id, full_name, deal_stage')
      .eq('organization_id', orgScope)
      .neq('id', excludeLeadId)
      .or(`plot_id.eq.${plotId},primary_plot_id.eq.${plotId}`)

    if (dErr) throw dErr
    const found = [...(direct || [])] as { id: string; full_name: string | null; deal_stage: string | null }[]

    if (found.length > 0) return found

    const { data: withArrays, error: aErr } = await supabase
      .from('leads')
      .select('id, full_name, deal_stage, plot_ids')
      .eq('organization_id', orgScope)
      .neq('id', excludeLeadId)
      .not('plot_ids', 'is', null)
      .limit(2000)

    if (aErr) throw aErr
    for (const lead of withArrays || []) {
      const l = lead as { id: string; full_name: string | null; deal_stage: string | null; plot_ids: string[] | null }
      if (l.plot_ids?.includes(plotId)) {
        found.push({ id: l.id, full_name: l.full_name, deal_stage: l.deal_stage })
        break
      }
    }

    return found
  }

  static async projectName(projectId: string): Promise<string | null> {
    const { data } = await supabase.from('projects').select('name').eq('id', projectId).maybeSingle()
    return (data?.name as string) || null
  }

  static async blockName(blockId: string): Promise<string | null> {
    const { data } = await supabase.from('blocks').select('name').eq('id', blockId).maybeSingle()
    return (data?.name as string) || null
  }

  /** Pending unit_release_requests for plots (same shape as client unitReleaseRequestService.checkPendingReleaseRequests). */
  static async pendingReleaseRequestsByPlotIds(
    plotIds: string[],
    userId: string,
    userRole: string,
    organizationId: string | null | undefined
  ): Promise<Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>> {
    const pendingMap = new Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>()
    if (!plotIds.length) return pendingMap

    await this.plotsByIds(plotIds, userId, userRole, organizationId)

    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(
        'id, plot_id, reason, plot:plots(plot_number), requested_by_user:users!unit_release_requests_requested_by_fkey(name)'
      )
      .in('plot_id', plotIds)
      .eq('status', 'requested')

    if (error || !data) {
      if (error) console.error('pendingReleaseRequestsByPlotIds:', error)
      return pendingMap
    }

    for (const r of data as Record<string, unknown>[]) {
      const plot = r.plot as { plot_number?: string } | null
      const requester = r.requested_by_user as { name?: string } | null
      pendingMap.set(r.plot_id as string, {
        id: r.id as string,
        plot_number: plot?.plot_number || (r.plot_id as string),
        reason: (r.reason as string) || 'No reason provided',
        requestedBy: requester?.name || 'Unknown'
      })
    }
    return pendingMap
  }
}
