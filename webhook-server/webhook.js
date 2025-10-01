// Express webhook server for Google Ads leads
import express from 'express';
import cors from 'cors';
import { createClient } from '@supabase/supabase-js';

const app = express();
const PORT = process.env.PORT || 3001;

// Supabase configuration
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://swnpdsbdfzitfvcmgbqv.supabase.co';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN3bnBkc2JkZnppdGZ2Y21nYnF2Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1ODYwNjQ0MiwiZXhwIjoyMDc0MTgyNDQyfQ.6-eiZNPSsZKJaLGFvNovRgeheWO9v0R0hDPPB_i4BFo'

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

// Middleware
app.use(cors());
app.use(express.json());

// Google Ads API configuration
const GOOGLE_ADS_DEVELOPER_TOKEN = process.env.GOOGLE_ADS_DEVELOPER_TOKEN || process.env.VITE_GOOGLE_ADS_DEVELOPER_TOKEN || 'VNxsPrTUdQsgW_Wv3T07kw';

// Google Ads API functions
class GoogleAdsAPI {
  static async getAccounts(accessToken) {
    try {
      console.log('🔍 Backend: Fetching Google Ads accounts...');
      console.log('🔑 Backend: Developer token configured:', !!GOOGLE_ADS_DEVELOPER_TOKEN);
      console.log('🔑 Backend: Access token length:', accessToken?.length || 0);
      
      if (!GOOGLE_ADS_DEVELOPER_TOKEN) {
        throw new Error('Google Ads developer token is not configured');
      }
      
      // Use only API version v21
      console.log('🔄 Backend: Using API version v21...');
      
      const response = await fetch(
        `https://googleads.googleapis.com/v21/customers:listAccessibleCustomers`,
        {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'developer-token': GOOGLE_ADS_DEVELOPER_TOKEN,
          },
        }
      );

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to fetch accessible customers with API version v21. Status: ${response.status}, Error: ${errorText}`);
      }

      console.log('📡 Backend: API response status:', response.status);

      const data = await response.json();
      const customerIds = data.resourceNames?.map((name) => 
        name.replace('customers/', '')
      ) || [];

      console.log('📊 Backend: Found', customerIds.length, 'customer IDs');

      // Get detailed account information for each customer using API version v21
      const accounts = [];
      for (const customerId of customerIds) {
        try {
          const account = await this.getAccountDetails(accessToken, customerId, 'v21');
          if (account) {
            accounts.push(account);
          }
        } catch (error) {
          console.warn(`Backend: Failed to fetch details for customer ${customerId}:`, error);
        }
      }

      console.log('✅ Backend: Successfully fetched', accounts.length, 'accounts');
      return accounts;
    } catch (error) {
      console.error('❌ Backend: Error fetching Google Ads accounts:', error);
      throw error;
    }
  }

  static async getAccountDetails(accessToken, customerId, apiVersion = 'v21') {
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

    console.log(`🔍 Backend: Fetching details for customer ${customerId} using API version ${apiVersion}`);

    const response = await fetch(
      `https://googleads.googleapis.com/${apiVersion}/customers/${customerId}/googleAds:search`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'developer-token': GOOGLE_ADS_DEVELOPER_TOKEN,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query }),
      }
    );

    if (!response.ok) {
      console.log(`❌ Backend: Failed to fetch details for customer ${customerId} with API version ${apiVersion}, status: ${response.status}`);
      return null;
    }

    const data = await response.json();
    const result = data.results?.[0]?.customer;

    if (!result) {
      console.log(`❌ Backend: No customer data found for customer ${customerId}`);
      return null;
    }

    console.log(`✅ Backend: Successfully fetched details for customer ${customerId}:`, {
      id: result.id,
      name: result.descriptiveName,
      currency: result.currencyCode
    });

    return {
      customerId: result.id.toString(),
      descriptiveName: result.descriptiveName || '',
      currencyCode: result.currencyCode || 'USD',
      timeZone: result.timeZone || 'America/New_York',
      manager: result.manager || false,
    };
  }

  static async getLeads(accessToken, customerId, startDate, endDate) {
    try {
      const defaultStartDate = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const defaultEndDate = endDate || new Date().toISOString().split('T')[0];

      console.log('🔍 Backend: Fetching REAL leads from Google Ads account...');
      console.log('📊 Customer ID:', customerId);
      console.log('📅 Date range:', defaultStartDate, 'to', defaultEndDate);

      // Use only API version v21
      console.log('🔄 Backend: Using API version v21 for customer', customerId);

      // Try to fetch real conversion data first
      console.log('📊 Backend: Fetching real conversion data...');
      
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
        `https://googleads.googleapis.com/v21/customers/${customerId}/googleAds:search`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${accessToken}`,
            'developer-token': GOOGLE_ADS_DEVELOPER_TOKEN,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query: conversionQuery
          }),
        }
      );

      let leads = [];

      if (conversionResponse.ok) {
        const conversionData = await conversionResponse.json();
        const conversions = conversionData.results || [];
        
        console.log('📊 Backend: Found', conversions.length, 'conversion actions');
        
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

          console.log('📊 Backend: Fetching conversion performance data...');
          
          const performanceResponse = await fetch(
            `https://googleads.googleapis.com/v21/customers/${customerId}/googleAds:search`,
            {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${accessToken}`,
                'developer-token': GOOGLE_ADS_DEVELOPER_TOKEN,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                query: performanceQuery
              }),
            }
          );

          if (performanceResponse.ok) {
            const performanceData = await performanceResponse.json();
            const performanceResults = performanceData.results || [];
            
            console.log('📊 Backend: Found', performanceResults.length, 'conversion records');
            
            leads = performanceResults.map((result, index) => {
              const lead = {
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
              
              console.log(`✅ Backend: Created conversion lead ${index + 1}:`, {
                leadId: lead.leadId,
                campaignId: lead.campaignId,
                campaignName: result.campaign?.name || 'Unknown',
                conversionAction: result.conversionAction?.name || 'Unknown',
                conversions: result.metrics?.conversions || 0,
                conversionValue: result.metrics?.conversionsValue || 0,
                date: result.segments?.date || 'Unknown'
              });
              
              return lead;
            });
          } else {
            console.log('❌ Backend: Failed to fetch conversion performance data');
            leads = [];
          }
        } else {
          console.log('❌ Backend: No conversion actions found - this account may not have conversions set up');
          leads = [];
        }
      } else {
        console.log('❌ Backend: Failed to fetch conversion actions');
        leads = [];
      }

      console.log('🎉 Backend: Successfully fetched', leads.length, 'real leads from Google Ads account!');
      return leads;
    } catch (error) {
      console.error('❌ Backend: Error fetching leads from Google Ads API:', error);
      return [];
    }
  }
}

// Lead validation and transformation utilities
class LeadValidator {
  static validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  static validatePhone(phone) {
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length >= 10 && cleaned.length <= 15;
  }

  static cleanPhone(phone) {
    return phone.replace(/\D/g, '');
  }

  static validateRequired(field) {
    return field !== null && field !== undefined && field !== '';
  }

  static sanitizeString(str) {
    return str.trim().replace(/[<>]/g, '');
  }

  static generateLeadId() {
    return `google_ads_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
  }
}

class LeadTransformer {
  static transformGoogleAdsLead(lead) {
    const leadId = LeadValidator.generateLeadId();
    
    const firstName = this.extractFirstName(lead);
    const lastName = this.extractLastName(lead);
    const email = this.extractEmail(lead);
    const phone = this.extractPhone(lead);
    const company = this.extractCompany(lead);
    const address = this.extractAddress(lead);
    
    const leadData = {
      id: leadId,
      first_name: firstName,
      last_name: lastName,
      full_name: this.buildFullName(firstName, lastName),
      email: email,
      phone: phone,
      mobile: phone,
      company: company,
      title: lead.jobTitle || lead.title,
      website: lead.website,
      street: address.street,
      city: address.city,
      state: address.state,
      postal_code: address.postalCode,
      country: address.country,
      industry: lead.industry,
      lead_source: lead.leadSource || 'Google Ads',
      status: this.mapLeadStatus(lead.leadStatus),
      priority: this.mapPriority(lead),
      web_page: lead.website,
      activity_time: new Date().toISOString(),
      currency: 'USD',
      private: false,
      email_opt_out: false,
      fax: lead.fax,
      secondary_email: lead.email,
      skype_id: lead.skypeId,
      twitter: lead.twitter,
      salutation: this.determineSalutation(firstName),
    };

    return this.cleanLeadData(leadData);
  }

  static extractFirstName(lead) {
    if (lead.firstName) return LeadValidator.sanitizeString(lead.firstName);
    if (lead.fullName) {
      const parts = lead.fullName.split(' ');
      return parts[0] || undefined;
    }
    return undefined;
  }

  static extractLastName(lead) {
    if (lead.lastName) return LeadValidator.sanitizeString(lead.lastName);
    if (lead.fullName) {
      const parts = lead.fullName.split(' ');
      return parts.slice(1).join(' ') || undefined;
    }
    return undefined;
  }

  static extractEmail(lead) {
    if (lead.email && LeadValidator.validateEmail(lead.email)) {
      return LeadValidator.sanitizeString(lead.email);
    }
    return undefined;
  }

  static extractPhone(lead) {
    const phone = lead.phone || lead.mobile || lead.workPhone;
    if (phone && LeadValidator.validatePhone(phone)) {
      return LeadValidator.cleanPhone(phone);
    }
    return undefined;
  }

  static extractCompany(lead) {
    if (lead.company) return LeadValidator.sanitizeString(lead.company);
    return undefined;
  }

  static extractAddress(lead) {
    return {
      street: lead.address ? LeadValidator.sanitizeString(lead.address) : undefined,
      city: lead.city ? LeadValidator.sanitizeString(lead.city) : undefined,
      state: lead.state ? LeadValidator.sanitizeString(lead.state) : undefined,
      postalCode: lead.postalCode ? LeadValidator.sanitizeString(lead.postalCode) : undefined,
      country: lead.country ? LeadValidator.sanitizeString(lead.country) : undefined,
    };
  }

  static buildFullName(firstName, lastName) {
    const fullName = `${firstName || ''} ${lastName || ''}`.trim();
    return fullName || undefined;
  }

  static mapLeadStatus(status) {
    const statusMap = {
      'new': 'Not Contacted',
      'contacted': 'Contacted',
      'qualified': 'Qualified',
      'unqualified': 'Unqualified',
      'junk': 'Junk Lead',
      'lost': 'Lost Lead',
    };
    return statusMap[status?.toLowerCase() || ''] || 'Not Contacted';
  }

  static mapPriority(lead) {
    if (lead.budget && lead.budget.toLowerCase().includes('urgent')) return 'Urgent';
    return 'Normal';
  }

  static determineSalutation(firstName) {
    if (firstName) return 'Mr.';
    return undefined;
  }

  static cleanLeadData(leadData) {
    return Object.fromEntries(
      Object.entries(leadData).filter(([_, value]) => 
        value !== null && value !== undefined && value !== ''
      )
    );
  }
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Google Ads Webhook Server is running',
    timestamp: new Date().toISOString()
  });
});

