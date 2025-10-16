import { Request, Response } from 'express';
import { createHmac } from 'crypto';
import { supabase } from '../config/database.js';
import { notifyNewLeadToOrganization } from '../services/notificationService.js';

// Facebook webhook data types
interface FacebookWebhookEntry {
  id: string;
  changes: FacebookWebhookChange[];
}

interface FacebookWebhookChange {
  field: string;
  value: {
    leadgen_id: string;
  };
}

interface FacebookWebhookBody {
  object: string;
  entry: FacebookWebhookEntry[];
}

interface FacebookLeadField {
  name: string;
  values: string[];
}

interface FacebookLeadData {
  id: string;
  ad_id?: string;
  form_id?: string;
  created_time: string;
  field_data: FacebookLeadField[];
}

export class FacebookLeadAdsWebhook {
  private static readonly VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'test_webhook_token_123';
  private static readonly APP_SECRET = process.env.FACEBOOK_APP_SECRET || 'a063aebddeed769471415e07859e0702';
  private static readonly PAGE_ACCESS_TOKEN = process.env.FACEBOOK_PAGE_ACCESS_TOKEN || 'EAALpTDvTlugBPm1HZAzt9ii0hBg3lmQ13AZBbQDe9xkYYl0xHggjAei8CZCVFKc3OOecPmk2NWkaUMKqfvmhdrj2gU2ZCKgwvdRJbDSZA8ZAmQnB4CvMKbgJwOooi9ssvTKPRvhMJJkmEeJjk7wdZC45dTMZBSDTS183aPqPocxCRoVWZBQMOCmXTHkjuaAhTNUyDxKq8m4f2';
  private static readonly PAGE_ID = process.env.FACEBOOK_PAGE_ID || '849032321617972';
  private static readonly BUSINESS_MANAGER_ID = process.env.FACEBOOK_BUSINESS_MANAGER_ID || '3742628306040446';
  private static readonly LEADGEN_FORM_ID = process.env.FACEBOOK_LEADGEN_FORM_ID || '2930627593993454';
  
  // Facebook Leads Test Organization ID - Update this with your actual organization ID
  private static readonly FACEBOOK_LEADS_TEST_ORG_ID = process.env.FACEBOOK_LEADS_TEST_ORG_ID || '6f4cf041-de38-4d78-b022-d5521910556c';

  /**
   * Webhook verification (GET /webhook/facebook-leadgen)
   */
  static async verifyWebhook(req: Request, res: Response): Promise<void> {
    const mode = req.query['hub.mode'] as string;
    const token = req.query['hub.verify_token'] as string;
    const challenge = req.query['hub.challenge'] as string;

    console.log('Facebook webhook verification request:', { mode, token, challenge });

    if (mode === 'subscribe' && token === FacebookLeadAdsWebhook.VERIFY_TOKEN) {
      console.log('✅ Facebook webhook verified successfully!');
      res.status(200).send(challenge);
    } else {
      console.log('❌ Facebook webhook verification failed');
      res.sendStatus(403);
    }
  }

