import type {
  GoogleAdsCampaign,
  GoogleAdsAdGroup,
  GoogleAdsKeyword,
  GoogleAdsAd,
  GoogleAdsConversionAction,
  GoogleAdsSearchTerm,
  GoogleAdsSyncResponse,
} from '../types/google-ads';

export class GoogleAdsManagementService {
  private static baseUrl = import.meta.env.VITE_APP_URL;

  // Sync operations
  static async syncAllData(adAccountId: string): Promise<GoogleAdsSyncResponse> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-management/sync/all`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ adAccountId }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to sync data');
    }

    return await response.json();
  }

  // Data fetching (from cache)
  static async getCampaigns(adAccountId: string): Promise<GoogleAdsCampaign[]> {
    const response = await fetch(
      `${this.baseUrl}/api/google-ads-management/campaigns/${adAccountId}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch campaigns');
    }

    const data = await response.json();
    return data.campaigns || [];
  }

  static async getCampaignById(adAccountId: string, campaignId: string): Promise<GoogleAdsCampaign> {
    const response = await fetch(
      `${this.baseUrl}/api/google-ads-management/campaigns/${adAccountId}/${campaignId}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch campaign');
    }

    const data = await response.json();
    return data.campaign;
  }

  static async getAdGroups(
    adAccountId: string,
    campaignId?: string
  ): Promise<GoogleAdsAdGroup[]> {
    const url = campaignId
      ? `${this.baseUrl}/api/google-ads-management/ad-groups/${adAccountId}?campaignId=${campaignId}`
      : `${this.baseUrl}/api/google-ads-management/ad-groups/${adAccountId}`;

    const response = await fetch(url);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch ad groups');
    }

    const data = await response.json();
    return data.adGroups || [];
  }

  static async getAdGroupById(adAccountId: string, adGroupId: string): Promise<GoogleAdsAdGroup> {
    const response = await fetch(
      `${this.baseUrl}/api/google-ads-management/ad-groups/${adAccountId}/${adGroupId}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch ad group');
    }

    const data = await response.json();
    return data.adGroup;
  }

  static async getKeywords(
    adAccountId: string,
    adGroupId?: string,
    campaignId?: string
  ): Promise<GoogleAdsKeyword[]> {
    let url = `${this.baseUrl}/api/google-ads-management/keywords/${adAccountId}`;
    const params = new URLSearchParams();

    if (adGroupId) params.append('adGroupId', adGroupId);
    if (campaignId) params.append('campaignId', campaignId);

    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const response = await fetch(url);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch keywords');
    }

    const data = await response.json();
    return data.keywords || [];
  }

  static async getKeywordById(adAccountId: string, criterionId: string): Promise<GoogleAdsKeyword> {
    const response = await fetch(
      `${this.baseUrl}/api/google-ads-management/keywords/${adAccountId}/${criterionId}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch keyword');
    }

    const data = await response.json();
    return data.keyword;
  }

  static async getAds(
    adAccountId: string,
    adGroupId?: string,
    campaignId?: string
  ): Promise<GoogleAdsAd[]> {
    let url = `${this.baseUrl}/api/google-ads-management/ads/${adAccountId}`;
    const params = new URLSearchParams();

    if (adGroupId) params.append('adGroupId', adGroupId);
    if (campaignId) params.append('campaignId', campaignId);

    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const response = await fetch(url);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch ads');
    }

    const data = await response.json();
    return data.ads || [];
  }

  static async getAdById(adAccountId: string, adId: string): Promise<GoogleAdsAd> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-management/ads/${adAccountId}/${adId}`);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch ad');
    }

    const data = await response.json();
    return data.ad;
  }

  static async getConversions(adAccountId: string): Promise<GoogleAdsConversionAction[]> {
    const response = await fetch(
      `${this.baseUrl}/api/google-ads-management/conversions/${adAccountId}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch conversions');
    }

    const data = await response.json();
    return data.conversions || [];
  }

  // Reports
  static async getSearchTermsReport(
    adAccountId: string,
    startDate: string,
    endDate: string
  ): Promise<GoogleAdsSearchTerm[]> {
    const response = await fetch(
      `${this.baseUrl}/api/google-ads-management/reports/search-terms?adAccountId=${adAccountId}&startDate=${startDate}&endDate=${endDate}`
    );

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch search terms report');
    }

    const data = await response.json();
    return data.searchTerms || [];
  }

  // Helper to format currency from micros
  static formatCurrency(micros: number, currencyCode: string = 'USD'): string {
    const amount = micros / 1000000;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
    }).format(amount);
  }

  // Helper to format percentage
  static formatPercentage(value: number): string {
    return `${(value * 100).toFixed(2)}%`;
  }

  // Helper to calculate CTR
  static calculateCTR(clicks: number, impressions: number): number {
    if (impressions === 0) return 0;
    return clicks / impressions;
  }

  // Helper to calculate conversion rate
  static calculateConversionRate(conversions: number, clicks: number): number {
    if (clicks === 0) return 0;
    return conversions / clicks;
  }

  // Helper to calculate cost per conversion
  static calculateCostPerConversion(costMicros: number, conversions: number): number {
    if (conversions === 0) return 0;
    return costMicros / conversions / 1000000;
  }
  // Optimization
  static async getNegativeKeywordSuggestions(
    adAccountId: string,
    campaignId?: string
  ): Promise<Record<string, unknown>[]> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-optimization/negative-suggestions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        adAccountId,
        campaignId
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to fetch negative keyword suggestions');
    }

    const data = await response.json();
    return data.suggestions || [];
  }

  static async applyNegativeKeyword(
    adAccountId: string,
    params: {
      campaignId: string
      adGroupId?: string
      keywordText: string
      matchType: 'EXACT' | 'PHRASE' | 'BROAD'
      level: 'CAMPAIGN' | 'AD_GROUP'
    }
  ): Promise<Record<string, unknown>> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-optimization/apply-negative-keyword`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        adAccountId,
        ...params
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Failed to apply negative keyword');
    }

    return await response.json();
  }

  // Phase 2: Audience & Location Insights
  static async getAudienceInsights(adAccountId: string): Promise<Record<string, unknown>> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-optimization/insights/audience`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adAccountId })
    });
    if (!response.ok) throw new Error('Failed to fetch audience insights');
    return await response.json();
  }

  static async getLocationInsights(adAccountId: string): Promise<Record<string, unknown>[]> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-optimization/insights/location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adAccountId })
    });
    if (!response.ok) throw new Error('Failed to fetch location insights');
    const data = await response.json();
    return data.locations || [];
  }

  // Phase 3: Alerts
  static async getAccountAlerts(adAccountId: string): Promise<Record<string, unknown>[]> {
    const response = await fetch(`${this.baseUrl}/api/google-ads-optimization/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adAccountId })
    });
    if (!response.ok) throw new Error('Failed to fetch account alerts');
    const data = await response.json();
    return data.alerts || [];
  }
}
