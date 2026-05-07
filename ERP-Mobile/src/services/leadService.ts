import { supabase } from '../config/supabase';
import type { Lead } from '../types/lead';
import { TimelineService } from './timelineService';

export class LeadService {
    private static normalizeLeadUpdates(updates: Partial<Lead>): Partial<Lead> {
        const normalized: Partial<Lead> = { ...updates };

        if (typeof normalized.date === 'string') {
            const dateValue = normalized.date.trim();
            if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(dateValue)) {
                const [day, month, year] = dateValue.split(/[-/]/);
                normalized.date = `${year}-${month}-${day}`;
            }
        }

        if (typeof normalized.time === 'string') {
            const timeValue = normalized.time.trim();
            const timeMatch = timeValue.match(/^(\d{1,2}):(\d{2})\s*([aApP][mM])$/);
            if (timeMatch) {
                let hour = Number.parseInt(timeMatch[1], 10);
                const minute = timeMatch[2];
                const meridiem = timeMatch[3].toLowerCase();
                if (meridiem === 'pm' && hour < 12) {
                    hour += 12;
                }
                if (meridiem === 'am' && hour === 12) {
                    hour = 0;
                }
                normalized.time = `${hour.toString().padStart(2, '0')}:${minute}`;
            }
        }

        return normalized;
    }
    /**
     * Get all leads for an organization
     */
    static async getLeads(organizationId: string): Promise<Lead[]> {
        try {
            const { data, error } = await supabase
                .from('leads')
                .select(`
                    *,
                    assigned_user:users!leads_assigned_to_fkey(id, name)
                `)
                .eq('organization_id', organizationId)
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Error fetching leads:', error);
                throw new Error(error.message);
            }

            return data || [];
        } catch (error) {
            console.error('Error in getLeads:', error);
            throw error;
        }
    }

    /**
     * Get leads assigned to a specific user (agent)
     */
    static async getMyLeads(userId: string): Promise<Lead[]> {
        try {
            const { data, error } = await supabase
                .from('leads')
                .select(`
                    *,
                    assigned_user:users!leads_assigned_to_fkey(id, name)
                `)
                .eq('assigned_to', userId)
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Error fetching my leads:', error);
                throw new Error(error.message);
            }

            return data || [];
        } catch (error) {
            console.error('Error in getMyLeads:', error);
            throw error;
        }
    }

    /**
     * Get leads for a channel partner (their own + their agents)
     */
    static async getChannelPartnerLeads(channelPartnerId: string): Promise<Lead[]> {
        try {
            const { data: agents, error: agentsError } = await supabase
                .from('users')
                .select('id')
                .eq('parent_id', channelPartnerId)
                .in('role', ['agent', 'independent_agent']);

            if (agentsError) {
                console.error('Error fetching channel partner agents:', agentsError);
                throw new Error(agentsError.message);
            }

            const agentIds = (agents || []).map(agent => agent.id);
            const assignedIds = [channelPartnerId, ...agentIds];
            const { data: assignedLeads, error: assignedError } = await supabase
                .from('leads')
                .select(`
                    *,
                    assigned_user:users!leads_assigned_to_fkey(id, name)
                `)
                .in('assigned_to', assignedIds)
                .order('created_at', { ascending: false });

            if (assignedError) {
                console.error('Error fetching assigned leads:', assignedError);
                throw new Error(assignedError.message);
            }
            return assignedLeads || [];
        } catch (error) {
            console.error('Error in getChannelPartnerLeads:', error);
            throw error;
        }
    }

    /**
     * Create a new lead
     */
    static async createLead(lead: Partial<Lead>): Promise<Lead> {
        try {
            const { data, error } = await supabase
                .from('leads')
                .insert(lead)
                .select()
                .single();

            if (error) {
                console.error('Error creating lead:', error);
                throw new Error(error.message);
            }

            // Create initial timeline event
            if (data && data.assigned_to) {
                try {
                    await TimelineService.createEvent({
                        lead_id: data.id,
                        agent_id: data.assigned_to,
                        organization_id: data.organization_id,
                        event_type: 'assignment',
                        event_subtype: 'lead_assigned',
                        title: 'Lead Created',
                        description: `Lead ${data.first_name} ${data.last_name} was created manually`,
                        metadata: {},
                        priority: 'normal',
                        is_private: false
                    });
                } catch (timelineError) {
                    console.error('Failed to create initial timeline event:', timelineError);
                    // Don't fail the lead creation if timeline creation fails
                }
            }

            return data;
        } catch (error) {
            console.error('Error in createLead:', error);
            throw error;
        }
    }
    /**
     * Assign a lead to an agent
     */
    static async assignLead(
        leadId: string,
        organizationId: string,
        newAgentId: string,
        newAgentName: string,
        assignedBy: { id: string; name: string },
        oldAgentId: string | null,
        isInitialAssignment: boolean = false
    ): Promise<{ error: any }> {
        try {
            let oldAgentName = 'Unassigned';
            if (oldAgentId) {
                const { data: oldAgent, error: oldAgentError } = await supabase
                    .from('users')
                    .select('name')
                    .eq('id', oldAgentId)
                    .single();

                if (!oldAgentError && oldAgent?.name) {
                    oldAgentName = oldAgent.name;
                }
            }

            const { error } = await supabase
                .from('leads')
                .update({ assigned_to: newAgentId })
                .eq('id', leadId);

            if (error) {
                console.error('Error assigning lead:', error);
                return { error };
            }

            // Create timeline event
            await TimelineService.createEvent({
                lead_id: leadId,
                organization_id: organizationId,
                agent_id: assignedBy.id,
                event_type: 'assignment',
                event_subtype: isInitialAssignment ? 'lead_assigned' : 'lead_reassigned',
                title: isInitialAssignment ? 'Lead Assigned' : 'Lead Reassigned',
                description: isInitialAssignment
                    ? `Lead assigned to "${newAgentName}" by ${assignedBy.name}`
                    : `Lead reassigned from "${oldAgentName}" to "${newAgentName}" by ${assignedBy.name}`,
                metadata: {
                    old_agent: oldAgentName,
                    old_agent_id: oldAgentId || '',
                    new_agent: newAgentName,
                    new_agent_id: newAgentId,
                    assigned_by: assignedBy.name,
                    reassigned_by: assignedBy.name,
                    field: 'assigned_to'
                },
                priority: 'normal',
                is_private: false
            });

            return { error: null };
        } catch (error) {
            console.error('Error in assignLead:', error);
            return { error };
        }
    }

    /**
     * Update an existing lead
     */
    static async updateLeadDetails(id: string, updates: Partial<Lead>): Promise<{ data: Lead | null; error: any }> {
        try {
            const normalizedUpdates = LeadService.normalizeLeadUpdates(updates);
            const { data, error } = await supabase
                .from('leads')
                .update(normalizedUpdates)
                .eq('id', id)
                .select()
                .single();

            if (error) {
                console.error('Error updating lead:', error);
                return { data: null, error };
            }

            // Create timeline event for update
            if (data) {
                try {
                    // Check if there are meaningful changes to report
                    // For now, just a generic update message
                    await TimelineService.createEvent({
                        lead_id: data.id,
                        agent_id: data.assigned_to || data.organization_id, // Fallback to org id if no agent
                        organization_id: data.organization_id,
                        event_type: 'status_change',
                        event_subtype: 'status_updated',
                        title: 'Lead Updated',
                        description: 'Lead details were updated successfully',
                        metadata: normalizedUpdates,
                        priority: 'normal',
                        is_private: false
                    });
                } catch (timelineError) {
                    console.error('Failed to create update timeline event:', timelineError);
                }
            }

            return { data, error: null };
        } catch (error) {
            console.error('Error in updateLeadDetails:', error);
            return { data: null, error };
        }
    }
}
