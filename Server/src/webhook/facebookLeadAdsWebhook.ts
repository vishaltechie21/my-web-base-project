import { Request, Response } from 'express';
import { createHmac } from 'crypto';
import { supabase } from '../config/database.js';
import { notifyNewLeadToOrganization } from '../services/notificationService.js';
import { MetaFormsService } from '../services/metaFormsService.js';
import { AssignmentService } from '../services/assignmentService.js';
import { DuplicateLeadService } from '../services/duplicateLeadService.js';
import { getMetaLeadsSinceTimestamp, isLeadWithinLookback, META_LEADS_LOOKBACK_HOURS } from '../utils/metaLeadWindow.js';

// Facebook webhook data types
interface FacebookWebhookEntry {
  id: string;
  changes: FacebookWebhookChange[];
}

interface FacebookWebhookChange {
  field: string;
  value: {
    leadgen_id: string;
    page_id?: string;
    ad_id?: string;
    form_id?: string;
    created_time?: number;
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
  platform?: string;
}

interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

export class FacebookLeadAdsWebhook {
  // Webhook verification token - used for Facebook webhook verification
  private static readonly VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'test_webhook_token_123';

  // App secret for signature verification - used for webhook security
  private static readonly APP_SECRET = process.env.FACEBOOK_APP_SECRET || process.env.VITE_META_ADS_CLIENT_SECRET;

  /**
   * Validate required environment variables
   */
  private static validateEnvironmentVariables(): void {
    if (!this.VERIFY_TOKEN) {
      throw new Error('FACEBOOK_VERIFY_TOKEN environment variable is required');
    }
    // APP_SECRET is optional for webhook verification - we can use database config instead
  }

  /**
   * Get all Meta Webhook configurations from database for a specific organization
   */
  private static async getMetaWebhookConfigs(organizationId: string): Promise<{ app_id: string; app_secret: string; page_id: string; page_token: string; assignment_rule?: string | null }[]> {
    try {

      // Check if organizationId is a valid UUID format
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(organizationId)) {
        return [];
      }

      const { data: configs, error } = await supabase
        .from('meta_webhook_config')
        .select('app_id, app_secret, page_id, page_token, assignment_rule')
        .eq('organization_id', organizationId);

      if (error) {
        console.error('❌ Error fetching Meta webhook configs:', error);
        return [];
      }

      if (!configs || configs.length === 0) {
        return [];
      }

      configs.forEach((config, index) => {
      });

      return configs;
    } catch (error) {
      console.error('❌ Error in getMetaWebhookConfigs:', error);
      return [];
    }
  }

  /**
   * Get Meta Webhook configuration from database for a specific organization (single config for backward compatibility)
   */
  private static async getMetaWebhookConfig(organizationId: string): Promise<{ app_id: string; app_secret: string; page_id: string; page_token: string; assignment_rule?: string | null } | null> {
    try {
      const configs = await FacebookLeadAdsWebhook.getMetaWebhookConfigs(organizationId);
      return configs.length > 0 ? configs[0]! : null;
    } catch (error) {
      console.error('❌ Error in getMetaWebhookConfig:', error);
      return null;
    }
  }

  /**
   * Get Meta Webhook configuration with fallback to environment variables
   * Priority: Database config > Environment variables
   */
  private static async getMetaWebhookConfigWithFallback(organizationId?: string): Promise<{ app_id: string; app_secret: string; page_id: string; page_token: string; assignment_rule?: string | null }> {
    // Try to get config from database first (preferred method)
    if (organizationId) {
      const config = await FacebookLeadAdsWebhook.getMetaWebhookConfig(organizationId);
      if (config) {
        return config;
      }
    }

    // Fallback to environment variables
    const appId = process.env.FACEBOOK_APP_ID || process.env.VITE_META_ADS_CLIENT_ID;
    const appSecret = process.env.FACEBOOK_APP_SECRET || process.env.VITE_META_ADS_CLIENT_SECRET;
    const pageId = process.env.FACEBOOK_PAGE_ID;
    const pageToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;

    if (appId && appSecret && pageId && pageToken) {
      return {
        app_id: appId,
        app_secret: appSecret,
        page_id: pageId,
        page_token: pageToken
      };
    }

    // No configuration available
    throw new Error('No Meta Webhook configuration found. Please configure Meta Webhook settings in the UI or set FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, FACEBOOK_PAGE_ID and FACEBOOK_PAGE_ACCESS_TOKEN environment variables.');
  }

  /**
   * Get Meta Webhook configurations with fallback to environment variables
   * Priority: Database configs > Environment variables
   */
  private static async getMetaWebhookConfigsWithFallback(organizationId?: string): Promise<{ app_id: string; app_secret: string; page_id: string; page_token: string; assignment_rule?: string | null }[]> {

    // Try to get configs from database first (preferred method)
    if (organizationId) {
      const configs = await FacebookLeadAdsWebhook.getMetaWebhookConfigs(organizationId);
      if (configs.length > 0) {
        return configs;
      }
    }

    // For system-level operations (like webhook-fallback), try to get ALL configurations
    if (organizationId === 'webhook-fallback') {
      try {
        const { data: allConfigs, error } = await supabase
          .from('meta_webhook_config')
          .select('app_id, app_secret, page_id, page_token, assignment_rule');

        if (!error && allConfigs && allConfigs.length > 0) {
          allConfigs.forEach((config, index) => {
          });
          return allConfigs;
        }
      } catch {
      }
    }


    // Fallback to environment variables (single config)
    const appId = process.env.FACEBOOK_APP_ID || process.env.VITE_META_ADS_CLIENT_ID;
    const appSecret = process.env.FACEBOOK_APP_SECRET || process.env.VITE_META_ADS_CLIENT_SECRET;
    const pageId = process.env.FACEBOOK_PAGE_ID;
    const pageToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;

    if (appId && appSecret && pageId && pageToken) {
      return [{
        app_id: appId,
        app_secret: appSecret,
        page_id: pageId,
        page_token: pageToken
      }];
    }

    console.error('❌ No Meta Webhook configuration found anywhere!');

    throw new Error('No Meta Webhook configuration found. Please configure Meta Webhook settings in the UI or set FACEBOOK_APP_ID, FACEBOOK_APP_SECRET, FACEBOOK_PAGE_ID and FACEBOOK_PAGE_ACCESS_TOKEN environment variables.');
  }

