import { supabase } from '../config/database.js';

// TypeScript Interfaces following project guidelines
interface User {
  id: string;
  name: string;
  role: string;
  status: string;
}

interface AssignmentRuleAgent {
  agent_id: string;
  assignment_order: number;
  users: User;
}

interface Agent {
  agent_id: string;
  name: string;
  assignment_order?: number;
}

// Assignment algorithm type
type AssignmentMethod = 'round_robin' | 'load_based' | 'performance_based';

export class AssignmentService {
  
  // Main assignment method - supports multiple algorithms
  static async assignLeadToRule(
    lead: any, 
    organizationId: string, 
    ruleId?: string | null,
    algorithm?: AssignmentMethod
  ): Promise<string | null> {
    
    try {
      // Get assignment method from rule if not provided
      let assignmentMethod: AssignmentMethod = 'round_robin';
      
      if (ruleId && !algorithm) {
        const { data: ruleData, error: ruleError } = await supabase
          .from('assignment_rules')
          .select('assignment_method')
          .eq('id', ruleId)
          .single();
          
        if (ruleError) {
          console.error('Error getting rule assignment method:', ruleError);
        } else if (ruleData?.assignment_method) {
          assignmentMethod = ruleData.assignment_method as AssignmentMethod;
        }
      } else if (algorithm) {
        assignmentMethod = algorithm;
      }
      
      // Get available agents
      const agents = ruleId 
        ? await this.getRuleAgents(ruleId)
        : await this.getOrganizationAgents(organizationId);
      
      if (!agents || agents.length === 0) {
        console.log('No agents available for assignment');
        return null;
      }

      // Route to appropriate assignment algorithm
      switch (assignmentMethod) {
        case 'round_robin':
          return await this.assignRoundRobin(agents, ruleId);
        case 'load_based':
          return await this.assignLoadBased(agents, ruleId);
        case 'performance_based':
          return await this.assignPerformanceBased(agents, ruleId);
        default:
          console.warn(`Unknown assignment algorithm: ${assignmentMethod}, falling back to round_robin`);
          return await this.assignRoundRobin(agents, ruleId);
      }
    } catch (error) {
      console.error('Error in assignLeadToRule:', error);
      return null;
    }
  }

  // Round Robin Assignment (IMPLEMENTED)
  private static async assignRoundRobin(agents: Agent[], ruleId?: string | null): Promise<string | null> {
    try {
      if (!ruleId) {
        // For non-rule assignments, use simple round robin
        const randomIndex = Math.floor(Math.random() * agents.length);
        const selectedAgent = agents[randomIndex];
        if (!selectedAgent) {
          console.error('No agent found at random index');
          return null;
        }
        return selectedAgent.agent_id;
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
      
      if (!selectedAgent) {
        console.error('No agent found at calculated index');
        return null;
      }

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

  // Load-Based Assignment (PLACEHOLDER - TO BE IMPLEMENTED)
  private static async assignLoadBased(agents: Agent[], ruleId?: string | null): Promise<string | null> {
    try {
      console.log('⚖️ Load-Based Assignment: Not yet implemented');
      console.log('📋 Required configuration: agent open leads count tracking');
      console.log('🔧 Fallback to Round Robin');
      
      // TODO: Implement load-based assignment
      // - Get current open leads count for each agent
      // - Query: SELECT agent_id, COUNT(*) as open_leads FROM leads WHERE agent_id = ? AND status = 'open' GROUP BY agent_id
      // - Assign to agent with lowest number of open leads
      
      return await this.assignRoundRobin(agents, ruleId);
    } catch (error) {
      console.error('Error in assignLoadBased:', error);
      return await this.assignRoundRobin(agents, ruleId);
    }
  }

  // Performance-Based Assignment (PLACEHOLDER - TO BE IMPLEMENTED)
  private static async assignPerformanceBased(agents: Agent[], ruleId?: string | null): Promise<string | null> {
    try {
      console.log('⭐ Performance-Based Assignment: Not yet implemented');
      console.log('📋 Required configuration: agent conversion rates, response times');
      console.log('🔧 Fallback to Round Robin');
      
      // TODO: Implement performance-based assignment
      // - Calculate agent conversion rates (converted_leads / total_leads)
      // - Calculate average response time
      // - Query: SELECT agent_id, AVG(conversion_rate), AVG(response_time) FROM agent_performance GROUP BY agent_id
      // - Assign to agent with highest performance score
      
      return await this.assignRoundRobin(agents, ruleId);
    } catch (error) {
      console.error('Error in assignPerformanceBased:', error);
      return await this.assignRoundRobin(agents, ruleId);
    }
  }

  // Get available assignment algorithms
  static getAvailableAlgorithms(): Array<{value: AssignmentMethod, label: string, description: string, implemented: boolean}> {
    return [
      {
        value: 'round_robin',
        label: 'Round Robin',
        description: 'Distributes leads evenly among agents in rotation',
        implemented: true
      },
      {
        value: 'load_based',
        label: 'Load-Based',
        description: 'Assigns to agent with lowest number of open leads',
        implemented: false
      },
      {
        value: 'performance_based',
        label: 'Performance-Based',
        description: 'Assigns to agent with highest conversion rate and fastest response time',
        implemented: false
      }
    ];
  }

  // Get agents for a specific rule
  private static async getRuleAgents(ruleId: string): Promise<Agent[]> {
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
  private static async getOrganizationAgents(organizationId: string): Promise<Agent[]> {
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
