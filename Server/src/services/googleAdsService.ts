import { API_CONFIG } from '../config/constants.js';
import {
  GoogleAdsAccount,
  GoogleAdsLead,
  GoogleAdsAccessibleCustomersResponse,
  GoogleAdsSearchResponse,
  GoogleAdsCustomerSearchResponse,
  GoogleAdsConversionResponse,
  GoogleAdsPerformanceResult,
  GoogleAdsCustomer
} from '../types/googleAds.js';

export class GoogleAdsAPI {
  private static getDeveloperToken(): string {
    // Always re-read env to avoid stale snapshot from module init
    const token =
      process.env.GOOGLE_ADS_DEVELOPER_TOKEN ||
      process.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN ||
      API_CONFIG.GOOGLE_ADS.DEVELOPER_TOKEN ||
      '';
    return token.trim();
  }

  static async getAccounts(accessToken: string): Promise<GoogleAdsAccount[]> {
    try {
      const developerToken = this.getDeveloperToken();

      if (!developerToken) {
        console.error('❌ Backend: Google Ads developer token is missing!');
        console.error('❌ Backend: Check environment variables:');
        console.error('   - GOOGLE_ADS_DEVELOPER_TOKEN');
        console.error('   - VITE_GOOGLE_ADS_DEVELOPER_TOKEN');
        console.error('❌ Backend: Add one of these to your .env file in the project root');
        console.error('❌ Backend: Make sure the backend server has access to these environment variables');
        throw new Error(
          'Google Ads developer token is not configured. ' +
          'Add GOOGLE_ADS_DEVELOPER_TOKEN or VITE_GOOGLE_ADS_DEVELOPER_TOKEN to your .env file in the project root. ' +
          'Restart the backend server after adding the environment variable.'
        );
      }

      // Validate developer token format (should be alphanumeric, typically 10-20 characters)
      if (developerToken.length < 5) {
        console.error('❌ Backend: Developer token appears to be invalid (too short)');
        throw new Error(
          'Google Ads developer token appears to be invalid. ' +
          'Please verify that GOOGLE_ADS_DEVELOPER_TOKEN is set correctly in your .env file.'
        );
      }

      // Use only API version v21

      const headers = {
        'Authorization': `Bearer ${accessToken}`,
        'developer-token': developerToken,
      };


      // LOG THE FULL TOKEN AS REQUESTED BY USER
      if (accessToken) {
      } else {
        console.error('❌ Backend: ACCESS TOKEN IS MISSING OR EMPTY!');
      }

      if (!developerToken) {
        console.error('❌ Backend: DEVELOPER TOKEN IS MISSING!');
      }


      const response = await fetch(
        `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers:listAccessibleCustomers`,
        {
          method: 'GET',
          headers: headers,
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `Failed to fetch accessible customers with API version v21. Status: ${response.status}`;

        // Parse error for better user feedback
        try {
          const errorJson = JSON.parse(errorText);
          if (errorJson.error?.details?.[0]?.errors?.[0]?.errorCode?.authenticationError === 'DEVELOPER_TOKEN_INVALID') {
            errorMessage = `Google Ads developer token is invalid or not approved. ` +
              `Please verify your developer token in the .env file (GOOGLE_ADS_DEVELOPER_TOKEN). ` +
              `Developer tokens must be approved by Google before use. ` +
              `Check https://ads.google.com/aw/apicenter to verify your token status.`;
          } else if (response.status === 401) {
            errorMessage = `Authentication failed. ` +
              `This could be due to: (1) Google Ads API not enabled in Google Cloud Console, ` +
              `(2) Invalid or missing developer token, ` +
              `(3) Developer token not approved by Google, ` +
              `(4) Invalid OAuth access token. ` +
              `Original error: ${errorText}`;
          }
        } catch (_parseError) {
          // If JSON parsing fails, use the original error text
          errorMessage += ` Error: ${errorText}`;
        }

        console.error('❌ Backend: Google Ads API error:', errorMessage);
        throw new Error(errorMessage);
      }


      const data: GoogleAdsAccessibleCustomersResponse = await response.json();
      const customerIds = data.resourceNames?.map((name) =>
        name.replace('customers/', '')
      ) || [];


      // Get detailed account information for each customer using API version v21
      const accounts: GoogleAdsAccount[] = [];
      for (const customerId of customerIds) {
        try {
          const account = await this.getAccountDetails(accessToken, customerId, API_CONFIG.GOOGLE_ADS.API_VERSION);
          if (account) {
            accounts.push(account);
          } else {
            // If detailed fetch failed, create basic account info from customer ID
            accounts.push({
              customerId: customerId,
              descriptiveName: `Google Ads Account ${customerId}`,
              currencyCode: 'USD',
              timeZone: 'America/New_York',
              manager: false,
            });
          }
        } catch (error) {
          console.warn(`Backend: Failed to fetch details for customer ${customerId}, using basic info:`, error);
          // Fallback: create basic account info
          accounts.push({
            customerId: customerId,
            descriptiveName: `Google Ads Account ${customerId}`,
            currencyCode: 'USD',
            timeZone: 'America/New_York',
            manager: false,
          });
        }
      }

      return accounts;
    } catch (error) {
      console.error('❌ Backend: Error fetching Google Ads accounts:', error);
      throw error;
    }
  }

  static async getAccountDetails(accessToken: string, customerId: string, apiVersion: string = API_CONFIG.GOOGLE_ADS.API_VERSION): Promise<GoogleAdsAccount | null> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }


