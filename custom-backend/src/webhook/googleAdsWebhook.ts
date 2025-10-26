// import { Request, Response } from 'express';
// import { supabase } from '../config/database.js';
// import { GoogleAdsWebhookPayload, WebhookResponse, ProcessedLead, WebhookError } from '../types/webhook.js';
// import { GoogleAdsLead } from '../types/googleAds.js';
// import { LeadValidator, LeadTransformer } from '../utils/leadUtils.js';
// import { notifyNewLeadToOrganization } from '../services/notificationService.js';
// import { AssignmentService } from '../services/assignmentService.js';

// export class GoogleAdsWebhook {
  
//   static async handleWebhookByToken(req: Request, res: Response): Promise<void> {
//     try {
//       const { organizationToken } = req.params;
//       console.log('📥 Received Google Ads webhook for organization:', organizationToken);

//       // Get organization by token
//       const { data: organization, error: orgError } = await supabase
//         .from('users')
//         .select('id, name, role')
//         .eq('organization_token', organizationToken)
//         .eq('role', 'organization')
//         .single();

//       if (orgError || !organization) {
//         console.error("❌ Organization not found for token:", organizationToken);
//         res.status(404).json({ error: 'Organization not found' });
//         return;
//       }

//       console.log("🏢 Organization found:", organization.name);

//       // Process the webhook with organization context
//       const payload: GoogleAdsWebhookPayload = req.body;
      
//       // Extract leads from various possible payload structures
//       let leads: GoogleAdsLead[] = [];
      
//       // Handle Google Ads Lead Form Extension format
//       if (payload.lead_id && payload.user_column_data) {
//         const googleAdsLead: GoogleAdsLead = {
//           leadId: payload.lead_id,
//           campaignId: payload.campaign_id || '',
//           adGroupId: payload.adgroup_id || '',
//           keyword: '',
//           gclid: payload.gcl_id || '',
//           firstName: payload.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ')[0] || null,
//           lastName: payload.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ').slice(1).join(' ') || null,
//           email: payload.user_column_data.find(col => col.column_id === 'EMAIL')?.string_value || null,
//           phone: payload.user_column_data.find(col => col.column_id === 'PHONE_NUMBER')?.string_value || null,
//           company: payload.user_column_data.find(col => col.column_name === 'Company')?.string_value || null,
//           jobTitle: payload.user_column_data.find(col => col.column_name === 'Job Title')?.string_value || null,
//           country: null,
//           city: payload.user_column_data.find(col => col.column_id === 'CITY')?.string_value || null,
//           postalCode: null,
//           conversionType: null,
//           conversionValue: 0,
//           conversionCurrency: 'USD',
//           adNetwork: null,
//           device: null,
//           createdTime: new Date().toISOString()
//         };
//         leads = [googleAdsLead];
//       }
//       // Handle other formats
//       else if (payload.leads) {
//         leads = payload.leads;
//       } else if (payload.lead) {
//         leads = [payload.lead];
//       } else if (payload.data) {
//         leads = payload.data;
//       } else if (payload.conversionData) {
//         leads = [payload.conversionData];
//       } else if (payload.formData) {
//         leads = [payload.formData];
//       }
      
//       if (leads.length === 0) {
//         res.status(400).json({
//           error: 'No leads found in payload',
//           message: 'Payload must contain leads, lead, data, conversionData, or formData'
//         });
//         return;
//       }

//       const processedLeads: ProcessedLead[] = [];
//       const errors: WebhookError[] = [];

//       // Process each lead with organization context
//       for (const lead of leads) {
//         try {
//           // Validate required fields
//           if (!LeadValidator.validateRequired(lead.email) && !LeadValidator.validateRequired(lead.phone)) {
//             throw new Error('Lead must have either email or phone number');
//           }

//           // Transform the lead data
//           const transformedLead = LeadTransformer.transformGoogleAdsLead(lead);
          
//           // Set organization_id from token
//           transformedLead.organization_id = organization.id;
          
//           // Find the ad account and get its rule_id
//           let ruleId = null;
//           if (lead.campaignId) {
//             const { data: adAccount } = await supabase
//               .from('ad_accounts')
//               .select('rule_id')
//               .eq('user_id', organization.id)
//               .eq('platform', 'google_ads')
//               .eq('account_id', lead.campaignId)
//               .single();
            
//             if (adAccount?.rule_id) {
//               ruleId = adAccount.rule_id;
//             }
//           }
          