// Debug endpoint to check Google Ads configuration
app.get('/debug/google-ads-config', (req, res) => {
  res.json({
    developerTokenConfigured: !!GOOGLE_ADS_DEVELOPER_TOKEN,
    developerTokenLength: GOOGLE_ADS_DEVELOPER_TOKEN?.length || 0,
    developerTokenPreview: GOOGLE_ADS_DEVELOPER_TOKEN ? `${GOOGLE_ADS_DEVELOPER_TOKEN.substring(0, 8)}...` : 'Not configured',
    timestamp: new Date().toISOString()
  });
});

// Endpoint to fetch Google Ads leads (backend processing)
app.post('/api/google-ads/fetch-leads', async (req, res) => {
  try {
    const { accessToken, customerId, startDate, endDate } = req.body;

    if (!accessToken || !customerId) {
      return res.status(400).json({ error: 'Access token and customer ID are required' });
    }

    console.log('🔄 Backend: Processing Google Ads leads fetch request...');
    console.log('📊 Customer ID:', customerId);
    console.log('📅 Date range:', startDate || 'default', 'to', endDate || 'default');

    // Fetch leads from Google Ads API
    const leads = await GoogleAdsAPI.getLeads(accessToken, customerId, startDate, endDate);

    console.log('✅ Backend: Successfully fetched', leads.length, 'leads');
    res.json({ 
      success: true, 
      leads: leads,
      count: leads.length,
      message: `Successfully fetched ${leads.length} leads`
    });

  } catch (error) {
    console.error('❌ Backend: Error in fetch-leads endpoint:', error);
    res.status(500).json({ error: error.message });
  }
});

