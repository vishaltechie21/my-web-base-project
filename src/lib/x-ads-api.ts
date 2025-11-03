// X (Twitter) Ads API Integration Service
// This service handles OAuth2 authentication and API calls to X Ads

import { API_BASE_URL } from '../api';

export interface XAdsAccount {
  accountId: string;
  accountName: string;
  currency: string;
  timezone: string;
  type: string;
  status: string;
}

export interface XAdsLead {
  leadId: string;
  campaignId: string;
  adGroupId: string;
  adId: string;
  cardId: string;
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

export interface XAdsCampaign {
  campaignId: string;
  campaignName: string;
  status: string;
  objective: string;
  budgetAmount: number;
  budgetType: string;
  startTime: string;
  stopTime: string;
}

class XAdsAPI {
  private clientId: string;
  private clientSecret: string;
  private redirectUri: string;

  constructor() {
    // These should be environment variables in production
    this.clientId = import.meta.env.VITE_X_ADS_CLIENT_ID || '';
    this.clientSecret = import.meta.env.VITE_X_ADS_CLIENT_SECRET || '';
    this.redirectUri = `${window.location.origin}/integrations/x-ads/callback`;
    
    // Check if required credentials are present
    if (!this.clientId || !this.clientSecret) {
      console.error('X Ads API credentials not configured');
    }
  }

  /**
   * Generate X OAuth2 authorization URL
   */
  generateAuthUrl(): string {
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      scope: 'tweet.read users.read ads.read ads.write',
      state: this.generateState()
    });

    return `https://twitter.com/i/oauth2/authorize?${params.toString()}`;
  }

  /**
   * Exchange authorization code for tokens
   */
  // async exchangeCodeForTokens(code: string): Promise<{
  //   access_token: string;
  //   token_type: string;
  //   expires_in: number;
  //   refresh_token?: string;
  // }> {
  //   const response = await fetch('https://api.twitter.com/2/oauth2/token', {
  //     method: 'POST',
  //     headers: {
  //       'Content-Type': 'application/x-www-form-urlencoded',
  //       'Authorization': `Basic ${btoa(`${this.clientId}:${this.clientSecret}`)}`
  //     },
  //     body: new URLSearchParams({
  //       grant_type: 'authorization_code',
  //       code: code,
  //       redirect_uri: this.redirectUri,
  //       code_verifier: 'challenge' // In production, use PKCE
  //     }),
  //   });

  //   if (!response.ok) {
  //     const errorData = await response.json();
  //     throw new Error(`Failed to exchange code for tokens: ${errorData.error_description || 'Unknown error'}`);
  //   }

  //   return await response.json();


  // }



