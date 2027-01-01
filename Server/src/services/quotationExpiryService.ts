// Quotation Expiry Service
// Scheduled job for automatically checking and processing expired quotations

import { schedule, type ScheduledTask } from 'node-cron';
import type { Server as SocketIOServer } from 'socket.io';
import { supabase } from '../config/database.js';
import { FIRST_STAGE, stageWithoutUnits } from './dealStageRules.js';
import { DealStageService } from './dealStageService.js';

interface QuotationExpiryMetadata {
  expiry_date: string;
  selected_unit_ids?: string[];
  primary_unit_id?: string;
  units_on_hold?: Array<{
    id: string;
    plot_number: string;
    status: string;
    hold_by: string;
    hold_valid_till?: string | null;
  }>;
  new_stage?: string;
  expired_quotation_event_id?: string;
  [key: string]: unknown;
}

/** Quotation item row (plot/unit in a quotation) */
interface QuotationItemRow {
  plot_id: string;
  price?: number;
  quantity?: number;
}

/** Quotation row from database */
interface QuotationRecord {
  id: string;
  items?: QuotationItemRow[];
  total_amount?: number;
}

interface TimelineEvent {
  id: string;
  lead_id: string;
  title: string;
  metadata: QuotationExpiryMetadata | null;
  event_date: string;
}

export class QuotationExpiryService {
  private static cronJob: ScheduledTask | null = null;
  private static isRunning: boolean = false;
  private static io: SocketIOServer | null = null;

  /**
   * Set Socket.IO instance for real-time notifications
   */
  static setSocketIO(io: SocketIOServer): void {
    this.io = io;
  }

  /**
   * Get timeline events for a lead
   */
  private static async getLeadTimelineEvents(leadId: string): Promise<TimelineEvent[]> {
    try {
      const { data, error } = await supabase
        .from('timeline_events')
        .select('id, lead_id, title, metadata, event_date')
        .eq('lead_id', leadId)
        .order('event_date', { ascending: false });

      if (error) {
        console.error(`Error fetching timeline events for lead ${leadId}:`, error);
        return [];
      }

      return (data || []) as TimelineEvent[];
    } catch (error) {
      console.error(`Error fetching timeline events for lead ${leadId}:`, error);
      return [];
    }
  }

  /**
   * Create timeline event
   */
  private static async createTimelineEvent(
    leadId: string,
    eventData: {
      title: string;
      description?: string;
      metadata?: Record<string, unknown>;
      event_type: string;
      event_subtype: string;
      priority?: string;
      is_private?: boolean;
      agent_id: string;
      organization_id: string;
    }
  ): Promise<string | null> {
    try {
      const { data, error } = await supabase
        .from('timeline_events')
        .insert({
          lead_id: leadId,
          agent_id: eventData.agent_id,
          organization_id: eventData.organization_id,
          title: eventData.title,
          description: eventData.description || null,
          metadata: eventData.metadata || null,
          event_type: eventData.event_type,
          event_subtype: eventData.event_subtype,
          priority: eventData.priority || 'normal',
          is_private: eventData.is_private || false,
          event_date: new Date().toISOString()
        })
        .select('id')
        .single();

      if (error) {
        console.error('Error creating timeline event:', error);
        return null;
      }

      return data?.id || null;
    } catch (error) {
      console.error('Error creating timeline event:', error);
      return null;
    }
  }

  /**
   * Get latest quotation for a lead
   */
  private static async getLatestQuotation(leadId: string): Promise<QuotationRecord | null> {
    try {
      const { data, error } = await supabase
        .from('quotations')
        .select('id, items, total_amount')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error || !data) {
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error fetching latest quotation:', error);
      return null;
    }
  }

