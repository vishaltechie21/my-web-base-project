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
  leadCount?: number;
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
      console.log('🔄 AssignmentService.assignLeadToRule called:', {
        leadId: lead?.id || lead?.ad_lead_id,
        organizationId,
        ruleId,
        algorithm
      });
      
      // Get assignment method from rule if not provided
      let assignmentMethod: AssignmentMethod = 'round_robin';
      
      if (ruleId && !algorithm) {
        console.log('📋 Fetching rule details for:', ruleId);
        const { data: ruleData, error: ruleError } = await supabase
          .from('assignment_rules')
          .select('assignment_method, rule_name')
          .eq('id', ruleId)
          .single();
          
        if (ruleError) {
          console.error('❌ Error getting rule assignment method:', ruleError);
        } else if (ruleData?.assignment_method) {
          assignmentMethod = ruleData.assignment_method as AssignmentMethod;
          console.log('✅ Rule found:', {
            ruleId,
            ruleName: ruleData.rule_name,
            assignmentMethod
          });
        }
      } else if (algorithm) {
        assignmentMethod = algorithm;
      }
      
      // Get available agents
      console.log('👥 Fetching agents for rule:', ruleId || 'organization-wide');
      const agents = ruleId 
        ? await this.getRuleAgents(ruleId)
        : await this.getOrganizationAgents(organizationId);
      
      console.log('👥 Agents found:', {
        count: agents?.length || 0,
        agentIds: agents?.map(a => a.agent_id) || []
      });
      
      if (!agents || agents.length === 0) {
        console.warn('⚠️ No agents available for assignment. Rule may have no agents configured.');
        return null;
      }

      // Route to appropriate assignment algorithm
      console.log('🎲 Using assignment method:', assignmentMethod);
      let assignedAgentId: string | null = null;
      
      switch (assignmentMethod) {
        case 'round_robin':
          assignedAgentId = await this.assignRoundRobin(agents, ruleId);
          break;
        case 'load_based':
          assignedAgentId = await this.assignLoadBased(agents, ruleId);
          break;
        case 'performance_based':
          assignedAgentId = await this.assignPerformanceBased(agents, ruleId);
          break;
        default:
          console.warn(`⚠️ Unknown assignment algorithm: ${assignmentMethod}, falling back to round_robin`);
          assignedAgentId = await this.assignRoundRobin(agents, ruleId);
      }
      
      console.log('✅ Assignment complete:', {
        ruleId,
        assignmentMethod,
        assignedAgentId,
        success: !!assignedAgentId
      });
      
      return assignedAgentId;
    } catch (error) {
      console.error('❌ Error in assignLeadToRule:', error);
      console.error('❌ Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      return null;
    }
  }

  // Round Robin Assignment - FIXED VERSION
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
      
      if (lastAssignedAgent && lastAssignedAgent[0]) {
        const lastAssignedAgentId = lastAssignedAgent[0].agent_id;
        // Find the index of the last assigned agent in our sorted list
        const lastAgentIndex = sortedAgents.findIndex(agent => 
          agent.agent_id === lastAssignedAgentId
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
      // Use an incrementing counter based on current max order to avoid integer overflow
      // Get the current max assignment_order for this rule
      const { data: maxOrderData, error: maxOrderError } = await supabase
        .from('assignment_rule_agents')
        .select('assignment_order')
        .eq('rule_id', ruleId)
        .order('assignment_order', { ascending: false })
        .limit(1);

      let newOrder = 1; // Default starting value
      
      if (!maxOrderError && maxOrderData && maxOrderData[0]) {
        const currentMaxOrder = maxOrderData[0].assignment_order || 0;
        // Increment by 1, but wrap around if we're approaching integer limit (2^31 - 1)
        // This prevents overflow while maintaining round-robin order
        newOrder = currentMaxOrder >= 2147483640 ? 1 : currentMaxOrder + 1;
      }
      
      const { error: updateError } = await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: newOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', selectedAgent.agent_id);

      if (updateError) {
        console.error('Error updating assignment order:', updateError);
        // Don't fail assignment - continue even if order update fails
        // This is a non-critical operation for tracking purposes
        console.warn('⚠️ Assignment order update failed, but assignment will continue');
      }

      console.log(`🔄 Round Robin: Assigned to ${selectedAgent.name} (Order: ${newOrder})`);
      return selectedAgent.agent_id;
    } catch (error) {
      console.error('Error in assignRoundRobin:', error);
      return null;
    }
  }

  // Load-Based Assignment (IMPLEMENTED)
  private static async assignLoadBased(agents: Agent[], ruleId?: string | null): Promise<string | null> {
    try {
      console.log('⚖️ Load-Based Assignment: Calculating agent loads...');
      
      if (!agents || agents.length === 0) {
        console.log('No agents available for load-based assignment');
        return null;
      }

      // Get open leads count for each agent
      const agentsWithLoads = await Promise.all(
        agents.map(async (agent) => {
          const { count, error } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('assigned_to', agent.agent_id)
            .in('status', ['Not Contacted', 'Attempted to Contact', 'Contacted', 'Qualified']);

          if (error) {
            console.error(`Error getting lead count for agent ${agent.agent_id}:`, error);
            return { ...agent, leadCount: 0 };
          }

          return {
            ...agent,
            leadCount: count || 0
          };
        })
      );

      // Sort agents by lead count (ascending - least busy first)
      agentsWithLoads.sort((a, b) => {
        if (a.leadCount !== b.leadCount) {
          return a.leadCount - b.leadCount;
        }
        // Tie-breaking: Use agent ID for consistency
        return a.agent_id.localeCompare(b.agent_id);
      });

      const leastLoadedAgent = agentsWithLoads[0];
      
      if (!leastLoadedAgent) {
        console.error('No agent found after load calculation');
        return null;
      }

      console.log(`⚖️ Load-Based: Assigned to ${leastLoadedAgent.name} (${leastLoadedAgent.leadCount} open leads)`);
      return leastLoadedAgent.agent_id;
    } catch (error) {
      console.error('Error in assignLoadBased:', error);
      // Fallback to Round Robin on error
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
        implemented: true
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
    console.log('🔍 getRuleAgents called for ruleId:', ruleId);
    try {
      const { data, error } = await supabase
        .from('assignment_rule_agents')
        .select(`
          agent_id,
          assignment_order,
          users!assignment_rule_agents_agent_id_fkey(id, name, role, status)
        `)
        .eq('rule_id', ruleId)
        .eq('is_active', true)
        .eq('users.role', 'agent')
        .eq('users.status', 'active');

      if (error) {
        console.error('❌ Error getting rule agents:', error);
        return [];
      }

      const agents = data?.map(item => ({
        agent_id: item.agent_id,
        name: (item as unknown as { users: { name: string } }).users.name,
        assignment_order: item.assignment_order
      })) || [];
      
      console.log('✅ getRuleAgents result:', {
        ruleId,
        agentCount: agents.length,
        agents: agents.map(a => ({ id: a.agent_id, name: a.name, order: a.assignment_order }))
      });
      
      if (agents.length === 0) {
        console.warn('⚠️ No active agents found for rule:', ruleId);
      }
      
      return agents;
    } catch (error) {
      console.error('Error in getRuleAgents:', error);
      return [];
    }
  }

  // Get all agents for an organization (fallback)
  private static async getOrganizationAgents(organizationId: string): Promise<Agent[]> {
    console.log('🔍 getOrganizationAgents called for organizationId:', organizationId);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, role, status')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('status', 'active');

      if (error) {
        console.error('❌ Error getting organization agents:', error);
        return [];
      }

      const agents = data?.map(agent => ({
        agent_id: agent.id,
        name: agent.name
      })) || [];
      
      console.log('✅ getOrganizationAgents result:', {
        organizationId,
        agentCount: agents.length,
        agents: agents.map(a => ({ id: a.agent_id, name: a.name }))
      });
      
      return agents;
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