// Endpoint to fetch Google Ads accounts (backend processing)
app.post('/api/google-ads/fetch-accounts', async (req, res) => {
  try {
    const { accessToken, userId } = req.body;

    if (!accessToken || !userId) {
      return res.status(400).json({ error: 'Access token and user ID are required' });
    }

    console.log('🔄 Backend: Processing Google Ads account fetch request...');
    console.log('👤 User ID:', userId);

    // Fetch Google Ads accounts
    const accounts = await GoogleAdsAPI.getAccounts(accessToken);

    if (accounts.length === 0) {
      return res.status(404).json({ error: 'No Google Ads accounts found' });
    }

    // Use the first account (or let user choose in the future)
    const selectedAccount = accounts[0];
    console.log('📊 Backend: Selected account:', selectedAccount);

    // Update the pending account in database
    const { error: updateError } = await supabase
      .from('ad_accounts')
      .update({
        account_id: selectedAccount.customerId,
        account_name: selectedAccount.descriptiveName,
        platform_data: {
          customer_id: selectedAccount.customerId,
          currency: selectedAccount.currencyCode,
          timezone: selectedAccount.timeZone,
          manager: selectedAccount.manager,
          status: 'active',
          accounts_fetched: true
        }
      })
      .eq('user_id', userId)
      .eq('platform', 'google_ads')
      .eq('account_id', 'pending');

    if (updateError) {
      console.error('❌ Backend: Database update error:', updateError);
      return res.status(500).json({ error: 'Failed to update account in database' });
    }

    console.log('✅ Backend: Successfully updated account in database');
    res.json({ 
      success: true, 
      account: selectedAccount,
      message: 'Account details fetched and updated successfully'
    });

  } catch (error) {
    console.error('❌ Backend: Error in fetch-accounts endpoint:', error);
    res.status(500).json({ error: error.message });
  }
});

