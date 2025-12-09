import { supabase } from '../../supabase/lib/supabase'
import { timelineService } from './timelineService'
import { QuotationService } from './quotationService'
import { formatDate } from '../utils/dateFormat'

interface QuotationExpiryMetadata {
  expiry_date: string
  selected_unit_ids?: string[]
  primary_unit_id?: string
    units_on_hold?: Array<{
      id: string
      plot_number: string
      status: string
      hold_by: string
      hold_valid_till?: string | null
    }>
  [key: string]: unknown
}

/**
 * Service for handling quotation expiry
 * Automatically releases units from hold when quotation expires
 */
export class QuotationExpiryService {
  /**
   * Check and process expired quotation for a single lead
   * This should be called when viewing/loading a deal to check if its quotation has expired
   */
  static async checkAndProcessExpiredQuotation(leadId: string): Promise<boolean> {
    try {
      // Check if lead is in Quotation stage
      const { data: lead, error: leadError } = await supabase
        .from('leads')
        .select('id, deal_stage, is_deal')
        .eq('id', leadId)
        .single()

      if (leadError || !lead) {
        console.error('Error fetching lead:', leadError)
        return false
      }

      // Only check if deal is in Quotation stage
      if (!lead.is_deal || lead.deal_stage !== 'Quotation') {
        return false
      }

      // Get quotation timeline event
      const events = await timelineService.getLeadTimelineEvents(leadId)
      const quotationEvent = events.find(
        (event) =>
          event.title === 'Deal Stage Changed to Quotation' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'new_stage' in event.metadata &&
          event.metadata.new_stage === 'Quotation' &&
          'expiry_date' in event.metadata
      )

      if (!quotationEvent || !quotationEvent.metadata) {
        return false // No expiry date set, nothing to check
      }

      const metadata = quotationEvent.metadata as QuotationExpiryMetadata
      const expiryDate = metadata.expiry_date

      if (!expiryDate) {
        return false // No expiry date
      }

      // Check if already processed (has expiry event)
      const hasExpiryEvent = events.some(
        (event) =>
          event.title === 'Quotation Expired - Units Released' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'expired_quotation_event_id' in event.metadata &&
          event.metadata.expired_quotation_event_id === quotationEvent.id
      )

      if (hasExpiryEvent) {
        return false // Already processed
      }

      // Check if expiry date has passed (using UTC for consistency)
      // FIX: Use > instead of >= and check end of expiry day to expire on the expiry date itself
      const today = new Date()
      const todayUTC = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))
      const expiryUTC = new Date(expiryDate + 'T23:59:59Z') // End of expiry day

      if (expiryUTC > todayUTC) {
        return false // Not expired yet
      }

      // Quotation has expired - process it
      await this.processExpiredQuotation(leadId, quotationEvent.id, metadata)