  /**
   * Webhook verification (GET /webhook/facebook-leadgen)
   */
  /**
   * Webhook verification (GET /webhook/facebook-leadgen)
   */
  static async verifyWebhook(req: Request, res: Response): Promise<void> {
    try {
      // Use direct process.env access to ensure freshest value and avoid static init issues
      const VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || 'test_webhook_token_123';

      const mode = req.query['hub.mode'] as string;
      const token = req.query['hub.verify_token'] as string;
      const challenge = req.query['hub.challenge'] as string;


      // Allow 'your-verify-token' as a fallback during setup if not configured otherwise
      const validTokens = [VERIFY_TOKEN, 'your-verify-token', 'maxpine_secret_token_2024'];

      if (mode === 'subscribe' && validTokens.includes(token)) {
        res.status(200).send(challenge);
      } else {
        res.sendStatus(403);
      }
    } catch (error) {
      console.error('❌ Webhook verification error:', error);
      res.status(500).json({
        error: 'Internal server error',
        details: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * Receive lead notifications (POST /webhook/facebook-leadgen)
   */
  static async handleWebhook(req: Request, res: Response): Promise<void> {
    try {
      const body = req.body as FacebookWebhookBody;
      const signature = req.headers['x-hub-signature-256'] as string;


      // Extract page_id from entry or change value to find the correct config
      let pageId: string | null = null;
      if (body.entry && body.entry.length > 0) {
        const firstEntry = body.entry[0];
        if (firstEntry) {
          pageId = firstEntry.id ? String(firstEntry.id) : null;

          // Sometimes page_id is deeper in the change value, especially if entry.id is "0"
          if ((!pageId || pageId === '0') && firstEntry.changes && firstEntry.changes.length > 0) {
            const firstChange = firstEntry.changes[0];
            if (firstChange) {
              pageId = firstChange.value.page_id ? String(firstChange.value.page_id) : null;
            }
          }
        }
      }


      let appSecret: string | null | undefined = null;
      let organizationId: string | null | undefined = null;

      // Verify signature using database configuration based on page_id
      if (signature) {

        if (pageId) {
          try {
            const { data: config } = await supabase
              .from('meta_webhook_config')
              .select('app_secret, organization_id')
              .eq('page_id', pageId)
              .limit(1)
              .single();

            if (config?.app_secret) {
              appSecret = config.app_secret;
              organizationId = config.organization_id;
            }
          } catch {
          }
        }

        // Fallback to first available secret if page_id lookup failed
        if (!appSecret) {
          try {
            const { data: configs } = await supabase
              .from('meta_webhook_config')
              .select('app_secret, organization_id')
              .limit(1);

            if (configs && configs.length > 0 && configs[0]) {
              appSecret = configs[0].app_secret;
              organizationId = configs[0].organization_id;
            }
          } catch {
          }
        }

        // Final fallback to environment variable
        if (!appSecret) {
          appSecret = FacebookLeadAdsWebhook.APP_SECRET;
        }

        if (appSecret) {
          const elements = signature.split('=');
          const method = elements[0];
          const signatureHash = elements[1];

          // Use rawBody if available (set by express.json middleware)
          const hasRawBody = !!(req as RequestWithRawBody).rawBody;
          const payload = (req as RequestWithRawBody).rawBody || JSON.stringify(body);

          const expectedHash = createHmac('sha256', appSecret)
            .update(payload)
            .digest('hex');


          if (method !== 'sha256' || signatureHash !== expectedHash) {
            console.error('❌ Invalid signature - Hash mismatch');
            res.sendStatus(401);
            return;
          } else {
          }
        } else {
        }
      }

      // Process lead event
      if (body.object === 'page' && body.entry) {
        body.entry.forEach((entry: FacebookWebhookEntry) => {
          if (entry.changes) {
            entry.changes.forEach((change: FacebookWebhookChange) => {
              if (change.field === 'leadgen') {
                const leadgenId = change.value.leadgen_id;

                // Skip processing for test lead IDs
                if (FacebookLeadAdsWebhook.isTestLead(leadgenId)) {
                  // return; // Commented out to allow testing
                }

                const currentChangePageId = change.value.page_id || entry.id;

                // Try to find organization_id for this lead
                // We'll pass it to fetchAndProcessLead to ensure it saves to the right org
                const finalOrgId = organizationId || 'webhook-fallback';
                FacebookLeadAdsWebhook.fetchAndProcessLead(leadgenId, finalOrgId).catch(err => {
                  console.error(`❌ Error processing lead ${leadgenId} for org ${finalOrgId}:`, err);
                });
              }
            });
          }
        });
      }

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


      // Verify signature using organization-specific database configuration
      if (signature) {
        let appSecret = null;

        // Try to get organization's specific config
        try {
          const { data: config } = await supabase
            .from('meta_webhook_config')
            .select('app_secret')
            .eq('organization_id', organization.id)
            .limit(1)
            .single();

          if (config?.app_secret) {
            appSecret = config.app_secret;
          }
        } catch {
        }

        // Fallback to environment variable
        if (!appSecret) {
          appSecret = FacebookLeadAdsWebhook.APP_SECRET;
        }

        if (appSecret) {
          const elements = signature.split('=');
          const method = elements[0];
          const signatureHash = elements[1];

          // Use rawBody if available (set by express.json middleware)
          const payload = (req as RequestWithRawBody).rawBody || JSON.stringify(body);

          const expectedHash = createHmac('sha256', appSecret)
            .update(payload)
            .digest('hex');

          if (method !== 'sha256' || signatureHash !== expectedHash) {
            console.error('❌ Invalid signature');
            res.sendStatus(401);
            return;
          } else {
          }
        } else {
        }
      }

      // Process lead event
      if (body.object === 'page') {
        body.entry.forEach((entry: FacebookWebhookEntry, entryIndex: number) => {
          entry.changes.forEach((change: FacebookWebhookChange, changeIndex: number) => {
            if (change.field === 'leadgen') {
              const leadgenId = change.value.leadgen_id;

              // Skip processing for test lead IDs
              if (FacebookLeadAdsWebhook.isTestLead(leadgenId)) {
                return;
              }


              // Process the lead asynchronously with all configurations for this organization
              FacebookLeadAdsWebhook.fetchAndProcessLeadForAllConfigs(leadgenId, organization.id).catch(err => {
                console.error(`❌ Error processing lead ${leadgenId} for organization ${organization.name}:`, err);
              });
            }
          });
        });
      }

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
    // Skip processing for test lead IDs
    if (this.isTestLead(leadgenId)) {
      return;
    }


    // Get Meta webhook configuration for this organization
    const config = await FacebookLeadAdsWebhook.getMetaWebhookConfigWithFallback(organizationId);

    if (!config.page_token) {
      console.error('❌ PAGE_TOKEN not available, cannot fetch lead details');
      return;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v19.0/${leadgenId}?fields=created_time,id,ad_id,form_id,field_data,platform&access_token=${config.page_token}`);
      const leadData = await response.json();


      if (leadData.error) {
        console.error('❌ Facebook Graph API Error:', leadData.error);

        // Error code 100 or subcode 33 is "Object does not exist" or "Unsupported get request"
        if (leadData.error.code === 100 || leadData.error.error_subcode === 33) {
          return;
        }

        throw new Error(`Facebook Graph API error: ${leadData.error.message}`);
      }


      // Transform Facebook lead data to match your existing leads table structure with organization
      const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData, organizationId, config, leadData.form_id);

      // Check if lead already exists using ad_lead_id field (exact duplicate check)
      const { data: existingLead, error: checkError } = await supabase
        .from('leads')
        .select('id')
        .eq('ad_lead_id', leadData.id)
        .maybeSingle();

      if (checkError) {
        console.error(`❌ Error checking for duplicate lead ${leadData.id}:`, checkError);
        // Continue anyway - better to attempt insert than lose the lead
      }

      if (existingLead) {
        return;
      }

      // Also check for duplicates by email/phone using DuplicateLeadService
      const duplicateCheckData = {
        email: (transformedLead['email'] as string | null) || null,
        phone: (transformedLead['phone'] as string | null) || null,
        mobile: (transformedLead['mobile'] as string | null) || null,
        organization_id: organizationId
      };

      const duplicateCheck = await DuplicateLeadService.shouldCreateLead(duplicateCheckData, 'reject');

      if (!duplicateCheck.shouldCreate) {
        return; // Skip this duplicate lead
      }


      // Assign lead based on form -> rule mapping
      try {
        // Convert form_id to string explicitly to ensure type matching
        const formId = leadData.form_id ? String(leadData.form_id) : null;

        if (formId && organizationId) {
          let ruleId = await MetaFormsService.getFormAssignmentRuleByFormId(organizationId, formId);

          // Fallback to default assignment rule from config if no form-specific rule is found
          if (!ruleId && config.assignment_rule) {
            ruleId = config.assignment_rule;
          }

          if (ruleId) {
            const assignedAgentId = await AssignmentService.assignLeadToRule(
              transformedLead,
              organizationId,
              ruleId
            );

            if (assignedAgentId) {
              transformedLead['assigned_to'] = assignedAgentId;

              // Validation: Verify assigned_to was set correctly
            } else {
              console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
            }
          } else {
          }
        } else {
          console.warn('⚠️ Cannot assign lead: missing formId or organizationId', {
            formId: !!formId,
            organizationId: !!organizationId
          });
        }
      } catch (assignErr) {
        console.error('❌ Assignment by form rule failed:', assignErr);
        console.error('❌ Error details:', {
          message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
          stack: assignErr instanceof Error ? assignErr.stack : undefined
        });
        // Continue without assignment - don't block lead insertion
      }

      // Log transformedLead structure before insert to verify assigned_to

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

        if (retryCount < maxRetries) {
          // Retry immediately without delay
          await Promise.resolve();
        }
      }

      if (error) {
        throw new Error(`Database error after ${maxRetries} retries: ${error.message}`);
      }


      // Post-insert verification: Check if assigned_to was saved correctly
      if (insertedLead) {
        const expectedAssignedTo = transformedLead['assigned_to'];
        const actualAssignedTo = insertedLead.assigned_to;

        if (expectedAssignedTo && expectedAssignedTo !== actualAssignedTo) {
          console.error('❌ ASSIGNMENT MISMATCH!', {
            expected: expectedAssignedTo,
            actual: actualAssignedTo,
            leadId: insertedLead.id
          });
        } else if (actualAssignedTo) {
        }
      }

      // Increment lead processed counter for monitoring

      // Send notification for new lead creation
      const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';

      // 🕒 Create Timeline Event for Lead Creation
      try {
        const timelineEventData = {
          lead_id: insertedLead.id,
          organization_id: insertedLead.organization_id || organizationId,
          agent_id: insertedLead.assigned_to || insertedLead.organization_id || organizationId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Lead Created',
          description: `Lead captured from Meta Ads`,
          metadata: {
            source: 'Meta Ads',
            form_id: transformedLead.form_id || leadgenId
          },
          event_date: new Date().toISOString(),
          priority: 'normal',
          is_private: false
        };

        const { error: tlError } = await supabase
          .from('timeline_events')
          .insert(timelineEventData);

        if (tlError) console.error('❌ Failed to create timeline event:', tlError);
      } catch (e) {
        console.error('❌ Exception creating timeline event:', e);
      }

      await notifyNewLeadToOrganization({
        leadId: insertedLead.id,
        leadName: leadName,
        leadSource: 'Meta Ads',
        organizationId: organizationId,
        organizationName: 'Facebook Lead Organization', // You might want to get the actual org name
        leadEmail: insertedLead.email,
        leadPhone: insertedLead.phone,
        leadCompany: insertedLead.company
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Error fetching/processing Facebook lead ${leadgenId} for organization ${organizationId}:`, errorMessage);

      // Check if it's a permanent error that shouldn't be retried
      const isPermanentError = errorMessage.includes('Unsupported get request') ||
        errorMessage.includes('does not exist') ||
        errorMessage.includes('Object with ID') ||
        errorMessage.includes('permissions');

      if (isPermanentError) {
        return;
      }

      // Retry logic with delay
      if (retryCount < 3) {
        const delay = 5000; // 5 seconds

        setTimeout(() => {
          FacebookLeadAdsWebhook.fetchAndProcessLeadForOrganization(leadgenId, organizationId, retryCount + 1).catch(err => {
            console.error(`❌ Retry attempt ${retryCount + 1} failed for lead ${leadgenId}:`, err);
          });
        }, delay);
      } else {
        console.error(`❌ Failed to process lead ${leadgenId} after 3 attempts - giving up`);

        // Log failed lead for manual review
        console.error('📊 Failed lead details:', {
          leadgenId,
          organizationId,
          error: errorMessage,
          timestamp: new Date().toISOString()
        });
      }
    }

  }

  /**
   * Process lead for all Meta Webhook configurations of an organization
   * This method tries each configuration until one succeeds
   */
  private static async fetchAndProcessLeadForAllConfigs(leadgenId: string, organizationId: string): Promise<void> {
    // Skip processing for test lead IDs
    if (this.isTestLead(leadgenId)) {
      return;
    }


    try {
      // Get all Meta webhook configurations for this organization
      const configs = await this.getMetaWebhookConfigsWithFallback(organizationId);

      if (configs.length === 0) {
        console.error('❌ No Meta webhook configurations found for organization:', organizationId);
        return;
      }


      // Try each configuration until one succeeds
      let lastError: Error | null = null;

      for (let i = 0; i < configs.length; i++) {
        const config = configs[i];
        if (!config) continue;


        try {
          // Try to fetch lead with this configuration
          const response = await fetch(`https://graph.facebook.com/v18.0/${leadgenId}?fields=created_time,id,ad_id,form_id,field_data,platform&access_token=${config.page_token}`);
          const leadData = await response.json();

          if (leadData.error) {

            // If it's a permanent error like object not found, stop trying other configs
            if (leadData.error.code === 100 || leadData.error.error_subcode === 33) {
              return;
            }

            lastError = new Error(`Configuration ${i + 1} error: ${leadData.error.message}`);
            continue; // Try next configuration
          }


          // Transform and save the lead
          const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData, organizationId, config, leadData.form_id);

          // Check if lead already exists using ad_lead_id field (exact duplicate check)
          const { data: existingLead, error: checkError } = await supabase
            .from('leads')
            .select('id')
            .eq('ad_lead_id', leadData.id)
            .maybeSingle();

          if (checkError) {
            console.error(`❌ Error checking for duplicate lead ${leadData.id}:`, checkError);
            // Continue anyway - better to attempt insert than lose the lead
          }

          if (existingLead) {
            return;
          }

          // Also check for duplicates by email/phone using DuplicateLeadService
          const duplicateCheckData = {
            email: (transformedLead['email'] as string | null) || null,
            phone: (transformedLead['phone'] as string | null) || null,
            mobile: (transformedLead['mobile'] as string | null) || null,
            organization_id: organizationId
          };

          const duplicateCheck = await DuplicateLeadService.shouldCreateLead(duplicateCheckData, 'reject');

          if (!duplicateCheck.shouldCreate) {
            return; // Skip this duplicate lead
          }


          // Assign lead based on form -> rule mapping
          try {
            // Convert form_id to string explicitly to ensure type matching
            const formId = leadData.form_id ? String(leadData.form_id) : null;

            if (formId && organizationId) {
              let ruleId = await MetaFormsService.getFormAssignmentRuleByFormId(organizationId, formId);

              // Fallback to default assignment rule from config if no form-specific rule is found
              if (!ruleId && config.assignment_rule) {
                ruleId = config.assignment_rule;
              }


              if (ruleId) {
                const assignedAgentId = await AssignmentService.assignLeadToRule(
                  transformedLead,
                  organizationId,
                  ruleId
                );

                if (assignedAgentId) {
                  transformedLead['assigned_to'] = assignedAgentId;

                  // Validation: Verify assigned_to was set correctly
                } else {
                  console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
                }
              } else {
              }
            } else {
              console.warn('⚠️ Cannot assign lead: missing formId or organizationId', {
                formId: !!formId,
                organizationId: !!organizationId
              });
            }
          } catch (assignErr) {
            console.error('❌ Assignment by form rule failed:', assignErr);
            console.error('❌ Error details:', {
              message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
              stack: assignErr instanceof Error ? assignErr.stack : undefined
            });
            // Continue without assignment - don't block lead insertion
          }

          // Log transformedLead structure before insert to verify assigned_to

          // Insert lead into database
          const { data: insertedLead, error: insertError } = await supabase
            .from('leads')
            .insert(transformedLead)
            .select()
            .single();

          if (insertError) {
            console.error('❌ Database insert error:', insertError);
            lastError = new Error(`Database insert error: ${insertError.message}`);
            continue; // Try next configuration
          }


          // Post-insert verification: Check if assigned_to was saved correctly
          if (insertedLead) {
            const expectedAssignedTo = transformedLead['assigned_to'];
            const actualAssignedTo = insertedLead.assigned_to;

            if (expectedAssignedTo && expectedAssignedTo !== actualAssignedTo) {
              console.error('❌ ASSIGNMENT MISMATCH!', {
                expected: expectedAssignedTo,
                actual: actualAssignedTo,
                leadId: insertedLead.id
              });
            } else if (actualAssignedTo) {
            }
          }

          // Send notification
          await notifyNewLeadToOrganization({
            organizationId: organizationId,
            organizationName: 'Meta Webhook Organization',
            leadId: insertedLead.id,
            leadName: String(transformedLead.name || 'Unknown'),
            leadEmail: String(transformedLead.email || 'No email'),
            leadPhone: String(transformedLead.phone || 'No phone'),
            leadSource: 'Meta Ads'
          });

          return; // Success! Exit the loop

        } catch (error) {
          lastError = error instanceof Error ? error : new Error('Unknown error');
          continue; // Try next configuration
        }
      }

      // If we get here, all configurations failed
      console.error(`❌ All ${configs.length} configurations failed for lead ${leadgenId}`);
      if (lastError) {
        console.error('📊 Last error:', lastError.message);
      }

    } catch (error) {
      console.error('❌ Error in fetchAndProcessLeadForAllConfigs:', error);
    }
  }

  /**
   * Fetch lead details from Facebook Graph API and save to existing leads table
   * Includes retry logic with exponential backoff for better reliability
   */
  private static async fetchAndProcessLead(leadgenId: string, organizationId: string, retryCount = 0): Promise<void> {
    // Skip processing for test lead IDs
    if (this.isTestLead(leadgenId)) {
      // return;
    }


    // Get Meta webhook configuration with fallback
    const config = await this.getMetaWebhookConfigWithFallback(organizationId);

    if (!config.page_token) {
      console.error('❌ PAGE_TOKEN not available, cannot fetch lead details');
      return;
    }

    try {
      const response = await fetch(`https://graph.facebook.com/v18.0/${leadgenId}?fields=created_time,id,ad_id,form_id,field_data,platform&access_token=${config.page_token}`);
      const leadData = await response.json();


      if (leadData.error) {
        console.error('❌ Facebook Graph API Error:', leadData.error);

        // Error code 100 or subcode 33 is "Object does not exist" or "Unsupported get request"
        if (leadData.error.code === 100 || leadData.error.error_subcode === 33) {
          return;
        }

        throw new Error(`Facebook Graph API error: ${leadData.error.message}`);
      }


      // Transform Facebook lead data to match your existing leads table structure
      const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData, organizationId, config, leadData.form_id);

      // Check if lead already exists using ad_lead_id field (exact duplicate check)
      const { data: existingLead, error: checkError } = await supabase
        .from('leads')
        .select('id')
        .eq('ad_lead_id', leadData.id)
        .maybeSingle();

      if (checkError) {
        console.error(`❌ Error checking for duplicate lead ${leadData.id}:`, checkError);
        // Continue anyway - better to attempt insert than lose the lead
      }

      if (existingLead) {
        return;
      }

      // Also check for duplicates by email/phone using DuplicateLeadService
      const duplicateCheckData = {
        email: (transformedLead['email'] as string | null) || null,
        phone: (transformedLead['phone'] as string | null) || null,
        mobile: (transformedLead['mobile'] as string | null) || null,
        organization_id: organizationId
      };

      const duplicateCheck = await DuplicateLeadService.shouldCreateLead(duplicateCheckData, 'reject');

      if (!duplicateCheck.shouldCreate) {
        return; // Skip this duplicate lead
      }


      // Assign lead based on form -> rule mapping
      try {
        // Convert form_id to string explicitly to ensure type matching
        const formId = leadData.form_id ? String(leadData.form_id) : null;

        if (formId && organizationId) {
          let ruleId = await MetaFormsService.getFormAssignmentRuleByFormId(organizationId, formId);

          // Fallback to default assignment rule from config if no form-specific rule is found
          if (!ruleId && config.assignment_rule) {
            ruleId = config.assignment_rule;
          }

          if (ruleId) {
            const assignedAgentId = await AssignmentService.assignLeadToRule(
              transformedLead,
              organizationId,
              ruleId
            );

            if (assignedAgentId) {
              transformedLead['assigned_to'] = assignedAgentId;

              // Validation: Verify assigned_to was set correctly
            } else {
              console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
            }
          } else {
          }
        } else {
          console.warn('⚠️ Cannot assign lead: missing formId or organizationId', {
            formId: !!formId,
            organizationId: !!organizationId
          });
        }
      } catch (assignErr) {
        console.error('❌ Assignment by form rule failed:', assignErr);
        console.error('❌ Error details:', {
          message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
          stack: assignErr instanceof Error ? assignErr.stack : undefined
        });
        // Continue without assignment - don't block lead insertion
      }

      // Log transformedLead structure before insert to verify assigned_to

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

        if (retryCount < maxRetries) {
          // Retry immediately without delay
          await Promise.resolve();
        }
      }

      if (error) {
        throw new Error(`Database error after ${maxRetries} retries: ${error.message}`);
      }


      // Post-insert verification: Check if assigned_to was saved correctly
      if (insertedLead) {
        const expectedAssignedTo = transformedLead['assigned_to'];
        const actualAssignedTo = insertedLead.assigned_to;

        if (expectedAssignedTo && expectedAssignedTo !== actualAssignedTo) {
          console.error('❌ ASSIGNMENT MISMATCH!', {
            expected: expectedAssignedTo,
            actual: actualAssignedTo,
            leadId: insertedLead.id
          });
        } else if (actualAssignedTo) {
        }
      }

      // Increment lead processed counter for monitoring

      // Send notification for new lead creation
      const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';

      // 🕒 Create Timeline Event for Lead Creation
      try {
        const orgUuid = insertedLead.organization_id;
        const agentUuid = insertedLead.assigned_to || orgUuid;

        if (orgUuid) {
          const timelineEventData = {
            lead_id: insertedLead.id,
            organization_id: orgUuid,
            agent_id: agentUuid,
            event_type: 'status_change',
            event_subtype: 'status_updated',
            title: 'Lead Created',
            description: `Lead captured from Meta Ads`,
            metadata: {
              source: 'Meta Ads',
              form_id: leadgenId
            },
            event_date: new Date().toISOString(),
            priority: 'normal',
            is_private: false
          };

          const { error: tlError } = await supabase
            .from('timeline_events')
            .insert(timelineEventData);

          if (tlError) console.error('❌ Failed to create timeline event:', tlError);
        } else {
          console.error('❌ Cannot create timeline event: Missing organization_id in inserted lead');
        }
      } catch (e) {
        console.error('❌ Exception creating timeline event:', e);
      }

      await notifyNewLeadToOrganization({
        leadId: insertedLead.id,
        leadName: leadName,
        leadSource: 'Meta Ads',
        organizationId: insertedLead.organization_id,
        organizationName: 'Facebook Lead Organization',
        leadEmail: insertedLead.email,
        leadPhone: insertedLead.phone,
        leadCompany: insertedLead.company
      });

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`❌ Error fetching/processing Facebook lead ${leadgenId}:`, errorMessage);

      // Check if it's a permanent error that shouldn't be retried
      const isPermanentError = errorMessage.includes('Unsupported get request') ||
        errorMessage.includes('does not exist') ||
        errorMessage.includes('Object with ID') ||
        errorMessage.includes('permissions');

      if (isPermanentError) {
        return;
      }

      // Retry logic with delay
      if (retryCount < 3) {
        const delay = 5000; // 5 seconds

        setTimeout(() => {
          FacebookLeadAdsWebhook.fetchAndProcessLead(leadgenId, organizationId, retryCount + 1).catch(err => {
            console.error(`❌ Retry attempt ${retryCount + 1} failed for lead ${leadgenId}:`, err);
          });
        }, delay);
      } else {
        console.error(`❌ Failed to process lead ${leadgenId} after 3 attempts - giving up`);

        // Log failed lead for manual review
        console.error('📊 Failed lead details:', {
          leadgenId,
          error: errorMessage,
          timestamp: new Date().toISOString()
        });
      }
    }

  }

