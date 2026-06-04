import { supabase } from '../config/database.js';

export type AssignmentTarget = 'lead' | 'job_application';
export type AssignmentMethod =
  | 'round_robin'
  | 'load_based'
  | 'performance_based'
  | 'location_based';

interface Agent {
  agent_id: string;
  name: string;
  assignment_order?: number;
  leadCount?: number;
  address?: string | null;
  city?: string | null;
  state?: string | null;
}

interface ResolvedRule {
  rule_name: string;
  assignment_method: AssignmentMethod;
  assignment_target: AssignmentTarget;
  is_active: boolean;
}

const LEAD_ASSIGNEE_ROLES = ['agent', 'independent_agent', 'channel_partner'];
const HR_ASSIGNEE_ROLES = ['hr'];

const OPEN_LEAD_STATUSES = [
  'Not Contacted',
  'Attempted to Contact',
  'Contacted',
  'Qualified',
] as const;

const ACTIVE_JOB_APPLICATION_STATUSES = ['new', 'telephonic', 'screening', 'shortlisted', 'on_hold'];

const ASSIGNMENT_ORDER_WRAP_THRESHOLD = 2147483640;

export class AssignmentService {
  static async assignLeadToRule(
    lead: Record<string, unknown>,
    organizationId: string,
    ruleId?: string | null,
    algorithm?: AssignmentMethod
  ): Promise<string | null> {
    return this.assignToRule(lead, organizationId, ruleId, 'lead', algorithm);
  }

  static async assignJobApplicationToRule(
    application: Record<string, unknown>,
    organizationId: string,
    ruleId?: string | null,
    algorithm?: AssignmentMethod
  ): Promise<string | null> {
    return this.assignToRule(application, organizationId, ruleId, 'job_application', algorithm);
  }

  private static async assignToRule(
    record: Record<string, unknown>,
    organizationId: string,
    ruleId: string | null | undefined,
    expectedTarget: AssignmentTarget,
    algorithm?: AssignmentMethod
  ): Promise<string | null> {
    try {
      let assignmentMethod: AssignmentMethod = 'round_robin';
      let assignmentTarget: AssignmentTarget = expectedTarget;

      if (ruleId) {
        const resolved = await this.resolveRule(ruleId);
        if (!resolved) {
          return null;
        }

        if (resolved.is_active === false) {
          console.warn(
            `⚠️ Assignment rule "${resolved.rule_name}" is inactive. Skipping assignment.`
          );
          return null;
        }

        if (resolved.assignment_target !== expectedTarget) {
          console.warn(
            `⚠️ Rule "${resolved.rule_name}" targets ${resolved.assignment_target}, ` +
              `but ${expectedTarget} assignment was requested. Skipping assignment.`
          );
          return null;
        }

        assignmentTarget = resolved.assignment_target;
        if (!algorithm && resolved.assignment_method) {
          assignmentMethod = resolved.assignment_method;
        }
      }

      if (algorithm) {
        assignmentMethod = algorithm;
      }

      const agents = ruleId
        ? await this.getRuleAgents(ruleId, assignmentTarget)
        : await this.getOrganizationAgents(organizationId, assignmentTarget);

      if (!agents.length) {
        console.warn(
          '⚠️ No assignees available for assignment. Rule may have no members configured.'
        );
        return null;
      }

      switch (assignmentMethod) {
        case 'round_robin':
          return await this.assignRoundRobin(agents, ruleId);
        case 'load_based':
          return await this.assignLoadBased(agents, ruleId, assignmentTarget);
        case 'performance_based':
          return await this.assignPerformanceBased(agents, ruleId);
        case 'location_based':
          return await this.assignLocationBased(agents, record, ruleId);
        default:
          console.warn(
            `⚠️ Unknown assignment algorithm: ${assignmentMethod}, falling back to round_robin`
          );
          return await this.assignRoundRobin(agents, ruleId);
      }
    } catch (error) {
      console.error(`❌ Error in assignToRule (${expectedTarget}):`, error);
      return null;
    }
  }

  private static async resolveRule(ruleId: string): Promise<ResolvedRule | null> {
    const { data: ruleData, error: ruleError } = await supabase
      .from('assignment_rules')
      .select('assignment_method, rule_name, is_active, assignment_target')
      .eq('id', ruleId)
      .single();

    if (ruleError) {
      console.error('❌ Error getting assignment rule:', ruleError);
      return null;
    }

    const target =
      ruleData.assignment_target === 'job_application' ? 'job_application' : 'lead';

    return {
      rule_name: ruleData.rule_name,
      assignment_method: (ruleData.assignment_method || 'round_robin') as AssignmentMethod,
      assignment_target: target,
      is_active: ruleData.is_active !== false,
    };
  }