  /**
   * Remove quotation items by plot IDs
   */
  private static async removeQuotationItemsByPlotIds(
    quotationId: string,
    plotIds: string[]
  ): Promise<QuotationRecord | null> {
    try {
      const quotation = await this.getLatestQuotation(quotationId);
      if (!quotation) {
        return null;
      }

      const items: QuotationItemRow[] = quotation.items || [];
      const filteredItems = items.filter((item: QuotationItemRow) => !plotIds.includes(item.plot_id));

      let totalAmount = 0;
      filteredItems.forEach((item: QuotationItemRow) => {
        totalAmount += (item.price || 0) * (item.quantity || 1);
      });

      const { data, error } = await supabase
        .from('quotations')
        .update({
          items: filteredItems,
          total_amount: totalAmount,
          updated_at: new Date().toISOString()
        })
        .eq('id', quotationId)
        .select()
        .single();

      if (error) {
        console.error('Error updating quotation:', error);
        return null;
      }

      return {
        ...data,
        items: filteredItems,
        total_amount: totalAmount
      };
    } catch (error) {
      console.error('Error removing quotation items:', error);
      return null;
    }
  }

  /**
   * Check and process expired quotation for a single lead
   */
  static async checkAndProcessExpiredQuotation(leadId: string): Promise<{
    processed: boolean;
    releasedUnits: string[];
    leadId: string;
    organizationId: string | null;
  }> {
    try {
      // Check if lead is in Quotation stage
      const { data: lead, error: leadError } = await supabase
        .from('leads')
        .select('id, deal_stage, is_deal, organization_id, assigned_to')
        .eq('id', leadId)
        .single();

      if (leadError || !lead) {
        console.error('Error fetching lead:', leadError);
        return { processed: false, releasedUnits: [], leadId, organizationId: null };
      }

      // Only check if deal is in Quotation stage
      if (!lead.is_deal || lead.deal_stage !== 'Quotation') {
        return { processed: false, releasedUnits: [], leadId, organizationId: lead.organization_id };
      }

      // Get quotation timeline event
      const events = await this.getLeadTimelineEvents(leadId);
      const quotationEvent = events.find(
        (event) =>
          event.title === 'Deal Stage Changed to Quotation' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'new_stage' in event.metadata &&
          (event.metadata as QuotationExpiryMetadata).new_stage === 'Quotation' &&
          'expiry_date' in event.metadata
      );

      if (!quotationEvent || !quotationEvent.metadata) {
        return { processed: false, releasedUnits: [], leadId, organizationId: lead.organization_id };
      }

      const metadata = quotationEvent.metadata as QuotationExpiryMetadata;
      const expiryDate = metadata.expiry_date;

      if (!expiryDate) {
        return { processed: false, releasedUnits: [], leadId, organizationId: lead.organization_id };
      }

      // Check if already processed (has expiry event)
      const hasExpiryEvent = events.some(
        (event) =>
          event.title === 'Quotation Expired - Units Released' &&
          event.metadata &&
          typeof event.metadata === 'object' &&
          'expired_quotation_event_id' in event.metadata &&
          (event.metadata as QuotationExpiryMetadata).expired_quotation_event_id === quotationEvent.id
      );

      if (hasExpiryEvent) {
        return { processed: false, releasedUnits: [], leadId, organizationId: lead.organization_id };
      }

      // Check if expiry date has passed (using UTC for consistency)
      // FIX: Use > instead of >= to expire on the expiry date itself
      const today = new Date();
      const todayUTC = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
      const expiryUTC = new Date(expiryDate + 'T23:59:59Z'); // End of expiry day

      if (expiryUTC > todayUTC) {
        return { processed: false, releasedUnits: [], leadId, organizationId: lead.organization_id };
      }

      // Quotation has expired - process it
      const result = await this.processExpiredQuotation(
        leadId, 
        quotationEvent.id, 
        metadata,
        lead.organization_id,
        lead.assigned_to
      );
      return {
        processed: result.processed,
        releasedUnits: result.releasedUnits,
        leadId,
        organizationId: lead.organization_id
      };
    } catch (error) {
      console.error('Error checking expired quotation:', error);
      return { processed: false, releasedUnits: [], leadId, organizationId: null };
    }
  }

