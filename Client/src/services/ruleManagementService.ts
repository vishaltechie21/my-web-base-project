import { supabase } from '../../supabase/lib/supabase';
import type { AssignmentMethod, AssignmentRule, AssignmentLead, ManagerAgentPerformance } from '../types/assignment';
import type { CrmUserProfile } from '../types/user';
import { ProjectAgentService } from './projectAgentService';

export class RuleManagementService {

  // Get all rules for an organization
  static async getOrganizationRules(organizationId: string): Promise<AssignmentRule[]> {
    try {
      const { data, error } = await supabase
        .from('assignment_rules')
        .select(`
          *,
          assignment_rule_agents(
            id,
            agent_id,
            is_active,
            assignment_order,
            users!assignment_rule_agents_agent_id_fkey(id, name, email, role, status)
          )
        `)
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false }) // Default rules first
        .order('created_at', { ascending: true });

      if (error) {
        console.error('Error getting organization rules:', error);
        return [];
      }

      // Ensure project_id is included in the response (it's part of * but TypeScript needs explicit typing)
      return (data || []) as AssignmentRule[];
    } catch (error) {
      console.error('Error in getOrganizationRules:', error);
      return [];
    }
  }

  // Create a new custom rule
  static async createCustomRule(
    organizationId: string,
    ruleName: string,
    description: string,
    agentIds: string[],
    assignmentMethod: AssignmentMethod = 'round_robin',
    projectId?: string | null
  ): Promise<AssignmentRule> {
    try {
      // Create the rule
      const { data: newRule, error: ruleError } = await supabase
        .from('assignment_rules')
        .insert({
          organization_id: organizationId,
          rule_name: ruleName,
          description: description,
          assignment_method: assignmentMethod,
          project_id: projectId || null,
          is_default: false,
          is_active: true
        })
        .select()
        .single();

      if (ruleError) {
        console.error('Error creating custom rule:', ruleError);
        throw ruleError;
      }

      // Add agents to the rule
      if (agentIds.length > 0) {
        const ruleAgents = agentIds.map((agentId, index) => ({
          rule_id: newRule.id,
          agent_id: agentId,
          is_active: true,
          assignment_order: index
        }));

        const { error: agentsError } = await supabase
          .from('assignment_rule_agents')
          .insert(ruleAgents);

        if (agentsError) {
          console.error('Error adding agents to rule:', agentsError);
          // Don't throw here, rule was created successfully
        }
      }

      // Sync agents to project_agents if project_id is set
      if (projectId && agentIds.length > 0) {
        try {
          await ProjectAgentService.syncAgentsFromRule(newRule.id);
        } catch (syncError) {
          console.error('Error syncing agents to project:', syncError);
          // Don't throw - rule was created successfully, sync can be retried
        }
      }

      return {
        ...newRule,
        is_default: newRule.is_default ?? false,
        is_active: newRule.is_active ?? true,
        description: newRule.description || '',
        is_default: !!newRule.is_default,
        is_active: !!newRule.is_active,
        assignment_method: newRule.assignment_method as AssignmentMethod,
        assignment_rule_agents: []
      } as AssignmentRule;
    } catch (error) {
      console.error('Error in createCustomRule:', error);
      throw error;
    }
  }

  // Update rule details
  static async updateRule(
    ruleId: string,
    updates: {
      rule_name?: string;
      description?: string;
      is_active?: boolean;
      assignment_method?: AssignmentMethod;
      project_id?: string | null;
    }
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('assignment_rules')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', ruleId);

      if (error) {
        console.error('Error updating rule:', error);
        throw error;
      }

      // Sync agents to project_agents if project_id is being set or updated
      if (updates.project_id !== undefined) {
        try {
          await ProjectAgentService.syncAgentsFromRule(ruleId);
        } catch (syncError) {
          console.error('Error syncing agents to project:', syncError);
          // Don't throw - rule was updated successfully, sync can be retried
        }
      }
    } catch (error) {
      console.error('Error in updateRule:', error);
      throw error;
    }
  }

  // Add agent to rule
  static async addAgentToRule(ruleId: string, agentId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('assignment_rule_agents')
        .insert({
          rule_id: ruleId,
          agent_id: agentId,
          is_active: true,
          assignment_order: 0
        });

      if (error) {
        console.error('Error adding agent to rule:', error);
        throw error;
      }

      // If rule has project_id, sync agent to project_agents
      try {
        const { data: rule } = await supabase
          .from('assignment_rules')
          .select('project_id')
          .eq('id', ruleId)
          .single();

        if (rule?.project_id) {
          await ProjectAgentService.assignAgentToProject(rule.project_id, agentId);
        }
      } catch (syncError) {
        console.error('Error syncing agent to project:', syncError);
        // Don't throw - agent was added to rule successfully
      }
    } catch (error) {
      console.error('Error in addAgentToRule:', error);
      throw error;
    }
  }

  // Remove agent from rule
  static async removeAgentFromRule(ruleId: string, agentId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('assignment_rule_agents')
        .delete()
        .eq('rule_id', ruleId)
        .eq('agent_id', agentId);

      if (error) {
        console.error('Error removing agent from rule:', error);
        throw error;
      }
    } catch (error) {
      console.error('Error in removeAgentFromRule:', error);
      throw error;
    }
  }

  // Delete custom rule (not default ones)
  static async deleteCustomRule(ruleId: string): Promise<void> {
    try {
      // Check if it's a default rule
      const { data: rule, error: checkError } = await supabase
        .from('assignment_rules')
        .select('is_default')
        .eq('id', ruleId)
        .single();

      if (checkError) {
        console.error('Error checking rule type:', checkError);
        throw checkError;
      }

      if (rule?.is_default) {
        throw new Error('Cannot delete default rules');
      }

      // Delete the rule (cascade will delete rule_agents)
      const { error: deleteError } = await supabase
        .from('assignment_rules')
        .delete()
        .eq('id', ruleId);

      if (deleteError) {
        console.error('Error deleting custom rule:', deleteError);
        throw deleteError;
      }
    } catch (error) {
      console.error('Error in deleteCustomRule:', error);
      throw error;
    }
  }

  // Get available agents for an organization
  static async getAvailableAgents(organizationId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, role, status, parent_id')
        .eq('organization_id', organizationId)
        .in('role', ['agent', 'independent_agent', 'channel_partner'])
        .eq('status', 'active');

      if (error) {
        console.error('Error getting available agents:', error);
        return [];
      }

      return (data || []) as Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[];
    } catch (error) {
      console.error('Error in getAvailableAgents:', error);
      return [];
    }
  }

  // Get agents not in a specific rule
  static async getAvailableAgentsForRule(organizationId: string, ruleId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    try {
      // Get all agents
      const allAgents = await this.getAvailableAgents(organizationId);

      // Get agents already in this rule
      const { data: existingAgents } = await supabase
        .from('assignment_rule_agents')
        .select('agent_id')
        .eq('rule_id', ruleId);

      const existingAgentIds = existingAgents?.map(a => a.agent_id) || [];

      // Return agents not in this rule
      return allAgents.filter(agent => !existingAgentIds.includes(agent.id));
    } catch (error) {
      console.error('Error in getAvailableAgentsForRule:', error);
      return [];
    }
  }

  // Get rule by ID
  static async getRuleById(ruleId: string): Promise<AssignmentRule | null> {
    try {
      const { data, error } = await supabase
        .from('assignment_rules')
        .select(`
          *,
          assignment_rule_agents!inner(
            id,
            agent_id,
            is_active,
            assignment_order,
            users!assignment_rule_agents_agent_id_fkey(id, name, email, role, status)
          )
        `)
        .eq('id', ruleId)
        .single();

      if (error) {
        console.error('Error getting rule by ID:', error);
        return null;
      }

      return data as AssignmentRule;
    } catch (error) {
      console.error('Error in getRuleById:', error);
      return null;
    }
  }

  // Get available assignment algorithms
  static getAvailableAlgorithms(): Array<{ value: AssignmentMethod, label: string, description: string, implemented: boolean }> {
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
      },
      {
        value: 'location_based',
        label: 'Location-Based',
        description: 'Matches lead location (City) with agent location',
        implemented: true
      }
    ];
  }

  // Get managers for an organization
  static async getManagers(organizationId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status'>[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, role, status')
        .eq('organization_id', organizationId)
        .eq('role', 'manager')
        .eq('status', 'active');

      if (error) {
        console.error('Error getting managers:', error);
        return [];
      }

      return (data || []) as Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status'>[];
    } catch (error) {
      console.error('Error in getManagers:', error);
      return [];
    }
  }

  // Get agents under a specific manager
  static async getAgentsUnderManager(managerId: string): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, role, status, parent_id')
        .eq('parent_id', managerId)
        .eq('role', 'agent')
        .eq('status', 'active');

      if (error) {
        console.error('Error getting agents under manager:', error);
        return [];
      }

      return (data || []) as Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[];
    } catch (error) {
      console.error('Error in getAgentsUnderManager:', error);
      return [];
    }
  }

  // Get managers with their agent counts
  static async getManagersWithAgentCounts(organizationId: string): Promise<(Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status'> & { agentCount: number, agents: Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[] })[]> {
    try {
      const managers = await this.getManagers(organizationId);

      const managersWithCounts = await Promise.all(
        managers.map(async (manager) => {
          const agents = await this.getAgentsUnderManager(manager.id);
          return {
            ...manager,
            agentCount: agents.length,
            agents: agents
          };
        })
      );

      return managersWithCounts;
    } catch (error) {
      console.error('Error in getManagersWithAgentCounts:', error);
      return [];
    }
  }

  // Get available individual agents (excluding those under selected managers)
  static async getAvailableIndividualAgents(organizationId: string, selectedManagers: string[]): Promise<Pick<CrmUserProfile, 'id' | 'name' | 'email' | 'role' | 'status' | 'parent_id'>[]> {
    try {
      // Get all agents in the organization
      const allAgents = await this.getAvailableAgents(organizationId);

      if (selectedManagers.length === 0) {
        return allAgents;
      }

      // Get agents under selected managers
      const agentsUnderManagers = await Promise.all(
        selectedManagers.map(managerId => this.getAgentsUnderManager(managerId))
      );

      const agentsUnderManagersIds = agentsUnderManagers.flat().map(agent => agent.id);

      // Filter out agents that are under selected managers
      return allAgents.filter(agent => !agentsUnderManagersIds.includes(agent.id));
    } catch (error) {
      console.error('Error in getAvailableIndividualAgents:', error);
      return [];
    }
  }

  // Expand manager selections to agent IDs and combine with individual agents
  static async expandManagerSelections(
    organizationId: string,
    selectedManagers: string[],
    selectedIndividualAgents: string[]
  ): Promise<string[]> {
    try {
      // Get agents under selected managers
      const agentsUnderManagers = await Promise.all(
        selectedManagers.map(managerId => this.getAgentsUnderManager(managerId))
      );

      const managerAgentIds = agentsUnderManagers.flat().map(agent => agent.id);

      // Combine with individual agents and remove duplicates
      const allAgentIds = [...managerAgentIds, ...selectedIndividualAgents];
      const uniqueAgentIds = [...new Set(allAgentIds)];

      return uniqueAgentIds;
    } catch (error) {
      console.error('Error in expandManagerSelections:', error);
      return selectedIndividualAgents; // Fallback to individual agents only
    }
  }

  // Create rule with manager and individual agent selections
  static async createCustomRuleWithManagers(
    organizationId: string,
    ruleName: string,
    description: string,
    selectedManagers: string[],
    selectedIndividualAgents: string[],
    assignmentMethod: AssignmentMethod = 'round_robin',
    projectId?: string | null
  ): Promise<AssignmentRule> {
    try {
      // Expand manager selections to agent IDs
      const finalAgentIds = await this.expandManagerSelections(
        organizationId,
        selectedManagers,
        selectedIndividualAgents
      );

      if (finalAgentIds.length === 0) {
        throw new Error('No agents selected for the rule');
      }

      // Use existing createCustomRule method
      return await this.createCustomRule(
        organizationId,
        ruleName,
        description,
        finalAgentIds,
        assignmentMethod,
        projectId
      );
    } catch (error) {
      console.error('Error in createCustomRuleWithManagers:', error);
      throw error;
    }
  }

  // Get manager's agents for lead filtering
  static async getManagerAgents(managerId: string): Promise<string[]> {
    try {
      const agents = await this.getAgentsUnderManager(managerId);
      return agents.map(agent => agent.id);
    } catch (error) {
      console.error('Error in getManagerAgents:', error);
      return [];
    }
  }

  // Get leads assigned to manager's agents
  static async getLeadsForManager(managerId: string): Promise<AssignmentLead[]> {
    try {
      const agentIds = await this.getManagerAgents(managerId);

      if (agentIds.length === 0) {
        return [];
      }

      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .in('agent_id', agentIds);

      if (error) {
        console.error('Error getting leads for manager:', error);
        return [];
      }

      return (data || []) as AssignmentLead[];
    } catch (error) {
      console.error('Error in getLeadsForManager:', error);
      return [];
    }
  }

  // Check if manager can see a specific lead
  static async canManagerSeeLead(managerId: string, leadId: string): Promise<boolean> {
    try {
      const agentIds = await this.getManagerAgents(managerId);

      if (agentIds.length === 0) {
        return false;
      }

      const { data, error } = await supabase
        .from('leads')
        .select('agent_id')
        .eq('id', leadId)
        .single();

      if (error || !data) {
        return false;
      }

      return agentIds.includes((data as any).agent_id);
    } catch (error) {
      console.error('Error in canManagerSeeLead:', error);
      return false;
    }
  }

  // Get manager's agent performance summary
  static async getManagerAgentPerformance(managerId: string): Promise<ManagerAgentPerformance> {
    try {
      const agentIds = await this.getManagerAgents(managerId);

      if (agentIds.length === 0) {
        return {
          totalAgents: 0,
          totalLeads: 0,
          activeLeads: 0,
          convertedLeads: 0,
          conversionRate: '0.0'
        };
      }

      // Get lead statistics for manager's agents
      const { data: leads, error } = await supabase
        .from('leads')
        .select('status, project_interested')
        .in('agent_id', agentIds);

      if (error) {
        console.error('Error getting manager agent performance:', error);
        return {
          totalAgents: agentIds.length,
          totalLeads: 0,
          activeLeads: 0,
          convertedLeads: 0,
          conversionRate: '0.0'
        };
      }

      const totalLeads = leads?.length || 0;
      const activeLeads = leads?.filter(lead => lead.status === 'open').length || 0;
      const convertedLeads = leads?.filter(lead => lead.project_interested === 'yes').length || 0;

      return {
        totalAgents: agentIds.length,
        totalLeads,
        activeLeads,
        convertedLeads,
        conversionRate: totalLeads > 0 ? (convertedLeads / totalLeads * 100).toFixed(1) : '0.0'
      };
    } catch (error) {
      console.error('Error in getManagerAgentPerformance:', error);
      return {
        totalAgents: 0,
        totalLeads: 0,
        activeLeads: 0,
        convertedLeads: 0,
        conversionRate: '0.0'
      };
    }
  }
}