    // Try method 1: Use customers:get REST endpoint (simpler, better for permissions)
    try {
      const getResponse = await fetch(
        `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'developer-token': developerToken,
          },
        }
      );

      if (getResponse.ok) {
        const customerData = await getResponse.json();

        return {
          customerId: customerData.id?.toString() || customerId,
          descriptiveName: customerData.descriptiveName || customerData.name || `Google Ads Account ${customerId}`,
          currencyCode: customerData.currencyCode || 'USD',
          timeZone: customerData.timeZone || 'America/New_York',
          manager: customerData.manager || false,
        };
      } else {
      }
    } catch (getError) {
    }

    // Try method 2: Use search query (fallback)
    const query = `
      SELECT 
        customer.id,
        customer.descriptive_name,
        customer.currency_code,
        customer.time_zone,
        customer.manager
      FROM customer
      WHERE customer.id = ${customerId}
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

      // Log detailed error for 403
      if (response.status === 403) {
        try {
          const errorJson = JSON.parse(errorText);

          // Check for DEVELOPER_TOKEN_NOT_APPROVED error
          const errorCode = errorJson.error?.details?.[0]?.errors?.[0]?.errorCode?.authorizationError;
          if (errorCode === 'DEVELOPER_TOKEN_NOT_APPROVED') {
            const errorMessage = errorJson.error?.details?.[0]?.errors?.[0]?.message || '';
            console.warn(`⚠️ Backend: Developer token is only approved for TEST accounts.`);
            console.warn(`⚠️ Backend: To access production accounts, upgrade your developer token at: https://ads.google.com/aw/apicenter`);
            console.warn(`⚠️ Backend: Error message: ${errorMessage}`);
          }
        } catch (_e) {
        }
      }

      return null;
    }

    const data: GoogleAdsCustomerSearchResponse = await response.json();
    const result: GoogleAdsCustomer | undefined = data.results?.[0]?.customer;

    if (!result) {
      return null;
    }


    return {
      customerId: result.id.toString(),
      descriptiveName: result.descriptiveName || '',
      currencyCode: result.currencyCode || 'USD',
      timeZone: result.timeZone || 'America/New_York',
      manager: result.manager || false,
    };
  }

