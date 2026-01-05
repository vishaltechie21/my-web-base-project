/* ============================
   Interfaces
============================ */

export interface MetaPage {
  pageId: string;
  pageName: string;
  pageAccessToken: string;
  category?: string;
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

interface MetaLeadFieldData {
  name: string;
  values: string[];
}

interface MetaAdsTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
}

/* ============================
   Config
============================ */

const API_VERSION = 'v20.0';

/* ============================
   Meta Ads API Class
============================ */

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

    if (!this.clientId || !this.clientSecret || !this.configId) {
      console.error('❌ Missing Meta credentials in .env');
    }
  }

  /* ============================
     Auth URL
  ============================ */

  generateAuthUrl(): string {
    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: this.redirectUri,
      config_id: this.configId,
      // Added business_management — required for Business Manager-owned Pages
      scope: 'leads_retrieval,pages_show_list,pages_read_engagement,business_management',
      response_type: 'code',
      override_default_response_type: 'true',
      state: this.generateState(),
    });

    return `https://www.facebook.com/${API_VERSION}/dialog/oauth?${params.toString()}`;
  }

  /* ============================
     Token Exchange
  ============================ */

  async exchangeCodeForTokens(code: string): Promise<MetaAdsTokenResponse> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/oauth/access_token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.clientId,
          client_secret: this.clientSecret,
          redirect_uri: this.redirectUri,
          code,
        }),
      }
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || 'Token exchange failed');
    }

    return response.json();
  }

  async getLongLivedToken(shortLivedToken: string): Promise<MetaAdsTokenResponse> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${this.clientId}&client_secret=${this.clientSecret}&fb_exchange_token=${shortLivedToken}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || 'Long-lived token failed');
    }

    return response.json();
  }

  /* ============================
     Pages
  ============================ */

  async getPages(userAccessToken: string): Promise<MetaPage[]> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/me/accounts?fields=id,name,access_token,category&access_token=${userAccessToken}`
    );

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err.error?.message || 'Failed to fetch Pages');
    }

    const data = await response.json();

    if (!data.data || data.data.length === 0) {
      console.warn('⚠️ No Pages returned. Possible causes:');
      console.warn('   - Pages are owned by Business Manager → ensure "business_management" permission is granted.');
      console.warn('   - User has no admin Pages.');
      console.warn('   - Token missing required permissions.');
      return [];
    }

    return data.data.map((p: any) => ({
      pageId: p.id,
      pageName: p.name,
      pageAccessToken: p.access_token,
      category: p.category,
    }));
  }

  /* ============================
     Lead Forms
  ============================ */

  async getLeadForms(
    pageAccessToken: string,
    pageId: string
  ): Promise<Array<{ id: string; name: string }>> {
    const response = await fetch(
      `https://graph.facebook.com/${API_VERSION}/${pageId}/leadgen_forms?fields=id,name&access_token=${pageAccessToken}`
    );

    if (!response.ok) {
      console.warn('Failed to fetch lead forms for page:', pageId);
      return [];
    }

    const data = await response.json();
    return data.data || [];
  }

  /* ============================
     Leads (MAIN) - Enhanced with campaign & adset IDs
  ============================ */

  async getLeads(
    pageAccessToken: string,
    pageId: string
  ): Promise<MetaAdsLead[]> {
    const forms = await this.getLeadForms(pageAccessToken, pageId);
    if (!forms.length) return [];

    const allLeads: MetaAdsLead[] = [];

    for (const form of forms) {
      // Added campaign_id and adset_id (adgroup_id) to fields
      const response = await fetch(
        `https://graph.facebook.com/${API_VERSION}/${form.id}/leads?fields=id,created_time,ad_id,adset_id,campaign_id,field_data&access_token=${pageAccessToken}`
      );

      if (!response.ok) {
        console.warn(`Failed to fetch leads for form ${form.id}`);
        continue;
      }

      const data = await response.json();
      const leads = data.data || [];

      for (const lead of leads) {
        const fields: Record<string, string> = {};

        (lead.field_data || []).forEach((f: MetaLeadFieldData) => {
          if (f.values?.length) {
            const key = f.name.toLowerCase().replace(/\s+/g, '_');
            fields[key] = f.values[0];
          }
        });

        const fullName = fields.full_name || '';
        const [firstName = '', ...rest] = fullName.split(' ');
        const lastName = rest.join(' ');

        allLeads.push({
          leadId: lead.id,
          campaignId: lead.campaign_id || '',
          adSetId: lead.adset_id || '',
          adId: lead.ad_id || '',
          formId: form.id,
          firstName: firstName || fields.first_name || '',
          lastName: lastName || fields.last_name || '',
          email: fields.email || '',
          phone: fields.phone_number || fields.phone || '',
          company: fields.company_name || fields.company || '',
          jobTitle: fields.job_title || '',
          country: fields.country || '',
          city: fields.city || '',
          postalCode: fields.postal_code || fields.zip_code || '',
          conversionType: 'LEAD',
          conversionValue: 0,
          conversionCurrency: 'USD',
          adNetwork: 'FACEBOOK',
          device: 'UNKNOWN',
          createdTime: lead.created_time,
        });
      }
    }

    return allLeads;
  }

  /* ============================
     Utils
  ============================ */

  private generateState(): string {
    const array = new Uint32Array(4);
    window.crypto.getRandomValues(array);
    return Array.from(array, n => n.toString(36)).join('');
  }
}

export const metaAdsAPI = new MetaAdsAPI();