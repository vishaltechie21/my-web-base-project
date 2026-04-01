import { supabase } from '../config/database.js'
import type { Database } from '../../supabase/types/database.types'

type UnitReleaseRequestRow = Database['public']['Tables']['unit_release_requests']['Row']

type LeadRecord = Pick<
  Database['public']['Tables']['leads']['Row'],
  'id' | 'plot_id' | 'primary_plot_id' | 'plot_ids' | 'full_name' | 'organization_id'
>

const requestSelect = `
  *,
  plot:plots (
    id,
    plot_number,
    status,
    project_id,
    block_id,
    hold_by,
    hold_valid_till,
    projects (
      id,
      name
    ),
    blocks (
      id,
      name
    )
  ),
  lead:leads!unit_release_requests_lead_id_fkey (
    id,
    full_name,
    deal_stage,
    assigned_to
  ),
  new_lead:leads!unit_release_requests_new_lead_id_fkey (
    id,
    full_name
  ),
  requested_by_user:users!unit_release_requests_requested_by_fkey (
    id,
    name,
    email,
    reporting_manager_id,
    parent_id,
    role
  ),
  decided_by_user:users!unit_release_requests_decided_by_fkey (
    id,
    name,
    email
  )
`

export type CreateUnitReleaseRequestInput = {
  plotId: string
  leadId: string
  reason: string
  newLeadId?: string | null
  organizationId: string
  requestedBy: string
  holdSnapshot?: {
    holdBy?: string | null
    holdValidTill?: string | null
    status?: string | null
  }
}

export type UnitReleaseRequestWithRelations = UnitReleaseRequestRow & {
  plot?: {
    id: string
    plot_number: string
    status: Database['public']['Enums']['plot_status']
    project_id: string | null
    block_id: string | null
    hold_by: string | null
    hold_valid_till: string | null
    projects?: { id: string; name: string } | null
    blocks?: { id: string; name: string } | null
  } | null
  lead?: {
    id: string
    full_name: string | null
    deal_stage: string | null
    assigned_to: string | null
  } | null
  new_lead?: {
    id: string
    full_name: string | null
  } | null
  requested_by_user?: {
    id: string
    name: string
    email: string
    reporting_manager_id: string | null
    parent_id: string | null
    role: Database['public']['Enums']['crm_role']
  } | null
  decided_by_user?: {
    id: string
    name: string
    email: string
  } | null
}

export class UnitReleaseRequestService {
  private static mapRequest(
    request: UnitReleaseRequestRow,
    related: Partial<UnitReleaseRequestWithRelations>
  ): UnitReleaseRequestWithRelations {
    return {
      ...request,
      plot: related.plot ?? null,
      lead: related.lead ?? null,
      new_lead: related.new_lead ?? null,
      requested_by_user: related.requested_by_user ?? null,
      decided_by_user: related.decided_by_user ?? null
    } as UnitReleaseRequestWithRelations
  }

  static async ensureLeadHasPlot(leadId: string, plotId: string): Promise<LeadRecord> {
    const { data, error } = await supabase
      .from('leads')
      .select('id, plot_id, primary_plot_id, plot_ids, full_name, organization_id')
      .eq('id', leadId)
      .single()

    if (error || !data) {
      throw new Error('Lead not found while creating release request')
    }

    const allPlotIds = new Set<string>()
    data.plot_ids?.forEach((plotIdentifier: string | null) => {
      if (plotIdentifier) {
        allPlotIds.add(plotIdentifier)
      }
    })

    if (data.plot_id) {
      allPlotIds.add(data.plot_id)
    }

    if (data.primary_plot_id) {
      allPlotIds.add(data.primary_plot_id)
    }

    if (!allPlotIds.has(plotId)) {
      throw new Error('Selected unit is not linked with this lead')
    }

    return data
  }

  static async createReleaseRequest(
    input: CreateUnitReleaseRequestInput
  ): Promise<UnitReleaseRequestWithRelations> {
    // Validate lead has the plot
    await UnitReleaseRequestService.ensureLeadHasPlot(input.leadId, input.plotId)

    // Check for existing pending request
    const { data: existingRequest, error: existingError } = await supabase
      .from('unit_release_requests')
      .select('id')
      .eq('plot_id', input.plotId)
      .eq('status', 'requested')
      .maybeSingle()

    if (existingError) {
      throw new Error('Unable to validate existing release requests')
    }

    if ( existingRequest) {
      throw new Error('A release request is already pending for this unit')
    }

    const now = new Date().toISOString()

    const { data, error } = await supabase
      .from('unit_release_requests')
      .insert({
        plot_id: input.plotId,
        lead_id: input.leadId,
        organization_id: input.organizationId,
        requested_by: input.requestedBy,
        reason: input.reason,
        new_lead_id: input.newLeadId ?? null,
        hold_by_snapshot: input.holdSnapshot?.holdBy ?? null,
        hold_status_snapshot: input.holdSnapshot?.status ?? null,
        hold_valid_till_snapshot: input.holdSnapshot?.holdValidTill ?? null,
        requested_at: now,
        updated_at: now
      })
      .select(requestSelect)
      .single()

    if (error || !data) {
      throw new Error(error?.message ?? 'Failed to create release request')
    }

    return this.mapRequest(
      data as UnitReleaseRequestRow,
      data as Partial<UnitReleaseRequestWithRelations>
    )
  }

  static async getRequestsByLead(leadId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('lead_id', leadId)
      .order('requested_at', { ascending: false })

    if (error) {
      throw new Error('Failed to load release requests for this lead')
    }

    return (data ?? []).map(request =>
      this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )
    )
  }

  static async checkPendingReleaseRequests(plotIds: string[]): Promise<Array<{ id: string; plot_id: string; plot_number: string; reason: string; requestedBy: string }>> {
    if (plotIds.length === 0) {
      return []
    }

    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(`
        id,
        plot_id,
        reason,
        plot:plots(plot_number),
        requested_by_user:users!unit_release_requests_requested_by_fkey(name)
      `)
      .in('plot_id', plotIds)
      .eq('status', 'requested')

    if (error) {
      throw new Error('Failed to check pending release requests')
    }

    return (data ?? []).map(r => ({
      id: r.id,
      plot_id: r.plot_id,
      plot_number: (r as any).plot?.plot_number || r.plot_id,
      reason: r.reason || 'No reason provided',
      requestedBy: (r as any).requested_by_user?.name || 'Unknown'
    }))
  }

  private static isRequestFromManagersAgent(
    request: Partial<UnitReleaseRequestWithRelations>,
    managerId: string
  ): boolean {
    const requester = request.requested_by_user
    if (!requester) {
      return false
    }
    return requester.reporting_manager_id === managerId || requester.parent_id === managerId
  }

  static async getManagerPendingRequests(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('status', 'requested')
      .order('requested_at', { ascending: true })

    if (error) {
      throw new Error('Failed to load pending release requests')
    }

    const filtered = (data ?? []).filter(request =>
      this.isRequestFromManagersAgent(
        request as Partial<UnitReleaseRequestWithRelations>,
        managerId
      )
    )

    return filtered.map(request =>
      this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )
    )
  }

  static async getManagerRecentDecisions(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .neq('status', 'requested')
      .order('decided_at', { ascending: false })
      .limit(20)

    if (error) {
      throw new Error('Failed to load release request history')
    }

    const filtered = (data ?? []).filter(request =>
      this.isRequestFromManagersAgent(
        request as Partial<UnitReleaseRequestWithRelations>,
        managerId
      )
    )

    return filtered.map(request =>
      this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )
    )
  }
}