  /**
   * Transform Facebook lead data to match your existing leads table structure
   */
  public static async transformFacebookLeadToCRMFormat(leadData: FacebookLeadData, organizationId: string, config?: { app_id: string; app_secret: string; page_id: string; page_token: string }, formId?: string): Promise<Record<string, unknown>> {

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
    // Uses dynamic configuration from meta_webhook_config table
    let formName = 'Unknown Form';
    const formIdToUse = formId || leadData.form_id;

    if (formIdToUse && config?.page_token) {
      try {
        const formResponse = await fetch(`https://graph.facebook.com/v18.0/${formIdToUse}?fields=name&access_token=${config.page_token}`);

        if (!formResponse.ok) {
          console.error('❌ HTTP error fetching form name:', formResponse.status, formResponse.statusText);
        } else {
          const formData = await formResponse.json();

          if (formData.error) {
            console.error('❌ Facebook API error fetching form name:', formData.error);
          } else if (formData.name) {
            formName = formData.name;
          } else {
          }
        }
      } catch (error) {
        console.error('❌ Error fetching form name:', error);
      }
    } else {
    }

    // Handle webhook-fallback case by getting a valid organization ID from environment or database
    let finalOrganizationId: string | null = organizationId;

    if (organizationId === 'webhook-fallback') {

      // First try to use environment variable
      const envOrgId = process.env.FACEBOOK_LEADS_TEST_ORG_ID;
      if (envOrgId) {
        finalOrganizationId = envOrgId;
      } else {

        try {
          // Get the first available organization from the database
          const { data: organizations, error: orgError } = await supabase
            .from('users')
            .select('id')
            .eq('role', 'organization')
            .limit(1);

          if (orgError) {
            console.error('❌ Error fetching organizations:', orgError);
            // Set to null if we can't find a valid organization
            finalOrganizationId = null;
          } else if (organizations && organizations.length > 0 && organizations[0]) {
            finalOrganizationId = organizations[0].id;
          } else {
            finalOrganizationId = null;
          }
        } catch (error) {
          console.error('❌ Error in webhook-fallback organization lookup:', error);
          finalOrganizationId = null;
        }
      }
    } else if (!organizationId) {
      throw new Error('Organization ID is required for Meta Webhook lead processing. Please ensure the webhook is called with a valid organization context.');
    }


    // Auto-sync form to meta_forms table if it doesn't exist
    if (formIdToUse && formName !== 'Unknown Form' && finalOrganizationId) {
      try {
        const { data: existingForm, error: fetchError } = await supabase
          .from('meta_forms')
          .select('id')
          .eq('form_id', formIdToUse)
          .maybeSingle();

        if (fetchError) {
          console.error('⚠️ Error checking for existing form:', fetchError);
        } else if (!existingForm) {
          const { error: insertError } = await supabase
            .from('meta_forms')
            .insert({
              form_id: formIdToUse,
              form_name: formName,
              organization_id: finalOrganizationId,
              status: 'active'
            });

          if (insertError) {
            console.error('⚠️ Failed to auto-sync form:', insertError);
          } else {
          }
        } else {
        }
      } catch (e) {
        console.error('⚠️ Exception during form auto-sync:', e);
      }
    }

    // Clean phone numbers before saving for consistent duplicate detection
    const rawPhone = fields.phone_number || fields.phone || null;
    const cleanedPhone = rawPhone ? rawPhone.replace(/\D/g, '') : null; // Remove non-digits

    return {
      // Required fields for your leads table
      id: `fb_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      first_name: firstName,
      last_name: lastName,
      full_name: fields.full_name || `${firstName} ${lastName}`.trim(),
      email: fields.email || null,
      phone: cleanedPhone, // Store cleaned phone number
      mobile: cleanedPhone, // Also populate mobile field with cleaned phone
      company: fields.company_name || fields.company || null,
      title: fields.job_title || fields.title || null,
      city: fields.city || null,
      country: fields.country || null,
      postal_code: fields.zip_code || fields.postal_code || null,
      state: fields.state || null,

      // Lead management fields
      lead_source: 'Meta Ads',
      subsource: leadData.platform || 'facebook',
      status: 'Not Contacted', // Default status
      priority: 'Normal', // Default priority

      // Ad platform fields (using your existing ad_* columns)
      ad_platform: 'meta_ads',
      ad_campaign_id: leadData.ad_id || null,
      ad_lead_id: leadData.id, // Store Facebook lead ID
      ad_network: (leadData.platform === 'ig' || leadData.platform === 'instagram') ? 'Instagram' : 'Facebook',
      ad_device: null,
      ad_click_id: leadData.id, // Use Facebook lead ID as click ID

      // Additional fields
      created_at: new Date(leadData.created_time).toISOString(),
      organization_id: finalOrganizationId, // Now properly determined
      assigned_to: null,

      // Optional fields that might be populated
      message: fields.message || fields.comments || null,
      industry: formName, // Keep this for legacy compatibility
      form_name: formName, // Store in the dedicated form_name field
      project_interested: fields.project_interested || null,

      // NEW: Store form data and description
      form_data: fields,
      description: fields.description || fields.message || null
    };

  }

  /**
   * Check if a lead ID is a test ID from Facebook
   */
  private static isTestLead(leadgenId: string | undefined | null): boolean {
    if (!leadgenId) return true;

    const idStr = String(leadgenId);
    // Common test IDs from Facebook
    const testIds = ['444444444444', '0', '1234567890'];
    return testIds.includes(idStr) ||
      idStr.startsWith('444444444') ||
      idStr.includes('test') ||
      idStr === 'TEST_LEAD_ID';
  }


  /**
   * Fetch all existing leads from a specific Facebook Leadgen form
   */
  static async fetchAllLeadsFromFormById(formId: string, organizationId: string): Promise<{ newLeads: number; existingLeads: number }> {

    // Get Meta Webhook configurations from database (your form data)
    const configs = await this.getMetaWebhookConfigsWithFallback(organizationId);

    if (configs.length === 0) {
      console.error('❌ No Meta Webhook configurations found. Please configure Meta Webhook settings in the UI.');
      return { newLeads: 0, existingLeads: 0 };
    }

    // Use the first configuration (you can enhance this logic later)
    const config = configs[0];
    if (!config) {
      console.error('❌ No Meta Webhook configuration available');
      return { newLeads: 0, existingLeads: 0 };
    }


    try {
      const since = getMetaLeadsSinceTimestamp();
      const response = await fetch(`https://graph.facebook.com/v23.0/${formId}/leads?fields=created_time,id,ad_id,form_id,field_data,platform&since=${since}&access_token=${config.page_token}`);
      const data = await response.json();


      let newLeadsCount = 0;
      let existingLeadsCount = 0;

      if (data.data && data.data.length > 0) {
        const recentLeads = data.data.filter((lead: FacebookLeadData) => isLeadWithinLookback(lead.created_time));

        if (recentLeads.length !== data.data.length) {
        }

        for (const lead of recentLeads) {
          try {
            // Check if lead already exists using ad_lead_id field (exact duplicate check)
            const { data: existingLead, error: checkError } = await supabase
              .from('leads')
              .select('id')
              .eq('ad_lead_id', lead.id)
              .maybeSingle();

            if (checkError) {
              console.error(`❌ Error checking for duplicate lead ${lead.id}:`, checkError);
              // Continue anyway - better to attempt insert than lose the lead
            }

            if (existingLead) {
              existingLeadsCount++;
              continue;
            }

            // Transform Facebook lead data to match your existing leads table structure using config
            const transformedLead = await this.transformFacebookLeadToCRMFormat(lead, organizationId, config, formId);

            // Also check for duplicates by email/phone using DuplicateLeadService
            const duplicateCheckData = {
              email: (transformedLead['email'] as string | null) || null,
              phone: (transformedLead['phone'] as string | null) || null,
              mobile: (transformedLead['mobile'] as string | null) || null,
              organization_id: organizationId
            };

            const duplicateCheck = await DuplicateLeadService.shouldCreateLead(duplicateCheckData, 'reject');

            if (!duplicateCheck.shouldCreate) {
              existingLeadsCount++;
              continue; // Skip this duplicate lead
            }


            // Assign lead based on form -> rule mapping
            try {
              // Convert form_id to string explicitly to ensure type matching
              const formIdString = formId ? String(formId) : null;

              if (formIdString && organizationId) {
                let ruleId = await MetaFormsService.getFormAssignmentRuleByFormId(organizationId, formIdString);

                // Fallback to default assignment rule from config if no form-specific rule is found
                if (!ruleId && config.assignment_rule) {
                  ruleId = config.assignment_rule;
                }

                if (ruleId) {
                  const assignedAgentId = await AssignmentService.assignLeadToRule(
                    transformedLead,
                    organizationId,
                    ruleId
                  );

                  if (assignedAgentId) {
                    transformedLead['assigned_to'] = assignedAgentId;

                    // Validation: Verify assigned_to was set correctly
                  } else {
                    console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
                  }
                } else {
                }
              } else {
                console.warn('⚠️ Cannot assign lead: missing formId or organizationId', {
                  formId: !!formIdString,
                  organizationId: !!organizationId
                });
              }
            } catch (assignErr) {
              console.error('❌ Assignment by form rule failed:', assignErr);
              console.error('❌ Error details:', {
                message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
                stack: assignErr instanceof Error ? assignErr.stack : undefined
              });
              // Continue without assignment - don't block lead insertion
            }

            // Log transformedLead structure before insert to verify assigned_to

            // Insert lead into your existing leads table
            const { data: insertedLead, error } = await supabase
              .from('leads')
              .insert(transformedLead)
              .select()
              .single();

            // Post-insert verification: Check if assigned_to was saved correctly
            if (insertedLead) {
              const expectedAssignedTo = transformedLead['assigned_to'];
              const actualAssignedTo = insertedLead.assigned_to;

              if (expectedAssignedTo && expectedAssignedTo !== actualAssignedTo) {
                console.error('❌ ASSIGNMENT MISMATCH!', {
                  expected: expectedAssignedTo,
                  actual: actualAssignedTo,
                  leadId: insertedLead.id
                });
              } else if (actualAssignedTo) {
              }
            }

            if (error) {
              throw new Error(`Database error: ${error.message}`);
            }

            newLeadsCount++;

            // 🕒 Create Timeline Event for Lead Creation
            try {
              const timelineEventData = {
                lead_id: insertedLead.id,
                organization_id: insertedLead.organization_id || organizationId,
                agent_id: insertedLead.assigned_to || insertedLead.organization_id || organizationId,
                event_type: 'status_change',
                event_subtype: 'status_updated',
                title: 'Lead Created',
                description: `Lead captured from Meta Ads (Manual Sync)`,
                metadata: {
                  source: 'Meta Ads Manual Sync',
                  form_id: formId
                },
                event_date: new Date().toISOString(),
                priority: 'normal',
                is_private: false
              };

              const { error: tlError } = await supabase
                .from('timeline_events')
                .insert(timelineEventData);

              if (tlError) console.error('❌ Failed to create timeline event:', tlError);
            } catch (e) {
              console.error('❌ Exception creating timeline event:', e);
            }

            // Send notification for new lead creation
            const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';

            await notifyNewLeadToOrganization({
              leadId: insertedLead.id,
              leadName: leadName,
              leadSource: insertedLead.lead_source || 'Meta Ads',
              organizationId: organizationId,
              organizationName: 'Meta Webhook Organization',
              leadEmail: insertedLead.email,
              leadPhone: insertedLead.phone,
              leadCompany: insertedLead.company
            });

          } catch (error) {
            console.error(`❌ Error processing lead ${lead.id}:`, error);
          }
        }

      } else {
      }

      return { newLeads: newLeadsCount, existingLeads: existingLeadsCount };

    } catch (error) {
      console.error('❌ Error fetching Facebook leads:', error);
      return { newLeads: 0, existingLeads: 0 };
    }
  }

