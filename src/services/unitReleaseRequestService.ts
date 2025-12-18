import { supabase } from '../../supabase/lib/supabase'
import type { Database } from '../../supabase/types/database.types'
import type { CrmUserProfile } from '../types/user'
import type {
  CreateUnitReleaseRequestPayload,
  DecideUnitReleaseRequestPayload,
  UnitReleaseRequestRow,
  UnitReleaseRequestWithRelations
} from '../types/unitRelease'
import { timelineService } from './timelineService'
import { unitTimelineService } from './unitTimelineService'
import { QuotationService } from './quotationService'
import { ProjectService } from './projectService'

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

class UnitReleaseRequestService {
  private async ensureLeadHasPlot(leadId: string, plotId: string): Promise<LeadRecord> {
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

  private mapRequest(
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
    }
  }

  private parseReleaseReason(reasonString: string) {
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

  private async extendUnitHold(plotId: string, date: string, profile: CrmUserProfile) {
    await ProjectService.updatePlot(
      plotId,
      {
        hold_valid_till: new Date(date).toISOString(),
        status: 'strong_hold',
        updated_at: new Date().toISOString()
      },
      profile
    )
  }

  async createReleaseRequest(
    payload: CreateUnitReleaseRequestPayload
  ): Promise<UnitReleaseRequestWithRelations> {
    const leadRecord = await this.ensureLeadHasPlot(payload.leadId, payload.plotId)

    const { data: existingRequest, error: existingError } = await supabase
      .from('unit_release_requests')
      .select('id')
      .eq('plot_id', payload.plotId)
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
        plot_id: payload.plotId,
        lead_id: payload.leadId,
        organization_id: leadRecord.organization_id ?? payload.organizationId,
        requested_by: payload.requestedBy,
        reason: payload.reason,
        new_lead_id: payload.newLeadId ?? null,
        hold_by_snapshot: payload.holdSnapshot?.holdBy ?? null,
        hold_status_snapshot: payload.holdSnapshot?.status ?? null,
        hold_valid_till_snapshot: payload.holdSnapshot?.holdValidTill ?? null,
        requested_at: now,
        updated_at: now
      })
      .select(requestSelect)
      .single()

    if (error || !data) {
      throw new Error(error?.message ?? 'Failed to create release request')
    }

    const normalized = this.mapRequest(
      data as UnitReleaseRequestRow,
      data as Partial<UnitReleaseRequestWithRelations>
    )

    await this.logRequestCreationEvent(normalized)

