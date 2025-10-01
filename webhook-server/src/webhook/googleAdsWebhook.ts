import { Request, Response } from 'express';
import { supabase } from '../config/database.js';
import { GoogleAdsWebhookPayload, WebhookResponse, ProcessedLead, WebhookError } from '../types/webhook.js';
import { LeadValidator, LeadTransformer } from '../utils/leadUtils.js';

export class GoogleAdsWebhook {
  static async handleWebhook(req: Request, res: Response): Promise<void> {
    try {
      console.log('📥 Received Google Ads webhook:', JSON.stringify(req.body, null, 2));

      const payload: GoogleAdsWebhookPayload = req.body;

      // Extract leads from various possible payload structures
      let leads: GoogleAdsWebhookPayload[] = [];
      
      // Handle Google Ads Lead Form Extension format
      if (payload.lead_id && payload.user_column_data) {
        const googleAdsLead: GoogleAdsWebhookPayload = {
          lead_id: payload.lead_id,
          ...(payload.form_id && { form_id: payload.form_id }),
          ...(payload.campaign_id && { campaign_id: payload.campaign_id }),
          ...(payload.adgroup_id && { adgroup_id: payload.adgroup_id }),
          ...(payload.creative_id && { creative_id: payload.creative_id }),
          ...(payload.gcl_id && { gcl_id: payload.gcl_id }),
          ...(payload.google_key && { google_key: payload.google_key }),
          ...(payload.is_test !== undefined && { is_test: payload.is_test }),
          ...(payload.api_version && { api_version: payload.api_version }),
          // Extract user data from user_column_data
          ...(payload.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ')[0] && { 
            firstName: payload.user_column_data.find(col => col.column_id === 'FULL_NAME')!.string_value!.split(' ')[0] 
          }),
          ...(payload.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ').slice(1).join(' ') && { 
            lastName: payload.user_column_data.find(col => col.column_id === 'FULL_NAME')!.string_value!.split(' ').slice(1).join(' ') 
          }),
          ...(payload.user_column_data.find(col => col.column_id === 'EMAIL')?.string_value && { 
            email: payload.user_column_data.find(col => col.column_id === 'EMAIL')!.string_value! 
          }),
          ...(payload.user_column_data.find(col => col.column_id === 'PHONE_NUMBER')?.string_value && { 
            phone: payload.user_column_data.find(col => col.column_id === 'PHONE_NUMBER')!.string_value! 
          }),
          ...(payload.user_column_data.find(col => col.column_id === 'CITY')?.string_value && { 
            city: payload.user_column_data.find(col => col.column_id === 'CITY')!.string_value! 
          }),
          ...(payload.user_column_data.find(col => col.column_name === 'Company')?.string_value && { 
            company: payload.user_column_data.find(col => col.column_name === 'Company')!.string_value! 
          }),
          ...(payload.user_column_data.find(col => col.column_name === 'Job Title')?.string_value && { 
            jobTitle: payload.user_column_data.find(col => col.column_name === 'Job Title')!.string_value! 
          }),
          leadSource: 'Google Ads Lead Form',
          ...(payload.campaign_id && { campaignId: payload.campaign_id }),
          ...(payload.adgroup_id && { adgroupId: payload.adgroup_id }),
          ...(payload.creative_id && { creativeId: payload.creative_id }),
          ...(payload.gcl_id && { gclid: payload.gcl_id })
        };
        leads = [googleAdsLead];
      }
      // Handle other formats
      else if (payload.leads) {
        leads = payload.leads;
      } else if (payload.lead) {
        leads = [payload.lead];
      } else if (payload.data) {
        leads = payload.data;
      } else if (payload.conversionData) {
        leads = [payload.conversionData];
      } else if (payload.formData) {
        leads = [payload.formData];
      }
      
      if (leads.length === 0) {
        res.status(400).json({
          error: 'No leads found in payload',
          message: 'Payload must contain leads, lead, data, conversionData, or formData'
        });
        return;
      }

      const processedLeads: ProcessedLead[] = [];
      const errors: WebhookError[] = [];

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
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      const result: WebhookResponse = {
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
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  static async testWebhook(req: Request, res: Response): Promise<void> {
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
        message: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}