  /**
   * Process expired quotation - release units and create timeline event
   */
  private static async processExpiredQuotation(
    leadId: string,
    quotationEventId: string,
    metadata: QuotationExpiryMetadata,
    organizationId: string | null,
    assignedToId: string | null
  ): Promise<{ processed: boolean; releasedUnits: string[] }> {
    try {
      if (!organizationId) {
        console.error(`Cannot process expired quotation for lead ${leadId}: organization_id missing`);
        return { processed: false, releasedUnits: [] };
      }

      // Use assigned agent as agent_id, fallback to organization user ID if not assigned
      const agentId = assignedToId || organizationId;
      const selectedUnitIds = metadata.selected_unit_ids || [];
      const unitsOnHold = metadata.units_on_hold || [];
      const today = new Date();
      const todayUTC = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));

      if (selectedUnitIds.length === 0) {
        // No units to release, but still create expiry event
        await this.createExpiryTimelineEvent(
          leadId, 
          quotationEventId, 
          [], 
          [], 
          metadata.expiry_date, 
          [], 
          [], 
          [],
          organizationId,
          agentId
        );
        return { processed: true, releasedUnits: [] };
      }

      // Release all units from hold
      const releasedUnits: string[] = [];
      const releasedUnitsWithProject: Array<{ unitName: string; unitId: string; projectId: string | null; projectName: string | null }> = [];
      const failedUnits: string[] = [];
      const alreadySoldUnits: string[] = [];
      const alreadyReleasedUnits: string[] = [];

      // First, get all unit data with project IDs in batch
      const { data: unitsData } = await supabase
        .from('plots')
        .select('id, plot_number, status, project_id')
        .in('id', selectedUnitIds);

      // Build map of unit data and collect project IDs
      const unitDataMap = new Map<string, { plot_number: string; status: string; project_id: string | null }>();
      const projectIdsSet = new Set<string>();

      unitsData?.forEach(unit => {
        unitDataMap.set(unit.id, {
          plot_number: unit.plot_number,
          status: unit.status,
          project_id: unit.project_id
        });
        if (unit.project_id) {
          projectIdsSet.add(unit.project_id);
        }
      });

      // Fetch project names for all projects
      const projectNameMap = new Map<string, string>();
      if (projectIdsSet.size > 0) {
        const { data: projectsData } = await supabase
          .from('projects')
          .select('id, name')
          .in('id', Array.from(projectIdsSet));

        projectsData?.forEach(project => {
          projectNameMap.set(project.id, project.name);
        });
      }

      // Now process each unit for release
      for (const unitId of selectedUnitIds) {
        try {
          const unitData = unitDataMap.get(unitId);

          if (!unitData) {
            const unitInfo = unitsOnHold.find((u) => u.id === unitId);
            failedUnits.push(unitInfo?.plot_number || unitId);
            continue;
          }

          // Check if unit is already sold
          if (unitData.status === 'sold') {
            alreadySoldUnits.push(unitData.plot_number || unitId);
            continue;
          }

          // Check if unit is already available (not on hold)
          if (unitData.status === 'available') {
            alreadyReleasedUnits.push(unitData.plot_number || unitId);
            continue;
          }

          // Release unit if it's on hold
          // NOTE: 'strong_hold' (Super Hold) units are NOT auto-released. They become overdue instead.
          if (unitData.status === 'hold') {
            const holdMetadata = unitsOnHold.find((u) => u.id === unitId);
            const unitHoldExpiry = holdMetadata?.hold_valid_till || metadata.expiry_date;

            const shouldRelease =
              !unitHoldExpiry ||
              new Date(unitHoldExpiry).getTime() <= todayUTC.getTime();

            if (!shouldRelease) {
              alreadyReleasedUnits.push(unitData.plot_number || unitId);
              continue;
            }

            const { error: unitError } = await supabase
              .from('plots')
              .update({
                status: 'available',
                hold_by: null,
                hold_valid_till: null,
                updated_at: new Date().toISOString()
              })
              .eq('id', unitId);

            if (unitError) {
              console.error(`Error releasing unit ${unitId}:`, unitError);
              failedUnits.push(unitData.plot_number || unitId);
            } else {
              const unitName = unitData.plot_number || unitId;
              releasedUnits.push(unitName);
              releasedUnitsWithProject.push({
                unitName,
                unitId,
                projectId: unitData.project_id || null,
                projectName: unitData.project_id ? (projectNameMap.get(unitData.project_id) || null) : null
              });
            }
          } else if (unitData.status === 'strong_hold') {
            // Super holds (strong_hold) do NOT auto-release.
            // They simply remain as strong_hold, but effectively become "overdue" if dates pass.
            // We count them as "failed" to release in the context of this expiry check, 
            // or we could track them separately as 'overdue'. 
            // For now, let's just log them as failedUnits so they show up in the timeline as not released?
            // Or better, add a new category "overdue_units" in the event? 
            // The requirement says "not release the superhold ... a new tab should added that with overdue units".
            // So we explicitly do NOTHING to the DB row.

            // We can treat them as 'failedUnits' for the timeline event so the user knows they weren't released.
            // Or silently skip. failedUnits puts them in the "Failed to release" section of the description.
            failedUnits.push(`${unitData.plot_number || unitId} (Super Hold)`);
          } else {
            // Unit in some other state (e.g. sold)
            failedUnits.push(unitData.plot_number || unitId);
          }
        } catch (unitError) {
          console.error(`Error processing unit ${unitId}:`, unitError);
          const unitInfo = unitsOnHold.find((u) => u.id === unitId);
          failedUnits.push(unitInfo?.plot_number || unitId);
        }
      }

