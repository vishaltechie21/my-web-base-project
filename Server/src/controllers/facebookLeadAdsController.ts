import { Request, Response } from 'express';
import { MetaAdsAPI } from '../services/metaAdsService.js';
import { supabase } from '../config/database.js';

export class FacebookLeadAdsController {
  // Fetch Facebook Lead Ads leads
  static async fetchLeads(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, accountId, startDate, endDate, userId } = req.body;

      if (!accessToken || !accountId) {
        res.status(400).json({ error: 'Access token and account ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Facebook Lead Ads fetch request...');
      console.log('📊 Account ID:', accountId);
      console.log('📅 Date range:', startDate || 'default', 'to', endDate || 'default');
      console.log('👤 User ID:', userId || 'Not provided');

      // 1. Identify organization
      let organizationId = null;
      if (userId) {
        const { data: user } = await supabase
          .from('users')
          .select('id, organization_id, role')
          .eq('id', userId)
          .single();

        if (user) {
          organizationId = user.role === 'organization' ? user.id : user.organization_id;
        }
      }

      // 2. Fetch leads from Meta Ads API
      const metaAdsAPI = new MetaAdsAPI();
      const fetchedLeads = await metaAdsAPI.getLeads(accessToken, accountId, startDate, endDate);

      console.log('✅ Backend: Successfully fetched', fetchedLeads.length, 'Facebook leads');

      // 3. Process and save leads
      let savedCount = 0;
      let duplicateCount = 0;
      let skippedFormCount = 0;
      const processedLeads = [];

      if (fetchedLeads.length > 0) {
        const { DuplicateLeadService } = await import('../services/duplicateLeadService.js');
        const { AssignmentService } = await import('../services/assignmentService.js');
        const { LeadTransformer } = await import('../utils/leadUtils.js');

        // Get existing forms in meta_forms to skip them if requested
        const { data: existingForms } = await supabase
          .from('meta_forms')
          .select('form_id')
          .eq('organization_id', organizationId);

        const existingFormIds = new Set(existingForms?.map(f => f.form_id) || []);

        // Get the ad account rules
        let ruleId = null;
        const { data: adAccount } = await supabase
          .from('ad_accounts')
          .select('rule_id')
          .eq('account_id', accountId)
          .eq('platform', 'meta_ads')
          .single();

        if (adAccount?.rule_id) {
          ruleId = adAccount.rule_id;
        }

        for (const lead of fetchedLeads) {
          try {
            // Skip if form is already in meta_forms (being managed by Meta Forms/Webhook)
            if (existingFormIds.has(lead.formId)) {
              skippedFormCount++;
              continue;
            }

            // Check if lead already exists by Meta Lead ID (Exact Duplicate)
            if (lead.leadId) {
              const { data: existingLead } = await supabase
                .from('leads')
                .select('id')
                .eq('ad_lead_id', lead.leadId)
                .maybeSingle();

              if (existingLead) {
                console.log(`⚠️ Lead ${lead.leadId} already exists (by ad_lead_id), skipping duplicate`);
                duplicateCount++;
                continue;
              }
            }

            // Check for duplicates (Phone/Email mapping)
            const duplicateCheck = await DuplicateLeadService.shouldCreateLead({
              email: lead.email,
              phone: lead.phone,
              organization_id: organizationId
            });

            if (!duplicateCheck.shouldCreate) {
              duplicateCount++;
              continue;
            }

            // Transform lead
            const transformedLead = LeadTransformer.transformMetaAdsLead(lead);
            transformedLead.organization_id = organizationId;

            // Assign lead
            const assignedAgentId = await AssignmentService.assignLeadToRule(
              transformedLead,
              organizationId,
              ruleId
            );

            if (assignedAgentId) {
              transformedLead.assigned_to = assignedAgentId;
            }

            // Insert into DB
            const { data: insertedLead, error: insertError } = await supabase
              .from('leads')
              .insert(transformedLead)
              .select()
              .single();

            if (insertError) {
              console.error('❌ Backend: Error inserting lead:', insertError);
              continue;
            }

            savedCount++;
            processedLeads.push(insertedLead);
          } catch (leadError) {
            console.error('❌ Backend: Error processing individual lead:', leadError);
          }
        }
      }

      res.json({
        success: true,
        leads: processedLeads,
        count: savedCount,
        duplicates: duplicateCount,
        skippedForms: skippedFormCount,
        message: `Successfully synced ${savedCount} new leads (${duplicateCount} duplicates skipped, ${skippedFormCount} from already managed forms skipped)`
      });

    } catch (error) {
      console.error('❌ Backend: Error in Facebook leads fetch endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Fetch Facebook Lead Forms
  static async fetchLeadForms(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, accountId } = req.body;

      if (!accessToken || !accountId) {
        res.status(400).json({ error: 'Access token and account ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Facebook Lead Forms fetch request...');
      console.log('📊 Account ID:', accountId);

      // Use MetaAdsAPI directly
      const metaAdsAPI = new MetaAdsAPI();

      // Fetch lead forms from Facebook Graph API
      const leadForms = await metaAdsAPI.getLeadForms(accessToken, accountId);

      console.log('✅ Backend: Successfully fetched', leadForms.length, 'lead forms');
      res.json({
        success: true,
        leadForms: leadForms,
        count: leadForms.length,
        message: `Successfully fetched ${leadForms.length} lead forms`
      });

    } catch (error) {
      console.error('❌ Backend: Error in Facebook lead forms fetch endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Fetch Active Forms in Campaigns
  static async fetchActiveFormsInCampaigns(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken, accountId } = req.body;

      if (!accessToken || !accountId) {
        res.status(400).json({ error: 'Access token and account ID are required' });
        return;
      }

      console.log('🔄 Backend: Processing Active Forms in Campaigns fetch request...');
      console.log('📊 Account ID:', accountId);

      // Use MetaAdsAPI directly
      const metaAdsAPI = new MetaAdsAPI();

      // Fetch active forms in campaigns from Facebook Graph API
      const activeFormsInCampaigns = await metaAdsAPI.getActiveFormsInCampaigns(accessToken, accountId);

      console.log('✅ Backend: Successfully fetched', activeFormsInCampaigns.length, 'active forms in campaigns');
      res.json({
        success: true,
        activeFormsInCampaigns: activeFormsInCampaigns,
        count: activeFormsInCampaigns.length,
        message: `Successfully fetched ${activeFormsInCampaigns.length} active forms in campaigns`
      });

    } catch (error) {
      console.error('❌ Backend: Error in Active Forms in Campaigns fetch endpoint:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  // Health check
  static async healthCheck(req: Request, res: Response): Promise<void> {
    res.json({
      status: 'healthy',
      service: 'Facebook Lead Ads API',
      timestamp: new Date().toISOString()
    });
  }
}
