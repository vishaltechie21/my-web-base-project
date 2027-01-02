import { supabase } from '../config/database.js';
import { assertCanViewLead, type LeadAccessContext } from './leadAccess.js';
import { LeadAccessService } from './LeadAccessService.js';
import { FIRST_STAGE, isActive, VISIT_STAGE } from './dealStageRules.js';
import { DealStageService, stageEvent } from './dealStageService.js';
import { shouldAutoAssignLeadToCreator } from '../authorization/leadAuthorization.js';
import {
  assertLeadRecord,
  assertLeadRecords,
  LeadSourceTrackingService,
  type LeadRecord,
} from './leadSourceTrackingService.js';

export interface CreateLeadParams {
  name: string;
  phone: string;
  project_id: string;
  email?: string;
  budget?: string;
  status?: string;
  source?: string;
  organization_id: string;
  assigned_to?: string | null;
  [key: string]: unknown;
}

export interface UpdateLeadParams {
  id: string;
  updateData: Partial<CreateLeadParams>;
  userRole: string;
  userId: string;
  organizationId?: string | null;
  assignerPermissions?: string[] | null;
}

export interface LeadQueryParams {
  is_deal?: string;
  status?: string;
  source?: string;
  phone?: string;
  page?: string;
  limit?: string;
  [key: string]: string | undefined;
}

export class LeadsService {
  /**
   * Fetch all leads based on role
   */
  static async getLeads(organizationId: string, userRole: string, userId: string, queryParams: LeadQueryParams, permissions?: string[]) {
    let query = supabase.from('leads').select('*, users!leads_assigned_to_fkey(name, email)');

    const ctx: LeadAccessContext = {
      userId,
      userRole,
      organizationId: userRole === 'organization' ? userId : organizationId,
      permissions,
    };

    let managerAssigneeIds: string[] | undefined;
    if (userRole !== 'administrator' && userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(
        userId,
        ctx.organizationId
      );
    }

    query = LeadAccessService.applyLeadListVisibility(query, ctx, { managerAssigneeIds });

    if (queryParams.is_deal) {
      query = query.eq('is_deal', queryParams.is_deal === 'true');
    }

    if (queryParams.status) query = query.eq('status', queryParams.status);
    if (queryParams.source) query = query.eq('source', queryParams.source);
    if (queryParams.phone) query = query.ilike('phone', `%${queryParams.phone}%`);

    // Pagination
    const page = parseInt(queryParams.page || '1') || 1;
    const limit = parseInt(queryParams.limit || '1000') || 1000;
    const start = (page - 1) * limit;
    const end = start + limit - 1;

    query = query.range(start, end).order('created_at', { ascending: false });

    const { data, error, count } = await query;
    if (error) throw error;
    const leads = data || [];
    assertLeadRecords(leads);

    // Safely attach tracking data - if it fails, return leads without tracking
    let leadsWithTracking
    try {
      leadsWithTracking = await LeadSourceTrackingService.attachTrackingToLeads(leads);
    } catch (trackingError) {
      console.error('Failed to attach lead source tracking, returning leads without tracking:', trackingError);
      // Return leads with empty tracking arrays as fallback
      leadsWithTracking = leads.map(lead => ({
        ...lead,
        lead_source_tracking: [],
        total_enquiries: Math.max(Number(lead.enquiry_count ?? 1), 1),
      }));
    }

    return { data: leadsWithTracking, count };
  }

  static async getLeadById(id: string, userRole: string, userId: string, organizationId?: string | null, permissions?: string[]) {
    const { data: lead, error } = await supabase.from('leads').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!lead) throw new Error('Lead not found');
    assertLeadRecord(lead);

    const ctx: LeadAccessContext = { userId, userRole, organizationId, permissions };
    let managerAssigneeIds: string[] | undefined;
    if (userRole !== 'administrator' && userRole !== 'organization') {
      managerAssigneeIds = await LeadAccessService.getManagerVisibleAssigneeIds(userId, organizationId);
    }
    assertCanViewLead(lead as { organization_id?: string | null; assigned_to?: string | null }, ctx, managerAssigneeIds);

    const leadWithDefaults = await this.applySiteVisitDefaults(lead);

