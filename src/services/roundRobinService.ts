import { supabase } from '../../supabase/lib/supabase';

export interface LeadAssignmentResult {
  success: boolean;
  assignedTo?: string;
  assignedToName?: string;
  message: string;
  error?: string;
}

export class RoundRobinService {
  /**
   * Assign lead using Round Robin based on current lead counts
   * No database changes required - uses existing data
   */
  static async assignLeadRoundRobin(leadId: string, organizationId: string): Promise<LeadAssignmentResult> {
    try {
      // Check if lead is already assigned
      const { data: lead, error: leadError } = await supabase
        .from('leads')
        .select('id, assigned_to, full_name')
        .eq('id', leadId)
        .single();

      if (leadError) throw leadError;
      
      if (lead.assigned_to !== null) {
        return { 
          success: false, 
          error: 'Lead already assigned', 
          message: 'This lead is already assigned to an agent' 
        };
      }

      // Get all active agents with their current lead counts
      const { data: agents, error: agentsError } = await supabase
        .from('users')
        .select(`
          id, 
          name,
          leads!leads_assigned_to_fkey(count)
        `)
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('status', 'active');

      if (agentsError) throw agentsError;
      
      if (!agents || agents.length === 0) {
        return { 
          success: false, 
          error: 'No agents available', 
          message: 'No active agents found for this organization' 
        };
      }

      // Calculate lead counts for each agent
      const agentsWithCounts = agents.map((agent: { id: string; name: string; leads?: any[] }) => ({
        id: agent.id,
        name: agent.name,
        leadCount: agent.leads?.length || 0
      }));

      // Find agent with lowest lead count (Round Robin)
      const selectedAgent = agentsWithCounts.reduce((prev: { id: string; name: string; leadCount: number }, current: { id: string; name: string; leadCount: number }) => 
        prev.leadCount < current.leadCount ? prev : current
      );

      // Assign lead to selected agent
      const { error: updateError } = await supabase
        .from('leads')
        .update({ assigned_to: selectedAgent.id })
        .eq('id', leadId);

      if (updateError) throw updateError;

      console.log(`✅ Lead ${leadId} assigned to ${selectedAgent.name} via Round Robin (${selectedAgent.leadCount} leads)`);
      
      return { 
        success: true, 
        assignedTo: selectedAgent.id, 
        assignedToName: selectedAgent.name,
        message: `Lead assigned to ${selectedAgent.name}` 
      };

    } catch (error: any) {
      console.error('❌ Round Robin assignment failed:', error);
      return { 
        success: false, 
        error: error.message, 
        message: 'Failed to assign lead' 
      };
    }
  }

  /**
   * Assign multiple leads using Round Robin
   */
  static async assignLeadsBulkRoundRobin(leadIds: string[], organizationId: string): Promise<{
    success: boolean;
    results: Array<{
      leadId: string;
      success: boolean;
      assignedTo?: string;
      assignedToName?: string;
      message: string;
      error?: string;
    }>;
    summary: {
      total: number;
      successful: number;
      failed: number;
    };
  }> {
    const results = [];
    let successful = 0;
    let failed = 0;

    try {
      // Process leads one by one to maintain Round Robin fairness
      for (const leadId of leadIds) {
        const result = await this.assignLeadRoundRobin(leadId, organizationId);
        
        results.push({
          leadId,
          success: result.success,
          assignedTo: result.assignedTo,
          assignedToName: result.assignedToName,
          message: result.message,
          error: result.error
        });

        if (result.success) {
          successful++;
        } else {
          failed++;
        }

        // Small delay to prevent overwhelming the database
        await new Promise(resolve => setTimeout(resolve, 100));
      }

      return {
        success: true,
        results,
        summary: {
          total: leadIds.length,
          successful,
          failed
        }
      };
    } catch (error: any) {
      return {
        success: false,
        results,
        summary: {
          total: leadIds.length,
          successful,
          failed
        }
      };
    }
  }

  /**
   * Check if a lead is already assigned
   */
  static async isLeadAssigned(leadId: string): Promise<boolean> {
    const { data: lead } = await supabase
      .from('leads')
      .select('assigned_to')
      .eq('id', leadId)
      .single();
    
    return lead?.assigned_to !== null;
  }

  /**
   * Get agent lead counts for display
   */
  static async getAgentLeadCounts(organizationId: string): Promise<Record<string, number>> {
    try {
      const { data: agents } = await supabase
        .from('users')
        .select(`
          id,
          leads!leads_assigned_to_fkey(count)
        `)
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('status', 'active');

      const counts: Record<string, number> = {};
      agents?.forEach((agent: { id: string; leads?: any[] }) => {
        counts[agent.id] = agent.leads?.length || 0;
      });

      return counts;
    } catch (error) {
      console.error('Error getting agent lead counts:', error);
      return {};
    }
  }
}