      // Get current lead data BEFORE making any changes to check deal stage and determine stage reversion
      const { data: currentLead } = await supabase
        .from('leads')
        .select('plot_id, primary_plot_id, plot_ids, deal_stage, full_name, organization_id')
        .eq('id', leadId)
        .single();

      if (!currentLead) {
        console.error(`Lead ${leadId} not found`);
        return { processed: false, releasedUnits: [] };
      }

      // Calculate which units are still valid (not released)
      const releasedUnitIds = releasedUnits.map(unitName => {
        const unit = unitsOnHold.find(u => u.plot_number === unitName);
        return unit?.id;
      }).filter(Boolean) as string[];

      const remainingUnitIds = selectedUnitIds.filter(id =>
        !releasedUnitIds.includes(id) &&
        !alreadyReleasedUnits.some(name => {
          const unit = unitsOnHold.find(u => u.plot_number === name);
          return unit?.id === id;
        })
      );

      // Calculate final plot_id and primary_plot_id after release
      const existingPlotIds = Array.isArray(currentLead.plot_ids) ? [...currentLead.plot_ids] : [];
      const updatedPlotIds = existingPlotIds.filter(id => !releasedUnitIds.includes(id));
      const finalPlotId = currentLead.plot_id && releasedUnitIds.includes(currentLead.plot_id)
        ? (remainingUnitIds[0] ?? null)
        : currentLead.plot_id;
      const finalPrimaryPlotId = currentLead.primary_plot_id && releasedUnitIds.includes(currentLead.primary_plot_id)
        ? (remainingUnitIds[0] ?? null)
        : currentLead.primary_plot_id;

      // Check if all units are released - must check all three fields like unit release request does
      const allUnitsReleased =
        updatedPlotIds.length === 0 &&
        !finalPlotId &&
        !finalPrimaryPlotId;

      const isQuotationStage = currentLead.deal_stage === 'Quotation';

      // Determine new stage if all units are released
      let newStage: string | undefined;
      if (allUnitsReleased && isQuotationStage) {
        // Revert Quotation → Site Visit (if exists) or Qualified
        const events = await this.getLeadTimelineEvents(leadId);
        const siteVisitEvent = events.find(e =>
          e.title === 'Deal Stage Changed to Site Visit' ||
          (e.metadata && typeof e.metadata === 'object' && 'new_stage' in e.metadata && (e.metadata as QuotationExpiryMetadata).new_stage === 'Site Visit')
        );
        newStage = siteVisitEvent ? stageWithoutUnits(await DealStageService.getStages(currentLead.organization_id)) : FIRST_STAGE;
      }

