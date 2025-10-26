import { supabase } from '../../supabase/lib/supabase';

export class AssignmentService {
  
  // Main assignment method - Round Robin only
  static async assignLeadToRule(
    lead: any, 
    organizationId: string, 
    ruleId?: string
  ): Promise<string | null> {
    
    try {
      // Get available agents
      const agents = ruleId 
        ? await this.getRuleAgents(ruleId)
        : await this.getOrganizationAgents(organizationId);
      
      if (!agents || agents.length === 0) {
        console.log('No agents available for assignment');
        return null;
      }

      // Use Round Robin assignment
      return await this.assignRoundRobin(agents, ruleId);
    } catch (error) {
      console.error('Error in assignLeadToRule:', error);
      return null;
    }
  }

  // Round Robin Assignment - FIXED VERSION
  private static async assignRoundRobin(agents: any[], ruleId?: string): Promise<string | null> {
    try {
      if (!ruleId) {
        // For non-rule assignments, use simple round robin
        const randomIndex = Math.floor(Math.random() * agents.length);
        return agents[randomIndex].agent_id;
      }
      
      // Sort agents by their current assignment_order to maintain consistent order
      const sortedAgents = [...agents].sort((a, b) => (a.assignment_order || 0) - (b.assignment_order || 0));
      
      // Get the agent with the highest assignment_order (last assigned)
      const { data: lastAssignedAgent, error: orderError } = await supabase
        .from('assignment_rule_agents')
        .select('agent_id, assignment_order')
        .eq('rule_id', ruleId)
        .order('assignment_order', { ascending: false })
        .limit(1);

      if (orderError) {
        console.error('Error getting last assigned agent:', orderError);
        return null;
      }

      let nextAgentIndex = 0; // Default to first agent
      
      if (lastAssignedAgent?.[0]) {
        // Find the index of the last assigned agent in our sorted list
        const lastAgentIndex = sortedAgents.findIndex(agent => 
          agent.agent_id === lastAssignedAgent[0].agent_id
        );
        
        if (lastAgentIndex !== -1) {
          // Move to next agent in sequence
          nextAgentIndex = (lastAgentIndex + 1) % sortedAgents.length;
        }
      }

      const selectedAgent = sortedAgents[nextAgentIndex];
      
      if (!selectedAgent) {
        console.error('No agent found at calculated index');
        return null;
      }

      // Update assignment_order for the selected agent to mark it as last assigned
      // We use a timestamp-based approach to avoid race conditions
      const newOrder = Date.now();
      
      const { error: updateError } = await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: newOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', selectedAgent.agent_id);

      if (updateError) {
        console.error('Error updating assignment order:', updateError);
        return null;
      }

      console.log(`🔄 Round Robin: Assigned to ${selectedAgent.name} (Order: ${newOrder})`);
      return selectedAgent.agent_id;
    } catch (error) {
      console.error('Error in assignRoundRobin:', error);
      return null;
    }
  }

  // Get agents for a specific rule
  private static async getRuleAgents(ruleId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('assignment_rule_agents')
        .select(`
          agent_id,
          assignment_order,
          users!inner(id, name, role, status)
        `)
        .eq('rule_id', ruleId)
        .eq('is_active', true)
        .eq('users.role', 'agent')
        .eq('users.status', 'active');

      if (error) {
        console.error('Error getting rule agents:', error);
        return [];
      }

      return data?.map(item => ({
        agent_id: item.agent_id,
        name: (item as unknown as { users: { name: string } }).users.name,
        assignment_order: item.assignment_order
      })) || [];
    } catch (error) {
      console.error('Error in getRuleAgents:', error);
      return [];
    }
  }

  // Get all agents for an organization (fallback)
  private static async getOrganizationAgents(organizationId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, role, status')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('status', 'active');

      if (error) {
        console.error('Error getting organization agents:', error);
        return [];
      }

      return data?.map(agent => ({
        agent_id: agent.id,
        name: agent.name
      })) || [];
    } catch (error) {
      console.error('Error in getOrganizationAgents:', error);
      return [];
    }
  }

  // Helper method to check if assignment rules are available
  static async hasAssignmentRules(organizationId: string): Promise<boolean> {
    try {
      const { data, error } = await supabase
        .from('assignment_rules')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .limit(1);

      if (error) {
        console.error('Error checking assignment rules:', error);
        return false;
      }

      return (data && data.length > 0);
    } catch (error) {
      console.error('Error in hasAssignmentRules:', error);
      return false;
    }
  }
}
