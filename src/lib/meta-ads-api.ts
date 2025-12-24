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

interface FacebookAccount {
  id: string;
  name: string;
  currency: string;
  timezone_name: string;
  business: { id: string };
  account_type: string;
}

interface FacebookCampaign {
  id: string;
  name: string;
  status: string;
  objective: string;
  created_time: string;
}

interface FacebookLeadField {
  name: string;
  values: string[];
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
  private scope: string;

  constructor() {
    // These should be environment variables in production
    this.clientId = import.meta.env.VITE_META_ADS_CLIENT_ID || '';
    this.clientSecret = import.meta.env.VITE_META_ADS_CLIENT_SECRET || '';
    this.redirectUri = `${window.location.origin}/integrations/meta-ads/callback`;
    const defaultScopes = [
      'public_profile',
      'email',
      'leads_retrieval',
      'business_management',
      'pages_show_list',
      'pages_read_engagement'
    ];
    const envScopes = (import.meta.env.VITE_META_ADS_SCOPES as string | undefined)
      ?.split(',')
      .map(scope => scope.trim())
      .filter(Boolean);
    this.scope = (envScopes?.length ? envScopes : defaultScopes).join(',');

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
      scope: this.scope,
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
    return data.data?.map((account: FacebookAccount) => ({
      accountId: account.id,
      accountName: account.name,
      currency: account.currency,
      timezone: account.timezone_name,
      businessId: account.business?.id || '',
      accountType: 'BUSINESS'
    })) || [];
  }

  /**
   * Get Pages (accounts) for the authenticated user
   */
  async getPages(accessToken: string): Promise<Array<{ id: string; name: string; access_token: string }>> {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/me/accounts?fields=id,name,access_token,category&access_token=${accessToken}`
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Failed to fetch pages: ${errorData.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    return data.data || [];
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
    return data.data?.map((campaign: FacebookCampaign) => ({
      campaignId: campaign.id,
      campaignName: campaign.name,
      status: campaign.status,
      objective: campaign.objective,
      budgetAmount: (campaign as any).daily_budget ? (campaign as any).daily_budget / 100 : (campaign as any).lifetime_budget ? (campaign as any).lifetime_budget / 100 : 0,
      budgetType: (campaign as any).daily_budget ? 'DAILY' : 'LIFETIME',
      startTime: (campaign as any).start_time || '',
      stopTime: (campaign as any).stop_time || ''
    })) || [];
  }

  /**
   * Get lead form submissions (conversions) for a specific account
   * This method fetches REAL data from Facebook Lead Ads - no mock data
   */
  async getLeads(accessToken: string, accountId: string, startDate?: string, endDate?: string): Promise<MetaAdsLead[]> {
    try {
      const defaultStartDate = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const defaultEndDate = endDate || new Date().toISOString().split('T')[0];

      console.log('🔍 Fetching REAL Facebook Lead Ads data...');
      console.log('📊 Account ID:', accountId);
      console.log('📅 Date range:', defaultStartDate, 'to', defaultEndDate);

      // First, get all lead forms for this account
      console.log('\n1️⃣ Fetching Lead Forms...');
      const leadForms = await this.getLeadForms(accessToken, accountId);
      console.log('✅ Found', leadForms.length, 'lead forms');

      if (leadForms.length === 0) {
        console.log('⚠️ No lead forms found for this account');
        return [];
      }

      const allLeads: MetaAdsLead[] = [];

      // Fetch leads from each form
      for (const form of leadForms) {
        console.log(`\n2️⃣ Fetching leads from form: ${form.name} (${form.id})`);

        try {
          // Fetch leads from this specific form
          const formLeadsResponse = await fetch(
            `https://graph.facebook.com/v18.0/${form.id}/leads?fields=id,ad_id,form_id,created_time,field_data&access_token=${accessToken}`
          );

          if (!formLeadsResponse.ok) {
            const errorData = await formLeadsResponse.json();
            console.error(`❌ Failed to fetch leads from form ${form.id}:`, errorData.error?.message);
            continue;
          }

          const formLeadsData = await formLeadsResponse.json();
          const formLeads = formLeadsData.data || [];

          console.log(`✅ Found ${formLeads.length} leads in form ${form.name}`);

