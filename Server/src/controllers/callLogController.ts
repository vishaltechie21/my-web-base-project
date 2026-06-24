import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest } from '../middleware/auth.js';
import {
  CallLogScopeService,
  CALL_LOG_AGENT_ID_CHUNK_SIZE,
} from '../services/callLogScopeService.js';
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

type CallLogListQuery = {
  status?: unknown;
  platform?: unknown;
  callType?: unknown;
  agentId?: unknown;
  leadId?: unknown;
  searchTerm?: unknown;
  startDate?: unknown;
  endDate?: unknown;
  page?: unknown;
  limit?: unknown;
  sortField?: unknown;
  sortOrder?: unknown;
};

function expandMissedStatusValues(statusValues: string[]): string[] {
  if (statusValues.length === 1 && statusValues[0] === 'missed') {
    return ['missed', 'no_answer', 'busy'];
  }
  return statusValues;
}

function parseStatusValues(status: unknown): string[] | null {
  if (!status) {
    return null;
  }
  if (Array.isArray(status)) {
    return expandMissedStatusValues(status.map(String));
  }
  const values = String(status)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return expandMissedStatusValues(values);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyStatusFilter(query: any, statusValues: string[] | null): any {
  if (!statusValues || statusValues.length === 0) {
    return query;
  }
  if (statusValues.length === 1) {
    return query.eq('call_status', statusValues[0]);
  }
  return query.in('call_status', statusValues);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function buildBaseCallLogListQuery(organizationId: string, statusValues: string[] | null): any {
  let query = supabase
    .from('call_logs')
    .select('*, users!call_logs_agent_id_fkey(name, phone), leads!left(full_name, phone)', {
      count: 'exact',
    })
    .eq('organization_id', organizationId);

  return applyStatusFilter(query, statusValues);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyCommonListFilters(
  query: any,
  options: {
    platform?: unknown;
    callType?: unknown;
    agentId?: unknown;
    leadId?: unknown;
    startDate?: unknown;
    endDate?: unknown;
    searchTerm?: unknown;
  }
): any {
  const { platform, callType, agentId, leadId, startDate, endDate, searchTerm } = options;

  if (platform && platform !== 'all') {
    query = query.eq('calling_platform', platform);
  }
  if (callType && callType !== 'all') {
    query = query.eq('call_type', callType);
  }
  if (agentId) {
    query = query.eq('agent_id', agentId);
  }
  if (leadId) {
    query = query.eq('lead_id', leadId);
  }
  if (startDate) {
    query = query.gte('call_start_time', startDate);
  }
  if (endDate) {
    query = query.lte('call_start_time', `${endDate}T23:59:59`);
  }
  if (searchTerm) {
    query = query.or(
      `caller_number.ilike.%${searchTerm}%,called_number.ilike.%${searchTerm}%,tata_agent_name.ilike.%${searchTerm}%`
    );
  }

  return query;
}

export class CallLogController {
  static async listCallLogs(req: CustomRequest, res: Response): Promise<void | Response> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;
      const organizationId = req.organizationId ?? (userRole === 'organization' ? userId : null);

      if (!userId || !userRole || !organizationId) {
        console.log('[CallLogController] Missing auth:', { userId, userRole, organizationId });
        return res.status(401).json({ success: false, error: 'Unauthorized' });
      }

      const queryParams = req.query as CallLogListQuery;
      const statusValues = parseStatusValues(queryParams.status);
      const page = Number(queryParams.page ?? 1);
      const limit = Number(queryParams.limit ?? 50);
      const sortField = String(queryParams.sortField ?? 'call_start_time');
      const sortOrder = queryParams.sortOrder === 'asc' ? 'asc' : 'desc';
      const filterOptions = {
        platform: queryParams.platform,
        callType: queryParams.callType,
        agentId: queryParams.agentId,
        leadId: queryParams.leadId,
        startDate: queryParams.startDate,
        endDate: queryParams.endDate,
        searchTerm: queryParams.searchTerm,
      };

      const scopedUserIds = CallLogScopeService.shouldApplyScope(userRole)
        ? await CallLogScopeService.resolveScopedUserIds(organizationId, userId)
        : null;

      // Large visible teams: fetch per agent chunk, merge, then paginate in memory.
      if (scopedUserIds && scopedUserIds.length > CALL_LOG_AGENT_ID_CHUNK_SIZE) {
        const chunks = CallLogScopeService.chunkUserIds(scopedUserIds);
        const fetchLimit = Math.max(page * limit, limit);

        const chunkResults = await Promise.all(
          chunks.map(async (chunk) => {
            let chunkQuery = buildBaseCallLogListQuery(organizationId, statusValues);
            chunkQuery = applyCommonListFilters(chunkQuery, filterOptions);
            chunkQuery = CallLogScopeService.applyAgentScopeToQuery(chunkQuery, chunk);

            const { data, count, error } = await chunkQuery
              .order(sortField, { ascending: sortOrder === 'asc' })
              .range(0, fetchLimit - 1);

            if (error) {
              throw error;
            }
            return { data: data ?? [], count: count ?? 0 };
          })
        );

        const merged = chunkResults
          .flatMap((result) => result.data)
          .sort((a, b) => {
            const aTime = new Date(String(a.call_start_time ?? a.created_at ?? 0)).getTime();
            const bTime = new Date(String(b.call_start_time ?? b.created_at ?? 0)).getTime();
            return sortOrder === 'asc' ? aTime - bTime : bTime - aTime;
          });

        const totalCount = chunkResults.reduce((sum, result) => sum + result.count, 0);
        const from = (page - 1) * limit;
        const pageData = merged.slice(from, from + limit);

        return res.json({ success: true, data: pageData, count: totalCount });
      }

      let query = buildBaseCallLogListQuery(organizationId, statusValues);
      query = applyCommonListFilters(query, filterOptions);

      if (scopedUserIds) {
        query = CallLogScopeService.applyAgentScopeToQuery(query, scopedUserIds);
      }

      const from = (page - 1) * limit;
      const to = from + limit - 1;

      const { data, count, error } = await query
        .order(sortField, { ascending: sortOrder === 'asc' })
        .range(from, to);

      if (error) {
        console.error('[CallLogController] listCallLogs error:', error);
        throw error;
      }

      res.json({ success: true, data, count });
    } catch (error) {
      console.error('[CallLogController] listCallLogs failed:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Internal server error',
      });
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
      const statusFilter = callStatus
        ? String(callStatus)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : ['completed', 'answered', 'missed'];
      const expandedStatusFilter = expandMissedStatusValues(statusFilter);

      const scopedUserIds =
        userId && CallLogScopeService.shouldApplyScope(userRole)
          ? await CallLogScopeService.resolveScopedUserIds(String(organizationId), userId)
          : null;

      if (scopedUserIds && scopedUserIds.length > CALL_LOG_AGENT_ID_CHUNK_SIZE) {
        const chunks = CallLogScopeService.chunkUserIds(scopedUserIds);
        const counts = await Promise.all(
          chunks.map(async (chunk) => {
            let query = supabase
              .from('call_logs')
              .select('id', { count: 'exact', head: true })
              .eq('organization_id', organizationId)
              .in('call_status', expandedStatusFilter);

            if (callingPlatform) {
              query = query.eq('calling_platform', callingPlatform);
            }

            query = CallLogScopeService.applyAgentScopeToQuery(query, chunk);
            const { count, error } = await query;
            if (error) {
              throw error;
            }
            return count ?? 0;
          })
        );

        return res.status(200).json({ count: counts.reduce((sum, value) => sum + value, 0) });
      }

      let query = supabase
        .from('call_logs')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .in('call_status', expandedStatusFilter);

      if (callingPlatform) {
        query = query.eq('calling_platform', callingPlatform);
      }

      if (scopedUserIds) {
        query = CallLogScopeService.applyAgentScopeToQuery(query, scopedUserIds);
      }

      const { count, error } = await query;

      if (error) {
        throw error;
      }

      return res.status(200).json({ count: count ?? 0 });
    } catch (error: unknown) {
      console.error('[CallLogController] getCallLogStats failed:', error);
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Internal server error',
      });
    }
  }

  static async proxyRecording(req: CustomRequest, res: Response): Promise<void | Response> {
    try {
      const { id } = req.params;
      const organizationId = req.organizationId ?? (req.userRole === 'organization' ? req.userId : null);

      if (!organizationId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const { data: callLog, error } = await supabase
        .from('call_logs')
        .select('recording_url')
        .eq('id', id)
        .eq('organization_id', organizationId)
        .single();

      if (error || !callLog || !callLog.recording_url) {
        return res.status(404).json({ error: 'Recording not found or not available' });
      }

      const headers: Record<string, string> = {};
      if (
        callLog.recording_url.includes('49.50.106.182') ||
        callLog.recording_url.toLowerCase().includes('ivrwale')
      ) {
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
        timeout: 10000,
      });

      const contentType = toResponseHeaderValue(response.headers['content-type']) ?? 'audio/wav';
      res.setHeader('Content-Type', contentType);
      const contentLength = toResponseHeaderValue(response.headers['content-length']);
      if (contentLength !== undefined) {
        res.setHeader('Content-Length', contentLength);
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');

      response.data.pipe(res);
    } catch (error: unknown) {
      console.error('Error proxying call recording:', error);
      return res.status(500).json({ error: 'Failed to retrieve recording' });
    }
  }
}
