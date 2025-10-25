import { supabase } from '../../supabase/lib/supabase';

export class DefaultRulesService {
  
  // Create default rules for an organization
  static async createDefaultRules(organizationId: string): Promise<void> {
    try {
      const defaultRules = [
        {
          rule_name: 'Sales Team',
          description: 'Default sales team for lead assignment',
          is_default: true
        },
        {
          rule_name: 'Support Team', 
          description: 'Default support team for customer inquiries',
          is_default: true
        },
        {
          rule_name: 'General Team',
          description: 'Default team for general leads', 
          is_default: true
        }
      ];

      for (const rule of defaultRules) {
        const { data: newRule, error } = await supabase
          .from('assignment_rules')
          .insert({
            organization_id: organizationId,
            ...rule,
            is_active: true
          })
          .select()
          .single();

        if (error) {
          console.error(`Error creating default rule ${rule.rule_name}:`, error);
          continue;
        }

        console.log(`✅ Created default rule: ${rule.rule_name} for organization ${organizationId}`);
      }
    } catch (error) {
      console.error('Error in createDefaultRules:', error);
    }
  }

  // Check if organization has default rules, create if not
  static async ensureDefaultRules(organizationId: string): Promise<void> {
    try {
      const { data: existingRules, error } = await supabase
        .from('assignment_rules')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('is_default', true);

      if (error) {
        console.error('Error checking existing default rules:', error);
        return;
      }

      if (!existingRules || existingRules.length === 0) {
        await this.createDefaultRules(organizationId);
      }
    } catch (error) {
      console.error('Error in ensureDefaultRules:', error);
    }
  }

  // Add all agents to "General Team" by default
  static async addAgentsToGeneralTeam(organizationId: string): Promise<void> {
    try {
      // Get the General Team rule
      const { data: generalTeamRule, error: ruleError } = await supabase
        .from('assignment_rules')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('rule_name', 'General Team')
        .eq('is_default', true)
        .single();

      if (ruleError || !generalTeamRule) {
        console.error('Error finding General Team rule:', ruleError);
        return;
      }

      // Get all agents in this organization
      const { data: agents, error: agentsError } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('role', 'agent')
        .eq('status', 'active');

      if (agentsError) {
        console.error('Error getting agents:', agentsError);
        return;
      }

      if (!agents || agents.length === 0) {
        console.log('No agents found to add to General Team');
        return;
      }

      // Check which agents are already in General Team
      const { data: existingAgents } = await supabase
        .from('assignment_rule_agents')
        .select('agent_id')
        .eq('rule_id', generalTeamRule.id);

      const existingAgentIds = existingAgents?.map(a => a.agent_id) || [];
      const newAgents = agents.filter(agent => !existingAgentIds.includes(agent.id));

      if (newAgents.length === 0) {
        console.log('All agents already in General Team');
        return;
      }

      // Add new agents to General Team
      const ruleAgents = newAgents.map((agent, index) => ({
        rule_id: generalTeamRule.id,
        agent_id: agent.id,
        is_active: true,
        assignment_order: index
      }));

      const { error: insertError } = await supabase
        .from('assignment_rule_agents')
        .insert(ruleAgents);

      if (insertError) {
        console.error('Error adding agents to General Team:', insertError);
        return;
      }

      console.log(`✅ Added ${newAgents.length} agents to General Team`);
    } catch (error) {
      console.error('Error in addAgentsToGeneralTeam:', error);
    }
  }

  // Initialize default rules and add agents (call this when organization first accesses rules)
  static async initializeDefaultRules(organizationId: string): Promise<void> {
    try {
      await this.ensureDefaultRules(organizationId);
      await this.addAgentsToGeneralTeam(organizationId);
    } catch (error) {
      console.error('Error initializing default rules:', error);
    }
  }
}