          // Transform each lead to MetaAdsLead format
          for (const lead of formLeads) {
            const fieldData = lead.field_data || [];
            const fields: Record<string, string> = {};

            fieldData.forEach((field: FacebookLeadField) => {
              if (field.values && field.values.length > 0) {
                fields[field.name] = field.values[0];
              }
            });

            const firstName = fields.full_name?.split(' ')[0] || fields.first_name || '';
            const lastName = fields.full_name?.split(' ').slice(1).join(' ') || fields.last_name || '';

            const metaLead: MetaAdsLead = {
              leadId: lead.id,
              campaignId: lead.ad_id || '',
              adSetId: '', // Not available in leadgen API
              adId: lead.ad_id || '',
              formId: lead.form_id || form.id,
              firstName: firstName,
              lastName: lastName,
              email: fields.email || '',
              phone: fields.phone_number || fields.phone || '',
              company: fields.company_name || fields.company || '',
              jobTitle: fields.job_title || fields.title || '',
              country: fields.country || '',
              city: fields.city || '',
              postalCode: fields.zip_code || fields.postal_code || '',
              conversionType: 'LEAD',
              conversionValue: 0, // Not available in leadgen API
              conversionCurrency: 'USD',
              adNetwork: 'FACEBOOK_FEED', // Default
              device: 'UNKNOWN', // Not available in leadgen API
              createdTime: lead.created_time
            };

            allLeads.push(metaLead);
          }

        } catch (error) {
          console.error(`❌ Error fetching leads from form ${form.id}:`, error);
        }
      }

      console.log(`\n🎉 Successfully fetched ${allLeads.length} total Facebook leads`);
      return allLeads;

    } catch (error) {
      console.error('❌ Error fetching Facebook leads:', error);
      return [];
    }
  }

  /**
   * Get lead forms for a specific account
   */
  async getLeadForms(accessToken: string, accountId: string): Promise<Array<{ id: string; name: string; status: string }>> {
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
   * Get all active forms in campaigns for a specific account
   * This method fetches all campaigns, then finds active campaigns with leadgen forms
   */
  async getActiveFormsInCampaigns(accessToken: string, accountId: string): Promise<Array<{
    campaignId: string;
    campaignName: string;
    campaignStatus: string;
    formId: string;
    formName: string;
    formStatus: string;
    adsetId: string;
    adsetName: string;
  }>> {
    try {
      console.log(`🔍 Fetching active forms in campaigns for account: ${accountId}`);

      // Step 1: Get all campaigns
      const campaigns = await this.getCampaigns(accessToken, accountId);
      console.log(`📊 Found ${campaigns.length} total campaigns`);

      // Step 2: Filter for active campaigns
      const activeCampaigns = campaigns.filter(c => c.status === 'ACTIVE');
      console.log(`✅ Found ${activeCampaigns.length} active campaigns`);

      const activeFormsInCampaigns: Array<{
        campaignId: string;
        campaignName: string;
        campaignStatus: string;
        formId: string;
        formName: string;
        formStatus: string;
        adsetId: string;
        adsetName: string;
      }> = [];

      // Step 3: For each active campaign, get its adsets and find leadgen forms
      for (const campaign of activeCampaigns) {
        try {
          console.log(`🔍 Checking campaign: ${campaign.campaignName} (${campaign.campaignId})`);

          // Get adsets for this campaign
          const adSetsResponse = await fetch(
            `https://graph.facebook.com/v18.0/${campaign.campaignId}/adsets?fields=id,name,leadgen_form_id&access_token=${accessToken}`
          );

          if (adSetsResponse.ok) {
            const adSetsData = await adSetsResponse.json();
            const adsets = adSetsData.data || [];

            console.log(`📋 Found ${adsets.length} adsets in campaign ${campaign.campaignName}`);

            // Check each adset for leadgen forms
            for (const adset of adsets) {
              if (adset.leadgen_form_id) {
                console.log(`🎯 Found leadgen form ${adset.leadgen_form_id} in adset ${adset.name}`);

                // Get form details
                try {
                  const formResponse = await fetch(
                    `https://graph.facebook.com/v18.0/${adset.leadgen_form_id}?fields=id,name,status&access_token=${accessToken}`
                  );

                  if (formResponse.ok) {
                    const formData = await formResponse.json();

                    activeFormsInCampaigns.push({
                      campaignId: campaign.campaignId,
                      campaignName: campaign.campaignName,
                      campaignStatus: campaign.status,
                      formId: adset.leadgen_form_id,
                      formName: formData.name || 'Unknown Form',
                      formStatus: formData.status || 'Unknown',
                      adsetId: adset.id,
                      adsetName: adset.name
                    });

                    console.log(`✅ Added form: ${formData.name} (${adset.leadgen_form_id})`);
                  }
                } catch (formError) {
                  console.error(`❌ Error fetching form details for ${adset.leadgen_form_id}:`, formError);
                }
              }
            }
          }
        } catch (campaignError) {
          console.error(`❌ Error processing campaign ${campaign.campaignId}:`, campaignError);
        }
      }

      console.log(`🎉 Found ${activeFormsInCampaigns.length} active forms in campaigns`);
      return activeFormsInCampaigns;

    } catch (error) {
      console.error('❌ Error fetching active forms in campaigns:', error);
      return [];
    }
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