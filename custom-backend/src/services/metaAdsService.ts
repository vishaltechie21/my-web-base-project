import { MetaAdsLead, MetaAdsCampaign } from '../types/metaAds.js';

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
   * Get Facebook Lead Ads campaigns
   */
  async getCampaigns(accessToken: string, accountId: string): Promise<MetaAdsCampaign[]> {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v18.0/${accountId}/campaigns?fields=id,name,status,objective,created_time,updated_time&access_token=${accessToken}`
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

      console.log('🔍 Backend: Fetching REAL Facebook Lead Ads data...');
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
  async getLeadForms(accessToken: string, accountId: string): Promise<Array<{id: string; name: string; status: string}>> {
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
}