  /**
   * Fetch leads from ALL active forms (optimized approach)
   * Uses cached active form IDs from campaign monitoring
   */
  static async fetchAllLeadsFromForm(organizationId: string): Promise<void> {

    // Get Meta Webhook configurations from database (your form data)
    const configs = await this.getMetaWebhookConfigsWithFallback(organizationId);

    if (configs.length === 0) {
      console.error('❌ No Meta Webhook configurations found. Please configure Meta Webhook settings in the UI.');
      return;
    }


    try {
      // Import the cache service
      const { ActiveFormsCacheService } = await import('../services/activeFormsCacheService.js');

      // Get all active forms from cache
      const activeForms = ActiveFormsCacheService.getActiveForms();

      if (activeForms.length === 0) {
        return;
      }

      activeForms.forEach((form, index) => {
      });

      let totalNewLeads = 0;
      let totalExistingLeads = 0;
      let totalErrors = 0;

      // Fetch leads from each active form using Meta Webhook configurations
      for (const form of activeForms) {
        try {

          // Find the appropriate configuration for this form
          // For now, use the first configuration (you can enhance this logic later)
          const config = configs[0];
          if (!config) {
            console.error(`❌ No Meta Webhook configuration available for form ${form.formId}`);
            totalErrors++;
            continue;
          }


          const since = getMetaLeadsSinceTimestamp();
          const response = await fetch(
            `https://graph.facebook.com/v23.0/${form.formId}/leads?fields=created_time,id,ad_id,form_id,field_data,platform&since=${since}&access_token=${config.page_token}`
          );
          const data = await response.json();

          if (data.error) {
            console.error(`⚠️ Facebook Graph API Error for form ${form.formId}:`, data.error);
            totalErrors++;
            continue;
          }

          if (!data.data || !Array.isArray(data.data)) {
            continue;
          }

          const recentLeads = data.data.filter((lead: FacebookLeadData) => isLeadWithinLookback(lead.created_time));

          if (recentLeads.length !== data.data.length) {
          }


          let formNewLeads = 0;
          let formExistingLeads = 0;

          // Process each lead
          for (const leadData of recentLeads) {
            // Check if lead already exists using ad_lead_id field (exact duplicate check)
            const { data: existingLead, error: checkError } = await supabase
              .from('leads')
              .select('id')
              .eq('ad_lead_id', leadData.id)
              .maybeSingle();

            if (checkError) {
              console.error(`❌ Error checking for duplicate lead ${leadData.id}:`, checkError);
              // Continue anyway - better to attempt insert than lose the lead
            }

            if (existingLead) {
              formExistingLeads++;
              continue;
            }

            // Transform and insert lead using the configuration
            const transformedLead = await this.transformFacebookLeadToCRMFormat(leadData, organizationId, config, leadData.form_id);

            // Also check for duplicates by email/phone using DuplicateLeadService
            const duplicateCheckData = {
              email: (transformedLead['email'] as string | null) || null,
              phone: (transformedLead['phone'] as string | null) || null,
              mobile: (transformedLead['mobile'] as string | null) || null,
              organization_id: organizationId
            };

            const duplicateCheck = await DuplicateLeadService.shouldCreateLead(duplicateCheckData, 'reject');

            if (!duplicateCheck.shouldCreate) {
              formExistingLeads++;
              continue; // Skip this duplicate lead
            }


            // Assign lead based on form -> rule mapping
            try {
              // Convert form_id to string explicitly to ensure type matching
              const formIdString = leadData.form_id ? String(leadData.form_id) : null;

              if (formIdString && organizationId) {
                const ruleId = await MetaFormsService.getFormAssignmentRuleByFormId(organizationId, formIdString);

                if (ruleId) {
                  const assignedAgentId = await AssignmentService.assignLeadToRule(
                    transformedLead,
                    organizationId,
                    ruleId
                  );

                  if (assignedAgentId) {
                    transformedLead['assigned_to'] = assignedAgentId;

                    // Validation: Verify assigned_to was set correctly
                  } else {
                    console.warn(`⚠️ Rule ${ruleId} found but no agent was assigned. Rule may have no agents configured.`);
                  }
                } else {
                }
              } else {
                console.warn('⚠️ Cannot assign lead: missing formId or organizationId', {
                  formId: !!formIdString,
                  organizationId: !!organizationId
                });
              }
            } catch (assignErr) {
              console.error('❌ Assignment by form rule failed:', assignErr);
              console.error('❌ Error details:', {
                message: assignErr instanceof Error ? assignErr.message : 'Unknown error',
                stack: assignErr instanceof Error ? assignErr.stack : undefined
              });
              // Continue without assignment - don't block lead insertion
            }

            // Log transformedLead structure before insert to verify assigned_to

            const { data: insertedLead, error } = await supabase
              .from('leads')
              .insert(transformedLead)
              .select()
              .single();

            if (!error && insertedLead) {
              formNewLeads++;

              // Post-insert verification: Check if assigned_to was saved correctly
              const expectedAssignedTo = transformedLead['assigned_to'];
              const actualAssignedTo = insertedLead.assigned_to;

              if (expectedAssignedTo && expectedAssignedTo !== actualAssignedTo) {
                console.error('❌ ASSIGNMENT MISMATCH!', {
                  expected: expectedAssignedTo,
                  actual: actualAssignedTo,
                  leadId: insertedLead.id
                });
              } else if (actualAssignedTo) {
              }
            } else {
              console.error(`   ❌ Failed to save lead ${leadData.id}:`, error);
              totalErrors++;
            }
          }

          totalNewLeads += formNewLeads;
          totalExistingLeads += formExistingLeads;


        } catch (error) {
          console.error(`❌ Error fetching leads from form ${form.formId}:`, error);
          totalErrors++;
        }
      }


    } catch (error) {
      console.error('❌ Error auto-fetching Facebook leads:', error);
    }
  }

