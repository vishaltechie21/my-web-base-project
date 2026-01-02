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

const API_VERSION = 'v20.0';

interface MetaLeadFieldData {
  name: string;
  values: string[];
}

interface MetaAdsTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
}

interface MetaAdsAccountRaw {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
  business?: { id: string };
}

interface MetaAdsCampaignRaw {
  id: string;
  name: string;
  status: string;
  objective: string;
  daily_budget?: number;
  lifetime_budget?: number;
  start_time?: string;
  stop_time?: string;
}

class MetaAdsAPI {
  private clientId: string;
  private clientSecret: string;
  private redirectUri: string;
  private configId: string;

  constructor() {
    this.clientId = import.meta.env.VITE_META_ADS_CLIENT_ID || '';
    this.clientSecret = import.meta.env.VITE_META_ADS_CLIENT_SECRET || '';
    this.redirectUri = `${window.location.origin}/integrations/meta-ads/callback`;
    this.configId = '2151780328983072';

    console.log('Meta Ads API Initialized');
    console.log('Client ID:', this.clientId ? 'Loaded' : 'MISSING');
    console.log('Redirect URI:', this.redirectUri);
    console.log('Config ID:', this.configId || 'MISSING ← WILL CAUSE "APP NOT AVAILABLE"');

    if (!this.clientId || !this.clientSecret || !this.configId) {
      console.error('Missing required Meta Ads credentials. Check .env:');
      console.error('  VITE_META_ADS_CLIENT_ID');
      console.error('  VITE_META_ADS_CLIENT_SECRET');
    }
  }

  generateAuthUrl(): string {
    if (!this.configId) {
      throw new Error('Configuration ID is missing');
    }

    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      config_id: this.configId,
      scope: 'leads_retrieval,pages_show_list,pages_read_engagement,page_events',
      response_type: 'code',
      override_default_response_type: 'true',
      state: this.generateState(),
    });

    const url = `https://www.facebook.com/${API_VERSION}/dialog/oauth?${params.toString()}`;
    console.log('Auth URL:', url);
    return url;
  }

  async exchangeCodeForTokens(code: string): Promise<MetaAdsTokenResponse> {
    const response = await fetch(`https://graph.facebook.com/${API_VERSION}/oauth/access_token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.clientId,
        client_secret: this.clientSecret,
        redirect_uri: this.redirectUri,
        code,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Token exchange failed: ${err.error?.message || 'Unknown'}`);
    }

    return response.json();
  }

  async getLongLivedToken(shortLivedToken: string): Promise<MetaAdsTokenResponse> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${this.clientId}&client_secret=${this.clientSecret}&fb_exchange_token=${shortLivedToken}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Long-lived token failed: ${err.error?.message || 'Unknown'}`);
    }

    return response.json();
  }

  // Get user's Facebook Pages + Page access tokens
  async getPages(userAccessToken: string): Promise<Array<{ id: string; name: string; access_token: string }>> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/me/accounts?fields=id,name,access_token,category&access_token=${userAccessToken}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Failed to fetch Pages: ${err.error?.message || 'Unknown'}`);
    }

    const data = await response.json();
    return data.data || [];
  }

  // Get leadgen forms for a specific Page
  async getLeadForms(pageAccessToken: string, pageId: string): Promise<Array<{ id: string; name: string }>> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/${pageId}/leadgen_forms?fields=id,name&access_token=${pageAccessToken}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      console.warn(`No lead forms or error for Page ${pageId}: ${err.error?.message}`);
      return [];
    }

    const data = await response.json();
    return data.data || [];
  }

  // Main method: Fetch all leads from a Page
  async getLeads(pageAccessToken: string, pageId: string): Promise<MetaAdsLead[]> {
    console.log(`🔍 Fetching leads for Page ID: ${pageId}`);

    const forms = await this.getLeadForms(pageAccessToken, pageId);
    if (forms.length === 0) {
      console.log('⚠️ No lead forms found on this Page');
      return [];
    }

    console.log(`✅ Found ${forms.length} lead form(s)`);
    const allLeads: MetaAdsLead[] = [];

    for (const form of forms) {
      console.log(`   Fetching leads from form: ${form.name} (${form.id})`);

      const response = await fetch(
        `https://graph.facebook.com/${API_VERSION}/${form.id}/leads?fields=id,created_time,ad_id,field_data&access_token=${pageAccessToken}`
      );

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        console.error(`   Failed to fetch leads from form ${form.id}: ${err.error?.message}`);
        continue;
      }

      const data = await response.json();
      const leads = data.data || [];

      for (const lead of leads) {
        const fields: Record<string, string> = {};
        (lead.field_data || []).forEach((f: MetaLeadFieldData) => {
          if (f.values?.length) fields[f.name.toLowerCase().replace(/\s+/g, '_')] = f.values[0];
        });

        const fullName = fields['full_name'] || '';
        const nameParts = fullName.split(' ');
        const firstName = nameParts[0] || fields['first_name'] || '';
        const lastName = nameParts.slice(1).join(' ') || fields['last_name'] || '';

        allLeads.push({
          leadId: lead.id,
          campaignId: '',
          adSetId: '',
          adId: lead.ad_id || '',
          formId: form.id,
          firstName,
          lastName,
          email: fields['email'] || '',
          phone: fields['phone_number'] || fields['phone'] || '',
          company: fields['company_name'] || '',
          jobTitle: fields['job_title'] || '',
          country: fields['country'] || '',
          city: fields['city'] || '',
          postalCode: fields['zip_code'] || '',
          conversionType: 'LEAD',
          conversionValue: 0,
          conversionCurrency: 'USD',
          adNetwork: 'FACEBOOK',
          device: 'UNKNOWN',
          createdTime: lead.created_time,
        });
      }
    }

    console.log(`🎉 Successfully fetched ${allLeads.length} leads from Page ${pageId}`);
    return allLeads;
  }

  // Optional: Keep these if you need Ad Account features later
  async getAccounts(accessToken: string): Promise<MetaAdsAccount[]> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/me/adaccounts?fields=id,name,currency,timezone_name,business&access_token=${accessToken}`
    );
    if (!response.ok) throw new Error('Failed to fetch ad accounts');
    const data = await response.json();
    return data.data?.map((a: MetaAdsAccountRaw) => ({
      accountId: a.id,
      accountName: a.name,
      currency: a.currency,
      timezone: a.timezone_name,
      businessId: a.business?.id || '',
      accountType: 'BUSINESS',
    })) || [];
  }

  async getCampaigns(accessToken: string, accountId: string): Promise<MetaAdsCampaign[]> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/${accountId}/campaigns?fields=id,name,status,objective,daily_budget,lifetime_budget,start_time,stop_time&access_token=${accessToken}`
    );
    if (!response.ok) throw new Error('Failed to fetch campaigns');
    const data = await response.json();
    return data.data?.map((c: MetaAdsCampaignRaw) => ({
      campaignId: c.id,
      campaignName: c.name,
      status: c.status,
      objective: c.objective,
      budgetAmount: c.daily_budget ? c.daily_budget / 100 : c.lifetime_budget ? c.lifetime_budget / 100 : 0,
      budgetType: c.daily_budget ? 'DAILY' : 'LIFETIME',
      startTime: c.start_time || '',
      stopTime: c.stop_time || '',
    })) || [];
  }

  private generateState(): string {
    const array = new Uint32Array(4);
    window.crypto.getRandomValues(array);
    return Array.from(array, dec => dec.toString(36)).join('');
  }
}

export const metaAdsAPI = new MetaAdsAPI();