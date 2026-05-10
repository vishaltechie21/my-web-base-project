import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';

export class CallLogController {
  static async listCallLogs(req: CustomRequest, res: Response): Promise<void | Response> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;
      const organizationId = req.organizationId;

      if (!userId || !userRole || !organizationId) {
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const {
        status,
        platform,
        callType,
        agentId,
        leadId,
        searchTerm,
        startDate,
        endDate,
        page = 1,
        limit = 50,
        sortField = 'call_start_time',
        sortOrder = 'desc'
      } = req.query;

      let query = supabase
        .from('call_logs')
        .select('*, users!call_logs_agent_id_fkey(name, phone), leads!left(phone)', { count: 'exact' })
        .eq('organization_id', organizationId);

      // Status filter
      if (status) {
        if (Array.isArray(status)) {
          query = query.in('call_status', status);
        } else {
          query = query.eq('call_status', status);
        }
      }

      // Platform filter
      if (platform && platform !== 'all') {
        query = query.eq('calling_platform', platform);
      }

      // Call Type filter
      if (callType && callType !== 'all') {
        query = query.eq('call_type', callType);
      }

      // Role-based visibility
      if (userRole === 'agent') {
        query = query.eq('agent_id', userId);
      } else if (userRole === 'manager') {
        const { data: teamAgents } = await supabase
          .from('users')
          .select('id')
          .eq('parent_id', userId)
          .eq('role', 'agent');
        
        const agentIds = (teamAgents || []).map(a => a.id);
        if (agentIds.length > 0) {
          query = query.or(`agent_id.in.(${agentIds.join(',')}),agent_id.eq.${userId}`);
        } else {
          query = query.eq('agent_id', userId);
        }
      }

      // Specific filters
      if (agentId) query = query.eq('agent_id', agentId);
      if (leadId) query = query.eq('lead_id', leadId);
      
      // Date range
      if (startDate) query = query.gte('call_start_time', startDate);
      if (endDate) query = query.lte('call_start_time', `${endDate}T23:59:59`);

      // Search
      if (searchTerm) {
        query = query.or(`caller_number.ilike.%${searchTerm}%,called_number.ilike.%${searchTerm}%,tata_agent_name.ilike.%${searchTerm}%`);
      }

      // Pagination
      const from = (Number(page) - 1) * Number(limit);
      const to = from + Number(limit) - 1;
      
      const { data, count, error } = await query
        .order(String(sortField), { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (error) throw error;

      res.json({ success: true, data, count });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  static async getCallLogStats(req: Request, res: Response): Promise<void | Response> {
    const { organizationId, callingPlatform, callStatus } = req.query;

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    try {
      const statusFilter = callStatus ? String(callStatus).split(',') : ['completed', 'answered', 'missed'];

      let query = supabase
        .from('call_logs')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .in('call_status', statusFilter);

      if (callingPlatform) {
        query = query.eq('calling_platform', callingPlatform);
      }

      const { count, error } = await query;

      if (error) {
        throw error;
      }

      return res.status(200).json({ count });
    } catch (error: unknown) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}

