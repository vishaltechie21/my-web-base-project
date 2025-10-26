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

  // Round Robin Assignment
  private static async assignRoundRobin(agents: any[], ruleId?: string): Promise<string | null> {
    try {
      if (!ruleId) {
        // For non-rule assignments, use simple round robin
        const randomIndex = Math.floor(Math.random() * agents.length);
        return agents[randomIndex].agent_id;
      }
      
      // Get last assignment order for this rule
      const { data: lastAssignment, error: orderError } = await supabase
        .from('assignment_rule_agents')
        .select('assignment_order')
        .eq('rule_id', ruleId)
        .order('assignment_order', { ascending: false })
        .limit(1);

      if (orderError) {
        console.error('Error getting last assignment order:', orderError);
        return null;
      }

      const nextOrder = (lastAssignment?.[0]?.assignment_order || 0) + 1;
      const agentIndex = (nextOrder - 1) % agents.length;
      const selectedAgent = agents[agentIndex];

      // Update assignment order for next time
      const { error: updateError } = await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: nextOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', selectedAgent.agent_id);

      if (updateError) {
        console.error('Error updating assignment order:', updateError);
        return null;
      }

      console.log(`🔄 Round Robin: Assigned to ${selectedAgent.name} (Order: ${nextOrder})`);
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