      // Update quotation if deal is in Quotation stage and units are being released
      let updatedDealValue: number | null | undefined;
      if (isQuotationStage && releasedUnitIds.length > 0) {
        try {
          // Get latest quotation for this lead
          const latestQuotation = await this.getLatestQuotation(leadId);
          if (latestQuotation) {
            // Remove the released units from quotation
            const updatedQuotation = await this.removeQuotationItemsByPlotIds(
              latestQuotation.id,
              releasedUnitIds
            );

            // Update deal_value to match quotation total
            if (updatedQuotation && (updatedQuotation.items?.length ?? 0) > 0) {
              // Still has items, use new total
              updatedDealValue = updatedQuotation.total_amount;
            } else {
              // No items left, clear deal_value (will be handled by stage reversion)
              updatedDealValue = null;
            }
          }
        } catch (quotationError) {
          console.error('Error updating quotation when units expired:', quotationError);
          // Continue with lead update even if quotation update fails
        }
      }

      // Build update payload - only include fields that need updating
      const updatePayload: {
        plot_ids?: string[] | null;
        plot_id?: string | null;
        primary_plot_id?: string | null;
        deal_stage?: string;
        deal_value?: number | null;
      } = {};

      // Always update plot_ids, plot_id, and primary_plot_id when units are released
      if (releasedUnitIds.length > 0) {
        updatePayload.plot_ids = updatedPlotIds.length > 0 ? updatedPlotIds : null;
        updatePayload.plot_id = finalPlotId;
        updatePayload.primary_plot_id = finalPrimaryPlotId;
      }

      if (newStage) {
        updatePayload.deal_stage = newStage;
        updatePayload.deal_value = null; // Clear deal value when reverting from Quotation
      } else if (updatedDealValue !== undefined) {
        // Update deal_value with new quotation total (if not reverting stage)
        updatePayload.deal_value = updatedDealValue;
      }

      // Update lead with all changes
      if (Object.keys(updatePayload).length > 0) {
        await supabase
          .from('leads')
          .update(updatePayload)
          .eq('id', leadId);

        // Create timeline event for automatic stage reversion (with correct timestamp)
        if (allUnitsReleased && newStage) {
          // Get last released unit with project info for timeline description
          const lastReleasedUnit = releasedUnitsWithProject.length > 0
            ? releasedUnitsWithProject[releasedUnitsWithProject.length - 1]
            : null;
          const lastReleasedUnitName = lastReleasedUnit?.unitName || 'Unknown';
          const lastReleasedUnitProject = lastReleasedUnit?.projectName
            ? ` (${lastReleasedUnit.projectName})`
            : '';

          await this.createTimelineEvent(leadId, {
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
            event_type: 'status_change',
            event_subtype: 'status_updated',
            priority: 'normal',
            is_private: false,
            agent_id: agentId,
            organization_id: organizationId
          });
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
        alreadyReleasedUnits,
        organizationId,
        agentId
      );

      return { processed: true, releasedUnits };
    } catch (error) {
      console.error('Error processing expired quotation:', error);
      return { processed: false, releasedUnits: [] };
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
    alreadyReleasedUnits: string[] = [],
    organizationId: string,
    agentId: string
  ): Promise<void> {
    try {
      const formattedExpiryDate = new Date(expiryDate).toLocaleDateString();
      let description = `Quotation expired on ${formattedExpiryDate}.`;

      if (releasedUnits.length > 0) {
        // Format units with project names for description
        const unitDescriptions = releasedUnitsWithProject.map(unit => {
          const projectInfo = unit.projectName ? ` (${unit.projectName})` : '';
          return `${unit.unitName}${projectInfo}`;
        });
        description += ` Units released from hold: ${unitDescriptions.join(', ')}.`;
      }

      if (alreadyReleasedUnits.length > 0) {
        description += ` Units already available: ${alreadyReleasedUnits.join(', ')}.`;
      }

      if (alreadySoldUnits.length > 0) {
        description += ` Units already sold: ${alreadySoldUnits.join(', ')}.`;
      }

      if (failedUnits.length > 0) {
        description += ` Failed to release: ${failedUnits.join(', ')}.`;
      }

      if (releasedUnits.length === 0 && alreadyReleasedUnits.length === 0 && alreadySoldUnits.length === 0 && failedUnits.length === 0) {
        description += ' No units were on hold.';
      }

      await this.createTimelineEvent(leadId, {
        title: 'Quotation Expired - Units Released',
        description,
        metadata: {
          expired_quotation_event_id: quotationEventId,
          expiry_date: expiryDate,
          released_units: releasedUnits,
          released_units_with_project: releasedUnitsWithProject.map(unit => ({
            unit_name: unit.unitName,
            unit_id: unit.unitId,
            project_id: unit.projectId,
            project_name: unit.projectName
          })),
          already_sold_units: alreadySoldUnits,
          already_released_units: alreadyReleasedUnits,
          failed_units: failedUnits,
          processed_by: 'System',
          processed_at: new Date().toISOString()
        },
        event_type: 'status_change',
        event_subtype: 'status_updated',
        priority: 'normal',
        is_private: false,
        agent_id: agentId,
        organization_id: organizationId
      });
    } catch (error) {
      console.error('Error creating expiry timeline event:', error);
      throw error;
    }
  }