    return normalized
  }

  async getRequestsByLead(leadId: string): Promise<UnitReleaseRequestWithRelations[]> {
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

  /**
   * Check if any of the given units have pending release requests
   * Returns a map of unit IDs to their pending request details
   */
  async checkPendingReleaseRequests(plotIds: string[]): Promise<Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>> {
    if (plotIds.length === 0) {
      return new Map()
    }

    const { data, error } = await supabase
      .from('unit_release_requests')
      .select('id, plot_id, plot:plots(plot_number), reason, requested_by_user:users!unit_release_requests_requested_by_fkey(name)')
      .in('plot_id', plotIds)
      .eq('status', 'requested')

    if (error) {
      console.error('Error checking pending release requests:', error)
      return new Map()
    }

    const pendingMap = new Map<string, { id: string; plot_number: string; reason: string; requestedBy: string }>()
    if (data) {
      for (const r of data) {
        const request = r as any
        const plot = request.plot as { plot_number?: string } | null
        const plotNumber = plot?.plot_number || request.plot_id
        const requesterName = request.requested_by_user?.name || 'Unknown'
        pendingMap.set(request.plot_id, {
          id: request.id,
          plot_number: plotNumber,
          reason: request.reason || 'No reason provided',
          requestedBy: requesterName
        })
      }
    }

    return pendingMap
  }

  private isRequestFromManagersAgent(
    request: Partial<UnitReleaseRequestWithRelations>,
    managerId: string
  ): boolean {
    const requester = request.requested_by_user
    if (!requester) {
      return false
    }
    return requester.reporting_manager_id === managerId || requester.parent_id === managerId
  }

  async getManagerPendingRequests(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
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

  async getManagerRecentDecisions(managerId: string): Promise<UnitReleaseRequestWithRelations[]> {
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

  async getAgentReleaseRequests(
    agentId: string
  ): Promise<UnitReleaseRequestWithRelations[]> {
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

  /**
   * Cancel all pending release requests for a lead (e.g., when deal is closed)
   */
  async cancelPendingRequestsForLead(
    leadId: string,
    reason: string,
    cancelledBy: CrmUserProfile
  ): Promise<void> {
    // Fetch all pending requests for this lead
    const { data: pendingRequests, error: fetchError } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('lead_id', leadId)
      .eq('status', 'requested')

    if (fetchError) {
      throw new Error('Failed to fetch pending release requests')
    }

    if (!pendingRequests || pendingRequests.length === 0) {
      return // No pending requests to cancel
    }

    const now = new Date().toISOString()

    // Cancel all pending requests
    const { error: updateError } = await supabase
      .from('unit_release_requests')
      .update({
        status: 'cancelled',
        decided_by: cancelledBy.id,
        decided_at: now,
        decision_notes: reason,
        updated_at: now
      })
      .eq('lead_id', leadId)
      .eq('status', 'requested')

    if (updateError) {
      throw new Error('Failed to cancel pending release requests')
    }

    // Release units and create timeline events for each cancelled request
    for (const request of pendingRequests) {
      const mappedRequest = this.mapRequest(
        request as UnitReleaseRequestRow,
        request as Partial<UnitReleaseRequestWithRelations>
      )

      const unitName = mappedRequest.plot?.plot_number ?? mappedRequest.plot_id

      // Fetch unit data and project information
      let projectId: string | null = null
      let projectName: string | null = null
      let unitStatus: string | null = null
      if (mappedRequest.plot_id) {
        const { data: unitData } = await supabase
          .from('plots')
          .select('project_id, status, hold_by, hold_valid_till')
          .eq('id', mappedRequest.plot_id)
          .single()

        if (unitData) {
          unitStatus = unitData.status
          if (unitData.project_id) {
            projectId = unitData.project_id
            const { data: projectData } = await supabase
              .from('projects')
              .select('name')
              .eq('id', projectId)
              .single()
            projectName = projectData?.name || null
          }

          // Release the unit if it's still on hold (safety net in case DealClosedLostModal release failed)
          if (unitData.status === 'hold' || unitData.status === 'strong_hold') {
            try {
              await ProjectService.updatePlot(
                mappedRequest.plot_id,
                {
                  status: 'available',
                  hold_by: null,
                  hold_valid_till: null
                },
                cancelledBy
              )
            } catch (releaseError) {
              console.error(`Error releasing unit ${mappedRequest.plot_id} during cancellation:`, releaseError)
              // Continue with timeline event creation even if release fails
            }
          }
        }
      }

      const projectInfo = projectName ? ` (${projectName})` : ''

      // Create timeline event for cancelled request
      await timelineService.createTimelineEvent({
        lead_id: leadId,
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: 'Unit Release Request Cancelled',
        description: `Unit release request for ${unitName}${projectInfo} was cancelled because the deal was closed. The unit has been released and is now available. Reason: ${reason}`,
        metadata: {
          unit_release_request_id: mappedRequest.id,
          plot_id: mappedRequest.plot_id,
          plot_number: unitName,
          project_id: projectId,
          project_name: projectName,
          status: 'cancelled',
          cancelled_by: cancelledBy.name,
          cancellation_reason: reason,
          unit_released: true
        },
        priority: 'normal',
        is_private: false
      })

      // Create unit timeline event
      await unitTimelineService.createUnitTimelineEvent({
        plot_id: mappedRequest.plot_id,
        event_type: 'release_rejected', // Using rejected as closest match
        title: 'Release Request Cancelled',
        description: `Release request was cancelled because the deal was closed. The unit has been released and is now available. Reason: ${reason}`,
        metadata: {
          unit_release_request_id: mappedRequest.id,
          lead_id: leadId,
          cancelled_by: cancelledBy.name,
          cancellation_reason: reason,
          project_id: projectId,
          project_name: projectName,
          unit_released: true
        }
      })
    }

    // Dispatch custom event to notify timeline components to refresh
    window.dispatchEvent(new CustomEvent('timelineEventCreated', {
      detail: { leadId }
    }))
  }

  async decideReleaseRequest(
    payload: DecideUnitReleaseRequestPayload,
    profile: CrmUserProfile
  ): Promise<UnitReleaseRequestWithRelations> {
    const { data: pendingRequest, error: fetchError } = await supabase
      .from('unit_release_requests')
      .select(requestSelect)
      .eq('id', payload.requestId)
      .single()

    if (fetchError || !pendingRequest) {
      throw new Error('Release request not found')
    }

    if (pendingRequest.status !== 'requested') {
      throw new Error('This release request was already processed')
    }

    if (
      pendingRequest.requested_by_user?.reporting_manager_id &&
      pendingRequest.requested_by_user.reporting_manager_id !== profile.id
    ) {
      throw new Error('You can only process requests raised by your agents')
    }

    const requestRow = pendingRequest as UnitReleaseRequestRow
    const now = new Date().toISOString()
    const nextStatus = payload.action === 'approve' ? 'approved' : 'rejected'

    const { data: updatedRequest, error: updateError } = await supabase
      .from('unit_release_requests')
      .update({
        status: nextStatus,
        decided_by: profile.id,
        decided_at: now,
        decision_notes: payload.decisionNotes ?? null,
        new_lead_id: payload.targetLeadId ?? requestRow.new_lead_id ?? null,
        updated_at: now
      })
      .eq('id', payload.requestId)
      .eq('status', 'requested')
      .select(requestSelect)
      .single()

    if (updateError || !updatedRequest) {
      throw new Error('Failed to update release request')
    }

    if (payload.action === 'approve') {
      const parsedReason = this.parseReleaseReason(requestRow.reason)
      if (parsedReason.type === 'extension') {
        await this.extendUnitHold(requestRow.plot_id, parsedReason.date, profile)
      } else {
        await this.releaseUnitForLead(requestRow.plot_id, requestRow.lead_id, profile)
      }
    } else if (payload.action === 'reject') {
      // If rejecting an extension, automatically release the unit
      const parsedReason = this.parseReleaseReason(requestRow.reason)
      if (parsedReason.type === 'extension') {
        await this.releaseUnitForLead(requestRow.plot_id, requestRow.lead_id, profile)
      }
    }

    const normalized = this.mapRequest(
      updatedRequest as UnitReleaseRequestRow,
      updatedRequest as Partial<UnitReleaseRequestWithRelations>
    )

    await this.logDecisionEvent(normalized, payload.action, profile)

    return normalized
  }

  private async releaseUnitForLead(plotId: string, leadId: string, profile: CrmUserProfile) {
    await ProjectService.updatePlot(
      plotId,
      {
        status: 'available',
        hold_by: null,
        hold_valid_till: null
      },
      profile
    )

    const { data, error } = await supabase
      .from('leads')
      .select('plot_id, primary_plot_id, plot_ids, deal_stage, full_name')
      .eq('id', leadId)
      .single()

    if (error || !data) {
      return
    }

    const existingIds = Array.isArray(data.plot_ids) ? [...data.plot_ids] : []
    const nextIds = existingIds.filter(id => id !== plotId)

    // Check if all units are released and deal is in Negotiation or Quotation stage
    // All units are released if:
    // 1. plot_ids array will be empty after update (nextIds.length === 0)
    // 2. plot_id will be null (either it was the released unit, or it's already null)
    // 3. primary_plot_id will be null (either it was the released unit, or it's already null)
    // Note: We need to check all three fields because they might not always be in sync
    const finalPlotId = data.plot_id === plotId ? (nextIds[0] ?? null) : data.plot_id
    const finalPrimaryPlotId = data.primary_plot_id === plotId ? (nextIds[0] ?? null) : data.primary_plot_id

    // All units are released if plot_ids array is empty AND both plot_id and primary_plot_id are null
    const allUnitsReleased =
      nextIds.length === 0 &&
      !finalPlotId &&
      !finalPrimaryPlotId

    const isNegotiationStage = data.deal_stage === 'Negotiation'
    const isQuotationStage = data.deal_stage === 'Quotation'

    // Determine new stage if all units are released
    let newStage: string | undefined
    if (allUnitsReleased) {
      if (isNegotiationStage) {
        // Revert Negotiation → Quotation
        newStage = 'Quotation'
      } else if (isQuotationStage) {
        // Revert Quotation → Site Visit (if exists) or Qualified
        // Check timeline for previous stage
        const events = await timelineService.getLeadTimelineEvents(leadId)
        const siteVisitEvent = events.find(e =>
          e.title === 'Deal Stage Changed to Site Visit' ||
          (e.metadata && typeof e.metadata === 'object' && 'new_stage' in e.metadata && e.metadata.new_stage === 'Site Visit')
        )
        newStage = siteVisitEvent ? 'Site Visit' : 'Qualified'
      }
    }

    // Update quotation if deal is in Quotation stage
    let updatedDealValue: number | null | undefined
    if (isQuotationStage) {
      try {
        // Get latest quotation for this lead
        const latestQuotation = await QuotationService.getLatestQuotation(leadId)
        if (latestQuotation) {
          // Remove the released unit from quotation
          const updatedQuotation = await QuotationService.removeQuotationItem(
            latestQuotation.id,
            plotId
          )

          // Update deal_value to match quotation total
          if (updatedQuotation.items.length > 0) {
            // Still has items, use new total
            updatedDealValue = updatedQuotation.total_amount
          } else {
            // No items left, clear deal_value (will be handled by stage reversion)
            updatedDealValue = null
          }
        }
      } catch (quotationError) {
        console.error('Error updating quotation when unit released:', quotationError)
        // Continue with lead update even if quotation update fails
      }
    }

    const updatePayload: Database['public']['Tables']['leads']['Update'] = {
      plot_ids: nextIds.length > 0 ? nextIds : undefined
    }

    if (data.plot_id === plotId) {
      updatePayload.plot_id = nextIds[0] ?? null
    }

    if (data.primary_plot_id === plotId) {
      updatePayload.primary_plot_id = nextIds[0] ?? null
    }

    if (newStage) {
      updatePayload.deal_stage = newStage
      if (isQuotationStage) {
        updatePayload.deal_value = null // Clear deal value when reverting from Quotation
      }
    } else if (updatedDealValue !== undefined) {
      // Update deal_value with new quotation total (if not reverting stage)
      updatePayload.deal_value = updatedDealValue
    }

    if (Object.keys(updatePayload).length > 0) {
      await supabase.from('leads').update(updatePayload).eq('id', leadId)

      // Create timeline event for automatic stage reversion
      if (allUnitsReleased && newStage) {
        // Fetch unit data with project information
        const { data: unitData } = await supabase
          .from('plots')
          .select('plot_number, project_id')
          .eq('id', plotId)
          .single()

        const unitName = unitData?.plot_number || plotId
        let projectId: string | null = null
        let projectName: string | null = null

        // Fetch project name if project_id exists
        if (unitData?.project_id) {
          projectId = unitData.project_id
          const { data: projectData } = await supabase
            .from('projects')
            .select('name')
            .eq('id', projectId)
            .single()
          projectName = projectData?.name || null
        }

        const projectInfo = projectName ? ` (${projectName})` : ''

        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: `Deal Stage Changed to ${newStage}`,
          description: `Deal automatically reverted from "${data.deal_stage}" to "${newStage}" because all units were released. Last unit released: ${unitName}${projectInfo}.`,
          metadata: {
            old_stage: data.deal_stage,
            new_stage: newStage,
            field: 'deal_stage',
            changed_by: profile.name,
            reason: 'All units released via unit release request',
            auto_reverted: true,
            last_released_unit: unitName,
            last_released_unit_id: plotId,
            last_released_unit_project_id: projectId,
            last_released_unit_project_name: projectName
          },
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId, eventId }
        }))
      }
    }
  }

  private async logRequestCreationEvent(request: UnitReleaseRequestWithRelations) {
    const leadName = request.lead?.full_name ?? request.lead_id
    const unitName = request.plot?.plot_number ?? request.plot_id
    const requestedBy = request.requested_by_user?.name ?? 'Agent'

    // Fetch project information for the unit
    let projectId: string | null = null
    let projectName: string | null = null
    if (request.plot_id) {
      const { data: unitData } = await supabase
        .from('plots')
        .select('project_id')
        .eq('id', request.plot_id)
        .single()

      if (unitData?.project_id) {
        projectId = unitData.project_id
        const { data: projectData } = await supabase
          .from('projects')
          .select('name')
          .eq('id', projectId)
          .single()
        projectName = projectData?.name || null
      }
    }

    const projectInfo = projectName ? ` (${projectName})` : ''

    await timelineService.createTimelineEvent({
      lead_id: request.lead_id,
      event_type: 'status_change',
      event_subtype: 'status_updated',
      title: 'Unit Release Requested',
      description: `${requestedBy} requested to release unit ${unitName}${projectInfo}.`,
      metadata: {
        unit_release_request_id: request.id,
        plot_id: request.plot_id,
        plot_number: unitName,
        project_id: projectId,
        project_name: projectName,
        status: request.status,
        reason: request.reason,
        new_lead_id: request.new_lead_id
      }
    })

    await unitTimelineService.createUnitTimelineEvent({
      plot_id: request.plot_id,
      event_type: 'release_requested',
      title: 'Release Requested',
      description: `${requestedBy} requested to release the unit for lead ${leadName}.`,
      metadata: {
        unit_release_request_id: request.id,
        lead_id: request.lead_id,
        lead_name: leadName,
        project_id: projectId,
        project_name: projectName,
        reason: request.reason,
        new_lead_id: request.new_lead_id
      }
    })
  }

  private async logDecisionEvent(
    request: UnitReleaseRequestWithRelations,
    action: 'approve' | 'reject',
    profile: CrmUserProfile
  ) {
    const unitName = request.plot?.plot_number ?? request.plot_id
    const leadName = request.lead?.full_name ?? request.lead_id

    // Fetch project information for the unit
    let projectId: string | null = null
    let projectName: string | null = null
    if (request.plot_id) {
      const { data: unitData } = await supabase
        .from('plots')
        .select('project_id')
        .eq('id', request.plot_id)
        .single()

      if (unitData?.project_id) {
        projectId = unitData.project_id
        const { data: projectData } = await supabase
          .from('projects')
          .select('name')
          .eq('id', projectId)
          .single()
        projectName = projectData?.name || null
      }
    }

    const projectInfo = projectName ? ` (${projectName})` : ''
    const parsedReason = this.parseReleaseReason(request.reason)
    const isExtension = parsedReason.type === 'extension'

    const decisionTitle =
      action === 'approve'
        ? (isExtension ? 'Unit Extension Approved' : 'Unit Release Approved')
        : (isExtension ? 'Unit Extension Rejected' : 'Unit Release Rejected')

    const decisionDescription =
      action === 'approve'
        ? (isExtension
          ? `${profile.name} approved extending hold for unit ${unitName}${projectInfo} till ${parsedReason.date}.`
          : `${profile.name} released unit ${unitName}${projectInfo}.`)
        : (isExtension
          ? `${profile.name} rejected the extension request for unit ${unitName}${projectInfo}. The unit has been released.`
          : `${profile.name} rejected the release request for unit ${unitName}${projectInfo}.`)

    await timelineService.createTimelineEvent({
      lead_id: request.lead_id,
      event_type: 'status_change',
      event_subtype: 'status_updated',
      title: decisionTitle,
      description: decisionDescription,
      metadata: {
        unit_release_request_id: request.id,
        plot_id: request.plot_id,
        plot_number: unitName,
        project_id: projectId,
        project_name: projectName,
        status: request.status,
        decision_notes: request.decision_notes,
        decided_by: profile.name
      }
    })

    await unitTimelineService.createUnitTimelineEvent({
      plot_id: request.plot_id,
      event_type: action === 'approve'
        ? (isExtension ? 'hold_extended' : 'release_approved')
        : (isExtension ? 'extension_rejected' : 'release_rejected'),
      title: decisionTitle,
      description: action === 'approve'
        ? `${profile.name} approved the ${isExtension ? 'extension' : 'release'} request for lead ${leadName}.`
        : (isExtension
          ? `${profile.name} rejected the extension request for lead ${leadName}. The unit has been released.`
          : `${profile.name} rejected the release request for lead ${leadName}.`),
      metadata: {
        unit_release_request_id: request.id,
        lead_id: request.lead_id,
        lead_name: leadName,
        project_id: projectId,
        project_name: projectName,
        decision_notes: request.decision_notes,
        decided_by: profile.name
      }
    })
  }
}

export const unitReleaseRequestService = new UnitReleaseRequestService()