  private static async assignRoundRobin(
    agents: Agent[],
    ruleId?: string | null
  ): Promise<string | null> {
    try {
      if (!ruleId) {
        const randomIndex = Math.floor(Math.random() * agents.length);
        const selectedAgent = agents[randomIndex];
        if (!selectedAgent) {
          console.error('No agent found at random index');
          return null;
        }
        return selectedAgent.agent_id;
      }

      return await this.assignRoundRobinAmongAgents(agents, ruleId);
    } catch (error) {
      console.error('Error in assignRoundRobin:', error);
      return null;
    }
  }

  private static async assignRoundRobinAmongAgents(
    agents: Agent[],
    ruleId: string
  ): Promise<string | null> {
    if (!agents.length) {
      return null;
    }

    const sortedAgents = [...agents].sort((a, b) => {
      const orderDiff = (a.assignment_order || 0) - (b.assignment_order || 0);
      if (orderDiff !== 0) return orderDiff;
      return a.agent_id.localeCompare(b.agent_id);
    });

    const agentIds = sortedAgents.map((agent) => agent.agent_id);

    const { data: lastAssignedAgent, error: orderError } = await supabase
      .from('assignment_rule_agents')
      .select('agent_id, assignment_order')
      .eq('rule_id', ruleId)
      .in('agent_id', agentIds)
      .order('assignment_order', { ascending: false })
      .order('agent_id', { ascending: false })
      .limit(1);

    if (orderError) {
      console.error('Error getting last assigned agent:', orderError);
      return null;
    }

    let nextAgentIndex = 0;

    if (lastAssignedAgent?.[0]) {
      const lastAssignedAgentId = lastAssignedAgent[0].agent_id;
      const lastAgentIndex = sortedAgents.findIndex(
        (agent) => agent.agent_id === lastAssignedAgentId
      );

      if (lastAgentIndex !== -1) {
        nextAgentIndex = (lastAgentIndex + 1) % sortedAgents.length;
      }
    }

    const selectedAgent = sortedAgents[nextAgentIndex];
    if (!selectedAgent) {
      console.error('No agent found at calculated index');
      return null;
    }

    const { data: maxOrderData, error: maxOrderError } = await supabase
      .from('assignment_rule_agents')
      .select('assignment_order')
      .eq('rule_id', ruleId)
      .order('assignment_order', { ascending: false })
      .limit(1);

    let newOrder = 1;

    if (!maxOrderError && maxOrderData?.[0]) {
      const currentMaxOrder = maxOrderData[0].assignment_order || 0;
      newOrder =
        currentMaxOrder >= ASSIGNMENT_ORDER_WRAP_THRESHOLD ? 1 : currentMaxOrder + 1;
    }

    const { error: updateError } = await supabase
      .from('assignment_rule_agents')
      .update({ assignment_order: newOrder })
      .eq('rule_id', ruleId)
      .eq('agent_id', selectedAgent.agent_id);

    if (updateError) {
      console.error('Error updating assignment order:', updateError);
      console.warn('⚠️ Assignment order update failed, but assignment will continue');
    }

    return selectedAgent.agent_id;
  }

