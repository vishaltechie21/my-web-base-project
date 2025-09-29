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
  console.log(`Webhook URL: http://localhost:${PORT}/webhook/google-ads`);
  console.log(`Test URL: http://localhost:${PORT}/webhook/test`);
  console.log('=====================================');
  console.log('✅ Server is ready to receive Google Ads webhooks!');
});