// Replace your current exchangeCodeForTokens with this version (calls backend proxy)
async exchangeCodeForTokens(code: string): Promise<{
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
}> {
  const verifier = sessionStorage.getItem('x_pkce_verifier') || '';
  if (!verifier) {
    throw new Error('Missing PKCE verifier. Please restart the authorization flow.');
  }

  const backendUrl = API_BASE_URL;

  const response = await fetch(`${backendUrl}/api/x-ads/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      redirect_uri: this.redirectUri,
      code_verifier: verifier,
      client_id: this.clientId,
    }),
  });

  if (!response.ok) {
    let detail = 'Unknown error';
    try {
      const data = await response.json();
      detail = data.error_description || data.error || JSON.stringify(data);
    } catch {
      detail = await response.text();
    }
    throw new Error(`Failed to exchange code for tokens: ${detail}`);
  }

  const tokens = await response.json();
  return tokens;
}




  /**
   * Get X Ads accounts for the authenticated user
   */
  async getAccounts(accessToken: string): Promise<XAdsAccount[]> {
    const response = await fetch(
      'https://ads-api.twitter.com/11/accounts',
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch ad accounts: ${errorData.detail || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data?.map((account: { id: string; name: string; currency?: string; timezone?: string; type?: string; status?: string }) => ({
      accountId: account.id,
      accountName: account.name,
      currency: account.currency || 'USD',
      timezone: account.timezone || 'UTC',
      type: account.type || 'BUSINESS',
      status: account.status || 'ACTIVE'
    })) || [];
  }

  /**
   * Get campaigns for a specific account
   */
  async getCampaigns(accessToken: string, accountId: string): Promise<XAdsCampaign[]> {
    const response = await fetch(
      `https://ads-api.twitter.com/11/accounts/${accountId}/campaigns`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch campaigns: ${errorData.detail || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data?.map((campaign: {
      id: string;
      name: string;
      entity_status: string;
      objective: string;
      total_budget_amount_local_micro: number;
      funding_instrument_id?: string;
      start_time?: string;
      end_time?: string;
    }) => ({
      campaignId: campaign.id,
      campaignName: campaign.name,
      status: campaign.entity_status,
      objective: campaign.objective,
      budgetAmount: campaign.total_budget_amount_local_micro / 1000000, // Convert from micro units
      budgetType: campaign.funding_instrument_id ? 'TOTAL' : 'DAILY',
      startTime: campaign.start_time || '',
      stopTime: campaign.end_time || ''
    })) || [];
  }

  /**
   * Get lead generation card submissions for a specific account
   * Note: This requires proper lead generation cards setup in X Ads Manager
   */
  async getLeads(_accessToken: string, _accountId: string, _startDate?: string, _endDate?: string): Promise<XAdsLead[]> {
    // For now, return mock data since lead generation card submissions require
    // proper lead generation cards setup in X Ads Manager
    // In production, you would query the leads endpoint
    
    const mockLeads: XAdsLead[] = [
      {
        leadId: `x_lead_${Date.now()}_1`,
        campaignId: '1234567890',
        adGroupId: '9876543210',
        adId: '5555555555',
        cardId: '1111111111',
        firstName: 'Jordan',
        lastName: 'Martinez',
        email: 'jordan.martinez@example.com',
        phone: '+1234567890',
        company: 'Digital Marketing Pro',
        jobTitle: 'Marketing Director',
        country: 'United States',
        city: 'Miami',
        postalCode: '33101',
        conversionType: 'LEAD',
        conversionValue: 300,
        conversionCurrency: 'USD',
        adNetwork: 'TWITTER_FEED',
        device: 'MOBILE',
        createdTime: new Date().toISOString(),
      },
      {
        leadId: `x_lead_${Date.now()}_2`,
        campaignId: '1234567890',
        adGroupId: '9876543210',
        adId: '5555555555',
        cardId: '1111111111',
        firstName: 'Casey',
        lastName: 'Johnson',
        email: 'casey.johnson@example.com',
        phone: '+1234567891',
        company: 'Tech Startup Inc',
        jobTitle: 'CEO',
        country: 'United States',
        city: 'Seattle',
        postalCode: '98101',
        conversionType: 'LEAD',
        conversionValue: 450,
        conversionCurrency: 'USD',
        adNetwork: 'TWITTER_SEARCH',
        device: 'DESKTOP',
        createdTime: new Date(Date.now() - 3600000).toISOString(),
      }
    ];

    return mockLeads;
  }

  /**
   * Get lead generation cards for a specific account
   */
  async getLeadGenerationCards(accessToken: string, accountId: string): Promise<any[]> {
    const response = await fetch(
      `https://ads-api.twitter.com/11/accounts/${accountId}/cards/lead_gen`,
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch lead generation cards: ${errorData.detail || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  /**
   * Get user's X profile information
   */
  async getUserProfile(accessToken: string): Promise<any> {
    const response = await fetch(
      'https://api.twitter.com/2/users/me',
      {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        }
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch user profile: ${errorData.detail || 'Unknown error'}`);
    }

    return await response.json();
  }

  /**
   * Generate a random state parameter for OAuth2
   */
  private generateState(): string {
    return Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15);
  }
}

export const xAdsAPI = new XAdsAPI();
