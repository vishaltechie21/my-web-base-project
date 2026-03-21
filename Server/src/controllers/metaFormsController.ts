// controllers/metaFormsController.ts
import { Request, Response } from 'express';
import { MetaFormsService } from '../services/metaFormsService.js';

export class MetaFormsController {
  /**
   * Get all Meta forms for an organization
   */
  static async getForms(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id } = req.query;

      if (!organization_id || typeof organization_id !== 'string') {
        res.status(400).json({
          success: false,
          error: 'Missing organization_id parameter',
          message: 'Please provide organization_id as a query parameter'
        });
        return;
      }

      console.log('🔄 Fetching Meta forms for organization:', organization_id);

      const forms = await MetaFormsService.getFormsByOrganization(organization_id);

      res.json({
        success: true,
        forms: forms,
        count: forms.length,
        message: `Successfully fetched ${forms.length} Meta forms`
      });

    } catch (error) {
      console.error('❌ Error in getForms:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get Meta forms with their configuration details
   */
  static async getFormsWithConfig(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id } = req.query;

      if (!organization_id || typeof organization_id !== 'string') {
        res.status(400).json({
          success: false,
          error: 'Missing organization_id parameter',
          message: 'Please provide organization_id as a query parameter'
        });
        return;
      }

      console.log('🔄 Fetching Meta forms with config for organization:', organization_id);

      const forms = await MetaFormsService.getFormsWithConfig(organization_id);

      res.json({
        success: true,
        forms: forms,
        count: forms.length,
        message: `Successfully fetched ${forms.length} Meta forms with configuration`
      });

    } catch (error) {
      console.error('❌ Error in getFormsWithConfig:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get a specific Meta form by ID
   */
  static async getFormById(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter',
          message: 'Please provide formId in the URL path'
        });
        return;
      }

      console.log('🔄 Fetching Meta form by ID:', formId);

      const form = await MetaFormsService.getFormById(formId);

      if (!form) {
        res.status(404).json({
          success: false,
          error: 'Form not found',
          message: `No Meta form found with ID: ${formId}`
        });
        return;
      }

      res.json({
        success: true,
        form: form,
        message: 'Successfully fetched Meta form'
      });

    } catch (error) {
      console.error('❌ Error in getFormById:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Create a new Meta form
   */
  static async createForm(req: Request, res: Response): Promise<void> {
    try {
      const formData = req.body;

      // Validate required fields
      if (!formData.form_id || !formData.form_name || !formData.meta_config_id) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields',
          message: 'Please provide form_id, form_name, and meta_config_id'
        });
        return;
      }

      console.log('🔄 Creating new Meta form:', formData.form_name);

      const form = await MetaFormsService.createForm(formData);

      res.status(201).json({
        success: true,
        form: form,
        message: 'Meta form created successfully'
      });

    } catch (error) {
      console.error('❌ Error in createForm:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Update an existing Meta form
   */
  static async updateForm(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;
      const updates = req.body;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter',
          message: 'Please provide formId in the URL path'
        });
        return;
      }

      console.log('🔄 Updating Meta form:', formId);

      const form = await MetaFormsService.updateForm(formId, updates);

      res.json({
        success: true,
        form: form,
        message: 'Meta form updated successfully'
      });

    } catch (error) {
      console.error('❌ Error in updateForm:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Delete a Meta form
   */
  static async deleteForm(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter',
          message: 'Please provide formId in the URL path'
        });
        return;
      }

      console.log('🔄 Deleting Meta form:', formId);

      await MetaFormsService.deleteForm(formId);

      res.json({
        success: true,
        message: 'Meta form deleted successfully'
      });

    } catch (error) {
      console.error('❌ Error in deleteForm:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get all active Meta forms across all organizations
   */
  static async getAllActiveForms(req: Request, res: Response): Promise<void> {
    try {
      console.log('🔄 Fetching all active Meta forms');

      const forms = await MetaFormsService.getAllActiveForms();

      res.json({
        success: true,
        forms: forms,
        count: forms.length,
        message: `Successfully fetched ${forms.length} active Meta forms`
      });

    } catch (error) {
      console.error('❌ Error in getAllActiveForms:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get forms by platform
   */
  static async getFormsByPlatform(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, platform } = req.query;

      if (!organization_id || typeof organization_id !== 'string') {
        res.status(400).json({
          success: false,
          error: 'Missing organization_id parameter',
          message: 'Please provide organization_id as a query parameter'
        });
        return;
      }

      if (!platform || (platform !== 'facebook' && platform !== 'instagram')) {
        res.status(400).json({
          success: false,
          error: 'Invalid platform parameter',
          message: 'Please provide platform as "facebook" or "instagram"'
        });
        return;
      }

      console.log('🔄 Fetching Meta forms by platform:', platform, 'for organization:', organization_id);

      const forms = await MetaFormsService.getFormsByPlatform(organization_id, platform as 'facebook' | 'instagram');

      res.json({
        success: true,
        forms: forms,
        count: forms.length,
        message: `Successfully fetched ${forms.length} ${platform} forms`
      });

    } catch (error) {
      console.error('❌ Error in getFormsByPlatform:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Update form status
   */
  static async updateFormStatus(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;
      const { status } = req.body;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter',
          message: 'Please provide formId in the URL path'
        });
        return;
      }

      if (!status || !['active', 'inactive', 'paused'].includes(status)) {
        res.status(400).json({
          success: false,
          error: 'Invalid status parameter',
          message: 'Please provide status as "active", "inactive", or "paused"'
        });
        return;
      }

      console.log('🔄 Updating Meta form status:', formId, 'to', status);

      const form = await MetaFormsService.updateFormStatus(formId, status as 'active' | 'inactive' | 'paused');

      res.json({
        success: true,
        form: form,
        message: `Meta form status updated to ${status}`
      });

    } catch (error) {
      console.error('❌ Error in updateFormStatus:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Get form statistics for an organization
   */
  static async getFormStatistics(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id } = req.query;

      if (!organization_id || typeof organization_id !== 'string') {
        res.status(400).json({
          success: false,
          error: 'Missing organization_id parameter',
          message: 'Please provide organization_id as a query parameter'
        });
        return;
      }

      console.log('🔄 Fetching Meta form statistics for organization:', organization_id);

      const stats = await MetaFormsService.getFormStatistics(organization_id);

      res.json({
        success: true,
        statistics: stats,
        message: 'Successfully fetched Meta form statistics'
      });

    } catch (error) {
      console.error('❌ Error in getFormStatistics:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Fetch and save active forms from Meta Graph API
   * Uses GET /{page_id}/leadgen_forms endpoint
   */
  static async fetchAndSaveActiveForms(req: Request, res: Response): Promise<void> {
    try {
      const { organization_id, meta_config_id, page_id, page_token, platform } = req.body;

      // Validate required fields
      if (!organization_id || !meta_config_id || !page_id || !page_token || !platform) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields',
          message: 'Please provide organization_id, meta_config_id, page_id, page_token, and platform'
        });
        return;
      }

      if (!['facebook', 'instagram'].includes(platform)) {
        res.status(400).json({
          success: false,
          error: 'Invalid platform',
          message: 'Platform must be either "facebook" or "instagram"'
        });
        return;
      }

      console.log('🔄 Fetching and saving active forms from Meta API');
      console.log(`   Organization: ${organization_id}`);
      console.log(`   Page ID: ${page_id}`);
      console.log(`   Platform: ${platform}`);

      const result = await MetaFormsService.fetchAndSaveActiveFormsFromMeta(
        organization_id,
        meta_config_id,
        page_id,
        page_token,
        platform as 'facebook' | 'instagram'
      );

      res.json({
        success: true,
        fetched: result.fetched,
        saved: result.saved,
        forms: result.forms,
        message: `Successfully fetched ${result.fetched} forms and saved ${result.saved} new active forms`
      });

    } catch (error) {
      console.error('❌ Error in fetchAndSaveActiveForms:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Set assignment rule for a form
   */
  static async setFormAssignmentRule(req: Request, res: Response): Promise<void> {
    try {
      let { formId } = req.params;
      const { rule_id, assign_existing } = req.body;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter'
        });
        return;
      }

      // Decode URL encoding and trim whitespace
      formId = decodeURIComponent(formId).trim();

      console.log('🔄 Setting assignment rule for form:', formId, 'to rule:', rule_id);
      console.log('📋 FormId details:', {
        original: req.params.formId,
        decoded: formId,
        length: formId.length,
        isUUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(formId)
      });
      console.log('📋 Assign existing leads:', assign_existing !== false); // Default to true

      const form = await MetaFormsService.setFormAssignmentRule(
        formId,
        rule_id || null,
        assign_existing !== false // Default to true unless explicitly set to false
      );

      res.json({
        success: true,
        form: form,
        message: rule_id
          ? 'Assignment rule set successfully. Existing unassigned leads have been assigned.'
          : 'Assignment rule removed successfully'
      });
    } catch (error) {
      console.error('❌ Error in setFormAssignmentRule:', error);
      console.error('❌ Error stack:', error instanceof Error ? error.stack : 'No stack trace');
      console.error('❌ Error details:', {
        message: error instanceof Error ? error.message : String(error),
        formId: req.params.formId,
        ruleId: req.body.rule_id
      });
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        details: process.env.NODE_ENV === 'development' ? (error instanceof Error ? error.stack : String(error)) : undefined
      });
    }
  }

  /**
   * Get assignment rule for a form
   */
  static async getFormAssignmentRule(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter'
        });
        return;
      }

      const ruleId = await MetaFormsService.getFormAssignmentRule(formId);

      res.json({
        success: true,
        rule_id: ruleId,
        message: ruleId ? 'Assignment rule found' : 'No assignment rule set'
      });
    } catch (error) {
      console.error('❌ Error in getFormAssignmentRule:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Health check
   */
  static async healthCheck(req: Request, res: Response): Promise<void> {
    res.json({
      success: true,
      status: 'healthy',
      service: 'Meta Forms API',
      timestamp: new Date().toISOString()
    });
  }
  /**
   * Get leads for a specific form
   */
  static async getFormLeads(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;
      const { limit, after } = req.query;

      if (!formId) {
        res.status(400).json({ success: false, error: 'Missing formId parameter' });
        return;
      }

      console.log('🔄 Fetching leads for form:', formId);

      // 1. Get form with config to get the page token
      const form = await MetaFormsService.getFormWithConfigById(formId);

      if (!form) {
        res.status(404).json({ success: false, error: 'Form not found' });
        return;
      }

      const pageToken = form.meta_config?.page_token;

      if (!pageToken) {
        res.status(400).json({ success: false, error: 'Form configuration missing page token' });
        return;
      }

      // Use form.form_id (Meta's ID) not form.id (UUID)
      const metaFormId = form.form_id;

      // 2. Fetch leads
      const leadsData = await MetaFormsService.fetchLeadsForForm(
        metaFormId,
        pageToken,
        limit ? Number(limit) : undefined,
        after as string
      );

      res.json({
        success: true,
        data: leadsData,
      });

    } catch (error) {
      console.error('❌ Error in getFormLeads:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Sync leads for a specific form (Fetch and save to CRM)
   */
  static async syncFormLeads(req: Request, res: Response): Promise<void> {
    try {
      const { formId } = req.params;

      if (!formId) {
        res.status(400).json({
          success: false,
          error: 'Missing formId parameter'
        });
        return;
      }

      console.log('🔄 Syncing leads for Meta form:', formId);

      // 1. Get form to get Meta's form_id and organization_id
      const form = await MetaFormsService.getFormById(formId);

      if (!form) {
        res.status(404).json({
          success: false,
          error: 'Form not found',
          message: `No Meta form found with internal ID: ${formId}`
        });
        return;
      }

      if (!form.organization_id) {
        res.status(400).json({
          success: false,
          error: 'Form is not associated with an organization'
        });
        return;
      }

      // 2. Trigger sync
      const { FacebookLeadAdsWebhook } = await import('../webhook/facebookLeadAdsWebhook.js');
      const result = await FacebookLeadAdsWebhook.fetchAllLeadsFromFormById(form.form_id, form.organization_id);

      res.json({
        success: true,
        newLeads: result.newLeads,
        existingLeads: result.existingLeads,
        message: `Successfully synced leads for form "${form.form_name}". Found ${result.newLeads} new leads and ${result.existingLeads} existing leads.`
      });

    } catch (error) {
      console.error('❌ Error in syncFormLeads:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Subscribe Page to App
   */
  static async subscribePage(req: Request, res: Response): Promise<void> {
    try {
      const { page_id, page_token } = req.body;

      if (!page_id || !page_token) {
        res.status(400).json({
          success: false,
          error: 'Missing required parameters',
          message: 'page_id and page_token are required'
        });
        return;
      }

      console.log('🔄 Subscribing Page to Meta App:', page_id);

      const result = await MetaFormsService.subscribePageToApp(page_id, page_token);

      if (result.success) {
        res.json({
          success: true,
          message: result.message
        });
      } else {
        res.status(500).json({
          success: false,
          error: result.message
        });
      }

    } catch (error) {
      console.error('❌ Error in subscribePage:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Sync leads for all forms with assignment rules (Last 24h)
   */
  static async syncAllConfiguredLeads(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'Missing organizationId parameter'
        });
        return;
      }

      console.log('🔄 Syncing 24h leads for all configured Meta forms for org:', organizationId);

      const result = await MetaFormsService.syncAllLeadsForConfiguredForms(organizationId);

      res.json({
        success: true,
        ...result,
        message: `Processed ${result.formsProcessed} forms. Found ${result.totalNewLeads} new leads.`
      });

    } catch (error) {
      console.error('❌ Error in syncAllConfiguredLeads:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Validate and refresh Meta Page Access Tokens
   */
  static async validateAndRefreshTokens(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'Missing organizationId parameter'
        });
        return;
      }

      console.log('🔄 Triggered Meta token validation/refresh for org:', organizationId);

      const result = await MetaFormsService.validateAndRefreshPageTokens(organizationId);

      res.json(result);

    } catch (error) {
      console.error('❌ Error in validateAndRefreshTokens:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Sync leads for all forms of an organization (Full Sync)
   */
  static async syncAllOrganizationLeads(req: Request, res: Response): Promise<void> {
    try {
      const { organizationId } = req.params;

      if (!organizationId) {
        res.status(400).json({
          success: false,
          error: 'Missing organizationId parameter'
        });
        return;
      }

      console.log('🔄 Triggered manual full sync for all Meta forms for org:', organizationId);

      const result = await MetaFormsService.syncAllOrganizationLeads(organizationId);

      res.json({
        success: true,
        ...result,
        message: `Successfully processed ${result.formsProcessed} forms. Found ${result.totalNewLeads} new leads.`
      });

    } catch (error) {
      console.error('❌ Error in syncAllOrganizationLeads:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }
}

export default MetaFormsController;