  private static async assignLoadBased(
    agents: Agent[],
    ruleId: string | null | undefined,
    target: AssignmentTarget
  ): Promise<string | null> {
    try {
      if (!agents.length) {
        return null;
      }

      const agentsWithLoads = await Promise.all(
        agents.map(async (agent) => {
          if (target === 'job_application') {
            const { count, error } = await supabase
              .from('job_applications')
              .select('*', { count: 'exact', head: true })
              .eq('assigned_hr_id', agent.agent_id)
              .in('status', ACTIVE_JOB_APPLICATION_STATUSES);

            if (error) {
              console.error(
                `Error getting job application count for HR ${agent.agent_id}:`,
                error
              );
              return { ...agent, leadCount: 0 };
            }

            return { ...agent, leadCount: count || 0 };
          }

          const { count, error } = await supabase
            .from('leads')
            .select('*', { count: 'exact', head: true })
            .eq('assigned_to', agent.agent_id)
            .in('status', [...OPEN_LEAD_STATUSES]);

          if (error) {
            console.error(`Error getting lead count for agent ${agent.agent_id}:`, error);
            return { ...agent, leadCount: 0 };
          }

          return { ...agent, leadCount: count || 0 };
        })
      );

      agentsWithLoads.sort((a, b) => {
        if (a.leadCount !== b.leadCount) {
          return a.leadCount - b.leadCount;
        }
        return a.agent_id.localeCompare(b.agent_id);
      });

      const leastLoadedAgent = agentsWithLoads[0];
      if (!leastLoadedAgent) {
        console.error('No assignee found after load calculation');
        return null;
      }

      return leastLoadedAgent.agent_id;
    } catch (error) {
      console.error('Error in assignLoadBased:', error);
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
    return value.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
  }

  private static wordBoundaryMatch(value: string, text: string): boolean {
    if (!value || !text) return false;
    const regex = new RegExp(`\\b${this.escapeRegExp(value)}\\b`, 'i');
    return regex.test(text);
  }

  private static buildAgentLocationParts(agent: Agent): {
    city: string;
    state: string;
    address: string;
  } {
    return {
      city: this.normalizeLocation(agent.city || ''),
      state: this.normalizeLocation(agent.state || ''),
      address: this.normalizeLocation(agent.address || ''),
    };
  }

  private static buildLeadLocationParts(lead: Record<string, unknown>): {
    city: string;
    state: string;
    street: string;
  } {
    const address = lead.address;
    const addressText = typeof address === 'string' ? address : '';
    const addressCity =
      typeof address === 'object' && address
        ? (address as Record<string, string>)?.city
        : '';
    const street =
      this.normalizeLocation((lead.street as string) || '') ||
      this.normalizeLocation(addressText);
    return {
      city: this.normalizeLocation((lead.city as string) || addressCity || ''),
      state: this.normalizeLocation((lead.state as string) || ''),
      street,
    };
  }

  private static async resolveLeadLocationParts(
    lead: Record<string, unknown>
  ): Promise<{ city: string; state: string; street: string }> {
    const initialParts = this.buildLeadLocationParts(lead);
    if (initialParts.city || initialParts.state || initialParts.street) {
      return initialParts;
    }

    const leadId =
      (lead.id as string | undefined) || (lead.ad_lead_id as string | undefined);
    if (!leadId) {
      return initialParts;
    }

    const { data, error } = await supabase
      .from('leads')
      .select('street, city, state')
      .or(`id.eq.${leadId},ad_lead_id.eq.${leadId}`)
      .maybeSingle();

    if (error || !data) {
      return initialParts;
    }

    return this.buildLeadLocationParts(data as Record<string, unknown>);
  }

  private static locationMatches(
    leadParts: { city: string; state: string; street: string },
    agentParts: { city: string; state: string; address: string }
  ): boolean {
    if (leadParts.city && agentParts.city) {
      if (leadParts.city === agentParts.city) {
        return true;
      }
      return (
        this.wordBoundaryMatch(leadParts.city, agentParts.city) ||
        this.wordBoundaryMatch(agentParts.city, leadParts.city)
      );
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

  private static async assignLocationBased(
    agents: Agent[],
    lead: Record<string, unknown>,
    ruleId?: string | null
  ): Promise<string | null> {
    try {
      if (!ruleId) {
        console.warn(
          '⚠️ Location-based assignment is only supported for assignment rules. Fallback to Round Robin.'
        );
        return await this.assignRoundRobin(agents, ruleId);
      }

      const leadParts = await this.resolveLeadLocationParts(lead);
      const leadLocationLabel = [leadParts.street, leadParts.city, leadParts.state]
        .filter(Boolean)
        .join(' ');

      if (!leadParts.city && !leadParts.street && !leadParts.state) {
        console.warn('⚠️ Record has no location/city. Fallback to Round Robin.');
        return await this.assignRoundRobin(agents, ruleId);
      }

      const matchingAgents = agents.filter((agent) => {
        const agentParts = this.buildAgentLocationParts(agent);
        return this.locationMatches(leadParts, agentParts);
      });

      if (matchingAgents.length === 0) {
        console.warn(
          `⚠️ No assignees found for location "${leadLocationLabel}". Skipping assignment.`
        );
        return null;
      }

      return await this.assignRoundRobinAmongAgents(matchingAgents, ruleId);
    } catch (error) {
      console.error('Error in assignLocationBased:', error);
      return await this.assignRoundRobin(agents, ruleId);
    }
  }

  private static async assignPerformanceBased(
    agents: Agent[],
    ruleId?: string | null
  ): Promise<string | null> {
    try {
      return await this.assignRoundRobin(agents, ruleId);
    } catch (error) {
      console.error('Error in assignPerformanceBased:', error);
      return await this.assignRoundRobin(agents, ruleId);
    }
  }

  static getAvailableAlgorithms(
    target: AssignmentTarget = 'lead'
  ): Array<{
    value: AssignmentMethod;
    label: string;
    description: string;
    implemented: boolean;
  }> {
    const loadDescription =
      target === 'job_application'
        ? 'Assigns to HR with the fewest active job applications'
        : 'Assigns to agent with lowest number of open leads';

    return [
      {
        value: 'round_robin',
        label: 'Round Robin',
        description: 'Distributes records evenly among members in rotation',
        implemented: true,
      },
      {
        value: 'load_based',
        label: 'Load-Based',
        description: loadDescription,
        implemented: true,
      },
      {
        value: 'location_based',
        label: 'Location-Based',
        description: 'Matches location (city/state) with assignee profile',
        implemented: true,
      },
      {
        value: 'performance_based',
        label: 'Performance-Based',
        description: 'Assigns to member with highest conversion rate',
        implemented: false,
      },
    ];
  }

  private static async getRuleAgents(
    ruleId: string,
    target: AssignmentTarget
  ): Promise<Agent[]> {
    try {
      const roles = target === 'job_application' ? HR_ASSIGNEE_ROLES : LEAD_ASSIGNEE_ROLES;

      let query = supabase
        .from('assignment_rule_agents')
        .select(`
          agent_id,
          assignment_order,
          users:users!assignment_rule_agents_agent_id_fkey!inner(
            id, name, role, status, permissions, address, city, state
          )
        `)
        .eq('rule_id', ruleId)
        .eq('is_active', true)
        .eq('users.status', 'active')
        .neq('users.status', 'suspended')
        .in('users.role', roles);

      if (target === 'job_application') {
        query = query.contains('users.permissions', ['recruitment']);
      }

      const { data, error } = await query;

      if (error) {
        console.error('❌ Error getting rule agents:', error);
        return [];
      }

      interface RuleAgentWithUser {
        agent_id: string;
        assignment_order: number;
        users: {
          id: string;
          name: string;
          role: string;
          status: string;
          permissions?: string[] | null;
          address?: string | null;
          city?: string | null;
          state?: string | null;
        } | null;
      }

      const agents =
        (data as unknown as RuleAgentWithUser[])
          ?.filter((item) => {
            if (!item.users || item.users.status !== 'active') {
              return false;
            }
            if (target === 'job_application') {
              const permissions = item.users.permissions || [];
              return permissions.includes('recruitment');
            }
            return LEAD_ASSIGNEE_ROLES.includes(item.users.role);
          })
          .map((item) => {
            const userItem = item.users!;
            return {
              agent_id: item.agent_id,
              name: userItem.name || 'Unknown',
              assignment_order: item.assignment_order,
              address: userItem.address ?? null,
              city: userItem.city ?? null,
              state: userItem.state ?? null,
            };
          }) || [];

      if (agents.length === 0) {
        console.warn('⚠️ No active assignees found for rule:', ruleId);
      }

      return agents;
    } catch (error) {
      console.error('Error in getRuleAgents:', error);
      return [];
    }
  }

  private static async getOrganizationAgents(
    organizationId: string,
    target: AssignmentTarget
  ): Promise<Agent[]> {
    try {
      const roles = target === 'job_application' ? HR_ASSIGNEE_ROLES : LEAD_ASSIGNEE_ROLES;

      let query = supabase
        .from('users')
        .select('id, name, role, status, permissions, address, city, state')
        .eq('organization_id', organizationId)
        .in('role', roles)
        .eq('status', 'active')
        .neq('status', 'suspended');

      if (target === 'job_application') {
        query = query.contains('permissions', ['recruitment']);
      }

      const { data, error } = await query;

      if (error) {
        console.error('❌ Error getting organization agents:', error);
        return [];
      }

      return (
        (data || [])
          ?.filter((user) => {
            if (user.status !== 'active') return false;
            if (target === 'job_application') {
              const permissions = (user.permissions as string[] | null) || [];
              return permissions.includes('recruitment');
            }
            return LEAD_ASSIGNEE_ROLES.includes(user.role as string);
          })
          .map((user) => ({
            agent_id: user.id,
            name: user.name,
            address: (user.address as string | null) ?? null,
            city: (user.city as string | null) ?? null,
            state: (user.state as string | null) ?? null,
          })) || []
      );
    } catch (error) {
      console.error('Error in getOrganizationAgents:', error);
      return [];
    }
  }

  static async hasAssignmentRules(
    organizationId: string,
    target?: AssignmentTarget
  ): Promise<boolean> {
    try {
      let query = supabase
        .from('assignment_rules')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('is_active', true);

      if (target) {
        query = query.eq('assignment_target', target);
      }

      const { data, error } = await query.limit(1);

      if (error) {
        console.error('Error checking assignment rules:', error);
        return false;
      }

      return Boolean(data && data.length > 0);
    } catch (error) {
      console.error('Error in hasAssignmentRules:', error);
      return false;
    }
  }
}