    // Safely attach tracking data - if it fails, return lead without tracking
    try {
      return await LeadSourceTrackingService.attachTrackingToLead(leadWithDefaults);
    } catch (trackingError) {
      console.error('Failed to attach lead source tracking, returning lead without tracking:', trackingError);
      // Return lead with empty tracking arrays as fallback
      return {
        ...leadWithDefaults,
        lead_source_tracking: [],
        total_enquiries: Math.max(Number(leadWithDefaults.enquiry_count ?? 1), 1),
      };
    }
  }

  private static async applySiteVisitDefaults(lead: LeadRecord): Promise<LeadRecord> {
    const subsourceValue = String(lead.subsource || '')
      .toLowerCase()
      .trim();
    const isSiteVisit = subsourceValue === 'site visit' || subsourceValue === 'site visite';
    if (!isSiteVisit) return lead;

    const updatePayload: Record<string, unknown> = {};
    if (!lead.is_deal) updatePayload.is_deal = true;
    const stage = lead.deal_stage as string | null | undefined;
    if (!stage || stage === FIRST_STAGE) {
      const stages = await DealStageService.getStages(lead.organization_id as string | null);
      if (isActive(VISIT_STAGE, stages)) updatePayload.deal_stage = VISIT_STAGE;
    }

    if (Object.keys(updatePayload).length === 0) return lead;

    const { data, error } = await supabase
      .from('leads')
      .update(updatePayload)
      .eq('id', lead.id)
      .select('*')
      .single();
    if (error || !data) return lead;
    assertLeadRecord(data);
    return data;
  }

  static async getAssignedUserProfile(userId: string) {
    const { data, error } = await supabase.from('users').select('*').eq('id', userId).single();
    if (error) return null;
    return data;
  }

  static async getLeadPlotsForProfile(leadId: string, userRole: string, userId: string, organizationId?: string | null) {
    const lead = await this.getLeadById(leadId, userRole, userId, organizationId);
    const l = lead as Record<string, unknown>;
    const tracked = new Set<string>();
    const plotIds = l.plot_ids;
    if (Array.isArray(plotIds)) {
      plotIds.forEach((x: unknown) => {
        if (typeof x === 'string' && x) tracked.add(x);
      });
    }
    if (l.plot_id && typeof l.plot_id === 'string') tracked.add(l.plot_id);
    if (l.primary_plot_id && typeof l.primary_plot_id === 'string') tracked.add(l.primary_plot_id);
    if (tracked.size === 0) return [];

    const { data, error } = await supabase
      .from('plots')
      .select(
        `
        id,
        plot_number,
        project_id,
        status,
        hold_by,
        hold_valid_till,
        projects ( name ),
        blocks ( name )
      `
      )
      .in('id', Array.from(tracked));
    if (error) throw error;
    return data || [];
  }

  private static async fetchAssigneeAndAssert(
    assigneeId: string,
    userRole: string,
    userId: string,
    organizationId: string | null | undefined,
    leadOrganizationId: string | null | undefined,
    assignerPermissions?: string[] | null
  ) {
    const { data: assignee, error } = await supabase
      .from('users')
      .select('id, name, email, role, organization_id, parent_id, status, permissions')
      .eq('id', assigneeId)
      .single();
    if (error || !assignee) throw new Error('Assignee not found');
    if ((assignee.status || 'active').toLowerCase() !== 'active') {
      throw new Error('Assignee is not active');
    }

    const ctx: LeadAccessContext = {
      userId,
      userRole,
      organizationId: organizationId ?? null,
      permissions: assignerPermissions ?? null,
    };
    await LeadAccessService.assertCanAssignLeadTo(assignee, ctx, leadOrganizationId);

    return assignee;
  }

  private static async cascadeDeleteLeadIds(leadIds: string[]) {
    const { error: callLogsError } = await supabase.from('call_logs').delete().in('lead_id', leadIds);
    if (callLogsError) throw new Error('Failed to delete related call logs');

    const { error: timelineError } = await supabase.from('timeline_events').delete().in('lead_id', leadIds);
    if (timelineError) throw new Error('Failed to delete related timeline events');

    await supabase.from('tasks').delete().in('lead_id', leadIds);

    const { error } = await supabase.from('leads').delete().in('id', leadIds);
    if (error) throw error;
  }

  static async bulkDeleteLeads(
    leadIds: string[],
    userRole: string,
    userId: string,
    organizationId?: string | null
  ) {
    if (!leadIds.length) return { success: true, deleted: 0 };
    // Authorization is handled upstream by the authorize('leads', 'delete') middleware
    // which checks the delete_lead_btn permission.

    for (const id of leadIds) {
      await this.getLeadById(id, userRole, userId, organizationId);
    }

    await this.cascadeDeleteLeadIds(leadIds);
    return { success: true, deleted: leadIds.length };
  }

  static async bulkAssignLeads(
    leadIds: string[],
    assigneeId: string,
    userRole: string,
    userId: string,
    organizationId?: string | null,
    assignerPermissions?: string[] | null
  ) {
    if (!leadIds.length) return { success: true, updated: 0 };

    const leads: LeadRecord[] = [];
    for (const id of leadIds) {
      const lead = await this.getLeadById(id, userRole, userId, organizationId);
      leads.push(lead);
    }

    for (const lead of leads) {
      await this.fetchAssigneeAndAssert(
        assigneeId,
        userRole,
        userId,
        organizationId,
        lead.organization_id as string | null,
        assignerPermissions
      );
    }

    const { error } = await supabase.from('leads').update({ assigned_to: assigneeId }).in('id', leadIds);
    if (error) throw error;
    return { success: true, updated: leadIds.length };
  }

  static async createLead(
    userId: string,
    userRole: string,
    params: CreateLeadParams,
    creatorPermissions?: string[] | null
  ) {
    // The frontend sends 'name' but the leads table uses 'full_name'
    const name = params.name || params.full_name as string | undefined;
    if (!name || !params.phone) {
      throw new Error('Name and phone are required fields');
    }

    // Auto-assign when creator has assign_lead (permission-based, not role-based)
    let assigned_to = params.assigned_to;
    if (!assigned_to && shouldAutoAssignLeadToCreator(creatorPermissions, userRole)) {
      assigned_to = userId;
    }

    if (assigned_to) {
      const leadOrgId = params.organization_id || (userRole === 'organization' ? userId : null);
      await this.fetchAssigneeAndAssert(
        assigned_to,
        userRole,
        userId,
        leadOrgId,
        leadOrgId,
        creatorPermissions
      );
    }

    // Build a clean insert payload with only valid leads table columns.
    // Strip fields that don't exist in the leads table (e.g. 'name', 'budget', 'source')
    // to prevent Supabase from rejecting the insert.
    const {
      name: _name,        // not a leads column — mapped to full_name below
      budget: _budget,    // not a leads column
      source: _source,    // not a leads column — mapped to lead_source below
      updated_at: _updated_at, // not a leads column (doesn't exist yet)
      ...cleanParams
    } = params as Record<string, unknown>;

    const leadSource = LeadSourceTrackingService.normalizeSourceName(
      cleanParams.lead_source || _source,
      'Manual Entry'
    );
    const existingLead = await LeadSourceTrackingService.findExistingLeadByPhone({
      organizationId: typeof cleanParams.organization_id === 'string' ? cleanParams.organization_id : null,
      phone: typeof cleanParams.phone === 'string' ? cleanParams.phone : null,
      mobile: typeof cleanParams.mobile === 'string' ? cleanParams.mobile : null,
    });

    if (existingLead) {
      // If an existing lead already exists and is assigned to another user,
      // agents should not be allowed to create a duplicate lead under their own account.
      if (
        existingLead.assigned_to &&
        existingLead.assigned_to !== userId &&
        userRole !== 'organization' &&
        userRole !== 'administrator'
      ) {
        throw new Error('Lead already assigned to another agent');
      }
      const nextCount = await LeadSourceTrackingService.incrementLeadEnquiryCount(
        existingLead.id,
        existingLead.enquiry_count
      );
      await LeadSourceTrackingService.incrementSourceTracking(existingLead.id, leadSource);

      const { data: updatedExisting, error: fetchError } = await supabase
        .from('leads')
        .select('*')
        .eq('id', existingLead.id)
        .single();

      if (fetchError || !updatedExisting) {
        throw new Error(fetchError?.message || 'Failed to load existing lead');
      }
      assertLeadRecord(updatedExisting);

      const hydratedLead = await LeadSourceTrackingService.attachTrackingToLead({
        ...updatedExisting,
        enquiry_count: nextCount,
      });
      return hydratedLead;
    }

    const insertPayload = {
      ...cleanParams,
      full_name: (cleanParams.full_name as string) || name,
      lead_source: leadSource,
      assigned_to,
      enquiry_count: 1,
      created_at: new Date().toISOString(),
    };

    // Re-check for existing lead just before insert to avoid race-condition duplicates
    const recheckExisting = await LeadSourceTrackingService.findExistingLeadByPhone({
      organizationId: typeof cleanParams.organization_id === 'string' ? cleanParams.organization_id : null,
      phone: typeof cleanParams.phone === 'string' ? cleanParams.phone : null,
      mobile: typeof cleanParams.mobile === 'string' ? cleanParams.mobile : null,
    });

    if (recheckExisting) {
      // another process created the lead in the meantime — increment enquiry/source tracking and return it
      const nextCount = await LeadSourceTrackingService.incrementLeadEnquiryCount(
        recheckExisting.id,
        recheckExisting.enquiry_count
      );
      await LeadSourceTrackingService.incrementSourceTracking(recheckExisting.id, leadSource);

      const { data: updatedExisting, error: fetchError } = await supabase
        .from('leads')
        .select('*')
        .eq('id', recheckExisting.id)
        .single();

      if (fetchError || !updatedExisting) {
        throw new Error(fetchError?.message || 'Failed to load existing lead');
      }
      assertLeadRecord(updatedExisting);

      return LeadSourceTrackingService.attachTrackingToLead({
        ...updatedExisting,
        enquiry_count: nextCount,
      });
    }

    const { data, error } = await supabase.from('leads').insert(insertPayload).select().single();

    if (error) {
      console.error('Supabase createLead error:', error);
      throw new Error(error.message || 'Failed to create lead');
    }
    assertLeadRecord(data);
    await LeadSourceTrackingService.createInitialTracking(
      data.id,
      leadSource,
      typeof data.created_at === 'string' ? data.created_at : null
    );

    // Add timeline event
    const { error: timelineError } = await supabase.from('timeline_events').insert({
      lead_id: data.id,
      organization_id: data.organization_id,
      agent_id: userId,
      event_type: 'status_change',
      event_subtype: 'status_updated',
      title: 'Lead Created',
      description: 'Lead created manually',
      metadata: { source: leadSource },
      event_date: new Date().toISOString()
    });

    if (timelineError) {
      console.error('❌ Failed to create timeline event for manual lead:', timelineError);
    }

    return LeadSourceTrackingService.attachTrackingToLead(data);
  }

  static async updateLead(params: UpdateLeadParams) {
    const { id, updateData, userRole, userId, organizationId, assignerPermissions } = params;

    // Verify access first
    const existing = await this.getLeadById(id, userRole, userId, organizationId);

    const prevAssigned = (existing as { assigned_to?: string | null }).assigned_to;
    if (
      updateData.assigned_to !== undefined &&
      updateData.assigned_to !== prevAssigned &&
      updateData.assigned_to
    ) {
      await this.fetchAssigneeAndAssert(
        updateData.assigned_to as string,
        userRole,
        userId,
        organizationId,
        (existing as { organization_id?: string | null }).organization_id,
        assignerPermissions
      );
    }

    // Clean update data to remove fields that don't exist in the leads table
    const {
      name,
      budget,
      source,
      project_id,
      ...cleanUpdateData
    } = updateData as Record<string, unknown>;

    if (name) cleanUpdateData.full_name = name;
    if (source) cleanUpdateData.lead_source = source;

    const oldStage = (existing as { deal_stage?: string | null }).deal_stage;
    const newStage = cleanUpdateData.deal_stage as string | null | undefined;
    const company = (existing as { organization_id?: string | null }).organization_id ?? null;
    const stages = newStage && newStage !== oldStage ? await DealStageService.assertCanMoveTo(company, newStage) : null;

    const { data, error } = await supabase.from('leads')
      .update(cleanUpdateData)
      .eq('id', id)
      .select().single();

    if (error) {
      console.error('Supabase updateLead error:', error);
      // A database that still has the fixed list of six stages.
      if (error.code === '23514' && stages) throw new Error('This stage needs a database update first: 115_crm_deal_stages.sql');
      throw new Error(error.message || 'Failed to update lead');
    }

    // Add timeline events for status or stage changes
    const oldStatus = (existing as any).status;
    const newStatus = cleanUpdateData.status;

    if (newStatus && newStatus !== oldStatus) {
      await supabase.from('timeline_events').insert({
        lead_id: id,
        organization_id: (existing as any).organization_id,
        agent_id: userId,
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: `Status changed from ${oldStatus || 'Not Contacted'} to ${newStatus}`,
        description: `Lead status was updated to ${newStatus}`,
        metadata: {
          old_status: oldStatus || 'Not Contacted',
          new_status: newStatus
        },
        is_system: true
      });
    }

    if (newStage && stages) {
      await supabase
        .from('timeline_events')
        .insert(stageEvent({ leadId: id, organizationId: company, actorId: userId, from: oldStage, to: newStage, stages }));
    }

    return data;
  }

  static async deleteLead(id: string, userRole: string, userId: string, organizationId?: string | null) {
    // Authorization is handled upstream by the authorize('leads', 'delete') middleware
    // which checks the delete_lead_btn permission.
    await this.getLeadById(id, userRole, userId, organizationId);
    await this.cascadeDeleteLeadIds([id]);
    return { success: true, id };
  }

  static async importLeads(organizationId: string, userId: string, userRole: string, leads: Record<string, unknown>[]) {
    if (!Array.isArray(leads) || leads.length === 0) {
      throw new Error('Invalid or empty leads array for import');
    }

    console.log('📥 Processing import:', {
      leadsCount: leads.length,
      organizationId,
      firstLead: leads[0]
    });

    const preparedLeads = leads.map((l, index) => {
      // Validate that lead has name (first_name, last_name, full_name, or name)
      const hasName = l.first_name || l.last_name || l.full_name || l.name;

      // Validate that lead has phone (required)
      const hasPhone = l.phone;

      if (!hasName) {
        throw new Error(`Row ${index + 1}: Missing name field (first_name, last_name, or full_name required)`);
      }

      if (!hasPhone) {
        throw new Error(`Row ${index + 1}: Missing phone number`);
      }

      // Build prepared lead with explicit field handling
      const prepared: Record<string, unknown> = {
        // Required fields
        id: l.id,

        // Name fields
        first_name: l.first_name || null,
        last_name: l.last_name || null,
        full_name: l.full_name || null,

        // Contact fields
        phone: l.phone || null,
        email: l.email || null,
        mobile: l.mobile || null,

        // Address fields
        street: l.street || null,
        city: l.city || null,
        state: l.state || null,
        postal_code: l.postal_code || null,
        country: l.country || null,

        // Other fields
        title: l.title || null,
        company: l.company || null,
        fax: l.fax || null,
        currency: l.currency || null,
        priority: l.priority || null,
        private: l.private || null,
        web_page: l.web_page || null,
        email_opt_out: l.email_opt_out || null,
        description: l.description || null,

        // Status and lead source
        status: l.status || 'Not Contacted',
        lead_source: l.lead_source || 'Excel Import',

        // Deal fields
        is_deal: l.is_deal || false,

        // Organization and user fields
        organization_id: organizationId,

        // Default empty array for plot_ids (required field)
        plot_ids: []
      };

      return prepared;
    });

    const { data, error } = await supabase.from('leads').insert(preparedLeads).select();

    if (error) {
      console.error('❌ Supabase insert error:', {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint
      });
      throw new Error(`Database insert failed: ${error.message}`);
    }

    console.log('✅ Leads inserted successfully:', data?.length);
    return data;
  }

  static async getLeadStats(organizationId: string, userRole: string, userId: string) {
    // Very simplified stats returning overall counts
    let query = supabase.from('leads').select('id, status, is_deal, source');

    if (userRole === 'organization') {
      query = query.eq('organization_id', organizationId);
    } else if (userRole === 'agent') {
      query = query.eq('assigned_to', userId);
    }

    const { data, error } = await query;
    if (error) throw error;

    const stats = {
      total: data.length,
      deals: data.filter(d => d.is_deal).length,
      active: data.filter(d => !d.is_deal && d.status !== 'lost').length,
    };

    return stats;
  }

  static async convertToSale(leadId: string, saleData: { total_value: number }, userRole: string, userId: string, organizationId?: string | null) {
    // Verify access
    const lead = await this.getLeadById(leadId, userRole, userId, organizationId);

    if (lead.is_deal) {
      throw new Error('Lead is already converted to a deal');
    }

    // Example logic using a transaction-like process
    const { data: updatedLead, error: leadError } = await supabase.from('leads')
      .update({
        is_deal: true,
        status: 'closed_won',
        deal_value: saleData.total_value,
      })
      .eq('id', leadId).select().single();

    if (leadError) throw leadError;

    // Create sale record
    const { data: sale, error: saleError } = await supabase.from('sales').insert({
      lead_id: leadId,
      organization_id: lead.organization_id,
      agent_id: lead.assigned_to,
      amount: saleData.total_value,
      sale_date: new Date().toISOString(),
      status: 'completed'
    }).select().single();

    if (saleError) throw saleError;

    return { lead: updatedLead, sale };
  }
}