  /**
   * Test webhook endpoint
   * Requires organization_id in query parameters
   */
  static async testWebhook(req: Request, res: Response): Promise<void> {
    const { organization_id } = req.query;

    if (!organization_id || typeof organization_id !== 'string') {
      res.status(400).json({
        error: 'Missing organization_id',
        message: 'Please provide organization_id as a query parameter'
      });
      return;
    }

    const testLeadData = {
      id: `test_fb_${Date.now()}`,
      ad_id: 'test_ad',
      form_id: process.env.FACEBOOK_LEADGEN_FORM_ID || 'test_form',
      created_time: new Date().toISOString(),
      field_data: [
        { name: 'full_name', values: ['Test User'] },
        { name: 'email', values: [`test.${Date.now()}@example.com`] },
        { name: 'phone_number', values: ['+1234567890'] },
        { name: 'company_name', values: ['Test Company'] }
      ]
    };


    try {
      const transformedLead = await FacebookLeadAdsWebhook.transformFacebookLeadToCRMFormat(testLeadData, organization_id, undefined, undefined);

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

      const formId = process.env.FACEBOOK_LEADGEN_FORM_ID;
      const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;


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

      const pageAccessToken = process.env.FACEBOOK_PAGE_ACCESS_TOKEN;

      if (!pageAccessToken) {
        res.status(400).json({
          success: false,
          error: 'Page Access Token not set',
          message: 'Please configure FACEBOOK_PAGE_ACCESS_TOKEN environment variable'
        });
        return;
      }


      // Get page ID first
      let pageId = null;
      try {
        const pageResponse = await fetch(`https://graph.facebook.com/v23.0/me?fields=id,name&access_token=${pageAccessToken}`);
        const pageData = await pageResponse.json();

        if (pageData.error) {
          console.error('❌ Error fetching page info:', pageData.error);
        } else {
          pageId = pageData.id;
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
            allForms.forEach((form: { id: string; name: string; status: string; leads_count: number }) => {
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
        currentFormId: process.env.FACEBOOK_LEADGEN_FORM_ID,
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

  /**
   * Test all Meta Webhook configurations for an organization
   */
  static async testAllConfigurations(req: Request, res: Response): Promise<void> {
    try {
      const organizationId = req.query.organization_id as string;

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'Missing organization_id parameter',
          message: 'Please provide organization_id as a query parameter'
        });
        return;
      }


      // Get all configurations for this organization
      const configs = await this.getMetaWebhookConfigsWithFallback(organizationId);

      if (configs.length === 0) {
        res.status(404).json({
          success: false,
          error: 'No configurations found',
          message: `No Meta Webhook configurations found for organization ${organizationId}`,
          configs: []
        });
        return;
      }


      const results = [];

      // Test each configuration
      for (let i = 0; i < configs.length; i++) {
        const config = configs[i];
        if (!config) continue;


        try {
          // Test Facebook API connection
          const response = await fetch(`https://graph.facebook.com/v18.0/${config.page_id}?access_token=${config.page_token}`);
          const pageData = await response.json();

          if (pageData.error) {
            results.push({
              configIndex: i + 1,
              pageId: config.page_id,
              appId: config.app_id,
              status: 'error',
              error: pageData.error.message,
              details: pageData.error
            });
          } else {
            results.push({
              configIndex: i + 1,
              pageId: config.page_id,
              appId: config.app_id,
              status: 'success',
              pageName: pageData.name,
              pageData: pageData
            });
          }

        } catch (error) {
          results.push({
            configIndex: i + 1,
            pageId: config.page_id,
            appId: config.app_id,
            status: 'error',
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      const successCount = results.filter(r => r.status === 'success').length;
      const errorCount = results.filter(r => r.status === 'error').length;


      res.status(200).json({
        success: true,
        message: `Tested ${configs.length} configuration(s) for organization ${organizationId}`,
        organizationId,
        totalConfigs: configs.length,
        successCount,
        errorCount,
        results
      });

    } catch (error) {
      console.error('❌ Error testing all configurations:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}
