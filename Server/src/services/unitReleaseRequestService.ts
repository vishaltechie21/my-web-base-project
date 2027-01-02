import { supabase } from '../config/database.js'
import type { Database, Json } from '../types/database.js'
import { stageWithoutUnits } from './dealStageRules.js'
import { DealStageService } from './dealStageService.js'
import { ProjectsService } from './projectsService.js'
import { CrmQuotationService } from './crmQuotationService.js'
import { TimelineWriteService } from './timelineWriteService.js'
import { UnitTimelineService } from './unitTimelineService.js'
import { HierarchyService } from '../authorization/HierarchyService.js'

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

    if (existingRequest) {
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

    const request = this.mapRequest(
      data as UnitReleaseRequestRow,
      data as Partial<UnitReleaseRequestWithRelations>
    )

    // Log creation event on server
    await UnitReleaseRequestService.logRequestCreationEvent(request, input.requestedBy, 'agent') // Assume agent if not specified, but role will be checked in logging

    return request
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
    descendantIds: string[]
  ): boolean {
    const requester = request.requested_by_user
    if (!requester) {
      return false
    }
    return descendantIds.includes(requester.id)
  }

  static async getManagerPendingRequests(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const { data: managerUser } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', managerId)
      .single();
    const orgId = managerUser?.organization_id || null;
    let descendantIds: string[] = [];
    if (orgId) {
      descendantIds = await HierarchyService.getDescendantUserIds(orgId, managerId);
    } else {
      const { data: legacyDescendants } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', managerId);
      descendantIds = (legacyDescendants || []).map((u) => u.id);
    }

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
        descendantIds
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
    const { data: managerUser } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', managerId)
      .single();
    const orgId = managerUser?.organization_id || null;
    let descendantIds: string[] = [];
    if (orgId) {
      descendantIds = await HierarchyService.getDescendantUserIds(orgId, managerId);
    } else {
      const { data: legacyDescendants } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', managerId);
      descendantIds = (legacyDescendants || []).map((u) => u.id);
    }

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
        descendantIds
      )
    )

    return filtered.map(request =>
      this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )
    )
  }

  static async getAgentReleaseRequests(agentId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('requested_by', agentId)
      .order('requested_at', { ascending: false })

    if (error) {
      throw new Error('Failed to load your release requests')
    }

    return (data ?? []).map(request =>
      this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )
    )
  }

  static async getPendingRequestsByLead(leadId: string): Promise<UnitReleaseRequestWithRelations[]> {
    const { data, error } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('lead_id', leadId)
      .eq('status', 'requested')

    if (error) {
      throw new Error('Failed to fetch pending release requests')
    }

    return (data ?? []).map(request =>
      this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )
    )
  }

  static async cancelPendingRequestsForLead(
    leadId: string,
    reason: string,
    cancelledById: string,
    userName: string,
    userRole: string
  ): Promise<UnitReleaseRequestWithRelations[]> {
    // 1. Fetch pending requests first to know which units to release
    const pendingRequests = await this.getPendingRequestsByLead(leadId)
    if (pendingRequests.length === 0) return []

    const now = new Date().toISOString()

    // 2. Cancel the requests
    const { error: cancelError } = await supabase
      .from('unit_release_requests')
      .update({
        status: 'cancelled',
        decided_by: cancelledById,
        decided_at: now,
        decision_notes: reason,
        updated_at: now
      })
      .eq('lead_id', leadId)
      .eq('status', 'requested')

    if (cancelError) {
      throw new Error('Failed to cancel pending release requests')
    }

    // 3. Release units and log events for each request
    for (const request of pendingRequests) {
      const unitName = request.plot?.plot_number ?? request.plot_id
      const unitData = await this.getUnitWithProjectInfo(request.plot_id)

      // Release unit on server (handles lead stage reversion etc)
      try {
        await this.releaseUnitForLeadOnServer(request.plot_id, leadId, {
          id: cancelledById,
          role: userRole,
          name: userName
        })
      } catch (releaseError) {
        console.error(`Error releasing unit ${request.plot_id} during cancellation:`, releaseError)
      }

      const projectInfo = unitData.project_name ? ` (${unitData.project_name})` : ''

      // Lead timeline event
      await TimelineWriteService.createEvent({
        lead_id: leadId,
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: 'Unit Release Request Cancelled',
        description: `Unit release request for ${unitName}${projectInfo} was cancelled because the deal was closed. The unit has been released and is now available. Reason: ${reason}`,
        metadata: {
          unit_release_request_id: request.id,
          plot_id: request.plot_id,
          plot_number: unitName,
          project_id: unitData.project_id,
          project_name: unitData.project_name,
          status: 'cancelled',
          cancelled_by: userName,
          cancellation_reason: reason,
          unit_released: true
        }
      }, cancelledById, userRole)

      // Unit timeline event
      await UnitTimelineService.createUnitTimelineEvent({
        plot_id: request.plot_id,
        event_type: 'release_rejected', // Closest match
        title: 'Release Request Cancelled',
        description: `Release request was cancelled because the deal was closed. The unit has been released and is now available. Reason: ${reason}`,
        metadata: {
          unit_release_request_id: request.id,
          lead_id: leadId,
          cancelled_by: userName,
          cancellation_reason: reason,
          project_id: unitData.project_id,
          project_name: unitData.project_name,
          unit_released: true
        }
      }, cancelledById, userRole, request.organization_id)
    }

    return pendingRequests
  }


  static parseReleaseReason(reasonString: string) {
    const extensionRegex = /^\[EXTENSION\|Date:(.*?)\|Amount:(.*?)\]\s*(.*)$/
    const match = reasonString.match(extensionRegex)
    if (match) {
      return {
        type: 'extension' as const,
        date: match[1],
        amount: match[2],
        reason: match[3]
      }
    }
    return {
      type: 'release' as const,
      reason: reasonString
    }
  }

  static async decideReleaseRequest(
    requestId: string,
    action: 'approve' | 'reject',
    profile: { id: string; name: string; role: string; organizationId?: string },
    decisionNotes?: string,
    targetLeadId?: string
  ): Promise<UnitReleaseRequestWithRelations> {
    // 1. Fetch the pending request
    const { data: pendingRequest, error: fetchError } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('id', requestId)
      .single()

    if (fetchError || !pendingRequest) {
      throw new Error('Release request not found')
    }

    if (pendingRequest.status !== 'requested') {
      throw new Error('This release request was already processed')
    }

    const requestRow = pendingRequest as UnitReleaseRequestRow
    const now = new Date().toISOString()
    const nextStatus = action === 'approve' ? 'approved' : 'rejected'

    // 2. Update the request status
    const { data: updatedRequest, error: updateError } = await supabase
      .from('unit_release_requests')
      .update({
        status: nextStatus,
        decided_by: profile.id,
        decided_at: now,
        decision_notes: decisionNotes ?? null,
        new_lead_id: targetLeadId ?? requestRow.new_lead_id ?? null,
        updated_at: now
      })
      .eq('id', requestId)
      .eq('status', 'requested')
      .select(requestSelect)
      .single()

    if (updateError || !updatedRequest) {
      throw new Error('Failed to update release request')
    }

    const requesterName = (pendingRequest as any).requested_by_user?.name

    // 3. Perform side effects
    if (action === 'approve') {
      const parsedReason = this.parseReleaseReason(requestRow.reason)
      if (parsedReason.type === 'extension') {
        // Extend the hold: update plot status and hold_valid_till
        const { error: plotError } = await supabase
          .from('plots')
          .update({
            hold_valid_till: new Date(parsedReason.date!).toISOString(),
            status: 'strong_hold',
            updated_at: now
          })
          .eq('id', requestRow.plot_id)

        if (plotError) {
          console.error('Error extending unit hold:', plotError)
        }
      } else {
        // Release unit for lead
        await this.releaseUnitForLeadOnServer(requestRow.plot_id, requestRow.lead_id, profile, requesterName)
      }
    } else if (action === 'reject') {
      // If rejecting an extension, automatically release the unit
      const parsedReason = this.parseReleaseReason(requestRow.reason)
      if (parsedReason.type === 'extension') {
        await this.releaseUnitForLeadOnServer(requestRow.plot_id, requestRow.lead_id, profile, requesterName)
      }
    }

    const finalRequest = this.mapRequest(
      updatedRequest as UnitReleaseRequestRow,
      updatedRequest as Partial<UnitReleaseRequestWithRelations>
    )

    // Log decision event on server
    await this.logDecisionEvent(finalRequest, action, profile.id, profile.name, profile.role)

    return finalRequest
  }

  /**
   * Server-side unit release — handles plot, lead plot_ids, deal stage, and quotation updates.
   * Mirrors the client-side releaseUnitForLead logic.
   */
  private static async releaseUnitForLeadOnServer(
    plotId: string,
    leadId: string,
    profile: { id: string; name: string; role: string; organizationId?: string },
    requesterName?: string
  ): Promise<void> {
    // Release the unit from hold - pass leadId to only remove this lead's hold entry
    await ProjectsService.releaseUnitFromHold(plotId, profile.id, requesterName, leadId)

    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('plot_id, primary_plot_id, plot_ids, deal_stage, full_name, organization_id')
      .eq('id', leadId)
      .single()

    if (leadError || !lead) return

    const existingIds = Array.isArray(lead.plot_ids) ? [...lead.plot_ids] : []
    const nextIds = existingIds.filter(id => id !== plotId)

    const finalPlotId = lead.plot_id === plotId ? (nextIds[0] ?? null) : lead.plot_id
    const finalPrimaryPlotId = lead.primary_plot_id === plotId ? (nextIds[0] ?? null) : lead.primary_plot_id

    const allUnitsReleased =
      nextIds.length === 0 && !finalPlotId && !finalPrimaryPlotId

    const isNegotiationStage = lead.deal_stage === 'Negotiation'
    const isQuotationStage = lead.deal_stage === 'Quotation'

    // Determine if deal stage should revert
    let newStage: string | undefined
    if (allUnitsReleased && (isNegotiationStage || isQuotationStage)) {
      newStage = stageWithoutUnits(await DealStageService.getStages(lead.organization_id))
    }

    // Update quotation if in Quotation stage
    let updatedDealValue: number | null | undefined
    if (isQuotationStage) {
      try {
        const quotations = await CrmQuotationService.getLeadQuotations(leadId, profile.id, profile.role, profile.organizationId)
        const latestQuotation = quotations.length > 0 ? quotations[0] : null
        if (latestQuotation) {
          const updatedQuotation = await CrmQuotationService.removeQuotationItem(
            latestQuotation.id as string,
            plotId,
            profile.id,
            profile.role,
            profile.organizationId
          )
          const items = (updatedQuotation.items as Record<string, unknown>[]) || []
          updatedDealValue = items.length > 0 ? (updatedQuotation.total_amount as number ?? null) : null
        }
      } catch (quotationError) {
        console.error('Error updating quotation when unit released:', quotationError)
      }
    }

    const updatePayload: any = { plot_ids: nextIds.length > 0 ? nextIds : undefined }

    if (lead.plot_id === plotId) updatePayload.plot_id = nextIds[0] ?? null
    if (lead.primary_plot_id === plotId) updatePayload.primary_plot_id = nextIds[0] ?? null

    if (newStage) {
      updatePayload.deal_stage = newStage
      if (isQuotationStage) updatePayload.deal_value = null
    } else if (updatedDealValue !== undefined) {
      updatePayload.deal_value = updatedDealValue
    }

    if (Object.keys(updatePayload).length > 0) {
      await supabase.from('leads').update(updatePayload).eq('id', leadId)
    }
  }

  static async getUnitWithProjectInfo(plotId: string): Promise<{
    project_id: string | null
    project_name: string | null
    plot_number: string | null
    status: string | null
    hold_by: string | null
    hold_valid_till: string | null
  }> {
    const { data, error } = await supabase
      .from('plots')
      .select(`
        plot_number,
        status,
        hold_by,
        hold_valid_till,
        project_id,
        projects (
          name
        )
      `)
      .eq('id', plotId)
      .single()

    if (error || !data) {
      throw new Error('Failed to fetch unit information')
    }

    return {
      project_id: data.project_id,
      project_name: (data as any).projects?.name ?? null,
      plot_number: data.plot_number,
      status: data.status,
      hold_by: data.hold_by,
      hold_valid_till: data.hold_valid_till
    }
  }

  static async logRequestCreationEvent(request: UnitReleaseRequestWithRelations, userId: string, userRole: string) {
    const leadName = request.lead?.full_name ?? request.lead_id
    const unitName = request.plot?.plot_number ?? request.plot_id
    const requestedBy = request.requested_by_user?.name ?? 'Agent'

    // Fetch project information for the unit
    const unitData = await this.getUnitWithProjectInfo(request.plot_id)
    const projectInfo = unitData.project_name ? ` (${unitData.project_name})` : ''

    await TimelineWriteService.createEvent({
      lead_id: request.lead_id,
      event_type: 'status_change',
      event_subtype: 'status_updated',
      title: 'Unit Release Requested',
      description: `${requestedBy} requested to release unit ${unitName}${projectInfo}.`,
      metadata: {
        unit_release_request_id: request.id,
        plot_id: request.plot_id,
        plot_number: unitName,
        project_id: unitData.project_id,
        project_name: unitData.project_name,
        status: request.status,
        reason: request.reason,
        new_lead_id: request.new_lead_id
      }
    }, userId, userRole, request.organization_id)

    await UnitTimelineService.createUnitTimelineEvent({
      plot_id: request.plot_id,
      event_type: 'release_requested',
      title: 'Release Requested',
      description: `${requestedBy} requested to release the unit for lead ${leadName}.`,
      metadata: {
        unit_release_request_id: request.id,
        lead_id: request.lead_id,
        lead_name: leadName,
        project_id: unitData.project_id,
        project_name: unitData.project_name,
        reason: request.reason,
        new_lead_id: request.new_lead_id
      }
    }, userId, userRole, request.organization_id)
  }

  static async logDecisionEvent(
    request: UnitReleaseRequestWithRelations,
    action: 'approve' | 'reject',
    userId: string,
    userName: string,
    userRole: string
  ) {
    const unitName = request.plot?.plot_number ?? request.plot_id
    const leadName = request.lead?.full_name ?? request.lead_id

    // Fetch project information for the unit
    const unitData = await this.getUnitWithProjectInfo(request.plot_id)
    const projectInfo = unitData.project_name ? ` (${unitData.project_name})` : ''
    const parsedReason = this.parseReleaseReason(request.reason)
    const isExtension = parsedReason.type === 'extension'

    const decisionTitle =
      action === 'approve'
        ? (isExtension ? 'Unit Extension Approved' : 'Unit Release Approved')
        : (isExtension ? 'Unit Extension Rejected' : 'Unit Release Rejected')

    const decisionDescription =
      action === 'approve'
        ? (isExtension
          ? `${userName} approved extending hold for unit ${unitName}${projectInfo} till ${parsedReason.date}.`
          : `${userName} released unit ${unitName}${projectInfo}.`)
        : (isExtension
          ? `${userName} rejected the extension request for unit ${unitName}${projectInfo}. The unit has been released.`
          : `${userName} rejected the release request for unit ${unitName}${projectInfo}.`)

    await TimelineWriteService.createEvent({
      lead_id: request.lead_id,
      event_type: 'status_change',
      event_subtype: 'status_updated',
      title: decisionTitle,
      description: decisionDescription,
      metadata: {
        unit_release_request_id: request.id,
        plot_id: request.plot_id,
        plot_number: unitName,
        project_id: unitData.project_id,
        project_name: unitData.project_name,
        status: request.status,
        decision_notes: request.decision_notes,
        decided_by: userName
      }
    }, userId, userRole, request.organization_id)

    await UnitTimelineService.createUnitTimelineEvent({
      plot_id: request.plot_id,
      event_type: action === 'approve'
        ? (isExtension ? 'hold_extended' : 'release_approved')
        : (isExtension ? 'extension_rejected' : 'release_rejected'),
      title: decisionTitle,
      description: action === 'approve'
        ? `${userName} approved the ${isExtension ? 'extension' : 'release'} request for lead ${leadName}.`
        : (isExtension
          ? `${userName} rejected the extension request for lead ${leadName}. The unit has been released.`
          : `${userName} rejected the release request for lead ${leadName}.`),
      metadata: {
        unit_release_request_id: request.id,
        lead_id: request.lead_id,
        lead_name: leadName,
        project_id: unitData.project_id,
        project_name: unitData.project_name,
        decision_notes: request.decision_notes,
        decided_by: userName
      }
    }, userId, userRole, request.organization_id)
  }
}
