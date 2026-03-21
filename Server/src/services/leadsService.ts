import { supabase } from '../config/database.js';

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
  static async getLeads(organizationId: string, userRole: string, userId: string, queryParams: LeadQueryParams) {
    let query = supabase.from('leads').select('*, projects(name), users!leads_assigned_to_fkey(name, email)');

    // Role-based filtering
    if (userRole === 'organization') {
      query = query.eq('organization_id', organizationId);
    } else if (userRole === 'manager') {
      const { data: agents } = await supabase.from('users').select('id').eq('parent_id', userId);
      const agentIds = agents?.map(a => a.id) || [];
      if (agentIds.length > 0) {
        query = query.in('assigned_to', agentIds);
      } else {
        query = query.eq('assigned_to', userId); // Fallback
      }
    } else if (userRole === 'agent' || userRole === 'channel_partner') {
      query = query.eq('assigned_to', userId);
    }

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
    
    return { data, count };
  }

  static async getLeadById(id: string, userRole: string, userId: string) {
    const { data: lead, error } = await supabase.from('leads').select('*').eq('id', id).single();
    if (error) throw error;
    if (!lead) throw new Error('Lead not found');

    // Access control check
    if (userRole === 'agent' && lead.assigned_to !== userId) {
      throw new Error('Unauthorized to access this lead');
    }
    
    // Simplistic manager check
    if (userRole === 'manager') {
      const { data: agents } = await supabase.from('users').select('id').eq('parent_id', userId);
      const agentIds = agents?.map(a => a.id) || [];
      const assignedTo = lead.assigned_to as string;
      if (!agentIds.includes(assignedTo) && assignedTo !== userId) {
        throw new Error('Unauthorized to access this lead');
      }
    }

    return lead;
  }

  static async createLead(userId: string, userRole: string, params: CreateLeadParams) {
    if (!params.name || !params.phone || !params.project_id) {
      throw new Error('Name, phone, and project_id are required fields');
    }

    // Determine assigned_to logic based on role if not explicitly provided
    let assigned_to = params.assigned_to;
    if (!assigned_to && (userRole === 'agent' || userRole === 'manager' || userRole === 'channel_partner')) {
      assigned_to = userId;
    }

    const { data, error } = await supabase.from('leads').insert({
      ...params,
      assigned_to,
      created_by: userId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).select().single();

    if (error) throw error;
    
    // Add timeline event
    await supabase.from('timeline_events').insert({
      lead_id: data.id,
      organization_id: data.organization_id,
      agent_id: userId,
      event_type: 'lead',
      event_subtype: 'lead_created',
      metadata: { source: params.source || 'Manual' },
      is_system: true
    });

    return data;
  }

  static async updateLead(params: UpdateLeadParams) {
    const { id, updateData, userRole, userId } = params;
    
    // Verify access first
    await this.getLeadById(id, userRole, userId);

    const { data, error } = await supabase.from('leads')
      .update({ ...updateData, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select().single();

    if (error) throw error;
    return data;
  }

  static async deleteLead(id: string, userRole: string, userId: string) {
    // Check access
    await this.getLeadById(id, userRole, userId);

    const { error } = await supabase.from('leads').delete().eq('id', id);
    if (error) throw error;

    return { success: true, id };
  }

  static async importLeads(organizationId: string, userId: string, userRole: string, leads: Record<string, unknown>[]) {
    if (!Array.isArray(leads) || leads.length === 0) {
      throw new Error('Invalid or empty leads array for import');
    }

    const preparedLeads = leads.map(l => {
      if (!l.name || (!l.phone && !l.email)) {
        throw new Error('Each imported lead must have a name, and either phone or email');
      }
      return {
        ...l,
        organization_id: organizationId,
        created_by: userId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    });

    const { data, error } = await supabase.from('leads').insert(preparedLeads).select();
    if (error) throw error;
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

  static async convertToSale(leadId: string, saleData: { total_value: number }, userRole: string, userId: string) {
    // Verify access
    const lead = await this.getLeadById(leadId, userRole, userId);
    
    if (lead.is_deal) {
      throw new Error('Lead is already converted to a deal');
    }

    // Example logic using a transaction-like process
    const { data: updatedLead, error: leadError } = await supabase.from('leads')
      .update({ 
        is_deal: true, 
        status: 'closed_won',
        deal_value: saleData.total_value,
        updated_at: new Date().toISOString()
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