  /**
   * Check all quotations for expiry (bulk check)
   */
  static async checkAllExpiredQuotations(): Promise<Array<{ leadId: string; releasedUnits: string[]; organizationId: string | null }>> {
    try {
      // Get all deals in Quotation stage
      const { data: quotationDeals, error: dealsError } = await supabase
        .from('leads')
        .select('id, organization_id')
        .eq('is_deal', true)
        .eq('deal_stage', 'Quotation');

      if (dealsError) {
        console.error('Error fetching quotation deals:', dealsError);
        return [];
      }

      if (!quotationDeals || quotationDeals.length === 0) {
        return [];
      }

      const results: Array<{ leadId: string; releasedUnits: string[]; organizationId: string | null }> = [];

      // Check each deal for expiry
      for (const deal of quotationDeals) {
        const result = await this.checkAndProcessExpiredQuotation(deal.id);
        if (result.processed && result.releasedUnits.length > 0) {
          results.push({
            leadId: result.leadId,
            releasedUnits: result.releasedUnits,
            organizationId: result.organizationId
          });

          // Emit Socket.IO event for real-time updates
          if (this.io && result.organizationId) {
            this.io.emit('quotation-expired', {
              leadId: result.leadId,
              organizationId: result.organizationId,
              releasedUnits: result.releasedUnits,
              timestamp: new Date().toISOString()
            });
          }
        }
        // Small delay to avoid overwhelming the database
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      if (results.length > 0) {
      }

      return results;
    } catch (error) {
      console.error('Error checking all expired quotations:', error);
      return [];
    }
  }

  /**
   * Start the scheduled job (runs every hour)
   */
  static startScheduledCheck(): void {
    if (this.isRunning) {
      return;
    }

    // Schedule job to run every hour at minute 0 (e.g., 1:00, 2:00, 3:00)
    this.cronJob = schedule('0 * * * *', async () => {
      await this.checkAllExpiredQuotations();
    }, {
      scheduled: true,
      timezone: 'UTC'
    });

    this.isRunning = true;

    // Run immediately once on startup
    void this.checkAllExpiredQuotations();
  }

  /**
   * Stop the scheduled job
   */
  static stopScheduledCheck(): void {
    if (!this.isRunning) {
      return;
    }

    if (this.cronJob) {
      this.cronJob.stop();
      this.cronJob = null;
    }

    this.isRunning = false;
  }

  /**
   * Get status of scheduled check
   */
  static getStatus(): { isRunning: boolean; schedule: string } {
    return {
      isRunning: this.isRunning,
      schedule: 'Every hour at minute 0'
    };
  }
}