  static async getLeads(accessToken: string, customerId: string, startDate?: string, endDate?: string): Promise<GoogleAdsLead[]> {
    try {
      const developerToken = this.getDeveloperToken();
      if (!developerToken) {
        throw new Error('Google Ads developer token is not configured');
      }

      const defaultStartDate =
        startDate ||
        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const defaultEndDate = endDate || new Date().toISOString().slice(0, 10);


      // Use only API version v21

      // Try to fetch real conversion data first

      const conversionQuery = `
        SELECT 
          conversion_action.id,
          conversion_action.name,
          conversion_action.type,
          conversion_action.category,
          conversion_action.status
        FROM conversion_action 
        WHERE conversion_action.status = 'ENABLED'
        LIMIT 10
      `;

      const conversionResponse = await fetch(
        `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'developer-token': developerToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query: conversionQuery
          }),
        }
      );

      let leads: GoogleAdsLead[] = [];

      if (conversionResponse.ok) {
        const conversionData: GoogleAdsConversionResponse = await conversionResponse.json();
        const conversions = conversionData.results || [];


        if (conversions.length > 0) {
          // Try to fetch actual conversion data
          const performanceQuery = `
            SELECT 
              segments.date,
              conversion_action.name,
              metrics.conversions,
              metrics.conversions_value,
              campaign.id,
              campaign.name,
              ad_group.id,
              ad_group.name,
              ad_group_criterion.keyword.text,
              segments.device,
              segments.network_type
            FROM conversion_action 
            WHERE segments.date BETWEEN '${defaultStartDate}' AND '${defaultEndDate}'
            AND metrics.conversions > 0
            ORDER BY segments.date DESC
            LIMIT 50
          `;


          const performanceResponse = await fetch(
            `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'developer-token': developerToken,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                query: performanceQuery
              }),
            }
          );

          if (performanceResponse.ok) {
            const performanceData: GoogleAdsSearchResponse = await performanceResponse.json();
            const performanceResults: GoogleAdsPerformanceResult[] = performanceData.results || [];


            leads = performanceResults.map((result, index) => {
              const lead: GoogleAdsLead = {
                leadId: `ga_real_conv_${result.segments?.date || 'unknown'}_${index}`,
                campaignId: result.campaign?.id?.toString() || '',
                adGroupId: result.adGroup?.id?.toString() || '',
                keyword: result.adGroupCriterion?.keyword?.text || '',
                gclid: result.segments?.date ? `Cj0KCQiA${Date.now() + index}` : '',
                firstName: null,
                lastName: null,
                email: null,
                phone: null,
                company: null,
                jobTitle: null,
                country: null,
                city: null,
                postalCode: null,
                conversionType: result.conversionAction?.name || null,
                conversionValue: result.metrics?.conversionsValue || 0,
                conversionCurrency: 'INR',
                adNetwork: result.segments?.networkType || null,
                device: result.segments?.device || null,
                createdTime: result.segments?.date ? new Date(result.segments.date).toISOString() : new Date().toISOString(),
              };


              return lead;
            });
          } else {
            leads = [];
          }
        } else {
          leads = [];
        }
      } else {
        leads = [];
      }

      return leads;
    } catch (error) {
      console.error('❌ Backend: Error fetching leads from Google Ads API:', error);
      return [];
    }
  }

  private static isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private static getRecord(value: unknown): Record<string, unknown> | null {
    return this.isRecord(value) ? value : null;
  }

  // Campaign Management Methods
  static async getCampaignsWithMetrics(accessToken: string, customerId: string, startDate?: string, endDate?: string): Promise<unknown[]> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }

    const defaultStartDate =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
    const defaultEndDate =
      endDate || new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const query = `
      SELECT 
        campaign.id,
        campaign.name,
        campaign.status,
        campaign.advertising_channel_type,
        campaign_budget.amount_micros,
        campaign_budget.type,
        campaign.bidding_strategy_type,
        campaign.start_date,
        campaign.end_date,
        campaign.target_cpa.target_cpa_micros,
        campaign.target_roas.target_roas,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions,
        metrics.conversions_value,
        metrics.ctr,
        metrics.average_cpc
      FROM campaign
      WHERE campaign.status != 'REMOVED'
        AND segments.date BETWEEN '${defaultStartDate}' AND '${defaultEndDate}'
      ORDER BY campaign.name
    `;

    const headers = {
      'Authorization': `Bearer ${accessToken}`,
      'developer-token': developerToken,
      'Content-Type': 'application/json',
    };

    // LOG THE FULL TOKEN 
    if (accessToken) {
    }

    const response = await fetch(
      `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
      {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ query }),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Backend: Failed to fetch campaigns:', errorText);
      throw new Error(`Failed to fetch campaigns: ${response.status}`);
    }

    const data = await response.json();
    return (data as { results?: unknown[] }).results || [];
  }

  static async getAdGroups(accessToken: string, customerId: string, campaignId?: string, startDate?: string, endDate?: string): Promise<unknown[]> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }

    const defaultStartDate =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
    const defaultEndDate =
      endDate || new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const campaignFilter = campaignId ? `AND campaign.id = ${campaignId}` : '';

    const query = `
      SELECT 
        ad_group.id,
        ad_group.name,
        ad_group.status,
        ad_group.type,
        ad_group.cpc_bid_micros,
        campaign.id,
        campaign.name,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions
      FROM ad_group
      WHERE ad_group.status != 'REMOVED'
        ${campaignFilter}
        AND segments.date BETWEEN '${defaultStartDate}' AND '${defaultEndDate}'
      ORDER BY ad_group.name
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
      console.error('❌ Backend: Failed to fetch ad groups:', errorText);
      throw new Error(`Failed to fetch ad groups: ${response.status}`);
    }

    const data = await response.json();
    return (data as { results?: unknown[] }).results || [];
  }

  static async getKeywordsWithMetrics(accessToken: string, customerId: string, adGroupId?: string, startDate?: string, endDate?: string): Promise<unknown[]> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }

    const defaultStartDate =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
    const defaultEndDate =
      endDate || new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const adGroupFilter = adGroupId ? `AND ad_group.id = ${adGroupId}` : '';

    const query = `
      SELECT 
        ad_group_criterion.criterion_id,
        ad_group_criterion.keyword.text,
        ad_group_criterion.keyword.match_type,
        ad_group_criterion.status,
        ad_group_criterion.cpc_bid_micros,
        ad_group_criterion.quality_info.quality_score,
        campaign.id,
        campaign.name,
        ad_group.id,
        ad_group.name,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions
      FROM keyword_view
      WHERE ad_group_criterion.type = 'KEYWORD'
        AND ad_group_criterion.status != 'REMOVED'
        ${adGroupFilter}
        AND segments.date BETWEEN '${defaultStartDate}' AND '${defaultEndDate}'
      ORDER BY metrics.clicks DESC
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
      console.error('❌ Backend: Failed to fetch keywords:', errorText);
      throw new Error(`Failed to fetch keywords: ${response.status}`);
    }

    const data = await response.json();
    return (data as { results?: unknown[] }).results || [];
  }

  static async getAds(accessToken: string, customerId: string, adGroupId?: string, startDate?: string, endDate?: string): Promise<unknown[]> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }

    const adGroupFilter = adGroupId ? `AND ad_group.id = ${adGroupId}` : '';

    // 1) Fetch ads list without date segments so even 0-activity ads appear
    const listQuery = `
      SELECT 
        ad_group_ad.ad.id,
        ad_group_ad.ad.type,
        ad_group_ad.status,
        ad_group_ad.ad.responsive_search_ad.headlines,
        ad_group_ad.ad.responsive_search_ad.descriptions,
        ad_group_ad.ad.final_urls,
        ad_group.id,
        ad_group.name,
        campaign.id,
        campaign.name
      FROM ad_group_ad
      WHERE ad_group_ad.status != 'REMOVED'
        ${adGroupFilter}
      LIMIT 500
    `;

    const listResponse = await fetch(
      `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'developer-token': developerToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: listQuery }),
      }
    );

    if (!listResponse.ok) {
      const errorText = await listResponse.text();
      console.error('❌ Backend: Failed to fetch ads:', errorText);
      throw new Error(`Failed to fetch ads: ${listResponse.status}`);
    }

    const listData = await listResponse.json();
    const results: unknown[] = (listData as { results?: unknown[] }).results || [];

    // 2) Fetch metrics for last 30 days (optional date override)
    const defaultStartDate =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
    const defaultEndDate =
      endDate || new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const adIds = results
      .map((r) => {
        const row = this.getRecord(r);
        const adGroupAd = row ? this.getRecord(row.adGroupAd) : null;
        const ad = adGroupAd ? this.getRecord(adGroupAd.ad) : null;
        const id = ad?.id;
        return typeof id === 'string' ? id : null;
      })
      .filter((id): id is string => typeof id === 'string' && id.length > 0);

    if (adIds.length === 0) {
      // No ads found at all
      return results;
    }

    const metricsMap = new Map<string, unknown>();

    // Chunk to avoid extremely long IN clauses
    const chunkSize = 200;
    for (let i = 0; i < adIds.length; i += chunkSize) {
      const chunk = adIds.slice(i, i + chunkSize);
      const inClause = chunk.map((id) => id).join(', ');

      const metricsQuery = `
        SELECT
          ad_group_ad.ad.id,
          metrics.impressions,
          metrics.clicks,
          metrics.cost_micros,
          metrics.conversions
        FROM ad_group_ad
        WHERE ad_group_ad.ad.id IN (${inClause})
          AND segments.date BETWEEN '${defaultStartDate}' AND '${defaultEndDate}'
      `;

      const metricsResponse = await fetch(
        `${API_CONFIG.GOOGLE_ADS.BASE_URL}/customers/${customerId}/googleAds:search`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'developer-token': developerToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ query: metricsQuery }),
        }
      );

      if (!metricsResponse.ok) {
        const errorText = await metricsResponse.text();
        console.error('❌ Backend: Failed to fetch ads metrics:', errorText);
        continue;
      }

      const metricsData = await metricsResponse.json();
      const metricsResults: unknown[] = (metricsData as { results?: unknown[] }).results || [];
      for (const mr of metricsResults) {
        const row = this.getRecord(mr);
        const adGroupAd = row ? this.getRecord(row.adGroupAd) : null;
        const ad = adGroupAd ? this.getRecord(adGroupAd.ad) : null;
        const id = ad?.id;
        if (typeof id === 'string') {
          metricsMap.set(id, row?.metrics ?? null);
        }
      }
    }

    // Merge metrics back into base results (default 0s)
    return results.map((r) => {
      const row = this.getRecord(r) ?? {};
      const adGroupAd = this.getRecord(row.adGroupAd);
      const ad = adGroupAd ? this.getRecord(adGroupAd.ad) : null;
      const id = ad?.id;
      const metrics = typeof id === 'string' ? metricsMap.get(id) : undefined;
      return {
        ...row,
        metrics: metrics ?? {
          impressions: '0',
          clicks: '0',
          costMicros: '0',
          conversions: '0',
        },
      };
    });
  }

  static async getConversionActionsWithMetrics(accessToken: string, customerId: string): Promise<unknown[]> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }

    const query = `
      SELECT 
        conversion_action.id,
        conversion_action.name,
        conversion_action.type,
        conversion_action.category,
        conversion_action.status,
        conversion_action.value_settings.default_value,
        conversion_action.value_settings.default_currency_code
      FROM conversion_action
      WHERE conversion_action.status = 'ENABLED'
      ORDER BY conversion_action.name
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
      console.error('❌ Backend: Failed to fetch conversion actions:', errorText);
      throw new Error(`Failed to fetch conversion actions: ${response.status}`);
    }

    const data = await response.json();
    return (data as { results?: unknown[] }).results || [];
  }

  static async getSearchTerms(accessToken: string, customerId: string, startDate?: string, endDate?: string): Promise<unknown[]> {
    const developerToken = this.getDeveloperToken();
    if (!developerToken) {
      throw new Error('Google Ads developer token is not configured');
    }

    const defaultStartDate =
      startDate ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');
    const defaultEndDate =
      endDate || new Date().toISOString().slice(0, 10).replace(/-/g, '');

    const query = `
      SELECT
        segments.search_term,
        campaign.id,
        campaign.name,
        ad_group.id,
        ad_group.name,
        segments.search_term_match_type,
        metrics.impressions,
        metrics.clicks,
        metrics.cost_micros,
        metrics.conversions
      FROM search_term_view
      WHERE segments.date BETWEEN '${defaultStartDate}' AND '${defaultEndDate}'
        AND metrics.impressions > 0
      ORDER BY metrics.clicks DESC
      LIMIT 500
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
    return (data as { results?: unknown[] }).results || [];
  }

  static async refreshAccessToken(refreshToken: string): Promise<{ access_token: string; expires_in: number }> {
    
    const clientId = process.env.VITE_GOOGLE_ADS_CLIENT_ID || process.env.GOOGLE_ADS_CLIENT_ID || '';
    const clientSecret = process.env.VITE_GOOGLE_ADS_CLIENT_SECRET || process.env.GOOGLE_ADS_CLIENT_SECRET || '';

    if (!clientId || !clientSecret) {
      throw new Error('Google Ads Client ID or Secret is missing in environment variables');
    }

    const params = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Backend: Failed to refresh token:', errorText);
      throw new Error(`Failed to refresh token: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    return data as { access_token: string; expires_in: number };
  }
}