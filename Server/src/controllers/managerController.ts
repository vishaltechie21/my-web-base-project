import { Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';

export class ManagerController {
  /**
   * Get leads assigned to agents under this manager
   */
  static async getAssignedLeads(req: CustomRequest, res: Response) {
    try {
      const { userId, userRole } = req;
      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized: Manager role required' });
      }

      const { data: agents, error: agentsError } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', userId)
        .eq('role', 'agent');

      if (agentsError) throw agentsError;
      if (!agents || agents.length === 0) {
        return res.json({ success: true, data: [] });
      }

      const agentIds = agents.map(agent => agent.id);

      const { data: leads, error: leadsError } = await supabase
        .from('leads')
        .select(`
          *,
          assigned_user:users!assigned_to(name, email)
        `)
        .in('assigned_to', agentIds)
        .order('created_at', { ascending: false })
        .limit(50);

      if (leadsError) throw leadsError;
      return res.json({ success: true, data: leads || [] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  /**
   * Get unassigned leads in the manager's organization
   */
  static async getUnassignedLeads(req: CustomRequest, res: Response) {
    try {
      const { organizationId, userRole } = req;
      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized: Manager role required' });
      }

      const { data: leads, error: leadsError } = await supabase
        .from('leads')
        .select('*')
        .eq('organization_id', organizationId)
        .is('assigned_to', null)
        .order('created_at', { ascending: false })
        .limit(50);

      if (leadsError) throw leadsError;
      return res.json({ success: true, data: leads || [] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  /**
   * Assign a lead to an agent under the manager
   */
  static async assignLeadToAgent(req: CustomRequest, res: Response) {
    try {
      const { leadId, agentId } = req.body;
      const { userId, userRole } = req;

      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      // Verify the agent is under this manager
      const { data: agent, error: agentError } = await supabase
        .from('users')
        .select('id')
        .eq('id', agentId)
        .eq('parent_id', userId)
        .eq('role', 'agent')
        .single();

      if (agentError || !agent) {
        return res.status(403).json({ success: false, error: 'Agent not found or not under your management' });
      }

      // Check if lead is a closed deal
      const { data: lead, error: leadError } = await supabase
        .from('leads')
        .select('is_deal, deal_stage')
        .eq('id', leadId)
        .single();

      if (leadError) throw leadError;
      if (lead?.is_deal && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) {
        return res.status(400).json({ success: false, error: 'Cannot assign closed deals' });
      }

      const { error: updateError } = await supabase
        .from('leads')
        .update({ assigned_to: agentId })
        .eq('id', leadId);

      if (updateError) throw updateError;

      // Internal notification trigger
      try {
        await supabase.from('notification').insert({
          user_id: agentId,
          title: 'New Lead Assigned',
          body: `You have been assigned a new lead`,
          type: 'lead_assigned',
          priority: 'normal',
          lead_id: leadId,
          metadata: { assignedBy: userId },
          organization_id: req.organizationId
        });
      } catch (notifErr) {
        console.error('Error creating notification in assignLeadToAgent:', notifErr);
      }

      return res.json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  /**
   * Get team members (agents) with performance data
   */
  static async getTeamMembers(req: CustomRequest, res: Response) {
    try {
      const { userId, userRole } = req;
      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      const { data: agents, error } = await supabase
        .from('users')
        .select('*')
        .eq('parent_id', userId)
        .eq('role', 'agent')
        .order('name');

      if (error) throw error;

      // In a real app, you'd aggregate performance here or fetch separately
      // For now, return agents. The client service will fetch individual performance
      // but we should optimize this on the server later.
      return res.json({ success: true, data: agents || [] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  /**
   * Get performance metrics for a specific agent
   */
  static async getAgentPerformance(req: CustomRequest, res: Response) {
    try {
      const { agentId } = req.params;
      const { userId, userRole } = req;

      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      // Verify agent belongs to manager
      const { data: agent, error: agentError } = await supabase
        .from('users')
        .select('id')
        .eq('id', agentId)
        .eq('parent_id', userId)
        .single();

      if (agentError || !agent) {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      const { data: leads, error: leadsError } = await supabase
        .from('leads')
        .select('id, status, created_at')
        .eq('assigned_to', agentId);

      if (leadsError) throw leadsError;

      const totalLeads = leads?.length || 0;
      const qualifiedLeads = leads?.filter(lead => lead.status === 'Qualified').length || 0;
      const conversionRate = totalLeads > 0 ? ((qualifiedLeads / totalLeads) * 100).toFixed(1) : '0';

      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const recentActivity = leads?.filter(lead => new Date(lead.created_at) >= sevenDaysAgo).length || 0;

      return res.json({
        success: true,
        data: {
          totalLeads,
          activeLeads: leads?.filter(lead => lead.status !== 'Closed').length || 0,
          convertedLeads: qualifiedLeads,
          conversionRate,
          qualifiedLeads,
          recentActivity,
          averageResponseTime: 2.5
        }
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  /**
   * Toggle agent status
   */
  static async toggleAgentStatus(req: CustomRequest, res: Response) {
    try {
      const { agentId, isBlocked } = req.body;
      const { userId, userRole } = req;

      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      const { error: updateError } = await supabase
        .from('users')
        .update({
          status: isBlocked ? 'suspended' : 'active',
          updated_at: new Date().toISOString()
        })
        .eq('id', agentId)
        .eq('parent_id', userId);

      if (updateError) throw updateError;

      return res.json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  /**
   * Get team performance metrics
   */
  static async getTeamPerformanceMetrics(req: CustomRequest, res: Response) {
    try {
      const { userId, userRole, organizationId } = req;
      if (userRole !== 'manager') {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      const { data: agents } = await supabase
        .from('users')
        .select('id, name')
        .eq('parent_id', userId);

      const agentIds = agents?.map(a => a.id) || [];
      if (agentIds.length === 0) {
        return res.json({
          success: true,
          data: {
            totalLeads: 0,
            qualifiedLeads: 0,
            conversionRate: 0,
            teamSize: 0,
            averageResponseTime: 0,
            topPerformer: 'N/A'
          }
        });
      }

      const { data: leads } = await supabase
        .from('leads')
        .select('status')
        .in('assigned_to', agentIds);

      const totalLeads = leads?.length || 0;
      const qualifiedLeads = leads?.filter(lead => lead.status === 'Qualified').length || 0;
      const conversionRate = totalLeads > 0 ? (qualifiedLeads / totalLeads) * 100 : 0;

      return res.json({
        success: true,
        data: {
          totalLeads,
          qualifiedLeads,
          conversionRate,
          teamSize: agentIds.length,
          averageResponseTime: 2.5,
          topPerformer: agents?.[0]?.name || 'N/A'
        }
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }
}
