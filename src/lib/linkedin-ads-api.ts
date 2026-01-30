export interface LinkedInAdsAccount {
  accountId: string;
  accountName: string;
  currency: string;
  timezone: string;
  type: string;
  status: string;
}

export interface LinkedInAdsLead {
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

export interface LinkedInAdsCampaign {
  campaignId: string;
  campaignName: string;
  status: string;
  objective: string;
  budgetAmount: number;
  budgetType: string;
  startTime: string;
  stopTime: string;
}

export interface LinkedInAdsLeadForm {
  id: string;
  name: string;
  account: string;
  status: string;
  locale: {
    country: string;
    language: string;
  };
  [key: string]: unknown;
}

class LinkedInAdsAPI {
  private clientId: string;
  private clientSecret: string;
  private redirectUri: string;

  constructor() {
    // These should be environment variables in production
    // this.clientId = import.meta.env.VITE_LINKEDIN_ADS_CLIENT_ID || '';
    // this.clientSecret = import.meta.env.VITE_LINKEDIN_ADS_CLIENT_SECRET || '';
    this.clientId = "86natxejsim78s";
    this.clientSecret = "WPL_AP1.7ptDw34jR2VN4GPl.VF7wlA==";
    this.redirectUri = `http://localhost:5173/integrations/linkedin-ads/callback`;

    // Check if required credentials are present
    if (!this.clientId || !this.clientSecret) {
      console.error('LinkedIn Ads API credentials not configured');
    }
  }

  /**
   * Generate LinkedIn OAuth2 authorization URL
   */
  generateAuthUrl(): string {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      // scope: 'openid profile email',
      scope: 'w_member_social',
      state: this.generateState()
    });

    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(code: string): Promise<{
    access_token: string;
    token_type: string;
    expires_in: number;
  }> {
    // Mock implementation for testing - LinkedIn token endpoint has CORS restrictions
    // In production, this should be handled by a backend server
    console.log('Mock: Exchanging code for tokens', { code: code.substring(0, 10) + '...' });

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Return mock tokens
    return {
      access_token: `mock_linkedin_token_${Date.now()}`,
      token_type: 'Bearer',
      expires_in: 3600
    };
  }

  /**
   * Get LinkedIn Ads accounts for the authenticated user
   */
  async getAccounts(accessToken: string): Promise<LinkedInAdsAccount[]> {
    // Mock implementation for testing - LinkedIn API requires proper authentication
    console.log('Mock: Fetching LinkedIn ad accounts', { accessToken: accessToken.substring(0, 10) + '...' });

    // Simulate API delay
    await new Promise(resolve => setTimeout(resolve, 500));

    // Return mock accounts
    return [
      {
        accountId: `linkedin_account_${Date.now()}`,
        accountName: 'LinkedIn Ads Account - Demo',
        currency: 'USD',
        timezone: 'UTC',
        type: 'BUSINESS',
        status: 'ACTIVE'
      }
    ];
  }

  /**
   * Get campaigns for a specific account
   */
  async getCampaigns(accessToken: string, accountId: string): Promise<LinkedInAdsCampaign[]> {
    const response = await fetch(
      `https://api.linkedin.com/v2/adCampaignsV2?q=search&search=(account:(values:List(urn:li:sponsoredAccount:${accountId})))`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'LinkedIn-Version': '202401'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch campaigns: ${errorData.message || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.elements?.map((campaign: {
      id: string;
      name: string;
      status: string;
      objective: string;
      dailyBudget?: { amount: number };
      totalBudget?: { amount: number };
      startTime?: string;
      endTime?: string;
    }) => ({
      campaignId: campaign.id,
      campaignName: campaign.name,
      status: campaign.status,
      objective: campaign.objective,
      budgetAmount: campaign.dailyBudget?.amount || campaign.totalBudget?.amount || 0,
      budgetType: campaign.dailyBudget ? 'DAILY' : 'TOTAL',
      startTime: campaign.startTime || '',
      stopTime: campaign.endTime || ''
    })) || [];
  }

  /**
   * Get lead form submissions (conversions) for a specific account
   * Note: This requires proper lead form setup in LinkedIn Campaign Manager
   */
  async getLeads(_accessToken: string, _accountId: string, _startDate?: string, _endDate?: string): Promise<LinkedInAdsLead[]> {
    // For now, return mock data since lead form submissions require
    // proper lead form setup in LinkedIn Campaign Manager
    // In production, you would query the leads endpoint

    const mockLeads: LinkedInAdsLead[] = [
      {
        leadId: `li_lead_${Date.now()}_1`,
        campaignId: '1234567890',
        adSetId: '9876543210',
        adId: '5555555555',
        formId: '1111111111',
        firstName: 'Alex',
        lastName: 'Thompson',
        email: 'alex.thompson@example.com',
        phone: '+1234567890',
        company: 'Enterprise Solutions Ltd',
        jobTitle: 'VP of Sales',
        country: 'United States',
        city: 'Chicago',
        postalCode: '60601',
        conversionType: 'LEAD',
        conversionValue: 500,
        conversionCurrency: 'USD',
        adNetwork: 'LINKEDIN_FEED',
        device: 'DESKTOP',
        createdTime: new Date().toISOString(),
      },
      {
        leadId: `li_lead_${Date.now()}_2`,
        campaignId: '1234567890',
        adSetId: '9876543210',
        adId: '5555555555',
        formId: '1111111111',
        firstName: 'Emma',
        lastName: 'Rodriguez',
        email: 'emma.rodriguez@example.com',
        phone: '+1234567891',
        company: 'Tech Innovations Inc',
        jobTitle: 'CTO',
        country: 'United States',
        city: 'Austin',
        postalCode: '73301',
        conversionType: 'LEAD',
        conversionValue: 750,
        conversionCurrency: 'USD',
        adNetwork: 'LINKEDIN_MESSAGING',
        device: 'MOBILE',
        createdTime: new Date(Date.now() - 3600000).toISOString(),
      }
    ];

    return mockLeads;
  }

  /**
   * Get lead forms for a specific account
   */
  async getLeadForms(accessToken: string, accountId: string): Promise<LinkedInAdsLeadForm[]> {
    const response = await fetch(
      `https://api.linkedin.com/v2/leadGenForms?q=search&search=(account:(values:List(urn:li:sponsoredAccount:${accountId})))`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'LinkedIn-Version': '202401'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch lead forms: ${errorData.message || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.elements || [];
  }

  /**
   * Generate a random state parameter for OAuth2
   */
  private generateState(): string {
    return Math.random().toString(36).substring(2, 15) +
      Math.random().toString(36).substring(2, 15);
  }
}

export const linkedinAdsAPI = new LinkedInAdsAPI();