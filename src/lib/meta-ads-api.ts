// Meta Ads API Integration Service
// This service handles OAuth2 authentication and API calls to Meta Ads (Facebook & Instagram)

export interface MetaAdsAccount {
  accountId: string;
  accountName: string;
  currency: string;
  timezone: string;
  businessId: string;
  accountType: string;
}

export interface MetaAdsLead {
  leadId: string;
  campaignId: string;
  adSetId: string;
  adId: string;
  formId: string;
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

export interface MetaAdsCampaign {
  campaignId: string;
  campaignName: string;
  status: string;
  objective: string;
  budgetAmount: number;
  budgetType: string;
  startTime: string;
  stopTime: string;
}

class MetaAdsAPI {
  private clientId: string;
  private clientSecret: string;
  private redirectUri: string;

  constructor() {
    // These should be environment variables in production
    this.clientId = import.meta.env.VITE_META_ADS_CLIENT_ID || '';
    this.clientSecret = import.meta.env.VITE_META_ADS_CLIENT_SECRET || '';
    this.redirectUri = `${window.location.origin}/integrations/meta-ads/callback`;
    
    // Check if required credentials are present
    if (!this.clientId || !this.clientSecret) {
      console.error('Meta Ads API credentials not configured');
    }
  }

  /**
   * Generate Meta OAuth2 authorization URL
   */
  generateAuthUrl(): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'public_profile,email,ads_management,ads_read,leads_retrieval,business_management',
      state: this.generateState()
    });

    return `https://www.facebook.com/v18.0/dialog/oauth?${params.toString()}`;
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(code: string): Promise<{
    access_token: string;
    token_type: string;
    expires_in: number;
  }> {
    const response = await fetch('https://graph.facebook.com/v18.0/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.redirectUri,
        code: code,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to exchange code for tokens: ${errorData.error?.message || 'Unknown error'}`);
    }

    return await response.json();
  }

  /**
   * Get long-lived access token
   */
  async getLongLivedToken(shortLivedToken: string): Promise<{
    access_token: string;
    token_type: string;
    expires_in: number;
  }> {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/oauth/access_token?grant_type=fb_exchange_token&client_id=${this.clientId}&client_secret=${this.clientSecret}&fb_exchange_token=${shortLivedToken}`
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to get long-lived token: ${errorData.error?.message || 'Unknown error'}`);
    }

    return await response.json();
  }

  /**
   * Get Meta Ads accounts for the authenticated user
   */
  async getAccounts(accessToken: string): Promise<MetaAdsAccount[]> {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/me/adaccounts?fields=id,name,currency,timezone_name,business&access_token=${accessToken}`
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch ad accounts: ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data?.map((account: any) => ({
      accountId: account.id,
      accountName: account.name,
      currency: account.currency,
      timezone: account.timezone_name,
      businessId: account.business?.id || '',
      accountType: 'BUSINESS'
    })) || [];
  }

  /**
   * Get campaigns for a specific account
   */
  async getCampaigns(accessToken: string, accountId: string): Promise<MetaAdsCampaign[]> {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/${accountId}/campaigns?fields=id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time&access_token=${accessToken}`
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch campaigns: ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data?.map((campaign: any) => ({
      campaignId: campaign.id,
      campaignName: campaign.name,
      status: campaign.status,
      objective: campaign.objective,
      budgetAmount: campaign.daily_budget ? campaign.daily_budget / 100 : campaign.lifetime_budget ? campaign.lifetime_budget / 100 : 0,
      budgetType: campaign.daily_budget ? 'DAILY' : 'LIFETIME',
      startTime: campaign.start_time || '',
      stopTime: campaign.stop_time || ''
    })) || [];
  }

  /**
   * Get lead form submissions (conversions) for a specific account
   * Note: This requires proper lead form setup in Meta Ads Manager
   */
  async getLeads(_accessToken: string, _accountId: string, _startDate?: string, _endDate?: string): Promise<MetaAdsLead[]> {
    // For now, return mock data since lead form submissions require
    // proper lead form setup in Meta Ads Manager
    // In production, you would query the leads endpoint
    
    const mockLeads: MetaAdsLead[] = [
      {
        leadId: `fb_lead_${Date.now()}_1`,
        campaignId: '1234567890',
        adSetId: '9876543210',
        adId: '5555555555',
        formId: '1111111111',
        firstName: 'Sarah',
        lastName: 'Johnson',
        email: 'sarah.johnson@example.com',
        phone: '+1234567890',
        company: 'Tech Solutions Inc',
        jobTitle: 'Marketing Director',
        country: 'United States',
        city: 'San Francisco',
        postalCode: '94105',
        conversionType: 'LEAD',
        conversionValue: 200,
        conversionCurrency: 'USD',
        adNetwork: 'FACEBOOK_FEED',
        device: 'MOBILE',
        createdTime: new Date().toISOString(),
      },
      {
        leadId: `fb_lead_${Date.now()}_2`,
        campaignId: '1234567890',
        adSetId: '9876543210',
        adId: '5555555555',
        formId: '1111111111',
        firstName: 'Mike',
        lastName: 'Chen',
        email: 'mike.chen@example.com',
        phone: '+1234567891',
        company: 'Digital Marketing Co',
        jobTitle: 'CEO',
        country: 'United States',
        city: 'New York',
        postalCode: '10001',
        conversionType: 'LEAD',
        conversionValue: 300,
        conversionCurrency: 'USD',
        adNetwork: 'INSTAGRAM_FEED',
        device: 'DESKTOP',
        createdTime: new Date(Date.now() - 1800000).toISOString(),
      }
    ];

    return mockLeads;
  }

  /**
   * Get lead forms for a specific account
   */
  async getLeadForms(accessToken: string, accountId: string): Promise<any[]> {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/${accountId}/leadgen_forms?fields=id,name,status&access_token=${accessToken}`
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch lead forms: ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Generate a random state parameter for OAuth2
   */
  private generateState(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }
}

export const metaAdsAPI = new MetaAdsAPI();
