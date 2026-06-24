import type { LeadAccessContext } from './leadAccess.js';
import { LeadsPageService } from './leadsPageService.js';

interface LeadStatFilters {
  ad_platform?: string;
  lead_source?: string | string[];
  lead_source_pattern?: string;
  excludeAdPlatform?: string;
}

export class LeadStatsService {
  static async getLeadSourceStats(ctx: LeadAccessContext, agentViewId?: string) {
    const scopedAgentId = agentViewId ?? null;
    const scope = await LeadsPageService.resolveScopedCountScope(ctx, scopedAgentId);
    const countOpts = { agentViewId: scopedAgentId, dealsOnly: false as const };

    const buildCountQuery = (filters: LeadStatFilters) => {
      let query = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);

      if (filters.ad_platform) query = query.eq('ad_platform', filters.ad_platform);
      if (filters.lead_source) {
        if (Array.isArray(filters.lead_source)) query = query.in('lead_source', filters.lead_source);
        else query = query.eq('lead_source', filters.lead_source);
      }
      if (filters.lead_source_pattern) query = query.ilike('lead_source', filters.lead_source_pattern);
      if (filters.excludeAdPlatform) {
        query = query.or(`ad_platform.neq.${filters.excludeAdPlatform},ad_platform.is.null`);
      }

      return query;
    };

    const countPromises = [
      (() => {
        let q = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);
        return q.or('ad_platform.eq.website,lead_source.ilike.%website%');
      })(),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%google%,lead_source.ilike.%ads%')
        .not('lead_source', 'ilike', '%facebook%')
        .not('lead_source', 'ilike', '%meta%'),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%'),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or(
          'lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Manual,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research,lead_source.ilike.%chat%'
        ),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or(
          'lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%'
        ),
      (() => {
        let q = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);
        return q
          .or('lead_source.ilike.%ivrwale%,lead_source.ilike.%ivrwala%,lead_source.ilike.%ivr wale%,lead_source.ilike.%ivr wala%')
          .not('description', 'ilike', '%callerdesk%')
          .not('lead_source', 'ilike', '%callerdesk%')
          .not('id', 'ilike', 'cd_%');
      })(),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%'),
      (() => {
        let q = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);
        return q.or('lead_source.ilike.%callerdesk%,description.ilike.%callerdesk%,id.ilike.cd_%');
      })(),
    ];

    const [totalResult, ...categoryResults] = await Promise.all([
      buildCountQuery({}),
      ...countPromises,
    ]);

    const total = totalResult.error ? 0 : totalResult.count || 0;

    const sourceCounts: Record<string, number> = {
      Website: categoryResults[0]?.count || 0,
      Google: categoryResults[1]?.count || 0,
      Meta: categoryResults[2]?.count || 0,
      'Manual Entry': categoryResults[3]?.count || 0,
      'Excel Import': categoryResults[4]?.count || 0,
      IVRWale: categoryResults[5]?.count || 0,
      Housing: categoryResults[6]?.count || 0,
      CallerDesk: categoryResults[7]?.count || 0,
    };

    const categorizedSum = Object.values(sourceCounts).reduce((s, c) => s + c, 0);
    sourceCounts['Other'] = Math.max(0, total - categorizedSum);

    const stats = Object.entries(sourceCounts)
      .map(([source, count]) => ({
        source,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) =>
        a.source === 'Other' ? 1 : b.source === 'Other' ? -1 : b.count - a.count
      );

    return { stats, total };
  }

  static async getDealSourceStats(ctx: LeadAccessContext, agentViewId?: string) {
    const scopedAgentId = agentViewId ?? null;
    const scope = await LeadsPageService.resolveScopedCountScope(ctx, scopedAgentId);
    const countOpts = { agentViewId: scopedAgentId, dealsOnly: true as const };

    const buildCountQuery = (filters: LeadStatFilters) => {
      let query = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);

      if (filters.ad_platform) query = query.eq('ad_platform', filters.ad_platform);
      if (filters.lead_source) {
        if (Array.isArray(filters.lead_source)) query = query.in('lead_source', filters.lead_source);
        else query = query.eq('lead_source', filters.lead_source);
      }
      if (filters.lead_source_pattern) query = query.ilike('lead_source', filters.lead_source_pattern);
      if (filters.excludeAdPlatform) {
        query = query.or(`ad_platform.neq.${filters.excludeAdPlatform},ad_platform.is.null`);
      }

      return query;
    };

    const countPromises = [
      (() => {
        let q = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);
        return q.or('ad_platform.eq.website,lead_source.ilike.%website%');
      })(),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%google%,lead_source.ilike.%ads%')
        .not('lead_source', 'ilike', '%meta%')
        .not('lead_source', 'ilike', '%facebook%'),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%facebook%,lead_source.ilike.%meta%'),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or(
          'lead_source.ilike.%manual%,lead_source.eq.Manual Entry,lead_source.eq.Manual,lead_source.eq.Cold Call,lead_source.eq.External Referral,lead_source.eq.Web Research'
        ),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or(
          'lead_source.ilike.%excel import%,lead_source.ilike.%import%,lead_source.ilike.%excel%,lead_source.ilike.%csv%,lead_source.ilike.%upload%'
        ),
      (() => {
        let q = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);
        return q
          .or('lead_source.ilike.%ivrwale%,lead_source.ilike.%ivrwala%,lead_source.ilike.%ivr wale%,lead_source.ilike.%ivr wala%')
          .not('description', 'ilike', '%callerdesk%')
          .not('lead_source', 'ilike', '%callerdesk%')
          .not('id', 'ilike', 'cd_%');
      })(),
      buildCountQuery({ excludeAdPlatform: 'website' })
        .or('ad_platform.neq.website,ad_platform.is.null')
        .not('lead_source', 'ilike', '%website%')
        .or('lead_source.ilike.%housing.com%,lead_source.ilike.%housing%'),
      (() => {
        let q = LeadsPageService.createScopedCountQuery(ctx, scope, countOpts);
        return q.or('lead_source.ilike.%callerdesk%,description.ilike.%callerdesk%,id.ilike.cd_%');
      })(),
    ];

    const [totalResult, ...categoryResults] = await Promise.all([
      buildCountQuery({}),
      ...countPromises,
    ]);

    const total = totalResult.error ? 0 : totalResult.count || 0;

    const sourceCounts: Record<string, number> = {
      Website: categoryResults[0]?.count || 0,
      Google: categoryResults[1]?.count || 0,
      Meta: categoryResults[2]?.count || 0,
      'Manual Entry': categoryResults[3]?.count || 0,
      'Excel Import': categoryResults[4]?.count || 0,
      IVRWale: categoryResults[5]?.count || 0,
      Housing: categoryResults[6]?.count || 0,
      CallerDesk: categoryResults[7]?.count || 0,
    };

    const categorizedSum = Object.values(sourceCounts).reduce((s, c) => s + c, 0);
    sourceCounts['Other'] = Math.max(0, total - categorizedSum);

    const stats = Object.entries(sourceCounts)
      .map(([source, count]) => ({
        source,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0,
      }))
      .sort((a, b) =>
        a.source === 'Other' ? 1 : b.source === 'Other' ? -1 : b.count - a.count
      );

    return { stats, total };
  }
}
