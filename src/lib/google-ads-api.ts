// Google Ads API Integration Service
// This service handles OAuth2 authentication and API calls to Google Ads

export interface GoogleAdsAccount {
  customerId: string;
  descriptiveName: string;
  currencyCode: string;
  timeZone: string;
  manager: boolean;
}

export interface GoogleAdsLead {
  leadId: string;
  campaignId: string;
  adGroupId: string;
  keyword: string;
  gclid: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  country: string;
  city: string;
  postalCode: string;
  conversionType: string;
  conversionValue: number;
  conversionCurrency: string;
  adNetwork: string;
  device: string;
  createdTime: string;
}

export interface GoogleAdsCampaign {
  campaignId: string;
  campaignName: string;
  status: string;
  campaignType: string;
  budgetAmount: number;
  budgetType: string;
  startDate: string;
  endDate: string;
}

class GoogleAdsAPI {
  private clientId: string;
  private clientSecret: string;
  private redirectUri: string;
  private apiVersion: string = 'v15';

  constructor() {
    // These should be environment variables in production
    this.clientId = import.meta.env.VITE_GOOGLE_ADS_CLIENT_ID || '';
    this.clientSecret = import.meta.env.VITE_GOOGLE_ADS_CLIENT_SECRET || '';
    this.redirectUri = `${window.location.origin}/integrations/google-ads/callback`;
    
    // Check if required credentials are present
    if (!this.clientId || !this.clientSecret) {
      console.error('Google Ads API credentials not configured');
    }
  }

  /**
   * Generate Google OAuth2 authorization URL
   */
  generateAuthUrl(): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/adwords',
      access_type: 'offline',
      prompt: 'consent',
      state: this.generateState()
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(code: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
  }> {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        code: code,
        grant_type: 'authorization_code',
        redirect_uri: this.redirectUri,
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to exchange code for tokens');
    }

    return await response.json();
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshAccessToken(refreshToken: string): Promise<{
    access_token: string;
    expires_in: number;
  }> {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to refresh access token');
    }

    return await response.json();
  }

  /**
   * Get Google Ads accounts for the authenticated user
   */
  async getAccounts(accessToken: string): Promise<GoogleAdsAccount[]> {
    const response = await fetch(
      `https://googleads.googleapis.com/${this.apiVersion}/customers:listAccessibleCustomers`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'developer-token': import.meta.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN || '',
        },
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch accessible customers');
    }

    const data = await response.json();
    const customerIds = data.resourceNames?.map((name: string) => 
      name.replace('customers/', '')
    ) || [];

    // Get detailed account information for each customer
    const accounts: GoogleAdsAccount[] = [];
    for (const customerId of customerIds) {
      try {
        const account = await this.getAccountDetails(accessToken, customerId);
        if (account) {
          accounts.push(account);
        }
      } catch (error) {
        console.warn(`Failed to fetch details for customer ${customerId}:`, error);
      }
    }

    return accounts;
  }

  /**
   * Get detailed account information for a specific customer
   */
  private async getAccountDetails(accessToken: string, customerId: string): Promise<GoogleAdsAccount | null> {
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
      `https://googleads.googleapis.com/${this.apiVersion}/customers/${customerId}/googleAds:search`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'developer-token': import.meta.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      }
    );

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const result = data.results?.[0]?.customer;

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

  /**
   * Get campaigns for a specific account
   */
  async getCampaigns(accessToken: string, customerId: string): Promise<GoogleAdsCampaign[]> {
    const query = `
      SELECT 
        campaign.id,
        campaign.name,
        campaign.status,
        campaign.advertising_channel_type,
        campaign_budget.amount_micros,
        campaign_budget.type,
        campaign.start_date,
        campaign.end_date
      FROM campaign
      WHERE campaign.status != 'REMOVED'
      ORDER BY campaign.name
    `;

    const response = await fetch(
      `https://googleads.googleapis.com/${this.apiVersion}/customers/${customerId}/googleAds:search`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'developer-token': import.meta.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN || '',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch campaigns');
    }

    const data = await response.json();
    return data.results?.map((result: any) => ({
      campaignId: result.campaign.id.toString(),
      campaignName: result.campaign.name,
      status: result.campaign.status,
      campaignType: result.campaign.advertisingChannelType,
      budgetAmount: result.campaignBudget?.amountMicros ? 
        result.campaignBudget.amountMicros / 1000000 : 0,
      budgetType: result.campaignBudget?.type || 'UNSPECIFIED',
      startDate: result.campaign.startDate || '',
      endDate: result.campaign.endDate || '',
    })) || [];
  }

  /**
   * Get lead form submissions (conversions) for a specific account
   * Note: This is a simplified version. In production, you'd need to set up
   * conversion tracking and use the appropriate API endpoints.
   */
  async getLeads(_accessToken: string, _customerId: string, _startDate?: string, _endDate?: string): Promise<GoogleAdsLead[]> {
    // For now, return mock data since lead form submissions require
    // proper conversion tracking setup in Google Ads
    // In production, you would query the conversions table
    
    const mockLeads: GoogleAdsLead[] = [
      {
        leadId: `ga_lead_${Date.now()}_1`,
        campaignId: '1234567890',
        adGroupId: '9876543210',
        keyword: 'crm software',
        gclid: `Cj0KCQiA${Date.now()}`,
        firstName: 'John',
        lastName: 'Doe',
        email: 'john.doe@example.com',
        phone: '+1234567890',
        company: 'ABC Corp',
        jobTitle: 'Marketing Manager',
        country: 'United States',
        city: 'New York',
        postalCode: '10001',
        conversionType: 'LEAD',
        conversionValue: 100,
        conversionCurrency: 'USD',
        adNetwork: 'GOOGLE_SEARCH',
        device: 'MOBILE',
        createdTime: new Date().toISOString(),
      },
      {
        leadId: `ga_lead_${Date.now()}_2`,
        campaignId: '1234567890',
        adGroupId: '9876543210',
        keyword: 'lead management',
        gclid: `Cj0KCQiA${Date.now() + 1}`,
        firstName: 'Jane',
        lastName: 'Smith',
        email: 'jane.smith@example.com',
        phone: '+1234567891',
        company: 'XYZ Inc',
        jobTitle: 'Sales Director',
        country: 'United States',
        city: 'Los Angeles',
        postalCode: '90210',
        conversionType: 'LEAD',
        conversionValue: 150,
        conversionCurrency: 'USD',
        adNetwork: 'GOOGLE_SEARCH',
        device: 'DESKTOP',
        createdTime: new Date(Date.now() - 3600000).toISOString(),
      }
    ];

    return mockLeads;
  }

  /**
   * Generate a random state parameter for OAuth2
   */
  private generateState(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }
}

export const googleAdsAPI = new GoogleAdsAPI();
