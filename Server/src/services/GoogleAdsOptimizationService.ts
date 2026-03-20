import { API_CONFIG } from '../config/constants.js';

export class GoogleAdsOptimizationService {
    private static getDeveloperToken(): string {
        const token =
            process.env.GOOGLE_ADS_DEVELOPER_TOKEN ||
            process.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN ||
            API_CONFIG.GOOGLE_ADS.DEVELOPER_TOKEN ||
            '';
        return token.trim();
    }

    static async getNegativeKeywordSuggestions(
        accessToken: string,
        customerId: string,
        campaignId?: string
    ): Promise<Array<{ searchTerm: string; reason: string; [key: string]: unknown }>> {
        const developerToken = this.getDeveloperToken();
        if (!developerToken) {
            throw new Error('Google Ads developer token is not configured');
        }

        // Default to last 30 days
        const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
            .toISOString()
            .slice(0, 10)
            .replace(/-/g, '');
        const endDate = new Date().toISOString().slice(0, 10).replace(/-/g, '');

        const campaignFilter = campaignId ? `AND campaign.id = ${campaignId}` : '';

        // Fetch search terms with metrics
        // Rule 1: Wasted Spend (High Spend, 0 Conversions)
        // Rule 2: Low CTR (High Impressions, Low CTR)
        // We'll fetch a broad set and filter in code for flexibility or use specific queries

        const query = `
      SELECT 
        search_term_view.search_term,
        campaign.id,
        campaign.name,
        ad_group.id,
        ad_group.name,
        metrics.cost_micros,
        metrics.conversions,
        metrics.clicks,
        metrics.impressions,
        metrics.ctr
      FROM search_term_view
      WHERE 
        segments.date BETWEEN '${startDate}' AND '${endDate}'
        AND metrics.impressions > 100
        ${campaignFilter}
      ORDER BY metrics.cost_micros DESC
      LIMIT 1000
    `;

        const response = await fetch(
            `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'developer-token': developerToken,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ query }),
            }
        );

        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ Backend: Failed to fetch search terms:', errorText);
            throw new Error(`Failed to fetch search terms: ${response.status}`);
        }

        const data = await response.json();
        const results = (data as { results?: unknown[] }).results || [];

        // AI/Logic Processing for Suggestions
        const suggestions: Array<{ searchTerm: string; reason: string; costMicros: number; [key: string]: unknown }> = [];

        // Thresholds
        const HIGH_SPEND_THRESHOLD_MICROS = 10000000; // e.g., 10 units of currency
        const LOW_CTR_THRESHOLD = 0.005; // 0.5%
        const HIGH_IMPRESSIONS_THRESHOLD = 500;

        for (const row of results) {
            const rowData = row as Record<string, unknown>;
            const searchTermView = rowData.searchTermView as Record<string, unknown>;
            const searchTerm = searchTermView.searchTerm as string;
            const metrics = rowData.metrics as Record<string, unknown>;
            const campaign = rowData.campaign as { id: string; name: string };
            const adGroup = rowData.adGroup as { id: string; name: string };

            const cost = parseInt((metrics.costMicros as string) || '0');
            const conversions = parseFloat((metrics.conversions as string) || '0');
            const impressions = parseInt((metrics.impressions as string) || '0');
            const ctr = parseFloat((metrics.ctr as string) || '0');

            // Rule 1: Wasted Spend (High Spend, 0 Conversions)
            if (cost > HIGH_SPEND_THRESHOLD_MICROS && conversions === 0) {
                suggestions.push({
                    type: 'WASTED_SPEND',
                    searchTerm,
                    costMicros: cost,
                    campaignId: campaign.id,
                    campaignName: campaign.name,
                    adGroupId: adGroup.id,
                    adGroupName: adGroup.name,
                    metrics: { cost, conversions, impressions, ctr },
                    reason: `High spend (${(cost / 1000000).toFixed(2)}) with zero conversions.`,
                    recommendation: 'Add as Negative Keyword'
                });
                continue;
            }

            // Rule 2: Irrelevant Traffic (High Impressions, Low CTR)
            if (impressions > HIGH_IMPRESSIONS_THRESHOLD && ctr < LOW_CTR_THRESHOLD) {
                suggestions.push({
                    type: 'LOW_CTR',
                    searchTerm,
                    costMicros: cost,
                    campaignId: campaign.id,
                    campaignName: campaign.name,
                    adGroupId: adGroup.id,
                    adGroupName: adGroup.name,
                    metrics: { cost, conversions, impressions, ctr },
                    reason: `High impressions (${impressions}) with very low CTR (${(ctr * 100).toFixed(2)}%). Likely irrelevant.`,
                    recommendation: 'Add as Negative Keyword'
                });
            }
        }

        return suggestions;
    }
    static async applyNegativeKeyword(
        accessToken: string,
        customerId: string,
        params: {
            campaignId: string;
            adGroupId?: string;
            keywordText: string;
            matchType: 'EXACT' | 'PHRASE' | 'BROAD';
            level: 'CAMPAIGN' | 'AD_GROUP';
        }
    ): Promise<Record<string, unknown>> {
        const developerToken = this.getDeveloperToken();
        const { campaignId, adGroupId, keywordText, matchType, level } = params;

        const operation: { create?: unknown; [key: string]: unknown } = {};

        if (level === 'AD_GROUP' && adGroupId) {
            // Add to Ad Group
            operation.create = {
                adGroup: `customers/${customerId}/adGroups/${adGroupId}`,
                keyword: {
                    text: keywordText,
                    matchType: matchType
                },
                negative: true
            };

            const response = await fetch(
                `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/adGroupCriteria:mutate`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'developer-token': developerToken,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ operations: [operation] }),
                }
            );

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Failed to apply negative keyword: ${errorText}`);
            }