//           // Assign lead to agent using assignment rules
//           const assignedAgentId = await AssignmentService.assignLeadToRule(
//             transformedLead,
//             organization.id,
//             ruleId
//           );
          
//           // Set assigned agent
//           if (assignedAgentId) {
//             transformedLead.assigned_to = assignedAgentId;
//             console.log('🎯 Lead assigned to agent:', assignedAgentId);
//           } else {
//             console.log('⚠️ No agent assigned - no available agents or rules');
//           }
          
//           // Insert into database
//           const { data, error } = await supabase
//             .from('leads')
//             .insert(transformedLead)
//             .select()
//             .single();

//           if (error) {
//             throw new Error(`Database error: ${error.message}`);
//           }

//           console.log('✅ Successfully inserted lead for organization:', organization.name, 'Lead ID:', data.id);
          
//           // Send notification for new lead creation
//           const leadName = data.full_name || `${data.first_name || ''} ${data.last_name || ''}`.trim() || 'Unknown Lead';
          
//           await notifyNewLeadToOrganization({
//             leadId: data.id,
//             leadName: leadName,
//             leadSource: data.lead_source || 'Google Ads Webhook',
//             organizationId: organization.id,
//             organizationName: organization.name,
//             leadEmail: data.email,
//             leadPhone: data.phone,
//             leadCompany: data.company
//           });

//           processedLeads.push({
//             id: data.id,
//             email: data.email,
//             firstName: data.first_name,
//             lastName: data.last_name,
//             company: data.company,
//             leadSource: data.lead_source
//           });

//         } catch (error) {
//           console.error('❌ Error processing lead:', error);
//           errors.push({
//             lead: lead,
//             error: error instanceof Error ? error.message : 'Unknown error'
//           });
//         }
//       }

//       const result: WebhookResponse = {
//         message: `Webhook processed successfully for ${organization.name}`,
//         processedLeads: processedLeads.length,
//         errors: errors.length,
//         details: {
//           processed: processedLeads,
//           errors: errors
//         }
//       };

//       console.log('📊 Webhook result:', result);
//       res.json(result);

//     } catch (error) {
//       console.error('💥 Webhook error:', error);
//       res.status(500).json({
//         error: 'Internal server error',
//         message: error instanceof Error ? error.message : 'Unknown error'
//       });
//     }
//   }
  
//   static async handleWebhook(req: Request, res: Response): Promise<void> {
//     try {
//       console.log('📥 Received Google Ads webhook:', JSON.stringify(req.body, null, 2));

//       const payload: GoogleAdsWebhookPayload = req.body;

//       // Extract leads from various possible payload structures
//       let leads: GoogleAdsLead[] = [];
      
//       // Handle Google Ads Lead Form Extension format
//       if (payload.lead_id && payload.user_column_data) {
//         const googleAdsLead: GoogleAdsLead = {
//           leadId: payload.lead_id,
//           campaignId: payload.campaign_id || '',
//           adGroupId: payload.adgroup_id || '',
//           keyword: '',
//           gclid: payload.gcl_id || '',
//           firstName: payload.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ')[0] || null,
//           lastName: payload.user_column_data.find(col => col.column_id === 'FULL_NAME')?.string_value?.split(' ').slice(1).join(' ') || null,
//           email: payload.user_column_data.find(col => col.column_id === 'EMAIL')?.string_value || null,
//           phone: payload.user_column_data.find(col => col.column_id === 'PHONE_NUMBER')?.string_value || null,
//           company: payload.user_column_data.find(col => col.column_name === 'Company')?.string_value || null,
//           jobTitle: payload.user_column_data.find(col => col.column_name === 'Job Title')?.string_value || null,
//           country: null,
//           city: payload.user_column_data.find(col => col.column_id === 'CITY')?.string_value || null,
//           postalCode: null,
//           conversionType: null,
//           conversionValue: 0,
//           conversionCurrency: 'USD',
//           adNetwork: null,
//           device: null,
//           createdTime: new Date().toISOString()
//         };
//         leads = [googleAdsLead];
//       }
//       // Handle other formats
//       else if (payload.leads) {
//         leads = payload.leads;
//       } else if (payload.lead) {
//         leads = [payload.lead];
//       } else if (payload.data) {
//         leads = payload.data;
//       } else if (payload.conversionData) {
//         leads = [payload.conversionData];
//       } else if (payload.formData) {
//         leads = [payload.formData];
//       }
      