// Google Ads webhook endpoint
app.post('/webhook/google-ads', async (req, res) => {
  try {
    console.log('📥 Received Google Ads webhook:', JSON.stringify(req.body, null, 2));

    // Extract leads from various possible payload structures
    let leads = [];
    
    // Handle Google Ads Lead Form Extension format
    if (req.body.lead_id && req.body.user_column_data) {
      const googleAdsLead = {
        lead_id: req.body.lead_id,
        form_id: req.body.form_id,
        campaign_id: req.body.campaign_id,
        adgroup_id: req.body.adgroup_id,
        creative_id: req.body.creative_id,
        gcl_id: req.body.gcl_id,
        google_key: req.body.google_key,
        is_test: req.body.is_test,
        api_version: req.body.api_version,
        // Extract user data from user_column_data
        firstName: req.body.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ')[0],
        lastName: req.body.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ').slice(1).join(' '),
        email: req.body.user_column_data.find(col => col.column_id === 'EMAIL')?.string_value,
        phone: req.body.user_column_data.find(col => col.column_id === 'PHONE_NUMBER')?.string_value,
        city: req.body.user_column_data.find(col => col.column_id === 'CITY')?.string_value,
        company: req.body.user_column_data.find(col => col.column_name === 'Company')?.string_value,
        jobTitle: req.body.user_column_data.find(col => col.column_name === 'Job Title')?.string_value,
        leadSource: 'Google Ads Lead Form',
        campaignId: req.body.campaign_id,
        adgroupId: req.body.adgroup_id,
        creativeId: req.body.creative_id,
        gclid: req.body.gcl_id
      };
      leads = [googleAdsLead];
    }
    // Handle other formats
    else if (req.body.leads) {
      leads = req.body.leads;
    } else if (req.body.lead) {
      leads = [req.body.lead];
    } else if (req.body.data) {
      leads = req.body.data;
    } else if (req.body.conversionData) {
      leads = [req.body.conversionData];
    } else if (req.body.formData) {
      leads = [req.body.formData];
    }
    
    if (leads.length === 0) {
      return res.status(400).json({
        error: 'No leads found in payload',
        message: 'Payload must contain leads, lead, data, conversionData, or formData'
      });
    }

    const processedLeads = [];
    const errors = [];

    // Process each lead
    for (const lead of leads) {
      try {
        // Validate required fields
        if (!LeadValidator.validateRequired(lead.email) && !LeadValidator.validateRequired(lead.phone)) {
          throw new Error('Lead must have either email or phone number');
        }

        // Transform the lead data
        const transformedLead = LeadTransformer.transformGoogleAdsLead(lead);
        
        // Insert into database
        const { data, error } = await supabase
          .from('leads')
          .insert(transformedLead)
          .select()
          .single();

        if (error) {
          throw new Error(`Database error: ${error.message}`);
        }

        console.log('✅ Successfully inserted lead:', data.id);
        processedLeads.push({
          id: data.id,
          email: data.email,
          firstName: data.first_name,
          lastName: data.last_name,
          company: data.company,
          leadSource: data.lead_source
        });

      } catch (error) {
        console.error('❌ Error processing lead:', error);
        errors.push({
          lead: lead,
          error: error.message
        });
      }
    }

    const result = {
      message: 'Webhook processed successfully',
      processedLeads: processedLeads.length,
      errors: errors.length,
      details: {
        processed: processedLeads,
        errors: errors
      }
    };

    console.log('📊 Webhook result:', result);
    res.json(result);

  } catch (error) {
    console.error('💥 Webhook error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error.message
    });
  }
});

