import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';
import { HierarchyService } from '../authorization/HierarchyService.js';
import axios from 'axios';

function toResponseHeaderValue(value: unknown): string | number | undefined {
  if (value === undefined || typeof value === 'boolean') {
    return undefined;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  if (Array.isArray(value) && value.length > 0) {
    const first = value[0];
    if (typeof first === 'string' || typeof first === 'number') {
      return first;
    }
  }
  return undefined;
}

export class CallLogController {
  private static async getScopingPhoneVariantsAndUserIds(userId: string, organizationId: string | null): Promise<{ userIds: string[], phoneVariants: string[] }> {
    const { data: userProfile } = await supabase
      .from('users')
      .select('role, is_supervisor, has_team_visibility')
      .eq('id', userId)
      .maybeSingle();

    const orgId = organizationId || null;
    let descendants: string[] = [];
    if (orgId) {
      descendants = await HierarchyService.getDescendantUserIds(orgId, userId);
    } else {
      const { data: legacyDescendants } = await supabase
        .from('users')
        .select('id')
        .eq('parent_id', userId);
      descendants = (legacyDescendants || []).map((u) => u.id);
    }

    const isSupervisor = userProfile?.is_supervisor === true || 
                          userProfile?.has_team_visibility === true || 
                          userProfile?.role === 'manager' || 
                          userProfile?.role === 'hr' ||
                          descendants.length > 0;

    const targetUserIds = isSupervisor ? [userId, ...descendants] : [userId];

    const { data: targetUsersInfo } = await supabase
      .from('users')
      .select('phone')
      .in('id', targetUserIds);

    const phoneVariants: string[] = [];
    if (targetUsersInfo && targetUsersInfo.length > 0) {
      for (const u of targetUsersInfo) {
        if (u.phone) {
          const digits = String(u.phone).replace(/\D/g, '');
          if (digits) {
            const base = digits.length > 10 ? digits.slice(-10) : digits;
            phoneVariants.push(base);
            phoneVariants.push(`0${base}`);
            phoneVariants.push(`91${base}`);
          }
        }
      }
    }

    return {
      userIds: targetUserIds,
      phoneVariants: Array.from(new Set(phoneVariants))
    };
  }

  static async listCallLogs(req: CustomRequest, res: Response): Promise<void | Response> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;
      const organizationId = req.organizationId ?? (userRole === 'organization' ? userId : null);

      if (!userId || !userRole || !organizationId) {
        console.log('[CallLogController] Missing auth:', { userId, userRole, organizationId });
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      // console.log('[CallLogController] listCallLogs called:', { userId, userRole, organizationId, query: req.query });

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
        .select('*, users!call_logs_agent_id_fkey(name, phone), leads!left(full_name, phone)', { count: 'exact' })
        .eq('organization_id', organizationId);

      // Status filter
      if (status) {
        let statusValues: string[];
        if (Array.isArray(status)) {
          statusValues = status.map(String);
        } else {
          statusValues = String(status).split(',').map(s => s.trim()).filter(Boolean);
        }
        if (statusValues.length === 1) {
          query = query.eq('call_status', statusValues[0]);
        } else if (statusValues.length > 1) {
          query = query.in('call_status', statusValues);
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

      // Role-independent hierarchy-based scoping
      if (userRole !== 'administrator' && userRole !== 'organization') {
        const { userIds, phoneVariants } = await CallLogController.getScopingPhoneVariantsAndUserIds(userId, organizationId);
        
        if (phoneVariants.length > 0) {
          const orParts = [
            `agent_id.in.(${userIds.join(',')})`
          ];
          for (const variant of phoneVariants) {
            orParts.push(`caller_number.ilike.%${variant}%`);
            orParts.push(`called_number.ilike.%${variant}%`);
          }
          query = query.or(orParts.join(','));
        } else {
          query = query.in('agent_id', userIds);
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

      // console.log('[CallLogController] Query result:', { count, dataLength: data?.length, platform: req.query.platform });

      res.json({ success: true, data, count });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  static async getCallLogStats(req: CustomRequest, res: Response): Promise<void | Response> {
    const { organizationId, callingPlatform, callStatus } = req.query;

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    const userId = req.userId;
    const userRole = req.userRole;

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

      // Role-independent hierarchy-based scoping for stats
      if (userId && userRole && userRole !== 'administrator' && userRole !== 'organization') {
        const { userIds, phoneVariants } = await CallLogController.getScopingPhoneVariantsAndUserIds(userId, organizationId as string | null);
        
        if (phoneVariants.length > 0) {
          const orParts = [
            `agent_id.in.(${userIds.join(',')})`
          ];
          for (const variant of phoneVariants) {
            orParts.push(`caller_number.ilike.%${variant}%`);
            orParts.push(`called_number.ilike.%${variant}%`);
          }
          query = query.or(orParts.join(','));
        } else {
          query = query.in('agent_id', userIds);
        }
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

  static async proxyRecording(req: CustomRequest, res: Response): Promise<void | Response> {
    try {
      const { id } = req.params;
      const organizationId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);

      if (!organizationId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      // Fetch call log to get recording URL and verify ownership
      const { data: callLog, error } = await supabase
        .from('call_logs')
        .select('recording_url')
        .eq('id', id)
        .eq('organization_id', organizationId)
        .single();

      if (error || !callLog || !callLog.recording_url) {
        return res.status(404).json({ error: 'Recording not found or not available' });
      }

      // Stream the recording from the target server
      const headers: Record<string, string> = {};
      if (callLog.recording_url.includes('49.50.106.182') || callLog.recording_url.toLowerCase().includes('ivrwale')) {
        const { data: platformConfig } = await supabase
          .from('calling_platforms')
          .select('api_token')
          .eq('organization_id', organizationId)
          .eq('provider', 'ivrwale')
          .maybeSingle();

        if (platformConfig?.api_token) {
          headers['Authorization'] = `Bearer ${platformConfig.api_token}`;
        }
      }

      const response = await axios({
        method: 'get',
        url: callLog.recording_url,
        headers,
        responseType: 'stream',
        timeout: 10000
      });

      // Forward response headers
      const contentType = toResponseHeaderValue(response.headers['content-type']) ?? 'audio/wav';
      res.setHeader('Content-Type', contentType);
      const contentLength = toResponseHeaderValue(response.headers['content-length']);
      if (contentLength !== undefined) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');

      // Pipe the stream to response
      response.data.pipe(res);
    } catch (error: unknown) {
      console.error('Error proxying call recording:', error);
      return res.status(500).json({ error: 'Failed to retrieve recording' });
    }
  }
}