            return await response.json();

        } else if (level === 'CAMPAIGN') {
            // Add to Campaign
            operation.create = {
                campaign: `customers/${customerId}/campaigns/${campaignId}`,
                keyword: {
                    text: keywordText,
                    matchType: matchType
                },
                negative: true
            };

            const response = await fetch(
                `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/campaignCriteria:mutate`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${accessToken}`,
                        'developer-token': developerToken,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ operations: [operation] }),
                }
            );

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Failed to apply negative keyword: ${errorText}`);
            }

            return await response.json();
        } else {
            throw new Error('Invalid level or missing adGroupId for AD_GROUP level');
        }
    }

    // Phase 2: Audience Insights (Age & Gender)
    static async getAudienceInsights(accessToken: string, customerId: string): Promise<{ gender: Array<Record<string, unknown>>; age: Array<Record<string, unknown>> }> {
        const developerToken = this.getDeveloperToken();
        const dateRange = this.getLast30DaysDates();

        // 1. Fetch Gender Performance
        const genderQuery = `
            SELECT 
                gender_view.resource_name,
                metrics.cost_micros,
                metrics.conversions,
                metrics.clicks,
                metrics.impressions,
                metrics.ctr
            FROM gender_view
            WHERE segments.date BETWEEN '${dateRange.start}' AND '${dateRange.end}'
        `;

        // 2. Fetch Age Range Performance
        const ageQuery = `
            SELECT 
                age_range_view.resource_name,
                metrics.cost_micros,
                metrics.conversions,
                metrics.clicks,
                metrics.impressions,
                metrics.ctr
            FROM age_range_view
            WHERE segments.date BETWEEN '${dateRange.start}' AND '${dateRange.end}'
        `;

        const [genderData, ageData] = await Promise.all([
            this.runQuery(accessToken, developerToken, customerId, genderQuery),
            this.runQuery(accessToken, developerToken, customerId, ageQuery)
        ]);

        return {
            gender: this.processInsights(genderData, 'genderView'),
            age: this.processInsights(ageData, 'ageRangeView')
        };
    }

    // Phase 2: Location Insights
    static async getLocationInsights(accessToken: string, customerId: string): Promise<Array<Record<string, unknown>>> {
        const developerToken = this.getDeveloperToken();
        const dateRange = this.getLast30DaysDates();

        // geographic_view gives detailed performance by location
        const query = `
            SELECT 
                geographic_view.country_criterion_id,
                geographic_view.location_type,
                metrics.cost_micros,
                metrics.conversions,
                metrics.clicks,
                metrics.impressions,
                metrics.ctr,
                geographic_view.resource_name
            FROM geographic_view
            WHERE segments.date BETWEEN '${dateRange.start}' AND '${dateRange.end}'
            AND metrics.impressions > 50
            ORDER BY metrics.cost_micros DESC
            LIMIT 100
        `;

        const rawData = await this.runQuery(accessToken, developerToken, customerId, query);

        // Enhance with Location Names
        const locationIds = rawData.map(row => {
            const geoView = row.geographicView as { countryCriterionId?: string } | undefined;
            return geoView?.countryCriterionId;
        }).filter((id): id is string => !!id);
        const locationNames = locationIds.length > 0 ? await this.resolveLocationNames(accessToken, developerToken, customerId, locationIds) : {};

        // Transform and add simple ROI scoring
        return rawData.map(row => {
            const metrics = row.metrics as Record<string, unknown>;
            const costMicros = parseInt((metrics.costMicros as string) || '0');
            const conversions = parseFloat((metrics.conversions as string) || '0');
            const ctr = parseFloat((metrics.ctr as string) || '0');
            const clicks = parseInt((metrics.clicks as string) || '0');

            // Simple ROI Score: (Conversions / Cost) * 1M (to normalize micros)
            // If cost is 0, score is 0 (or infinite if conversions > 0, but unlikely)
            const roiScore = costMicros > 0 ? (conversions / costMicros) * 1000000 : 0;

            // Format ROI Label
            let roiLabel = 'Low';
            if (roiScore > 5) roiLabel = 'High';
            else if (roiScore > 1) roiLabel = 'Medium';

            const geoView = row.geographicView as { countryCriterionId?: string; locationType?: string } | undefined;
            const locId = geoView?.countryCriterionId;
            const locName = (locationNames as Record<string, string>)[locId as string] || `Location ID: ${locId}`;
            const costFormatted = (costMicros / 1000000).toFixed(2);

            // Insight Sentence
            const insight = conversions > 0
                ? `${locName} generated ${conversions} conv. at \u20b9${costFormatted} with ${(ctr * 100).toFixed(2)}% CTR.`
                : `${locName} has spent \u20b9${costFormatted} without conversions yet.`;

            return {
                geoTarget: locName,
                locationType: geoView?.locationType === 'LOCATION_OF_PRESENCE'
                    ? 'Physical Presence'
                    : geoView?.locationType === 'AREA_OF_INTEREST'
                        ? 'Area of Interest'
                        : geoView?.locationType,
                metrics: {
                    cost: costMicros,
                    conversions,
                    clicks,
                    impressions: parseInt((metrics.impressions as string) || '0'),
                    ctr
                },
                roiScore,
                roiLabel,
                insight
            };
        });
    }

    // Phase 3: Alerts & Automation
    static async getAccountAlerts(accessToken: string, customerId: string): Promise<Array<Record<string, unknown>>> {
        const developerToken = this.getDeveloperToken();
        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
        const dayBefore = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, '');

        // 1. Check for Disapproved Ads
        const disapprovalQuery = `
            SELECT 
                ad_group_ad.ad.id,
                ad_group_ad.ad.name,
                ad_group_ad.policy_summary.approval_status,
                ad_group_ad.policy_summary.review_status,
                campaign.name
            FROM ad_group_ad
            WHERE ad_group_ad.policy_summary.approval_status != 'APPROVED'
            LIMIT 50
        `;

        // 2. Check for Spend Spikes (Yesterday)
        const spendQuery = `
            SELECT 
                metrics.cost_micros,
                metrics.conversions,
                segments.date
            FROM customer
            WHERE segments.date BETWEEN '${dayBefore}' AND '${yesterday}'
        `;

        const [disapprovedAds, spendData] = await Promise.all([
            this.runQuery(accessToken, developerToken, customerId, disapprovalQuery),
            this.runQuery(accessToken, developerToken, customerId, spendQuery)
        ]);

        const alerts: Array<Record<string, unknown>> = [];

        const formatStatus = (s: string) => s ? s.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c: string) => c.toUpperCase()) : s;

        // Process Disapprovals
        disapprovedAds.forEach(row => {
            const adGroupAd = row.adGroupAd as { policySummary?: { approvalStatus?: string; reviewStatus?: string }; ad?: { id?: string } } | undefined;
            const campaign = row.campaign as { name?: string } | undefined;
            const status = formatStatus(adGroupAd?.policySummary?.approvalStatus || '');
            alerts.push({
                type: 'AD_DISAPPROVAL',
                severity: 'HIGH',
                title: 'Ad Disapproved',
                message: `An ad in campaign "${campaign?.name || 'Unknown'}" has status: ${status}.`,
                metadata: {
                    adId: adGroupAd?.ad?.id,
                    reviewStatus: formatStatus(adGroupAd?.policySummary?.reviewStatus || '')
                }
            });
        });

        // Process Spend Spike
        const yesterdayRow = spendData.find(r => {
            const segments = r.segments as { date?: string } | undefined;
            return segments?.date === yesterday;
        });
        const dayBeforeRow = spendData.find(r => {
            const segments = r.segments as { date?: string } | undefined;
            return segments?.date === dayBefore;
        });

        if (yesterdayRow && dayBeforeRow) {
            const yesterdayMetrics = yesterdayRow.metrics as { costMicros?: string; conversions?: string } | undefined;
            const dayBeforeMetrics = dayBeforeRow.metrics as { costMicros?: string } | undefined;
            const yesterdayCost = parseInt(yesterdayMetrics?.costMicros || '0');
            const dayBeforeCost = parseInt(dayBeforeMetrics?.costMicros || '0');

            if (dayBeforeCost > 0 && yesterdayCost > dayBeforeCost * 1.5) {
                alerts.push({
                    type: 'SPEND_SPIKE',
                    severity: 'MEDIUM',
                    title: 'Spend Spike Detected',
                    message: `Yesterday's spend was ${((yesterdayCost / dayBeforeCost) * 100 - 100).toFixed(0)}% higher than the day before.`,
                    metadata: {
                        yesterdayCost: (yesterdayCost / 1000000).toFixed(2),
                        dayBeforeCost: (dayBeforeCost / 1000000).toFixed(2)
                    }
                });
            }

            // Zero Conversions Check (if spend > $50)
            const yesterdayConversions = parseFloat(yesterdayMetrics?.conversions || '0');
            if (yesterdayCost > 50000000 && yesterdayConversions === 0) {
                alerts.push({
                    type: 'ZERO_CONVERSIONS',
                    severity: 'HIGH',
                    title: 'Zero Conversions Yesterday',
                    message: `Significant spend ($${(yesterdayCost / 1000000).toFixed(2)}) yesterday with 0 conversions. Check tracking.`,
                    metadata: { cost: yesterdayCost }
                });
            }
        }

        return alerts;
    }

    // --- Helpers ---

    private static getLast30DaysDates() {
        return {
            start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, ''),
            end: new Date().toISOString().slice(0, 10).replace(/-/g, '')
        };
    }

    private static async runQuery(accessToken: string, developerToken: string, customerId: string, query: string): Promise<Array<Record<string, unknown>>> {
        const response = await fetch(
            `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
            {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'developer-token': developerToken,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ query }),
            }
        );

        if (!response.ok) {
            const txt = await response.text();
            console.error('Google Ads API Error:', txt);
            return [];
        }

        const data = await response.json();
        return (data as { results?: Array<Record<string, unknown>> }).results || [];
    }

    private static async resolveLocationNames(accessToken: string, developerToken: string, customerId: string, locationIds: string[]): Promise<Record<string, string>> {
        if (locationIds.length === 0) return {};

        // Deduplicate
        const uniqueIds = [...new Set(locationIds)];
        const idString = uniqueIds.join(',');

        const query = `
            SELECT geo_target_constant.id, geo_target_constant.name 
            FROM geo_target_constant 
            WHERE geo_target_constant.id IN (${idString})
        `;

        try {
            const rows = await this.runQuery(accessToken, developerToken, customerId, query);
            const map: Record<string, string> = {};
            rows.forEach(r => {
                const geoTarget = (r as { geoTargetConstant?: { id?: string; name?: string } }).geoTargetConstant;
                if (geoTarget?.id && geoTarget?.name) {
                    map[geoTarget.id] = geoTarget.name;
                }
            });
            return map;
        } catch (e) {
            console.error('Failed to resolve location names', e);
            return {};
        }
    }

    private static processInsights(rows: Array<Record<string, unknown>>, viewName: string): Array<Record<string, unknown>> {
        // 1. Map to raw objects with human-readable labels
        const mappedRows = rows.map(row => {
            const viewData = row[viewName] as { resourceName?: string } | undefined;
            const rawResource = viewData?.resourceName;
            if (!rawResource) return null;

            // extract ID: "customers/123/genderViews/456~10" -> "10"
            const segments = rawResource.split('/');
            const lastSegment = segments[segments.length - 1];
            if (!lastSegment) return null;
            // IDs in views often come as "adGroupId~criterionId" or similar composite
            const parts = lastSegment.split('~');
            const id = parts.length > 1 ? parts[1] : parts[0];

            // Map IDs to Human Readable Labels
            let label = id;

            if (viewName === 'genderView') {
                if (id === '10') label = 'Male – All Campaigns';
                else if (id === '11') label = 'Female – All Campaigns';
                else if (id === '20') label = 'Unknown – All Campaigns';
            } else if (viewName === 'ageRangeView') {
                if (id === '503001') label = '18-24 – All Campaigns';
                else if (id === '503002') label = '25-34 – All Campaigns';
                else if (id === '503003') label = '35-44 – All Campaigns';
                else if (id === '503004') label = '45-54 – All Campaigns';
                else if (id === '503005') label = '55-64 – All Campaigns';
                else if (id === '503006') label = '65+ – All Campaigns';
                else if (id === '503999') label = 'Unknown – All Campaigns';
            }

            const rowMetrics = (row.metrics as { costMicros?: string; conversions?: string; clicks?: string; impressions?: string }) || {};
            return {
                segment: label,
                metrics: {
                    cost: parseInt((rowMetrics.costMicros as string) || '0'),
                    conversions: parseFloat((rowMetrics.conversions as string) || '0'),
                    clicks: parseInt((rowMetrics.clicks as string) || '0'),
                    impressions: parseInt((rowMetrics.impressions as string) || '0')
                } as { cost: number; conversions: number; clicks: number; impressions: number }
            };
        }).filter(item => item !== null);

        // 2. Aggregate metrics by Segment Label
        const aggregationMap: Record<string, Record<string, unknown>> = {};

        mappedRows.forEach((row) => {
            const segment = row?.segment;
            if (segment && !aggregationMap[segment]) {
                aggregationMap[segment] = {
                    segment: segment,
                    metrics: {
                        cost: 0,
                        conversions: 0,
                        clicks: 0,
                        impressions: 0,
                        ctr: 0
                    }
                };
            }

            if (segment) {
                const agg = aggregationMap[segment];
                if (agg && 'metrics' in agg) {
                    const aggMetrics = agg.metrics as { cost: number; conversions: number; clicks: number; impressions: number };
                    const rowMetrics = row!.metrics as { cost: number; conversions: number; clicks: number; impressions: number };
                    aggMetrics.cost += rowMetrics.cost;
                    aggMetrics.conversions += rowMetrics.conversions;
                    aggMetrics.clicks += rowMetrics.clicks;
                    aggMetrics.impressions += rowMetrics.impressions;
                }
            }
        });

        // 3. Recalculate CTR and return sorted list
        return Object.values(aggregationMap).map((item: Record<string, unknown>) => {
            // Recalculate CTR based on aggregated clicks/impressions
            const itemData = item as { segment?: string; metrics?: { impressions?: number; clicks?: number; cost?: number; ctr?: number } };
            if (itemData.metrics && (itemData.metrics.impressions ?? 0) > 0) {
                itemData.metrics.ctr = ((itemData.metrics.clicks ?? 0) / (itemData.metrics.impressions ?? 1)) || 0;
            }
            return item;
        }).sort((a, b) => {
            const aData = a as { metrics?: { cost?: number } };
            const bData = b as { metrics?: { cost?: number } };
            return ((bData.metrics?.cost || 0) - (aData.metrics?.cost || 0));
        }); // Sort by spend descending
    }
}