// Test endpoint
app.post('/webhook/test', async (req, res) => {
  const testPayload = {
    lead: {
      firstName: 'Test',
      lastName: 'User',
      email: `test.${Date.now()}@example.com`,
      phone: `+1${Math.floor(Math.random() * 9000000000) + 1000000000}`,
      company: `Test Company ${Date.now()}`,
      jobTitle: 'Test Manager',
      city: 'Test City',
      state: 'TS',
      country: 'USA',
      industry: 'Technology',
      leadSource: 'Google Ads Test'
    }
  };

  console.log('🧪 Running test webhook with payload:', testPayload);
  
  // Simulate the webhook processing
  req.body = testPayload;
  
  // Call the main webhook handler
  const originalUrl = req.url;
  req.url = '/webhook/google-ads';
  
  // Create a mock response to capture the result
  const mockRes = {
    status: (code) => ({ json: (data) => res.json({ testResult: data, statusCode: code }) })
  };
  
  // Process the test
  try {
    const transformedLead = LeadTransformer.transformGoogleAdsLead(testPayload.lead);
    
    const { data, error } = await supabase
      .from('leads')
      .insert(transformedLead)
      .select()
      .single();

    if (error) {
      throw new Error(`Database error: ${error.message}`);
    }

    res.json({
      message: 'Test webhook successful',
      testData: testPayload,
      insertedLead: data
    });
  } catch (error) {
    res.status(500).json({
      error: 'Test webhook failed',
      message: error.message
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log('🚀 Google Ads Webhook Server Started');
  console.log('=====================================');
  console.log(`Port: ${PORT}`);
  console.log(`Health Check: http://localhost:${PORT}/health`);
  console.log(`Debug Config: http://localhost:${PORT}/debug/google-ads-config`);
  console.log(`Webhook URL: http://localhost:${PORT}/webhook/google-ads`);
  console.log(`Test URL: http://localhost:${PORT}/webhook/test`);
  console.log('=====================================');
  console.log('✅ Server is ready to receive Google Ads webhooks!');
});