//       if (leads.length === 0) {
//         res.status(400).json({
//           error: 'No leads found in payload',
//           message: 'Payload must contain leads, lead, data, conversionData, or formData'
//         });
//         return;
//       }

//       const processedLeads: ProcessedLead[] = [];
//       const errors: WebhookError[] = [];

//       // Process each lead
//       for (const lead of leads) {
//         try {
//           // Validate required fields
//           if (!LeadValidator.validateRequired(lead.email) && !LeadValidator.validateRequired(lead.phone)) {
//             throw new Error('Lead must have either email or phone number');
//           }

//           // Transform the lead data
//           const transformedLead = LeadTransformer.transformGoogleAdsLead(lead);
          
//           // Determine organization_id based on campaign or customer context
//           let organizationId = null;
          
//           // Try to find organization by campaign_id or customer_id
//           if (lead.campaignId) {
//             const { data: adAccount } = await supabase
//               .from('ad_accounts')
//               .select('user_id')
//               .eq('account_id', lead.campaignId)
//               .single();
              
//             if (adAccount) {
//               const { data: user } = await supabase
//                 .from('users')
//                 .select('id, organization_id, role')
//                 .eq('id', adAccount.user_id)
//                 .single();
                
//               if (user) {
//                 organizationId = user.role === 'organization' ? user.id : user.organization_id;
//               }
//             }
//           }
          
//           // Set organization_id in the lead data
//           transformedLead.organization_id = organizationId;
          
//           // Insert into database
//           const { data, error } = await supabase
//             .from('leads')
//             .insert(transformedLead)
//             .select()
//             .single();

//           if (error) {
//             throw new Error(`Database error: ${error.message}`);
//           }

//           console.log('✅ Successfully inserted lead:', data.id);
//           processedLeads.push({
//             id: data.id,
//             email: data.email,
//             firstName: data.first_name,
//             lastName: data.last_name,
//             company: data.company,
//             leadSource: data.lead_source
//           });

//         } catch (error) {
//           console.error('❌ Error processing lead:', error);
//           errors.push({
//             lead: lead,
//             error: error instanceof Error ? error.message : 'Unknown error'
//           });
//         }
//       }

//       const result: WebhookResponse = {
//         message: 'Webhook processed successfully',
//         processedLeads: processedLeads.length,
//         errors: errors.length,
//         details: {
//           processed: processedLeads,
//           errors: errors
//         }
//       };

//       console.log('📊 Webhook result:', result);
//       res.json(result);

//     } catch (error) {
//       console.error('💥 Webhook error:', error);
//       res.status(500).json({
//         error: 'Internal server error',
//         message: error instanceof Error ? error.message : 'Unknown error'
//       });
//     }
//   }

//   static async testWebhook(req: Request, res: Response): Promise<void> {
//     const testLead: GoogleAdsLead = {
//       leadId: `test_${Date.now()}`,
//       campaignId: 'test_campaign',
//       adGroupId: 'test_adgroup',
//       keyword: 'test keyword',
//       gclid: `test_gclid_${Date.now()}`,
//       firstName: 'Test',
//       lastName: 'User',
//       email: `test.${Date.now()}@example.com`,
//       phone: `+1${Math.floor(Math.random() * 9000000000) + 1000000000}`,
//       company: `Test Company ${Date.now()}`,
//       jobTitle: 'Test Manager',
//       country: 'USA',
//       city: 'Test City',
//       postalCode: '12345',
//       conversionType: 'Lead',
//       conversionValue: 0,
//       conversionCurrency: 'USD',
//       adNetwork: 'Google',
//       device: 'Desktop',
//       createdTime: new Date().toISOString()
//     };

//     const testPayload = {
//       lead: testLead
//     };

//     console.log('🧪 Running test webhook with payload:', testPayload);
    
//     // Process the test
//     try {
//       const transformedLead = LeadTransformer.transformGoogleAdsLead(testPayload.lead);
      
//       // For test webhook, set organization_id to null (test data)
//       transformedLead.organization_id = null;
      
//       const { data, error } = await supabase
//         .from('leads')
//         .insert(transformedLead)
//         .select()
//         .single();

//       if (error) {
//         throw new Error(`Database error: ${error.message}`);
//       }

//       res.json({
//         message: 'Test webhook successful',
//         testData: testPayload,
//         insertedLead: data
//       });
//     } catch (error) {
//       res.status(500).json({
//         error: 'Test webhook failed',
//         message: error instanceof Error ? error.message : 'Unknown error'
//       });
//     }
//   }
// }
