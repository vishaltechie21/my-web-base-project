import { Response } from 'express';
import { LeadsService, LeadQueryParams } from '../services/leadsService.js';
import { LeadStatsService } from '../services/leadStatsService.js';
import { LeadsPageService } from '../services/leadsPageService.js';
import { LeadImportAssignmentService } from '../services/leadImportAssignmentService.js';
import { getManagerAgentIds, type LeadAccessContext } from '../services/leadAccess.js';
import { AssignmentService } from '../services/assignmentService.js';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';
import { getRequestAuthContext } from '../authorization/requestAuthContext.js';
import { canAssignLeads, canFilterLeadsByAgent } from '../authorization/leadAuthorization.js';

export class LeadsController {
  private static async buildLeadAccessContext(req: CustomRequest): Promise<LeadAccessContext> {
    const authCtx = await getRequestAuthContext(req);
    return {
      userId: req.userId || '',
      userRole: req.userRole || '',
      organizationId: req.organizationId,
      permissions: authCtx?.permissions || []
    };
  }

  static async getLeads(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const organizationId = req.organizationId || (req.query.organization_id as string);

      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organization_id is required' });
      }

      const authCtx = await getRequestAuthContext(req);
      const result = await LeadsService.getLeads(organizationId, userRole || '', userId || '', req.query as unknown as LeadQueryParams, authCtx?.permissions || []);
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getLeadById(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const authCtx = await getRequestAuthContext(req);
      const result = await LeadsService.getLeadById(
        id,
        userRole || '',
        userId || '',
        req.organizationId ?? null,
        authCtx?.permissions || []
      );

      // Fetch assigned user profile if assigned_to is present
      let assignedUser = null;
      if (result && (result as any).assigned_to) {
        try {
          const { data: userData } = await supabase
            .from('users')
            .select('*')
            .eq('id', (result as any).assigned_to)
            .single();
          assignedUser = userData;
        } catch (fetchUserError) {
          console.error('Error fetching assigned user profile:', fetchUserError);
          // Don't fail the whole request if user fetch fails
        }
      }

      return res.status(200).json({ success: true, lead: result, assignedUser });
    } catch (error: unknown) {
      console.error('Error in getLeadById:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(message.includes('Unauthorized') ? 403 : 500)
        .json({ success: false, error: message });
    }
  }

