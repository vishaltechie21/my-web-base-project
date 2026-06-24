import { Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';
import { HierarchyService } from '../authorization/HierarchyService.js';

export class ProjectAgentController {
  static async getProjectAgents(req: CustomRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const { data, error } = await supabase
        .from('project_agents')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.status(200).json({ success: true, data: data || [] });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getAgentProjects(req: CustomRequest, res: Response) {
    try {
      const { agentId } = req.params;
      const { data, error } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', agentId)
        .eq('is_active', true);

      if (error) throw error;
      return res.status(200).json({ success: true, data: (data || []).map(item => item.project_id) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async assignAgentToProject(req: CustomRequest, res: Response) {
    try {
      const { projectId, agentId } = req.body;
      
      const { data: existing } = await supabase
        .from('project_agents')
        .select('id')
        .eq('project_id', projectId)
        .eq('agent_id', agentId)
        .single();

      if (existing) {
        const { data, error } = await supabase
          .from('project_agents')
          .update({ is_active: true, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
          .select()
          .single();
        if (error) throw error;

        // Auto-assign supervisor
        const { data: agent } = await supabase.from('users').select('reporting_manager_id, parent_id').eq('id', agentId).single();
        if (agent) {
          const supervisorId = agent.reporting_manager_id || agent.parent_id;
          if (supervisorId) {
            await ProjectAgentController.ensureSupervisorHasProjectsForManager(supervisorId, [projectId]);
          }
        }

        return res.status(200).json({ success: true, data });
      }

      const { data, error } = await supabase
        .from('project_agents')
        .insert({ project_id: projectId, agent_id: agentId, is_active: true })
        .select()
        .single();

      if (error) throw error;

      // Auto-assign supervisor
      const { data: agent } = await supabase.from('users').select('reporting_manager_id, parent_id').eq('id', agentId).single();
      if (agent) {
        const supervisorId = agent.reporting_manager_id || agent.parent_id;
        if (supervisorId) {
          await ProjectAgentController.ensureSupervisorHasProjectsForManager(supervisorId, [projectId]);
        }
      }

      return res.status(201).json({ success: true, data });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async removeAgentFromProject(req: CustomRequest, res: Response) {
    try {
      const { projectId, agentId } = req.body;
      const { error } = await supabase
        .from('project_agents')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('project_id', projectId)
        .eq('agent_id', agentId);

      if (error) throw error;

      await ProjectAgentController.reconcileSupervisorProjectAccessAfterRemoval(projectId, agentId);

      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async assignAgentsToProject(req: CustomRequest, res: Response) {
    try {
      const { projectId, agentIds } = req.body;
      const { organizationId, userRole } = req;

      if (userRole !== 'organization' && userRole !== 'administrator') {
        return res.status(403).json({ success: false, error: 'Unauthorized' });
      }

      // Get existing assignments
      const { data: existingAssignments } = await supabase
        .from('project_agents')
        .select('agent_id')
        .eq('project_id', projectId);

      const existingAgentIds = new Set((existingAssignments || []).map(a => a.agent_id));
      const agentsToDeactivate = Array.from(existingAgentIds).filter(id => !agentIds.includes(id));

      if (agentsToDeactivate.length > 0) {
        await supabase
          .from('project_agents')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('project_id', projectId)
          .in('agent_id', agentsToDeactivate);

        for (const agentId of agentsToDeactivate) {
          await ProjectAgentController.reconcileSupervisorProjectAccessAfterRemoval(projectId, agentId);
        }
      }

      if (agentIds.length > 0) {
        const assignments = agentIds.map((agentId: string) => ({
          project_id: projectId,
          agent_id: agentId,
          is_active: true
        }));

        await supabase.from('project_agents').upsert(assignments, { onConflict: 'project_id,agent_id' });
        
        // Ensure they are all set to active if they already existed but were inactive
        await supabase
          .from('project_agents')
          .update({ is_active: true, updated_at: new Date().toISOString() })
          .eq('project_id', projectId)
          .in('agent_id', agentIds);

        // Auto-assign supervisors
        for (const agentId of agentIds) {
          const { data: agent } = await supabase.from('users').select('reporting_manager_id, parent_id').eq('id', agentId).single();
          if (agent) {
            const supervisorId = agent.reporting_manager_id || agent.parent_id;
            if (supervisorId) {
              await ProjectAgentController.ensureSupervisorHasProjectsForManager(supervisorId, [projectId]);
            }
          }
        }
      }

      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getProjectAgentsWithDetails(req: CustomRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const { data, error } = await supabase
        .from('project_agents')
        .select(`
          id,
          agent_id,
          is_active,
          users!project_agents_agent_id_fkey(id, name, email)
        `)
        .eq('project_id', projectId)
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      
      const formatted = (data || []).map((item: any) => ({
        id: item.id,
        agent_id: item.agent_id,
        is_active: !!item.is_active,
        users: Array.isArray(item.users) ? item.users[0] : item.users
      })).filter((item: any) => item.users != null);

      return res.status(200).json({ success: true, data: formatted });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async isAgentProtected(req: CustomRequest, res: Response) {
    try {
      const { agentId } = req.params;
      
      const { data: ruleAssignments } = await supabase
        .from('assignment_rule_agents')
        .select('rule_id')
        .eq('agent_id', agentId)
        .eq('is_active', true);

      const { data: projectAssignments } = await supabase
        .from('project_agents')
        .select('project_id')
        .eq('agent_id', agentId)
        .eq('is_active', true);

      const hasRuleAssignments = !!(ruleAssignments && ruleAssignments.length > 0);
      const hasProjectAssignments = !!(projectAssignments && projectAssignments.length > 0);
      
      return res.status(200).json({
        success: true,
        data: {
          isProtected: hasRuleAssignments || hasProjectAssignments,
          reason: hasRuleAssignments ? 'rule' : hasProjectAssignments ? 'project' : null,
          details: {
            ruleIds: ruleAssignments?.map(r => r.rule_id) || [],
            projectIds: projectAssignments?.map(p => p.project_id) || []
          }
        }
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async syncAgentsFromRule(req: CustomRequest, res: Response) {
    try {
      const { ruleId } = req.body;
      
      const { data: rule } = await supabase
        .from('assignment_rules')
        .select('project_id')
        .eq('id', ruleId)
        .single();

      if (!rule || !rule.project_id) {
        return res.status(200).json({ success: true, message: 'No project associated with rule' });
      }

      const { data: ruleAgents } = await supabase
        .from('assignment_rule_agents')
        .select('agent_id')
        .eq('rule_id', ruleId)
        .eq('is_active', true);

      const agentIds = (ruleAgents || []).map(ra => ra.agent_id);

      if (agentIds.length > 0) {
        for (const agentId of agentIds) {
          const { data: existing } = await supabase
            .from('project_agents')
            .select('id')
            .eq('project_id', rule.project_id)
            .eq('agent_id', agentId)
            .single();

          if (existing) {
            await supabase
              .from('project_agents')
              .update({ is_active: true, updated_at: new Date().toISOString() })
              .eq('id', existing.id);
          } else {
            await supabase
              .from('project_agents')
              .insert({ project_id: rule.project_id, agent_id: agentId, is_active: true });
          }

          // Auto-assign supervisor
          const { data: agent } = await supabase.from('users').select('reporting_manager_id, parent_id').eq('id', agentId).single();
          if (agent) {
            const supervisorId = agent.reporting_manager_id || agent.parent_id;
            if (supervisorId) {
              await ProjectAgentController.ensureSupervisorHasProjectsForManager(supervisorId, [rule.project_id]);
            }
          }
        }
      }

      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async reconcileSupervisorProjectAccessAfterRemoval(
    projectId: string,
    removedUserId: string
  ): Promise<void> {
    try {
      const { data: removedUser } = await supabase
        .from('users')
        .select('reporting_manager_id, parent_id')
        .eq('id', removedUserId)
        .single();

      if (!removedUser) return;

      let supervisorId = removedUser.reporting_manager_id || removedUser.parent_id;
      while (supervisorId) {
        const hasTeamOnProject = await ProjectAgentController.supervisorHasTeamMemberOnProject(
          supervisorId,
          projectId
        );
        if (hasTeamOnProject) {
          break;
        }

        await supabase
          .from('project_agents')
          .update({ is_active: false, updated_at: new Date().toISOString() })
          .eq('project_id', projectId)
          .eq('agent_id', supervisorId);

        const { data: supervisor } = await supabase
          .from('users')
          .select('reporting_manager_id, parent_id')
          .eq('id', supervisorId)
          .single();

        if (!supervisor) break;
        supervisorId = supervisor.reporting_manager_id || supervisor.parent_id;
      }
    } catch (err) {
      console.error('[ProjectAgentController] reconcileSupervisorProjectAccessAfterRemoval:', err);
    }
  }

  private static async supervisorHasTeamMemberOnProject(
    supervisorId: string,
    projectId: string
  ): Promise<boolean> {
    const { data: supervisor } = await supabase
      .from('users')
      .select('organization_id')
      .eq('id', supervisorId)
      .single();

    if (!supervisor?.organization_id) return false;

    const descendants = await HierarchyService.getDescendantUserIds(
      String(supervisor.organization_id),
      supervisorId
    );
    if (descendants.length === 0) return false;

    const { data: assignments } = await supabase
      .from('project_agents')
      .select('agent_id')
      .eq('project_id', projectId)
      .eq('is_active', true)
      .in('agent_id', descendants)
      .limit(1);

    return (assignments?.length ?? 0) > 0;
  }

  static async ensureSupervisorHasProjectsForManager(managerId: string, projectIds: string[]): Promise<void> {
    if (!managerId || !projectIds || projectIds.length === 0) return;

    try {
      const { data: manager, error } = await supabase
        .from('users')
        .select('id, role, reporting_manager_id, parent_id')
        .eq('id', managerId)
        .single();

      if (error || !manager) return;

      // Organization/administrator or similar roles don't need project assignments
      if (manager.role === 'organization' || manager.role === 'administrator') return;

      // Assign projects to this manager
      for (const projectId of projectIds) {
        const { data: existing } = await supabase
          .from('project_agents')
          .select('id, is_active')
          .eq('project_id', projectId)
          .eq('agent_id', manager.id)
          .maybeSingle();

        if (existing) {
          if (!existing.is_active) {
            await supabase
              .from('project_agents')
              .update({ is_active: true, updated_at: new Date().toISOString() })
              .eq('id', existing.id);
          }
        } else {
          await supabase
            .from('project_agents')
            .insert({ project_id: projectId, agent_id: manager.id, is_active: true });
        }
      }

      // Go up the chain recursively
      const parentSupervisorId = manager.reporting_manager_id || manager.parent_id;
      if (parentSupervisorId) {
        await ProjectAgentController.ensureSupervisorHasProjectsForManager(parentSupervisorId, projectIds);
      }
    } catch (err) {
      console.error('[ProjectAgentController] Error in ensureSupervisorHasProjectsForManager:', err);
    }
  }
}
