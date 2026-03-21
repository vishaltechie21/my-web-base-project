import { MetaAdsLead, MetaAdsCampaign } from '../types/metaAds';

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

export class MetaAdsAPI {
  /**
   * Check if access token is expired or close to expiration
   */
  static checkTokenExpiration(accessToken: string, tokenExpiresAt?: string): {
    isExpired: boolean;
    daysUntilExpiry: number;
    shouldRefresh: boolean;
  } {
    if (!tokenExpiresAt) {
      return { isExpired: false, daysUntilExpiry: 999, shouldRefresh: false };
    }

    const expiresAt = new Date(tokenExpiresAt);
    const now = new Date();
    const daysUntilExpiry = Math.floor((expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    const isExpired = daysUntilExpiry <= 0;
    const shouldRefresh = daysUntilExpiry <= 7; // Refresh if less than 7 days


    return { isExpired, daysUntilExpiry, shouldRefresh };
  }

  /**
   * Refresh access token using refresh token
   */
  static async refreshAccessToken(refreshToken: string): Promise<{
    access_token: string;
    expires_in: number;
  }> {

    try {
      const response = await fetch('https://graph.facebook.com/v19.0/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'fb_exchange_token',
          client_id: process.env.META_ADS_CLIENT_ID || '',
          client_secret: process.env.META_ADS_CLIENT_SECRET || '',
          fb_exchange_token: refreshToken
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Token refresh failed: ${errorData.error?.message || response.statusText}`);
      }

      const data = await response.json();

      return data;
    } catch (error) {
      console.error('❌ Token refresh failed:', error);
      throw error;
    }
  }

  /**
   * Get Facebook Lead Ads campaigns
   */
  async getCampaigns(accessToken: string, accountId: string): Promise<MetaAdsCampaign[]> {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v19.0/${accountId}/campaigns?fields=id,name,status,objective,created_time,updated_time&access_token=${accessToken}`
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Failed to fetch campaigns: ${errorData.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      return (data.data || []).map((campaign: FacebookCampaign) => ({
        campaignId: campaign.id,
        name: campaign.name,
        status: campaign.status,
        objective: campaign.objective,
        createdTime: campaign.created_time,
        updatedTime: campaign.created_time // Use created_time as fallback
      }));
    } catch (error) {
      console.error('Error fetching Facebook campaigns:', error);
      return [];
    }
  }

  /**
   * Get lead form submissions (conversions) for a specific account
   * This method fetches REAL data from Facebook Lead Ads - no mock data
   */
  async getLeads(accessToken: string, accountId: string, startDate?: string, endDate?: string): Promise<MetaAdsLead[]> {
    try {
      const defaultStartDate = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const defaultEndDate = endDate || new Date().toISOString().split('T')[0];


      // First, get all lead forms for this account
      const leadForms = await this.getLeadForms(accessToken, accountId);

      if (leadForms.length === 0) {
        return [];
      }

      const allLeads: MetaAdsLead[] = [];

      // Fetch leads from each form
      for (const form of leadForms) {

        try {
          // Fetch leads from this specific form
          const formLeadsResponse = await fetch(
            `https://graph.facebook.com/v19.0/${form.id}/leads?fields=id,ad_id,form_id,created_time,field_data&access_token=${accessToken}`
          );

          if (!formLeadsResponse.ok) {
            const errorData = await formLeadsResponse.json();
            console.error(`❌ Failed to fetch leads from form ${form.id}:`, errorData.error?.message);
            continue;
          }

          const formLeadsData = await formLeadsResponse.json();
          const formLeads = formLeadsData.data || [];


          // Transform each lead to MetaAdsLead format
          for (const lead of formLeads) {
            const fieldData = lead.field_data || [];
            const fields: Record<string, string> = {};

            fieldData.forEach((field: FacebookLeadField) => {
              if (field.values && field.values.length > 0) {
                if (field.name && field.values[0]) {
                  fields[field.name] = field.values[0];
                }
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

      return allLeads;

    } catch (error) {
      console.error('❌ Error fetching Facebook leads:', error);
      return [];
    }
  }

  /**
   * Get campaign details including leadgen form ID
   */
  async getCampaignWithLeadgenForm(accessToken: string, campaignId: string): Promise<{
    campaign: MetaAdsCampaign;
    leadgenFormId: string | null;
  }> {
    try {
      // Get campaign details
      const response = await fetch(
        `https://graph.facebook.com/v19.0/${campaignId}?fields=id,name,status,objective,created_time&access_token=${accessToken}`
      );

      if (!response.ok) {
        throw new Error(`Failed to fetch campaign details: ${response.statusText}`);
      }

      const campaignData = await response.json();

      // Get ad sets for this campaign to find leadgen forms
      const adSetsResponse = await fetch(
        `https://graph.facebook.com/v19.0/${campaignId}/adsets?fields=id,name,leadgen_form_id&access_token=${accessToken}`
      );

      let leadgenFormId = null;
      if (adSetsResponse.ok) {
        const adSetsData = await adSetsResponse.json();
        const adSetWithForm = adSetsData.data?.find((adset: { leadgen_form_id?: string }) => adset.leadgen_form_id);
        leadgenFormId = adSetWithForm?.leadgen_form_id || null;
      }

      const campaign: MetaAdsCampaign = {
        campaignId: campaignData.id,
        name: campaignData.name,
        status: campaignData.status,
        objective: campaignData.objective,
        createdTime: campaignData.created_time,
        updatedTime: campaignData.created_time
      };

      return { campaign, leadgenFormId };

    } catch (error) {
      console.error('❌ Error getting campaign with leadgen form:', error);
      return {
        campaign: {
          campaignId: '',
          name: '',
          status: '',
          objective: '',
          createdTime: '',
          updatedTime: ''
        },
        leadgenFormId: null
      };
    }
  }

  /**
   * Monitor campaigns for new active campaigns with leadgen forms
   * Enhanced with resilient error handling to prevent system-wide failures
   */
  async monitorNewActiveCampaigns(accessToken: string, accountId: string): Promise<Array<{
    campaign: MetaAdsCampaign;
    leadgenFormId: string;
  }>> {
    try {

      // Get all campaigns with error handling
      const campaigns = await this.getCampaigns(accessToken, accountId);

      if (!campaigns || campaigns.length === 0) {
        return [];
      }

      // Filter for active campaigns
      const activeCampaigns = campaigns.filter(c => c.status === 'ACTIVE');

      const campaignsWithLeadgen: Array<{
        campaign: MetaAdsCampaign;
        leadgenFormId: string;
      }> = [];

      // Check each active campaign for leadgen forms
      for (const campaign of activeCampaigns) {
        try {
          const { leadgenFormId } = await this.getCampaignWithLeadgenForm(accessToken, campaign.campaignId);

          if (leadgenFormId) {
            campaignsWithLeadgen.push({
              campaign,
              leadgenFormId
            });
          }
        } catch (error) {
          console.error(`⚠️ Error checking campaign ${campaign.campaignId}:`, error);
          // Continue processing other campaigns instead of stopping
        }
      }

      return campaignsWithLeadgen;

    } catch (error) {
      console.error('❌ Error monitoring campaigns:', error);
      return [];
    }
  }

  /**
   * Get lead forms for a specific account
   * Enhanced with resilient error handling to prevent system-wide failures
   */
  async getLeadForms(accessToken: string, accountId: string): Promise<Array<{ id: string; name: string; status: string }>> {
    try {

      const response = await fetch(
        `https://graph.facebook.com/v19.0/${accountId}/leadgen_forms?fields=id,name,status&access_token=${accessToken}`
      );

      if (!response.ok) {
        const errorData = await response.json();
        const errorMessage = errorData.error?.message || 'Unknown error';

        // Log the error but don't throw - let the system continue
        console.error(`⚠️ Facebook API Error for account ${accountId}: ${errorMessage}`);

        // Return empty array instead of throwing to keep system running
        return [];
      }

      const data = await response.json();
      const forms = data.data || [];

      return forms;

    } catch (error) {
      // Catch any network or other errors
      console.error(`❌ Network/Connection error fetching lead forms for account ${accountId}:`, error);

      // Return empty array instead of throwing to keep system running
      return [];
    }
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

      // Step 1: Get all campaigns
      const campaigns = await this.getCampaigns(accessToken, accountId);

      // Step 2: Filter for active campaigns
      const activeCampaigns = campaigns.filter(c => c.status === 'ACTIVE');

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

          // Get adsets for this campaign
          const adSetsResponse = await fetch(
            `https://graph.facebook.com/v19.0/${campaign.campaignId}/adsets?fields=id,name,leadgen_form_id&access_token=${accessToken}`
          );

          if (adSetsResponse.ok) {
            const adSetsData = await adSetsResponse.json();
            const adsets = adSetsData.data || [];


            // Check each adset for leadgen forms
            for (const adset of adsets) {
              if (adset.leadgen_form_id) {

                // Get form details
                try {
                  const formResponse = await fetch(
                    `https://graph.facebook.com/v19.0/${adset.leadgen_form_id}?fields=id,name,status&access_token=${accessToken}`
                  );

                  if (formResponse.ok) {
                    const formData = await formResponse.json();

                    activeFormsInCampaigns.push({
                      campaignId: campaign.campaignId,
                      campaignName: campaign.name,
                      campaignStatus: campaign.status,
                      formId: adset.leadgen_form_id,
                      formName: formData.name || 'Unknown Form',
                      formStatus: formData.status || 'Unknown',
                      adsetId: adset.id,
                      adsetName: adset.name
                    });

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

      return activeFormsInCampaigns;

    } catch (error) {
      console.error('❌ Backend: Error fetching active forms in campaigns:', error);
      return [];
    }
  }
}
