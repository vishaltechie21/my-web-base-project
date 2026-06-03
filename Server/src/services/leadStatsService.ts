import { supabase } from '../config/database.js';

interface LeadStatFilters {
  ad_platform?: string;
  lead_source?: string | string[];
  lead_source_pattern?: string;
  excludeAdPlatform?: string;
}

export class LeadStatsService {
  static async getLeadSourceStats(organizationId?: string, agentId?: string) {
    const buildCountQuery = (filters: LeadStatFilters) => {
      let query = supabase.from('leads').select('id', { count: 'exact', head: true })
        .or('is_deal.is.null,is_deal.eq.false');

      if (organizationId) query = query.eq('organization_id', organizationId);
      if (agentId) query = query.eq('assigned_to', agentId);
      
      if (filters.ad_platform) query = query.eq('ad_platform', filters.ad_platform);
      if (filters.lead_source) {
        if (Array.isArray(filters.lead_source)) query = query.in('lead_source', filters.lead_source);
        else query = query.eq('lead_source', filters.lead_source);
      }
      if (filters.lead_source_pattern) query = query.ilike('lead_source', filters.lead_source_pattern);
      if (filters.excludeAdPlatform) query = query.or(`ad_platform.neq.${filters.excludeAdPlatform},ad_platform.is.null`);

      return query;
    };

    const { count: totalCount } = await buildCountQuery({});
    const total = totalCount || 0;

    const buildWebsiteQuery = () => {
      let q = supabase.from('leads').select('id', { count: 'exact', head: true }).or('is_deal.is.null,is_deal.eq.false');
      if (organizationId) q = q.eq('organization_id', organizationId);
      if (agentId) q = q.eq('assigned_to', agentId);
      return q.or('ad_platform.eq.website,lead_source.ilike.%website%');
    };

    const countPromises = [
      buildWebsiteQuery(),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%google%,lead_source.ilike.%ads%').not('lead_source', 'ilike', '%facebook%').not('lead_source', 'ilike', '%meta%'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Manual,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research,lead_source.ilike.%chat%'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%'),
      (() => {
        let q = supabase.from('leads').select('id', { count: 'exact', head: true }).or('is_deal.is.null,is_deal.eq.false');
        if (organizationId) q = q.eq('organization_id', organizationId);
        if (agentId) q = q.eq('assigned_to', agentId);
        return q.or('lead_source.ilike.%ivrwale%,lead_source.ilike.%ivrwala%,lead_source.ilike.%ivr wale%,lead_source.ilike.%ivr wala%')
          .not('description', 'ilike', '%callerdesk%')
          .not('lead_source', 'ilike', '%callerdesk%')
          .not('id', 'ilike', 'cd_%');
      })(),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%'),
      (() => {
        let q = supabase.from('leads').select('id', { count: 'exact', head: true }).or('is_deal.is.null,is_deal.eq.false');
        if (organizationId) q = q.eq('organization_id', organizationId);
        if (agentId) q = q.eq('assigned_to', agentId);
        return q.or('lead_source.ilike.%callerdesk%,description.ilike.%callerdesk%,id.ilike.cd_%');
      })()
    ];

    const results = await Promise.all(countPromises);
    const sourceCounts: Record<string, number> = {
      'Website': results[0]?.count || 0,
      'Google': results[1]?.count || 0,
      'Meta': results[2]?.count || 0,
      'Manual Entry': results[3]?.count || 0,
      'Excel Import': results[4]?.count || 0,
      'IVRWale': results[5]?.count || 0,
      'Housing': results[6]?.count || 0,
      'CallerDesk': results[7]?.count || 0,
    };

    const categorizedSum = Object.values(sourceCounts).reduce((s, c) => s + c, 0);
    sourceCounts['Other'] = Math.max(0, total - categorizedSum);

    const stats = Object.entries(sourceCounts).map(([source, count]) => ({
      source, count, percentage: total > 0 ? Math.round((count / total) * 100) : 0
    })).sort((a, b) => a.source === 'Other' ? 1 : b.source === 'Other' ? -1 : b.count - a.count);

    return { stats, total };
  }

  static async getDealSourceStats(organizationId?: string, agentId?: string) {
    const buildCountQuery = (filters: LeadStatFilters) => {
      let query = supabase.from('leads').select('id', { count: 'exact', head: true }).eq('is_deal', true);
      if (organizationId) query = query.eq('organization_id', organizationId);
      if (agentId) query = query.eq('assigned_to', agentId);
      
      if (filters.ad_platform) query = query.eq('ad_platform', filters.ad_platform);
      if (filters.lead_source) {
        if (Array.isArray(filters.lead_source)) query = query.in('lead_source', filters.lead_source);
        else query = query.eq('lead_source', filters.lead_source);
      }
      if (filters.lead_source_pattern) query = query.ilike('lead_source', filters.lead_source_pattern);
      if (filters.excludeAdPlatform) query = query.or(`ad_platform.neq.${filters.excludeAdPlatform},ad_platform.is.null`);

      return query;
    };

    const { count: totalCount } = await buildCountQuery({});
    const total = totalCount || 0;

    const buildWebsiteQuery = () => {
      let q = supabase.from('leads').select('id', { count: 'exact', head: true }).eq('is_deal', true);
      if (organizationId) q = q.eq('organization_id', organizationId);
      if (agentId) q = q.eq('assigned_to', agentId);
      return q.or('ad_platform.eq.website,lead_source.ilike.%website%');
    };

    const countPromises = [
      buildWebsiteQuery(),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%google%,lead_source.ilike.%ads%').not('lead_source', 'ilike', '%meta%').not('lead_source', 'ilike', '%facebook%'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Manual,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%'),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%ivrwale%,lead_source.ilike.%ivrwala%,lead_source.ilike.%ivr wale%,lead_source.ilike.%ivr wala%')
        .not('description', 'ilike', '%callerdesk%')
        .not('lead_source', 'ilike', '%callerdesk%')
        .not('id', 'ilike', 'cd_%'),
      buildCountQuery({ excludeAdPlatform: 'website' }).or('ad_platform.neq.website,ad_platform.is.null').not('lead_source', 'ilike', '%website%').or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%')
    ];

    const results = await Promise.all(countPromises);
    const sourceCounts: Record<string, number> = {
      'Website': results[0]?.count || 0,
      'Google': results[1]?.count || 0,
      'Meta': results[2]?.count || 0,
      'Manual Entry': results[3]?.count || 0,
      'Excel Import': results[4]?.count || 0,
      'Tata Tele': results[5]?.count || 0,
      'Housing': results[6]?.count || 0
    };

    const categorizedSum = Object.values(sourceCounts).reduce((s, c) => s + c, 0);
    sourceCounts['Other'] = Math.max(0, total - categorizedSum);

    const stats = Object.entries(sourceCounts).map(([source, count]) => ({
      source, count, percentage: total > 0 ? Math.round((count / total) * 100) : 0
    })).sort((a, b) => a.source === 'Other' ? 1 : b.source === 'Other' ? -1 : b.count - a.count);

    return { stats, total };
  }
}