  static async createLead(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const authCtx = await getRequestAuthContext(req);
      const creatorPermissions = authCtx?.permissions ?? null;

      const lead = await LeadsService.createLead(
        userId || '',
        userRole || '',
        req.body,
        creatorPermissions
      );
      return res.status(201).json({ success: true, lead });
    } catch (error: unknown) {
      console.error('createLead controller error:', error);
      const message = error instanceof Error
        ? error.message
        : (error as { message?: string })?.message || 'Failed to create lead';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async updateLead(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const authCtx = await getRequestAuthContext(req);

      const lead = await LeadsService.updateLead({
        id,
        updateData: req.body,
        userRole: userRole || '',
        userId: userId || '',
        organizationId: req.organizationId ?? null,
        assignerPermissions: authCtx?.permissions ?? null,
      });
      return res.status(200).json({ success: true, lead });
    } catch (error: unknown) {
      console.error('updateLead controller error:', error);
      const message = error instanceof Error
        ? error.message
        : (error as { message?: string })?.message || 'Failed to update lead';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async deleteLead(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const result = await LeadsService.deleteLead(id, userRole || '', userId || '', req.organizationId);
      return res.status(200).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async importLeads(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const organizationId = req.organizationId || req.body.organization_id;

      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organization_id is required' });
      }

      console.log('📥 Import request received:', {
        organizationId,
        userId,
        userRole,
        leadsCount: req.body.leads?.length
      });

      const leads = await LeadsService.importLeads(organizationId, userId || '', userRole || '', req.body.leads);

      console.log('✅ Leads imported successfully:', leads.length);
      return res.status(201).json({ success: true, count: leads.length, leads });
    } catch (error: unknown) {
      console.error('❌ Import error:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async getLeadStats(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agentViewId = (req.query.agentId as string) || undefined;
      const stats = await LeadStatsService.getLeadSourceStats(ctx, agentViewId);
      return res.status(200).json({ success: true, ...stats });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getDealStats(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agentViewId = (req.query.agentId as string) || undefined;
      const stats = await LeadStatsService.getDealSourceStats(ctx, agentViewId);
      return res.status(200).json({ success: true, ...stats });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async convertToSale(req: CustomRequest, res: Response) {
    try {
      const userRole = req.userRole;
      const userId = req.userId;
      const { id } = req.params;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      const result = await LeadsService.convertToSale(id, req.body, userRole || '', userId || '', req.organizationId);
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async getPageList(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agentViewId = (req.query.agentId as string) || undefined;
      const result = await LeadsPageService.fetchPageLeads(ctx, agentViewId || null);
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      console.error('❌ Error in getPageList:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      const status = message.includes('not found') ? 404 : 500;
      return res.status(status).json({ success: false, error: message });
    }
  }

  static async getTotalLeadCount(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agentViewId = (req.query.agentId as string) || undefined;
      const count = await LeadsPageService.fetchTotalLeadCount(ctx, agentViewId || null);
      return res.status(200).json({ success: true, count });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getStatusCounts(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agentViewId = (req.query.agentId as string) || undefined;
      const counts = await LeadsPageService.fetchStatusCounts(ctx, agentViewId || null);
      return res.status(200).json({ success: true, ...counts });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getFilteredCount(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agentViewId = (req.query.agentId as string) || undefined;
      const count = await LeadsPageService.fetchFilteredCount(ctx, {
        statusFilter: (req.query.statusFilter as string) || '',
        organizationFilter: (req.query.organizationFilter as string) || 'all',
        leadSourceFilter: (req.query.leadSourceFilter as string) || 'all',
        agentViewId: agentViewId || null
      });
      return res.status(200).json({ success: true, count });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getAssignableUsersForLeads(req: CustomRequest, res: Response) {
    try {
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const forOrganizationId = (req.query.forOrganizationId as string) || undefined;
      const allOrgUsers = req.query.allOrgUsers === 'true';
      const users = await LeadsPageService.getAssignableUsersForLeadsList(
        ctx,
        forOrganizationId || null,
        allOrgUsers
      );
      return res.status(200).json({ success: true, users });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getAgentForLeadsView(req: CustomRequest, res: Response) {
    try {
      const agentId = req.query.agentId as string;
      if (!agentId) {
        return res.status(400).json({ success: false, error: 'agentId is required' });
      }
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const agent = await LeadsPageService.getAgentRowForView(agentId, ctx);
      if (!agent) {
        return res.status(404).json({ success: false, error: 'Agent not found' });
      }
      return res.status(200).json({ success: true, agent });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getUserForAssignment(req: CustomRequest, res: Response) {
    try {
      const userId = req.query.userId as string
      if (!userId) {
        return res.status(400).json({ success: false, error: 'userId is required' })
      }
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const user = await LeadsPageService.getUserForAssignmentLookup(ctx, userId)
      return res.status(200).json({ success: true, user })
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      const status = message.includes('Forbidden') ? 403 : message.includes('not found') ? 404 : 400
      return res.status(status).json({ success: false, error: message })
    }
  }

  static async getManagerAgentIds(req: CustomRequest, res: Response) {
    try {
      const ctx = await getRequestAuthContext(req);
      if (!ctx) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }
      const allowed = await canFilterLeadsByAgent(ctx);
      if (!allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      const agentIds = await getManagerAgentIds(req.userId || '');
      return res.status(200).json({ success: true, agentIds });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async checkDuplicatePhones(req: CustomRequest, res: Response) {
    try {
      const { organizationId, phones } = req.body as { organizationId?: string; phones?: string[] };
      if (!organizationId || !Array.isArray(phones)) {
        return res.status(400).json({ success: false, error: 'organizationId and phones[] are required' });
      }
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const map = await LeadsPageService.checkDuplicatePhones(organizationId, phones, ctx);
      const entries = Object.fromEntries(map.entries());
      return res.status(200).json({ success: true, duplicates: entries });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      const status = message.includes('Unauthorized') ? 403 : 400;
      return res.status(status).json({ success: false, error: message });
    }
  }

  static async bulkAssign(req: CustomRequest, res: Response) {
    try {
      const ctx = await getRequestAuthContext(req);
      if (!ctx) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }
      const allowed = await canAssignLeads(ctx);
      if (!allowed) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }

      const { leadIds, assigneeId } = req.body as { leadIds?: string[]; assigneeId?: string };
      if (!Array.isArray(leadIds) || !assigneeId) {
        return res.status(400).json({ success: false, error: 'leadIds and assigneeId are required' });
      }
      const result = await LeadsService.bulkAssignLeads(
        leadIds,
        assigneeId,
        req.userRole || '',
        req.userId || '',
        req.organizationId,
        ctx.permissions
      );
      return res.status(200).json({ success: true, updated: result.updated });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async bulkDelete(req: CustomRequest, res: Response) {
    try {
      const { leadIds } = req.body as { leadIds?: string[] };
      if (!Array.isArray(leadIds) || !leadIds.length) {
        return res.status(400).json({ success: false, error: 'leadIds are required' });
      }
      const result = await LeadsService.bulkDeleteLeads(
        leadIds,
        req.userRole || '',
        req.userId || '',
        req.organizationId
      );
      return res.status(200).json({ success: true, deleted: result.deleted });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async importAssignRule(req: CustomRequest, res: Response) {
    try {
      const { organizationId, leadIds, ruleId } = req.body as {
        organizationId?: string;
        leadIds?: string[];
        ruleId?: string;
      };
      if (!organizationId || !Array.isArray(leadIds) || !ruleId) {
        return res.status(400).json({ success: false, error: 'organizationId, leadIds, and ruleId are required' });
      }
      const ctx = await LeadsController.buildLeadAccessContext(req);
      const { data: performer } = await supabase
        .from('users')
        .select('name')
        .eq('id', req.userId || '')
        .single();
      const performedByName = (performer as { name?: string } | null)?.name || 'System';
      const result = await LeadImportAssignmentService.assignImportedLeadsToRule({
        ctx,
        organizationId,
        leadIds,
        ruleId,
        performedByUserId: req.userId || '',
        performedByName
      });
      return res.status(200).json({ success: true, ...result });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async assignLeadToRule(req: CustomRequest, res: Response) {
    try {
      const { lead, organizationId, ruleId } = req.body as {
        lead?: Record<string, unknown>;
        organizationId?: string;
        ruleId?: string;
      };
      if (!lead || !organizationId) {
        return res.status(400).json({ success: false, error: 'lead and organizationId are required' });
      }
      const ctx = await LeadsController.buildLeadAccessContext(req);
      if (ctx.userRole === 'administrator') {
        // ok
      } else if (ctx.userRole === 'organization' && organizationId !== ctx.userId) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      } else if (
        (ctx.userRole === 'manager' ||
          ctx.userRole === 'agent' ||
          ctx.userRole === 'channel_partner') &&
        ctx.organizationId !== organizationId
      ) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      const agentId = await AssignmentService.assignLeadToRule(lead, organizationId, ruleId || null);
      return res.status(200).json({ success: true, assignedAgentId: agentId });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  static async hasAssignmentRules(req: CustomRequest, res: Response) {
    try {
      const organizationId = req.query.organizationId as string;
      if (!organizationId) {
        return res.status(400).json({ success: false, error: 'organizationId is required' });
      }
      const ctx = await LeadsController.buildLeadAccessContext(req);
      if (ctx.userRole === 'administrator') {
        // ok
      } else if (ctx.userRole === 'organization' && organizationId !== ctx.userId) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      } else if (
        (ctx.userRole === 'manager' ||
          ctx.userRole === 'agent' ||
          ctx.userRole === 'channel_partner') &&
        ctx.organizationId !== organizationId
      ) {
        return res.status(403).json({ success: false, error: 'Forbidden' });
      }
      const has = await AssignmentService.hasAssignmentRules(organizationId);
      return res.status(200).json({ success: true, has });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async getLeadPlots(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }
      const plots = await LeadsService.getLeadPlotsForProfile(
        id,
        req.userRole || '',
        req.userId || '',
        req.organizationId
      );
      return res.status(200).json({ success: true, plots });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(message.includes('Unauthorized') ? 403 : 500).json({ success: false, error: message });
    }
  }

  static async getEnquiryHistory(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { sourceName } = req.query;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Lead ID is required' });
      }

      // Verify user has access to this lead
      await LeadsService.getLeadById(
        id,
        req.userRole || '',
        req.userId || '',
        req.organizationId
      );

      // Import the service
      const { LeadSourceTrackingService } = await import('../services/leadSourceTrackingService.js');

      const history = await LeadSourceTrackingService.getEnquiryHistory(
        id,
        sourceName as string | undefined
      );

      return res.status(200).json({ success: true, history });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(message.includes('Unauthorized') ? 403 : 500).json({ success: false, error: message });
    }
  }

  static async releaseLeadHold(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { updatePayload } = req.body;

      if (!id || !updatePayload) {
        return res.status(400).json({ success: false, error: 'Lead ID and update payload are required' });
      }

      const { error } = await supabase.from('leads').update(updatePayload).eq('id', id);

      if (error) {
        throw error;
      }

      return res.status(200).json({ success: true, message: 'Lead hold released successfully' });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(500).json({ success: false, error: message });
    }
  }

  static async hasLeadsData(req: CustomRequest, res: Response) {
    try {
      const { organizationId } = req.params;
      const { count, error } = await supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .or('is_deal.is.null,is_deal.eq.false');

      if (error) throw error;
      return res.json({ success: true, hasData: (count || 0) > 0 });
    } catch (error) {
      return res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async hasDealsData(req: CustomRequest, res: Response) {
    try {
      const { organizationId } = req.params;
      const { count, error } = await supabase
        .from('leads')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('is_deal', true);

      if (error) throw error;
      return res.json({ success: true, hasData: (count || 0) > 0 });
    } catch (error) {
      return res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async getLeadsForExport(req: CustomRequest, res: Response) {
    try {
      const { organizationId } = req.params;
      const { data, error } = await supabase
        .from('leads')
        .select(`
          *,
          organization:users!leads_organization_id_fkey(name, email),
          assigned_user:users!leads_assigned_to_fkey(name, email)
        `)
        .eq('organization_id', organizationId)
        .or('is_deal.is.null,is_deal.eq.false')
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, data: data || [] });
    } catch (error) {
      return res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  static async getDealsForExport(req: CustomRequest, res: Response) {
    try {
      const { organizationId } = req.params;
      const { data, error } = await supabase
        .from('leads')
        .select(`
          *,
          organization:users!leads_organization_id_fkey(name, email),
          assigned_user:users!leads_assigned_to_fkey(name, email)
        `)
        .eq('organization_id', organizationId)
        .eq('is_deal', true)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.json({ success: true, data: data || [] });
    } catch (error) {
      return res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
}