      return true
    } catch (error) {
      console.error('Error checking expired quotation:', error)
      return false
    }
  }

  /**
   * Process expired quotation - release units and create timeline event
   */
  private static async processExpiredQuotation(
    leadId: string,
    quotationEventId: string,
    metadata: QuotationExpiryMetadata
  ): Promise<void> {
    try {
      const selectedUnitIds = metadata.selected_unit_ids || []
      const unitsOnHold = metadata.units_on_hold || []
      const today = new Date()
      const todayUTC = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()))

      if (selectedUnitIds.length === 0) {
        // No units to release, but still create expiry event
        await this.createExpiryTimelineEvent(leadId, quotationEventId, [], [], metadata.expiry_date, [], [], [])
        return
      }

      // Release all units from hold
      const releasedUnits: string[] = []
      const releasedUnitsWithProject: Array<{ unitName: string; unitId: string; projectId: string | null; projectName: string | null }> = []
      const failedUnits: string[] = []
      const alreadySoldUnits: string[] = []
      const alreadyReleasedUnits: string[] = []

      // First, get all unit data with project IDs in batch
      const { data: unitsData } = await supabase
        .from('plots')
        .select('id, plot_number, status, project_id')
        .in('id', selectedUnitIds)

      // Build map of unit data and collect project IDs
      const unitDataMap = new Map<string, { plot_number: string; status: string; project_id: string | null }>()
      const projectIdsSet = new Set<string>()

      unitsData?.forEach(unit => {
        unitDataMap.set(unit.id, {
          plot_number: unit.plot_number,
          status: unit.status,
          project_id: unit.project_id
        })
        if (unit.project_id) {
          projectIdsSet.add(unit.project_id)
        }
      })

      // Fetch project names for all projects in one query
      const projectNameMap = new Map<string, string>()
      if (projectIdsSet.size > 0) {
        const { data: projectsData } = await supabase
          .from('projects')
          .select('id, name')
          .in('id', Array.from(projectIdsSet))

        projectsData?.forEach(project => {
          projectNameMap.set(project.id, project.name)
        })
      }

      // Now process each unit for release
      for (const unitId of selectedUnitIds) {
        try {
          const unitData = unitDataMap.get(unitId)

          if (!unitData) {
            const unitInfo = unitsOnHold.find((u) => u.id === unitId)
            failedUnits.push(unitInfo?.plot_number || unitId)
            continue
          }

          // Check if unit is already sold
          if (unitData.status === 'sold') {
            alreadySoldUnits.push(unitData.plot_number || unitId)
            continue
          }

          // Check if unit is already available (not on hold)
          if (unitData.status === 'available') {
            alreadyReleasedUnits.push(unitData.plot_number || unitId)
            continue
          }

          // Release unit if it's on hold
          if (unitData.status === 'hold' || unitData.status === 'strong_hold') {
            const holdMetadata = unitsOnHold.find((u) => u.id === unitId)
            const unitHoldExpiry =
              holdMetadata?.hold_valid_till || metadata.expiry_date

            const shouldRelease =
              !unitHoldExpiry ||
              new Date(unitHoldExpiry).getTime() <= todayUTC.getTime()

            if (!shouldRelease) {
              alreadyReleasedUnits.push(unitData.plot_number || unitId)
              continue
            }

            const { error: unitError } = await supabase
              .from('plots')
              .update({
                status: 'available',
                hold_by: null,
                hold_valid_till: null,
                updated_at: new Date().toISOString()
              })
              .eq('id', unitId)

            if (unitError) {
              console.error(`Error releasing unit ${unitId}:`, unitError)
              failedUnits.push(unitData.plot_number || unitId)
            } else {
              const unitName = unitData.plot_number || unitId
              releasedUnits.push(unitName)
              releasedUnitsWithProject.push({
                unitName,
                unitId,
                projectId: unitData.project_id || null,
                projectName: unitData.project_id ? (projectNameMap.get(unitData.project_id) || null) : null
              })
            }
          } else {
            // Unit in some other state
            failedUnits.push(unitData.plot_number || unitId)
          }
        } catch (unitError) {
          console.error(`Error processing unit ${unitId}:`, unitError)
          const unitInfo = unitsOnHold.find((u) => u.id === unitId)
          failedUnits.push(unitInfo?.plot_number || unitId)
        }
      }

      // Get current lead data BEFORE making any changes to check deal stage and determine stage reversion
      const { data: currentLead } = await supabase
        .from('leads')
        .select('plot_id, primary_plot_id, plot_ids, deal_stage, full_name')
        .eq('id', leadId)
        .single()

      if (!currentLead) {
        console.error(`Lead ${leadId} not found`)
        return
      }

      // Calculate which units are still valid (not released)
      const releasedUnitIds = releasedUnits.map(unitName => {
        const unit = unitsOnHold.find(u => u.plot_number === unitName)
        return unit?.id
      }).filter(Boolean) as string[]

      const remainingUnitIds = selectedUnitIds.filter(id => 
        !releasedUnitIds.includes(id) && 
        !alreadyReleasedUnits.some(name => {
          const unit = unitsOnHold.find(u => u.plot_number === name)
          return unit?.id === id
        })
      )

      // Calculate final plot_id and primary_plot_id after release (matching unit release request logic)
      const existingPlotIds = Array.isArray(currentLead.plot_ids) ? [...currentLead.plot_ids] : []
      const updatedPlotIds = existingPlotIds.filter(id => !releasedUnitIds.includes(id))
      const finalPlotId = currentLead.plot_id && releasedUnitIds.includes(currentLead.plot_id)
        ? (remainingUnitIds[0] ?? null)
        : currentLead.plot_id
      const finalPrimaryPlotId = currentLead.primary_plot_id && releasedUnitIds.includes(currentLead.primary_plot_id)
        ? (remainingUnitIds[0] ?? null)
        : currentLead.primary_plot_id

      // Check if all units are released - must check all three fields like unit release request does
      const allUnitsReleased =
        updatedPlotIds.length === 0 &&
        !finalPlotId &&
        !finalPrimaryPlotId

      const isQuotationStage = currentLead.deal_stage === 'Quotation'

      // Determine new stage if all units are released
      let newStage: string | undefined
      if (allUnitsReleased && isQuotationStage) {
        // Revert Quotation → Site Visit (if exists) or Qualified
        const events = await timelineService.getLeadTimelineEvents(leadId)
        const siteVisitEvent = events.find(e => 
          e.title === 'Deal Stage Changed to Site Visit' ||
          (e.metadata && typeof e.metadata === 'object' && 'new_stage' in e.metadata && e.metadata.new_stage === 'Site Visit')
        )
        newStage = siteVisitEvent ? 'Site Visit' : 'Qualified'
      }

      // Update quotation if deal is in Quotation stage and units are being released
      let updatedDealValue: number | null | undefined
      if (isQuotationStage && releasedUnitIds.length > 0) {
        try {
          // Get latest quotation for this lead
          const latestQuotation = await QuotationService.getLatestQuotation(leadId)
          if (latestQuotation) {
            // Remove the released units from quotation
            const updatedQuotation = await QuotationService.removeQuotationItemsByPlotIds(
              latestQuotation.id,
              releasedUnitIds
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
          console.error('Error updating quotation when units expired:', quotationError)
          // Continue with lead update even if quotation update fails
        }
      }

      // Build update payload - only include fields that need updating
      const updatePayload: {
        plot_ids?: string[] | null
        plot_id?: string | null
        primary_plot_id?: string | null
        deal_stage?: string
        deal_value?: number | null
      } = {}

      // Always update plot_ids, plot_id, and primary_plot_id when units are released
      if (releasedUnitIds.length > 0) {
        updatePayload.plot_ids = updatedPlotIds.length > 0 ? updatedPlotIds : null
        updatePayload.plot_id = finalPlotId
        updatePayload.primary_plot_id = finalPrimaryPlotId
      }

      if (newStage) {
        updatePayload.deal_stage = newStage
        updatePayload.deal_value = null // Clear deal value when reverting from Quotation
      } else if (updatedDealValue !== undefined) {
        // Update deal_value with new quotation total (if not reverting stage)
        updatePayload.deal_value = updatedDealValue
      }

      // Update lead with all changes
      if (Object.keys(updatePayload).length > 0) {
        await supabase
          .from('leads')
          .update(updatePayload)
          .eq('id', leadId)

        // Create timeline event for automatic stage reversion (with correct timestamp)
        if (allUnitsReleased && newStage) {
          // Get last released unit with project info for timeline description
          const lastReleasedUnit = releasedUnitsWithProject.length > 0
            ? releasedUnitsWithProject[releasedUnitsWithProject.length - 1]
            : null
          const lastReleasedUnitName = lastReleasedUnit?.unitName || 'Unknown'
          const lastReleasedUnitProject = lastReleasedUnit?.projectName
            ? ` (${lastReleasedUnit.projectName})`
            : ''

          const eventId = await timelineService.createTimelineEvent({
            lead_id: leadId,
            event_type: 'status_change',
            event_subtype: 'status_updated',
            title: `Deal Stage Changed to ${newStage}`,
            description: `Deal automatically reverted from "${currentLead.deal_stage}" to "${newStage}" because all units were released due to quotation expiry. Last unit released: ${lastReleasedUnitName}${lastReleasedUnitProject}.`,
            metadata: {
              old_stage: currentLead.deal_stage,
              new_stage: newStage,
              field: 'deal_stage',
              changed_by: 'System',
              reason: 'All units released due to quotation expiry',
              auto_reverted: true,
              last_released_unit: lastReleasedUnitName,
              last_released_unit_id: lastReleasedUnit?.unitId || null,
              last_released_unit_project_id: lastReleasedUnit?.projectId || null,
              last_released_unit_project_name: lastReleasedUnit?.projectName || null,
              expired_quotation_event_id: quotationEventId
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

      // Create timeline event documenting the expiry
      await this.createExpiryTimelineEvent(
        leadId,
        quotationEventId,
        releasedUnits,
        releasedUnitsWithProject,
        metadata.expiry_date,
        failedUnits,
        alreadySoldUnits,
        alreadyReleasedUnits
      )

      console.log(
        `Quotation expired for lead ${leadId}: Released ${releasedUnits.length} unit(s), Failed: ${failedUnits.length}`
      )
    } catch (error) {
      console.error('Error processing expired quotation:', error)
      throw error
    }
  }

  /**
   * Create timeline event for quotation expiry
   */
  private static async createExpiryTimelineEvent(
    leadId: string,
    quotationEventId: string,
    releasedUnits: string[],
    releasedUnitsWithProject: Array<{ unitName: string; unitId: string; projectId: string | null; projectName: string | null }>,
    expiryDate: string,
    failedUnits: string[] = [],
    alreadySoldUnits: string[] = [],
    alreadyReleasedUnits: string[] = []
  ): Promise<void> {
    try {
      // Get current user info for timeline event
      const savedSession = localStorage.getItem('user_session')
      interface UserSession {
        user_id: string
        name?: string
      }
      let userName = 'System'
      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession) as UserSession
          if (parsed.user_id) {
            const { data: userProfile } = await supabase
              .from('users')
              .select('name')
              .eq('id', parsed.user_id)
              .single()
            if (userProfile?.name) {
              userName = userProfile.name
            }
          }
        } catch (e) {
          console.error('Error getting user name:', e)
        }
      }

      const formattedExpiryDate = formatDate(expiryDate)
      let description = `Quotation expired on ${formattedExpiryDate}.`

      if (releasedUnits.length > 0) {
        // Format units with project names for description
        const unitDescriptions = releasedUnitsWithProject.map((unit: { unitName: string; projectName: string | null }) => {
          const projectInfo = unit.projectName ? ` (${unit.projectName})` : ''
          return `${unit.unitName}${projectInfo}`
        })
        description += ` Units released from hold: ${unitDescriptions.join(', ')}.`
      }
      
      if (alreadyReleasedUnits.length > 0) {
        description += ` Units already available: ${alreadyReleasedUnits.join(', ')}.`
      }

      if (alreadySoldUnits.length > 0) {
        description += ` Units already sold: ${alreadySoldUnits.join(', ')}.`
      }
      
      if (failedUnits.length > 0) {
        description += ` Failed to release: ${failedUnits.join(', ')}.`
      }

      if (releasedUnits.length === 0 && alreadyReleasedUnits.length === 0 && alreadySoldUnits.length === 0 && failedUnits.length === 0) {
        description += ' No units were on hold.'
      }

      await timelineService.createTimelineEvent({
        lead_id: leadId,
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: 'Quotation Expired - Units Released',
        description,
        metadata: {
          expired_quotation_event_id: quotationEventId,
          expiry_date: expiryDate,
          released_units: releasedUnits,
          released_units_with_project: releasedUnitsWithProject.map((unit: { unitName: string; unitId: string; projectId: string | null; projectName: string | null }) => ({
            unit_name: unit.unitName,
            unit_id: unit.unitId,
            project_id: unit.projectId,
            project_name: unit.projectName
          })),
          already_sold_units: alreadySoldUnits,
          already_released_units: alreadyReleasedUnits,
          failed_units: failedUnits,
          processed_by: userName,
          processed_at: new Date().toISOString()
        },
        priority: 'normal',
        is_private: false
      })

      // Dispatch custom event to notify timeline components to refresh
      window.dispatchEvent(
        new CustomEvent('timelineEventCreated', {
          detail: { leadId }
        })
      )
    } catch (error) {
      console.error('Error creating expiry timeline event:', error)
      throw error
    }
  }

  /**
   * Check all quotations for expiry (bulk check)
   * This can be called periodically or on deals page load
   */
  static async checkAllExpiredQuotations(): Promise<number> {
    try {
      // Get all deals in Quotation stage
      const { data: quotationDeals, error: dealsError } = await supabase
        .from('leads')
        .select('id')
        .eq('is_deal', true)
        .eq('deal_stage', 'Quotation')

      if (dealsError) {
        console.error('Error fetching quotation deals:', dealsError)
        return 0
      }

      if (!quotationDeals || quotationDeals.length === 0) {
        return 0
      }

      let processedCount = 0

      // Check each deal for expiry
      for (const deal of quotationDeals) {
        const wasProcessed = await this.checkAndProcessExpiredQuotation(deal.id)
        if (wasProcessed) {
          processedCount++
        }
        // Small delay to avoid overwhelming the database
        await new Promise((resolve) => setTimeout(resolve, 100))
      }

      if (processedCount > 0) {
        console.log(`Processed ${processedCount} expired quotation(s)`)
      }

      return processedCount
    } catch (error) {
      console.error('Error checking all expired quotations:', error)
      return 0
    }
  }
}
