import { supabase } from '../../../supabase/lib/supabase';

// Assignment algorithm type
type AssignmentMethod = 'round_robin' | 'load_based' | 'performance_based' | 'location_based';

// Minimal lead shape used by this service (we only need the ID)
type Lead = { id: string; city?: string; location?: string; address?: Record<string, string> | string; state?: string; street?: string };

const VALID_AGENT_STATUSES = new Set(['active', 'available', 'pending']);
const ASSIGNEE_ROLES = ['agent', 'independent_agent', 'channel_partner'];

interface AgentWithLoad {
  agent_id: string;
  name: string;
  assignment_order?: number | null;
  leadCount?: number;
  address?: string | null;
  city?: string | null;
  state?: string | null;
}

interface RuleAgentRow {
  agent_id: string
  assignment_order: number | null
  users: { role?: string; status?: string; name: string; address?: string | null; city?: string | null; state?: string | null } | { role?: string; status?: string; name: string; address?: string | null; city?: string | null; state?: string | null }[] | null
}

export class AssignmentService {

  // Main assignment method - supports multiple algorithms
  static async assignLeadToRule(
    lead: Lead,
    organizationId: string,
    ruleId?: string
  ): Promise<string | null> {

    try {
      console.log('🔄 assignLeadToRule called:', {
        leadId: lead.id,
        organizationId,
        ruleId: ruleId || 'none'
      });

      // Get assignment method from rule if ruleId is provided
      let assignmentMethod: AssignmentMethod = 'round_robin';
      let ruleName: string | null = null;

      if (ruleId) {
        const { data: ruleData, error: ruleError } = await supabase
          .from('assignment_rules')
          .select('assignment_method, rule_name, is_active')
          .eq('id', ruleId)
          .single();

        if (ruleError) {
          console.error('❌ Error getting rule assignment method:', ruleError);
          return null;
        }

        if (!ruleData) {
          console.error('❌ Rule not found:', ruleId);
          return null;
        }

        if (ruleData.is_active === false) {
          console.error('❌ Rule is inactive:', ruleId);
          return null;
        }

        ruleName = ruleData.rule_name;
        if (ruleData.assignment_method) {
          assignmentMethod = ruleData.assignment_method as AssignmentMethod;
        }

        console.log('✅ Rule found:', {
          ruleId,
          ruleName,
          assignmentMethod,
          isActive: ruleData.is_active
        });
      }

      // Get available agents
      console.log('👥 Fetching agents...');
      const agents = ruleId
        ? await this.getRuleAgents(ruleId)
        : await this.getOrganizationAgents(organizationId);

      if (!agents || agents.length === 0) {
        console.error('❌ No agents available for assignment', {
          ruleId: ruleId || 'none',
          organizationId,
          reason: ruleId ? 'No active agents in rule' : 'No active agents in organization'
        });
        return null;
      }

      console.log(`✅ Found ${agents.length} agents for assignment`);

      // Route to appropriate assignment algorithm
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
        case 'location_based':
          assignedAgentId = await this.assignLocationBased(agents, lead, ruleId);
          break;
        default:
          console.warn(`⚠️ Unknown assignment algorithm: ${assignmentMethod}, falling back to round_robin`);
          assignedAgentId = await this.assignRoundRobin(agents, ruleId);
      }

      if (assignedAgentId) {
        const assignedAgent = agents.find(a => a.agent_id === assignedAgentId);
        console.log('✅ Lead assigned:', {
          leadId: lead.id,
          agentId: assignedAgentId,
          agentName: assignedAgent?.name || 'Unknown',
          method: assignmentMethod,
          ruleName: ruleName || 'none'
        });
      } else {
        console.error('❌ Assignment algorithm returned null');
      }

      return assignedAgentId;
    } catch (error) {
      console.error('❌ Error in assignLeadToRule:', error);
      return null;
    }
  }

  // Round Robin Assignment - FIXED VERSION
  private static async assignRoundRobin(agents: AgentWithLoad[], ruleId?: string): Promise<string | null> {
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
      // Use a sequential counter approach: get max order and increment by 1
      // This keeps values within PostgreSQL integer range (max: 2,147,483,647)
      const { data: maxOrderData, error: maxOrderError } = await supabase
        .from('assignment_rule_agents')
        .select('assignment_order')
        .eq('rule_id', ruleId)
        .order('assignment_order', { ascending: false })
        .limit(1);

      let newOrder = 1; // Default to 1 if no previous assignments
      
      if (!maxOrderError && maxOrderData && maxOrderData.length > 0 && maxOrderData[0].assignment_order) {
        const maxOrder = maxOrderData[0].assignment_order;
        // Increment by 1, but reset to 1 if we're getting close to integer max
        newOrder = maxOrder >= 2147483640 ? 1 : maxOrder + 1;
      }

      const { error: updateError } = await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: newOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', selectedAgent.agent_id);

      if (updateError) {
        console.error('❌ Error updating assignment order:', updateError);
        return null;
      }

      console.log(`🔄 Round Robin: Assigned to ${selectedAgent.name} (Order: ${newOrder})`);
      return selectedAgent.agent_id;
    } catch (error) {
      console.error('Error in assignRoundRobin:', error);
      return null;
    }
  }

  // Load-Based Assignment
  private static async assignLoadBased(agents: AgentWithLoad[], ruleId?: string): Promise<string | null> {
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

  // Performance-Based Assignment (PLACEHOLDER)
  private static async assignPerformanceBased(agents: AgentWithLoad[], ruleId?: string): Promise<string | null> {
    try {
      console.log('⭐ Performance-Based Assignment: Not yet implemented');
      console.log('🔧 Fallback to Round Robin');

      // TODO: Implement performance-based assignment
      // For now, fall back to Round Robin
      return await this.assignRoundRobin(agents, ruleId);
    } catch (error) {
      console.error('Error in assignPerformanceBased:', error);
      return await this.assignRoundRobin(agents, ruleId);
    }
  }

  private static normalizeLocation(value?: string | null): string {
    return (value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private static escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  private static wordBoundaryMatch(value: string, text: string): boolean {
    if (!value || !text) return false;
    const regex = new RegExp(`\\b${this.escapeRegExp(value)}\\b`, 'i');
    return regex.test(text);
  }

  private static buildAgentLocationParts(agent: AgentWithLoad): { city: string; state: string; address: string } {
    return {
      city: this.normalizeLocation(agent.city || ''),
      state: this.normalizeLocation(agent.state || ''),
      address: this.normalizeLocation(agent.address || '')
    };
  }

  private static buildLeadLocationParts(lead: Lead): { city: string; state: string; street: string } {
    const address = lead.address;
    const addressText = typeof address === 'string' ? address : '';
    const addressCity = typeof address === 'object' && address ? (address as Record<string, string>)?.city : '';
    const street = this.normalizeLocation(lead.street || '') || this.normalizeLocation(addressText);
    return {
      city: this.normalizeLocation(lead.city || addressCity || ''),
      state: this.normalizeLocation(lead.state || ''),
      street
    };
  }

  private static locationMatches(
    leadParts: { city: string; state: string; street: string },
    agentParts: { city: string; state: string; address: string }
  ): boolean {
    if (leadParts.city && agentParts.city) {
      if (leadParts.city === agentParts.city) {
        return true;
      }
      return this.wordBoundaryMatch(leadParts.city, agentParts.city) || this.wordBoundaryMatch(agentParts.city, leadParts.city);
    }
    if (leadParts.city && !agentParts.city && agentParts.address) {
      return this.wordBoundaryMatch(leadParts.city, agentParts.address);
    }
    if (!leadParts.city && leadParts.state && agentParts.state) {
      return leadParts.state === agentParts.state;
    }
    if (!leadParts.city && !leadParts.state && leadParts.street && agentParts.address) {
      return this.wordBoundaryMatch(leadParts.street, agentParts.address);
    }
    return false;
  }

  private static async assignLocationBased(agents: AgentWithLoad[], lead: Lead, ruleId?: string): Promise<string | null> {
    try {
      if (!ruleId) {
        console.warn('⚠️ Location-based assignment is only supported for assignment rules. Fallback to Round Robin.');
        return await this.assignRoundRobin(agents, ruleId);
      }

      console.log('📍 Location-Based Assignment: Checking lead location...');

      const leadParts = this.buildLeadLocationParts(lead);
      const leadLocationLabel = [leadParts.street, leadParts.city, leadParts.state].filter(Boolean).join(' ');

      console.log('📍 Lead Location:', leadLocationLabel || 'Unknown');

      if (!leadParts.city && !leadParts.street && !leadParts.state) {
        console.warn('⚠️ Lead has no location/city. Fallback to Round Robin.');
        return await this.assignRoundRobin(agents, ruleId);
      }

      const matchingAgents = agents.filter(agent => {
        const agentParts = this.buildAgentLocationParts(agent);
        return this.locationMatches(leadParts, agentParts);
      });

      console.log(`📍 Found ${matchingAgents.length} agents matching location "${leadLocationLabel}"`);

      if (matchingAgents.length === 0) {
        console.warn(`⚠️ No agents found for location "${leadLocationLabel}". Skipping assignment.`);
        return null;
      }

      const sortedAgents = [...matchingAgents].sort((a, b) => {
        const aOrder = a.assignment_order || 0;
        const bOrder = b.assignment_order || 0;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return a.agent_id.localeCompare(b.agent_id);
      });

      const lastAssignedIndex = sortedAgents.length - 1;
      const nextAgentIndex = (lastAssignedIndex + 1) % sortedAgents.length;
      const selectedAgent = sortedAgents[nextAgentIndex];

      if (!selectedAgent) {
        console.error('No agent found at calculated index');
        return null;
      }

      const maxOrder = sortedAgents[sortedAgents.length - 1]?.assignment_order || 0;
      const newOrder = maxOrder >= 2147483640 ? 1 : maxOrder + 1;

      const { error: updateError } = await supabase
        .from('assignment_rule_agents')
        .update({ assignment_order: newOrder })
        .eq('rule_id', ruleId)
        .eq('agent_id', selectedAgent.agent_id);

      if (updateError) {
        console.error('❌ Error updating assignment order:', updateError);
        return null;
      }

      console.log(`🔄 Location-Based: Assigned to ${selectedAgent.name} (Order: ${newOrder})`);
      return selectedAgent.agent_id;
    } catch (error) {
      console.error('Error in assignLocationBased:', error);
      return await this.assignRoundRobin(agents, ruleId);
    }
  }

  // Get agents for a specific rule
  private static async getRuleAgents(ruleId: string): Promise<AgentWithLoad[]> {
    try {
      console.log('🔍 getRuleAgents called for ruleId:', ruleId);
      
      const { data, error } = await supabase
        .from('assignment_rule_agents')
        .select(`
          agent_id,
          assignment_order,
          is_active,
          users!assignment_rule_agents_agent_id_fkey(id, name, role, status, address, city, state)
        `)
        .eq('rule_id', ruleId)
        .eq('is_active', true);

      if (error) {
        console.error('❌ Error getting rule agents:', error);
        return [];
      }

      if (!data || data.length === 0) {
        console.warn('⚠️ No assignment_rule_agents found for rule:', ruleId);
        return [];
      }

      console.log(`📋 Found ${data.length} assignment_rule_agents entries for rule ${ruleId}`);
      
      // Debug: Log the actual structure of the first item
      if (data.length > 0) {
        console.log('🔍 Sample data structure:', JSON.stringify(data[0], null, 2));
      }

      // Filter in JavaScript: only include agents with role='agent' and allowed statuses
      const validAgents = data
        .filter(item => {
          // Handle both array and single object cases for the users join
          let user: { role?: string | null; status?: string | null; address?: string | null; city?: string | null; state?: string | null } | null = null;
          
          // Check if users is an array (one-to-many relationship)
          if (Array.isArray((item as unknown as RuleAgentRow).users)) {
            user = ((item as unknown as RuleAgentRow).users as { role?: string; status?: string; name: string; address?: string | null; city?: string | null; state?: string | null }[])[0] || null;
          } else {
            // Single object (one-to-one relationship)
            user = (item as unknown as RuleAgentRow).users as { role?: string; status?: string; name: string; address?: string | null; city?: string | null; state?: string | null } | null;
          }
          
          if (!user) {
            console.warn(`⚠️ Agent ${item.agent_id} has no user record`);
            return false;
          }

          const normalizedRole = (user.role || '').toLowerCase();
          const normalizedStatus = (user.status || 'active').toLowerCase();
          const isValidRole = ASSIGNEE_ROLES.includes(normalizedRole);
          const isValidStatus = VALID_AGENT_STATUSES.has(normalizedStatus);
          
          if (!isValidRole || !isValidStatus) {
            console.warn(`⚠️ Agent ${item.agent_id} filtered out: role=${user.role}, status=${user.status}`);
          }
          
          return isValidRole && isValidStatus;
        })
        .map(item => {
          // Handle both array and single object cases for the users join
          let user: { name: string; address?: string | null; city?: string | null; state?: string | null } | null = null;
          
          if (Array.isArray((item as unknown as RuleAgentRow).users)) {
            user = ((item as unknown as RuleAgentRow).users as { name: string; address?: string | null; city?: string | null; state?: string | null }[])[0] || null;
          } else {
            user = (item as unknown as RuleAgentRow).users as { name: string; address?: string | null; city?: string | null; state?: string | null } | null;
          }
          
          return {
            agent_id: item.agent_id,
            name: user?.name || 'Unknown Agent',
            assignment_order: item.assignment_order || null,
            address: user?.address || null,
            city: user?.city || null,
            state: user?.state || null
          };
        });

      console.log(`✅ Filtered to ${validAgents.length} valid active agents for rule ${ruleId}`);
      
      if (validAgents.length === 0) {
        console.warn('⚠️ No valid active agents found after filtering for rule:', ruleId);
      }

      return validAgents;
    } catch (error) {
      console.error('❌ Error in getRuleAgents:', error);
      return [];
    }
  }

  // Get all agents for an organization (fallback)
  private static async getOrganizationAgents(organizationId: string): Promise<AgentWithLoad[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, role, status, address, city, state')
        .eq('organization_id', organizationId)
        .in('role', ASSIGNEE_ROLES)
        .eq('status', 'active');

      if (error) {
        console.error('Error getting organization agents:', error);
        return [];
      }

      return data?.map(agent => ({
        agent_id: agent.id,
        name: agent.name,
        address: agent.address as string | null,
        city: agent.city as string | null,
        state: agent.state as string | null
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
