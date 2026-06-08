import { Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';

export class AssignmentRuleController {
  /**
   * Get all assignment rules for an organization
   */
  static async getOrganizationRules(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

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
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });

      if (error) throw error;

      res.json({
        success: true,
        data: data || []
      });
    } catch (error) {
      console.error('Error in getOrganizationRules:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Create a new custom rule
   */
  static async createCustomRule(req: CustomRequest, res: Response): Promise<void> {
    try {
      const {
        organizationId,
        ruleName,
        description,
        agentIds,
        assignmentMethod,
        projectId,
        assignmentTarget,
      } = req.body;

      if (!organizationId || !ruleName) {
        res.status(400).json({ success: false, error: 'Missing required fields' });
        return;
      }

      const target =
        assignmentTarget === 'job_application' ? 'job_application' : 'lead';

      // 1. Create the rule
      const { data: newRule, error: ruleError } = await supabase
        .from('assignment_rules')
        .insert({
          organization_id: organizationId,
          rule_name: ruleName,
          description: description || '',
          assignment_method: assignmentMethod || 'round_robin',
          assignment_target: target,
          project_id: target === 'lead' ? projectId || null : null,
          is_default: false,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .select()
        .single();

      if (ruleError) throw ruleError;

      // 2. Add agents to the rule
      if (Array.isArray(agentIds) && agentIds.length > 0) {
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
          // We continue as the rule itself was created
        }
      }

      res.status(201).json({
        success: true,
        data: newRule
      });
    } catch (error) {
      console.error('Error in createCustomRule:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Update an existing rule
   */
  static async updateRule(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const updates = req.body;

      const { data, error } = await supabase
        .from('assignment_rules')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      res.json({
        success: true,
        data
      });
    } catch (error) {
      console.error('Error in updateRule:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Delete a custom rule
   */
  static async deleteRule(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      // First check if it's default
      const { data: rule, error: checkError } = await supabase
        .from('assignment_rules')
        .select('is_default')
        .eq('id', id)
        .single();

      if (checkError) throw checkError;
      if (rule?.is_default) {
        res.status(400).json({ success: false, error: 'Cannot delete default rules' });
        return;
      }

      const { error } = await supabase
        .from('assignment_rules')
        .delete()
        .eq('id', id);

      if (error) throw error;

      res.json({
        success: true,
        message: 'Rule deleted successfully'
      });
    } catch (error) {
      console.error('Error in deleteRule:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Add agent to rule
   */
  static async addAgentToRule(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { ruleId, agentId } = req.body;

      const { error } = await supabase
        .from('assignment_rule_agents')
        .insert({
          rule_id: ruleId,
          agent_id: agentId,
          is_active: true,
          assignment_order: 0
        });

      if (error) throw error;

      res.json({
        success: true,
        message: 'Agent added to rule'
      });
    } catch (error) {
      console.error('Error in addAgentToRule:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Remove agent from rule
   */
  static async removeAgentFromRule(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { ruleId, agentId } = req.body;

      const { error } = await supabase
        .from('assignment_rule_agents')
        .delete()
        .eq('rule_id', ruleId)
        .eq('agent_id', agentId);

      if (error) throw error;

      res.json({
        success: true,
        message: 'Agent removed from rule'
      });
    } catch (error) {
      console.error('Error in removeAgentFromRule:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get performance metrics for manager
   */
  static async getManagerPerformance(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { managerId } = req.params;

      // 1. Get agents under manager
      const { data: agents, error: agentsError } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', managerId)
        .eq('role', 'agent')
        .eq('status', 'active');

      if (agentsError) throw agentsError;

      const agentIds = agents?.map(a => a.id) || [];

      if (agentIds.length === 0) {
        res.json({
          success: true,
          data: {
            totalAgents: 0,
            totalLeads: 0,
            activeLeads: 0,
            convertedLeads: 0,
            conversionRate: '0.0'
          }
        });
        return;
      }

      // 2. Get lead stats
      const { data: leads, error: leadsError } = await supabase
        .from('leads')
        .select('status, project_interested')
        .in('assigned_to', agentIds);

      if (leadsError) throw leadsError;

      const totalLeads = leads?.length || 0;
      const activeLeads = leads?.filter(lead => lead.status === 'open').length || 0;
      const convertedLeads = leads?.filter(lead => lead.project_interested === 'yes').length || 0;

      res.json({
        success: true,
        data: {
          totalAgents: agentIds.length,
          totalLeads,
          activeLeads,
          convertedLeads,
          conversionRate: totalLeads > 0 ? (convertedLeads / totalLeads * 100).toFixed(1) : '0.0'
        }
      });
    } catch (error) {
      console.error('Error in getManagerPerformance:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Initialize default rules for an organization and add agents to General Team
   */
  static async initializeDefaultRules(req: CustomRequest, res: Response): Promise<void> {
    try {
      const { organizationId } = req.body;
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' });
        return;
      }

      // 1. Ensure default rules exist
      const { data: existingRules } = await supabase
        .from('assignment_rules')
        .select('id, rule_name')
        .eq('organization_id', organizationId)
        .eq('is_default', true);

      if (!existingRules || existingRules.length === 0) {
        const defaultRules = [
          { rule_name: 'Sales Team', description: 'Default sales team', is_default: true, organization_id: organizationId, is_active: true },
          { rule_name: 'Support Team', description: 'Default support team', is_default: true, organization_id: organizationId, is_active: true },
          { rule_name: 'General Team', description: 'Default general team', is_default: true, organization_id: organizationId, is_active: true }
        ];
        await supabase.from('assignment_rules').insert(defaultRules);
      }

      // 2. Add agents to General Team
      const { data: generalTeam } = await supabase
        .from('assignment_rules')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('rule_name', 'General Team')
        .single();

      if (generalTeam) {
        const { data: agents } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', organizationId)
          .eq('role', 'agent')
          .eq('status', 'active');

        if (agents && agents.length > 0) {
          const { data: existingAgents } = await supabase
            .from('assignment_rule_agents')
            .select('agent_id')
            .eq('rule_id', generalTeam.id);

          const existingIds = existingAgents?.map(a => a.agent_id) || [];
          const newAgents = agents.filter(a => !existingIds.includes(a.id));

          if (newAgents.length > 0) {
            const ruleAgents = newAgents.map((a, i) => ({
              rule_id: generalTeam.id,
              agent_id: a.id,
              is_active: true,
              assignment_order: i
            }));
            await supabase.from('assignment_rule_agents').insert(ruleAgents);
          }
        }
      }

      res.json({ success: true, message: 'Default rules initialized' });
    } catch (error) {
      console.error('Error in initializeDefaultRules:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}