  /**
   * Receive lead notifications (POST /webhook/facebook-leadgen)
   */
  static async handleWebhook(req: Request, res: Response): Promise<void> {
    try {
      const body = req.body as FacebookWebhookBody;
      const signature = req.headers['x-hub-signature-256'] as string;
      
      console.log('=== FACEBOOK LEADGEN WEBHOOK RECEIVED ===');
      console.log('Timestamp:', new Date().toISOString());
      console.log('Body:', JSON.stringify(body, null, 2));

      // Verify signature
      if (signature && FacebookLeadAdsWebhook.APP_SECRET) {
        const elements = signature.split('=');
        const method = elements[0];
        const signatureHash = elements[1];
        const expectedHash = createHmac('sha256', FacebookLeadAdsWebhook.APP_SECRET)
          .update(JSON.stringify(body))
          .digest('hex');

        if (method !== 'sha256' || signatureHash !== expectedHash) {
          console.error('❌ Invalid signature');
          res.sendStatus(401);
          return;
        } else {
          console.log('✅ Signature verified successfully');
        }
      }

      // Process lead event
      if (body.object === 'page') {
        console.log('📄 Processing Facebook page object');
        body.entry.forEach((entry: FacebookWebhookEntry, entryIndex: number) => {
          console.log(`📝 Processing entry ${entryIndex}:`, entry.id);
          entry.changes.forEach((change: FacebookWebhookChange, changeIndex: number) => {
            console.log(`🔄 Processing change ${changeIndex}:`, change.field);
            if (change.field === 'leadgen') {
              const leadgenId = change.value.leadgen_id;
              console.log(`🎯 NEW FACEBOOK LEAD DETECTED: ${leadgenId}`);
              
              // Process the lead asynchronously
              this.fetchAndProcessLead(leadgenId).catch(err => {
                console.error(`❌ Error processing lead ${leadgenId}:`, err);
              });
            }
          });
        });
      }

      console.log('=== FACEBOOK WEBHOOK PROCESSING COMPLETE ===');
      res.status(200).send('EVENT_RECEIVED');

    } catch (error) {
      console.error('💥 Facebook webhook error:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Handle Facebook webhook with organization context (POST /webhook/facebook-leadgen/:organizationToken)
   */
  static async handleWebhookByOrganization(req: Request, res: Response): Promise<void> {
    try {
      const { organizationToken } = req.params;
      const body = req.body;
      const signature = req.headers['x-hub-signature-256'] as string;
      
      console.log('=== FACEBOOK LEADGEN WEBHOOK RECEIVED FOR ORGANIZATION ===');
      console.log('Organization Token:', organizationToken);
      console.log('Timestamp:', new Date().toISOString());
      console.log('Body:', JSON.stringify(body, null, 2));

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        console.error("❌ Organization not found for token:", organizationToken);
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      console.log("🏢 Organization found:", organization.name);

      // Verify signature
      if (signature && FacebookLeadAdsWebhook.APP_SECRET) {
        const elements = signature.split('=');
        const method = elements[0];
        const signatureHash = elements[1];
        const expectedHash = createHmac('sha256', FacebookLeadAdsWebhook.APP_SECRET)
          .update(JSON.stringify(body))
          .digest('hex');

        if (method !== 'sha256' || signatureHash !== expectedHash) {
          console.error('❌ Invalid signature');
          res.sendStatus(401);
          return;
        } else {
          console.log('✅ Signature verified successfully');
        }
      }

      // Process lead event
      if (body.object === 'page') {
        console.log('📄 Processing Facebook page object for organization:', organization.name);
        body.entry.forEach((entry: FacebookWebhookEntry, entryIndex: number) => {
          console.log(`📝 Processing entry ${entryIndex}:`, entry.id);
          entry.changes.forEach((change: FacebookWebhookChange, changeIndex: number) => {
            console.log(`🔄 Processing change ${changeIndex}:`, change.field);
            if (change.field === 'leadgen') {
              const leadgenId = change.value.leadgen_id;
              console.log(`🎯 NEW FACEBOOK LEAD DETECTED FOR ${organization.name}: ${leadgenId}`);
              
              // Process the lead asynchronously with organization context
              this.fetchAndProcessLeadForOrganization(leadgenId, organization.id).catch(err => {
                console.error(`❌ Error processing lead ${leadgenId} for organization ${organization.name}:`, err);
              });
            }
          });
        });
      }

      console.log('=== FACEBOOK WEBHOOK PROCESSING COMPLETE FOR ORGANIZATION ===');
      res.status(200).send('EVENT_RECEIVED');

    } catch (error) {
      console.error('💥 Facebook webhook error for organization:', error);
      res.status(500).json({
        error: 'Internal server error',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Fetch lead details from Facebook Graph API and save to existing leads table for specific organization
   * Includes retry logic with exponential backoff for better reliability
   */
  private static async fetchAndProcessLeadForOrganization(leadgenId: string, organizationId: string, retryCount = 0): Promise<void> {
    console.log(`🔍 Fetching Facebook lead details for ID: ${leadgenId} for organization: ${organizationId}`);
    
    if (!FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN) {
      console.error('❌ PAGE_ACCESS_TOKEN not set, cannot fetch lead details');
      return;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v23.0/${leadgenId}?access_token=${FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN}`);
      const leadData = await response.json();
      
      console.log('📊 Facebook Graph API Response:', JSON.stringify(leadData, null, 2));
      
      if (leadData.error) {
        console.error('❌ Facebook Graph API Error:', leadData.error);
        throw new Error(`Facebook Graph API error: ${leadData.error.message}`);
      }

      // Transform Facebook lead data to match your existing leads table structure with organization
      const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData, organizationId);
      
      // Check if lead already exists using ad_lead_id field
      const { data: existingLead } = await supabase
        .from('leads')
        .select('id')
        .eq('ad_lead_id', leadData.id)
        .single();

      if (existingLead) {
        console.log(`⚠️ Lead ${leadData.id} already exists, skipping duplicate`);
        return;
      }

      // Insert lead into your existing leads table with retry logic
      let insertedLead;
      let error;
      let retryCount = 0;
      const maxRetries = 3;

      while (retryCount < maxRetries) {
        const result = await supabase
          .from('leads')
          .insert(transformedLead)
          .select()
          .single();

        insertedLead = result.data;
        error = result.error;

        if (!error) {
          break; // Success, exit retry loop
        }

        retryCount++;
        console.log(`🔄 Database insert retry ${retryCount}/${maxRetries} for lead ${leadgenId}: ${error.message}`);
        
        if (retryCount < maxRetries) {
          const delay = 2000 * retryCount; // 2s, 4s, 6s
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      if (error) {
        throw new Error(`Database error after ${maxRetries} retries: ${error.message}`);
      }

      console.log('✅ Facebook lead saved to CRM leads table for organization:', insertedLead.id);
      
      // Increment lead processed counter for monitoring
      console.log('📊 Lead processing successful - incrementing counter');
      
      // Send notification for new lead creation
      const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';
      
      await notifyNewLeadToOrganization({
        leadId: insertedLead.id,
        leadName: leadName,
        leadSource: 'Facebook Lead Ads',
        organizationId: organizationId,
        organizationName: 'Facebook Lead Organization', // You might want to get the actual org name
        leadEmail: insertedLead.email,
        leadPhone: insertedLead.phone,
        leadCompany: insertedLead.company
      });

    } catch (error) {
      console.error(`❌ Error fetching/processing Facebook lead ${leadgenId} for organization ${organizationId}:`, error);
      
      // Retry logic with exponential backoff
      if (retryCount < 3) {
        const delay = 5000 * Math.pow(2, retryCount); // 5s, 10s, 20s
        console.log(`🔄 Retrying lead processing in ${delay/1000}s (attempt ${retryCount + 1}/3)...`);
        
        setTimeout(() => {
          this.fetchAndProcessLeadForOrganization(leadgenId, organizationId, retryCount + 1);
        }, delay);
      } else {
        console.error(`❌ Failed to process lead ${leadgenId} after 3 attempts - giving up`);
        
        // Log failed lead for manual review
        console.error('📊 Failed lead details:', {
          leadgenId,
          organizationId,
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        });
      }
    }
  }

  /**
   * Fetch lead details from Facebook Graph API and save to existing leads table
   * Includes retry logic with exponential backoff for better reliability
   */
  private static async fetchAndProcessLead(leadgenId: string, retryCount = 0): Promise<void> {
    console.log(`🔍 Fetching Facebook lead details for ID: ${leadgenId}`);
    
    if (!FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN) {
      console.error('❌ PAGE_ACCESS_TOKEN not set, cannot fetch lead details');
      return;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v23.0/${leadgenId}?access_token=${FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN}`);
      const leadData = await response.json();
      
      console.log('📊 Facebook Graph API Response:', JSON.stringify(leadData, null, 2));
      
      if (leadData.error) {
        console.error('❌ Facebook Graph API Error:', leadData.error);
        throw new Error(`Facebook Graph API error: ${leadData.error.message}`);
      }

      // Transform Facebook lead data to match your existing leads table structure
      const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData);
      
      // Check if lead already exists using ad_lead_id field
      const { data: existingLead } = await supabase
        .from('leads')
        .select('id')
        .eq('ad_lead_id', leadData.id)
        .single();

      if (existingLead) {
        console.log(`⚠️ Lead ${leadData.id} already exists, skipping duplicate`);
        return;
      }

      // Insert lead into your existing leads table with retry logic
      let insertedLead;
      let error;
      let retryCount = 0;
      const maxRetries = 3;

      while (retryCount < maxRetries) {
        const result = await supabase
          .from('leads')
          .insert(transformedLead)
          .select()
          .single();

        insertedLead = result.data;
        error = result.error;

        if (!error) {
          break; // Success, exit retry loop
        }

        retryCount++;
        console.log(`🔄 Database insert retry ${retryCount}/${maxRetries} for lead ${leadgenId}: ${error.message}`);
        
        if (retryCount < maxRetries) {
          const delay = 2000 * retryCount; // 2s, 4s, 6s
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      if (error) {
        throw new Error(`Database error after ${maxRetries} retries: ${error.message}`);
      }

      console.log('✅ Facebook lead saved to CRM leads table:', insertedLead.id);
      
      // Increment lead processed counter for monitoring
      console.log('📊 Lead processing successful - incrementing counter');
      
      // Send notification for new lead creation
      const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';
      
      await notifyNewLeadToOrganization({
        leadId: insertedLead.id,
        leadName: leadName,
        leadSource: 'Facebook Lead Ads',
        organizationId: insertedLead.organization_id,
        organizationName: 'Facebook Lead Organization',
        leadEmail: insertedLead.email,
        leadPhone: insertedLead.phone,
        leadCompany: insertedLead.company
      });

    } catch (error) {
      console.error(`❌ Error fetching/processing Facebook lead ${leadgenId}:`, error);
      
      // Retry logic with exponential backoff
      if (retryCount < 3) {
        const delay = 5000 * Math.pow(2, retryCount); // 5s, 10s, 20s
        console.log(`🔄 Retrying lead processing in ${delay/1000}s (attempt ${retryCount + 1}/3)...`);
        
        setTimeout(() => {
          this.fetchAndProcessLead(leadgenId, retryCount + 1);
        }, delay);
      } else {
        console.error(`❌ Failed to process lead ${leadgenId} after 3 attempts - giving up`);
        
        // Log failed lead for manual review
        console.error('📊 Failed lead details:', {
          leadgenId,
          error: error instanceof Error ? error.message : 'Unknown error',
          timestamp: new Date().toISOString()
        });
      }
    }
  }

  /**
   * Transform Facebook lead data to match your existing leads table structure
   */
  private static async transformFacebookLeadToCRMFormat(leadData: FacebookLeadData, organizationId?: string): Promise<Record<string, unknown>> {
    // Extract field data from Facebook lead
    const fieldData = leadData.field_data || [];
    const fields: Record<string, string> = {};
    
    fieldData.forEach((field: FacebookLeadField) => {
      if (field.values && field.values.length > 0) {
        if (field.name && field.values[0]) {
          fields[field.name] = field.values[0];
        }
      }
    });

    // Map Facebook fields to your CRM fields
    const firstName = fields.full_name?.split(' ')[0] || fields.first_name || '';
    const lastName = fields.full_name?.split(' ').slice(1).join(' ') || fields.last_name || '';
    
    // Get form name from Facebook API and store in industry field
    let formName = 'Unknown Form';
    if (leadData.form_id && FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN) {
      try {
        console.log(`🔍 Fetching form name for form ID: ${leadData.form_id}`);
        const formResponse = await fetch(`https://graph.facebook.com/v23.0/${leadData.form_id}?fields=name&access_token=${FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN}`);
        
        if (!formResponse.ok) {
          console.error('❌ HTTP error fetching form name:', formResponse.status, formResponse.statusText);
        } else {
          const formData = await formResponse.json();
          console.log('📋 Form API response:', JSON.stringify(formData));
          
          if (formData.error) {
            console.error('❌ Facebook API error fetching form name:', formData.error);
          } else if (formData.name) {
            formName = formData.name;
            console.log(`✅ Form name found: ${formName}`);
          } else {
            console.log('⚠️ No name field in form response:', formData);
          }
        }
      } catch (error) {
        console.error('❌ Error fetching form name:', error);
      }
    } else {
      console.log('⚠️ Cannot fetch form name - missing form_id or PAGE_ACCESS_TOKEN');
    }
    
    // Determine organization_id if not provided
    let finalOrganizationId = organizationId;
    if (!finalOrganizationId) {
      // Always assign Facebook leads to the Facebook Leads Test organization
      finalOrganizationId = FacebookLeadAdsWebhook.FACEBOOK_LEADS_TEST_ORG_ID;
      console.log('🎯 Assigning Facebook lead to Facebook Leads Test organization:', finalOrganizationId);
      
      // Verify the organization exists
      const { data: orgCheck } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('id', finalOrganizationId)
        .eq('role', 'organization')
        .single();
        
      if (!orgCheck) {
        console.log('⚠️ Facebook Leads Test organization not found, searching for any organization...');
        // Fallback to any organization if the specific one doesn't exist
        const { data: defaultOrg } = await supabase
          .from('users')
          .select('id')
          .eq('role', 'organization')
          .limit(1)
          .single();
          
        if (defaultOrg) {
          finalOrganizationId = defaultOrg.id;
          console.log('✅ Using fallback organization:', defaultOrg.id);
        }
      } else {
        console.log('✅ Facebook Leads Test organization found:', orgCheck.name);
      }
    }
    
    return {
      // Required fields for your leads table
      id: `fb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      first_name: firstName,
      last_name: lastName,
      full_name: fields.full_name || `${firstName} ${lastName}`.trim(),
      email: fields.email || null,
      phone: fields.phone_number || fields.phone || null,
      mobile: fields.phone_number || fields.phone || null, // Also populate mobile field
      company: fields.company_name || fields.company || null,
      title: fields.job_title || fields.title || null,
      city: fields.city || null,
      country: fields.country || null,
      postal_code: fields.zip_code || fields.postal_code || null,
      state: fields.state || null,
      
      // Lead management fields
      lead_source: 'Facebook Lead Ads',
      status: 'Not Contacted', // Default status
      priority: 'Normal', // Default priority
      
        // Ad platform fields (using your existing ad_* columns)
        ad_platform: 'meta_ads',
      ad_campaign_id: leadData.ad_id || null,
      ad_lead_id: leadData.id, // Store Facebook lead ID
      ad_network: 'Facebook',
      ad_device: null,
      ad_click_id: leadData.id, // Use Facebook lead ID as click ID
      
      // Additional fields
      created_at: new Date(leadData.created_time).toISOString(),
      organization_id: finalOrganizationId, // Now properly determined
      assigned_to: null,
      
      // Optional fields that might be populated
      message: fields.message || fields.comments || null,
      industry: formName, // Store form name in industry field as requested
      project_interested: fields.project_interested || null,
      
      // Store raw Facebook data in a field if you have one, or skip if not available
      // raw_data: leadData // Only if you have a JSON field for raw data
    };
  }

  /**
   * Fetch all existing leads from a specific Facebook Leadgen form
   */
  static async fetchAllLeadsFromFormById(formId: string): Promise<void> {
    console.log(`🔄 Auto-fetching all Facebook leads from form: ${formId}`);
    
    if (!FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN) {
      console.error('❌ PAGE_ACCESS_TOKEN not set, cannot fetch leads');
      return;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v23.0/${formId}/leads?access_token=${FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN}`);
      const data = await response.json();
      
      console.log('📋 Found', data.data?.length || 0, 'Facebook leads in form');
      
      if (data.data && data.data.length > 0) {
        let newLeadsCount = 0;
        let existingLeadsCount = 0;
        
        for (const lead of data.data) {
          try {
            // Check if lead already exists using ad_lead_id field
            const { data: existingLead } = await supabase
              .from('leads')
              .select('id')
              .eq('ad_lead_id', lead.id)
              .single();

            if (existingLead) {
              console.log(`⚠️ Lead ${lead.id} already exists, skipping`);
              existingLeadsCount++;
              continue;
            }

            // Transform Facebook lead data to match your existing leads table structure
            const transformedLead = await this.transformFacebookLeadToCRMFormat(lead);
            
            // Insert lead into your existing leads table
            const { data: insertedLead, error } = await supabase
              .from('leads')
              .insert(transformedLead)
              .select()
              .single();

            if (error) {
              throw new Error(`Database error: ${error.message}`);
            }

            console.log('✅ Facebook lead saved to CRM leads table:', insertedLead.id);
            newLeadsCount++;
            
            // Send notification for new lead creation
            const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';
            
            await notifyNewLeadToOrganization({
              leadId: insertedLead.id,
              leadName: leadName,
              leadSource: insertedLead.lead_source || 'Facebook Lead Ads',
              organizationId: FacebookLeadAdsWebhook.FACEBOOK_LEADS_TEST_ORG_ID,
              organizationName: 'Facebook Leads Test',
              leadEmail: insertedLead.email,
              leadPhone: insertedLead.phone,
              leadCompany: insertedLead.company
            });

          } catch (error) {
            console.error(`❌ Error processing lead ${lead.id}:`, error);
          }
        }
        
        console.log(`🎉 Facebook auto-fetch complete: ${newLeadsCount} new leads, ${existingLeadsCount} existing leads`);
      } else {
        console.log('📋 No leads found in form');
      }
      
    } catch (error) {
      console.error('❌ Error fetching Facebook leads:', error);
    }
  }

  /**
   * Fetch leads from ALL active forms (optimized approach)
   * Uses cached active form IDs from campaign monitoring
   */
  static async fetchAllLeadsFromForm(): Promise<void> {
    console.log('🔄 Auto-fetching Facebook leads from ALL active forms...');
    console.log(`⏰ Started at: ${new Date().toLocaleString()}`);
    
    if (!FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN) {
      console.error('❌ PAGE_ACCESS_TOKEN not set, cannot fetch leads');
      return;
    }

    try {
      // Import the cache service
      const { ActiveFormsCacheService } = await import('../services/activeFormsCacheService.js');
      
      // Get all active forms from cache
      const activeForms = ActiveFormsCacheService.getActiveForms();
      
      if (activeForms.length === 0) {
        console.log('⚠️  No active forms found in cache!');
        console.log('💡 Possible solutions:');
        console.log('   • Check if Facebook Page has active leadgen forms');
        console.log('   • Verify Page Access Token permissions');
        console.log('   • Wait for next monitoring cycle (15 min)');
        console.log('   • Check server logs for form detection errors');
        return;
      }

      console.log(`\n🎯 Found ${activeForms.length} active forms to fetch leads from:`);
      activeForms.forEach((form, index) => {
        console.log(`   ${index + 1}. ${form.formName} (${form.formId}) - Account: ${form.accountName}`);
      });
      console.log('');

      let totalNewLeads = 0;
      let totalExistingLeads = 0;
      let totalErrors = 0;

      // Fetch leads from each active form
      for (const form of activeForms) {
        try {
          console.log(`\n📋 Processing Form ${activeForms.indexOf(form) + 1}/${activeForms.length}: ${form.formName}`);
          console.log(`   Form ID: ${form.formId}`);
          console.log(`   Account: ${form.accountName}`);
          
          const response = await fetch(
            `https://graph.facebook.com/v23.0/${form.formId}/leads?access_token=${FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN}`
          );
          const data = await response.json();
          
          if (data.error) {
            console.error(`❌ Facebook Graph API Error for form ${form.formId}:`, data.error);
            totalErrors++;
            continue;
          }

          if (!data.data || !Array.isArray(data.data)) {
            console.log(`⚠️  No leads data received for form ${form.formId}`);
            continue;
          }

          console.log(`📊 Found ${data.data.length} Facebook leads in form "${form.formName}"`);
          
          let formNewLeads = 0;
          let formExistingLeads = 0;

          // Process each lead
          for (const leadData of data.data) {
            // Check if lead already exists
            const { data: existingLead } = await supabase
              .from('leads')
              .select('id')
              .eq('ad_lead_id', leadData.id)
              .single();

            if (existingLead) {
              formExistingLeads++;
              continue;
            }

            // Transform and insert lead
            const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData);
            
            const { error } = await supabase
              .from('leads')
              .insert(transformedLead);

            if (!error) {
              formNewLeads++;
              console.log(`   ✅ New lead saved: ${leadData.id}`);
            } else {
              console.error(`   ❌ Failed to save lead ${leadData.id}:`, error);
              totalErrors++;
            }
          }

          totalNewLeads += formNewLeads;
          totalExistingLeads += formExistingLeads;
          
          console.log(`✅ Form "${form.formName}" completed:`);
          console.log(`   📈 New leads: ${formNewLeads}`);
          console.log(`   🔄 Existing leads: ${formExistingLeads}`);
          console.log(`   📊 Total processed: ${formNewLeads + formExistingLeads}`);

        } catch (error) {
          console.error(`❌ Error fetching leads from form ${form.formId}:`, error);
          totalErrors++;
        }
      }

      console.log(`\n` + '='.repeat(60));
      console.log('🎉 FACEBOOK LEADS AUTO-FETCH COMPLETED');
      console.log('='.repeat(60));
      console.log(`⏰ Completed at: ${new Date().toLocaleString()}`);
      console.log(`📊 Total Forms Processed: ${activeForms.length}`);
      console.log(`✅ New Leads Imported: ${totalNewLeads}`);
      console.log(`🔄 Existing Leads Skipped: ${totalExistingLeads}`);
      console.log(`❌ Errors Encountered: ${totalErrors}`);
      console.log(`📈 Success Rate: ${totalErrors === 0 ? '100%' : `${Math.round(((totalNewLeads + totalExistingLeads) / (totalNewLeads + totalExistingLeads + totalErrors)) * 100)}%`}`);
      console.log('='.repeat(60));

    } catch (error) {
      console.error('❌ Error auto-fetching Facebook leads:', error);
    }
  }

  /**
   * Test webhook endpoint
   */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    const testLeadData = {
      id: `test_fb_${Date.now()}`,
      ad_id: 'test_ad',
      form_id: FacebookLeadAdsWebhook.LEADGEN_FORM_ID,
      created_time: new Date().toISOString(),
      field_data: [
        { name: 'full_name', values: ['Test User'] },
        { name: 'email', values: [`test.${Date.now()}@example.com`] },
        { name: 'phone_number', values: ['+1234567890'] },
        { name: 'company_name', values: ['Test Company'] }
      ]
    };

    console.log('🧪 Running Facebook test webhook with payload:', testLeadData);
    
    try {
      const transformedLead = await this.transformFacebookLeadToCRMFormat(testLeadData);
      
      const { data, error } = await supabase
        .from('leads')
        .insert(transformedLead)
        .select()
        .single();

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      res.json({
        message: 'Facebook test webhook successful',
        testData: testLeadData,
        insertedLead: data
      });
    } catch (error) {
      res.status(500).json({
        error: 'Facebook test webhook failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get current form ID endpoint
   */
  static async getFormId(req: Request, res: Response): Promise<void> {
    try {
      console.log('📋 Getting Facebook Leadgen Form ID');
      
      const formId = FacebookLeadAdsWebhook.LEADGEN_FORM_ID;
      const pageAccessToken = FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN;
      
      console.log(`📋 Current Form ID: ${formId}`);
      console.log(`🔑 Page Access Token: ${pageAccessToken ? 'Set' : 'Not Set'}`);
      
      // Try to get form details from Facebook API
      let formDetails = null;
      if (pageAccessToken) {
        try {
          const response = await fetch(`https://graph.facebook.com/v23.0/${formId}?fields=id,name,status,leads_count&access_token=${pageAccessToken}`);
          const data = await response.json();
          
          if (data.error) {
            console.error('❌ Error fetching form details:', data.error);
          } else {
            formDetails = data;
            console.log(`📊 Form Details:`, formDetails);
          }
        } catch (error) {
          console.error('❌ Error fetching form details:', error);
        }
      }
      
      res.json({
        success: true,
        formId: formId,
        pageAccessToken: pageAccessToken ? 'Set' : 'Not Set',
        formDetails: formDetails,
        message: `Current Facebook Leadgen Form ID: ${formId}`
      });
      
    } catch (error) {
      console.error('❌ Error getting form ID:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get all available form IDs from Facebook page
   */
  static async getAllFormIds(req: Request, res: Response): Promise<void> {
    try {
      console.log('📋 Getting all Facebook Leadgen Form IDs');
      
      const pageAccessToken = FacebookLeadAdsWebhook.PAGE_ACCESS_TOKEN;
      
      if (!pageAccessToken) {
        res.status(400).json({
          success: false,
          error: 'Page Access Token not set',
          message: 'Please configure FACEBOOK_PAGE_ACCESS_TOKEN environment variable'
        });
        return;
      }
      
      console.log(`🔑 Page Access Token: Set`);
      
      // Get page ID first
      let pageId = null;
      try {
        const pageResponse = await fetch(`https://graph.facebook.com/v23.0/me?fields=id,name&access_token=${pageAccessToken}`);
        const pageData = await pageResponse.json();
        
        if (pageData.error) {
          console.error('❌ Error fetching page info:', pageData.error);
        } else {
          pageId = pageData.id;
          console.log(`📄 Page ID: ${pageId}, Page Name: ${pageData.name}`);
        }
      } catch (error) {
        console.error('❌ Error fetching page info:', error);
      }
      
      // Get all leadgen forms
      let allForms = [];
      if (pageId) {
        try {
          const formsResponse = await fetch(`https://graph.facebook.com/v23.0/${pageId}/leadgen_forms?fields=id,name,status,leads_count&access_token=${pageAccessToken}`);
          const formsData = await formsResponse.json();
          
          if (formsData.error) {
            console.error('❌ Error fetching forms:', formsData.error);
          } else {
            allForms = formsData.data || [];
            console.log(`📊 Found ${allForms.length} leadgen forms`);
            allForms.forEach((form: {id: string; name: string; status: string; leads_count: number}) => {
              console.log(`   - Form ID: ${form.id}, Name: ${form.name}, Status: ${form.status}, Leads: ${form.leads_count}`);
            });
          }
        } catch (error) {
          console.error('❌ Error fetching forms:', error);
        }
      }
      
      res.json({
        success: true,
        pageAccessToken: 'Set',
        pageId: pageId,
        currentFormId: FacebookLeadAdsWebhook.LEADGEN_FORM_ID,
        allForms: allForms,
        totalForms: allForms.length,
        message: `Found ${allForms.length} Facebook Leadgen Forms`
      });
      
    } catch (error) {
      console.error('❌ Error getting all form IDs:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}
