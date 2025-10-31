import { supabase } from '../config/database.js';
import type { MetaForm, MetaFormInsert, MetaFormUpdate, MetaFormWithConfig } from '../types/metaForms.js';
import pino from 'pino';
import { setTimeout } from 'timers/promises';

// Structured logger
const logger = pino();

// API version from environment variable or default to v20.0
const API_VERSION = process.env.META_API_VERSION || 'v20.0';

export class MetaFormsService {
  /**
   * Fetch all pages of forms from Meta Graph API with retry logic
   */
  private static async fetchAllForms(pageId: string, pageToken: string, platform: string) {
    let allForms: any[] = [];
    let nextCursor: string | null = null;

    do {
      const url = `https://graph.facebook.com/${API_VERSION}/${pageId}/leadgen_forms`;
      const params = new URLSearchParams({
        fields: 'id,name,status,created_time,leads_count',
        access_token: pageToken,
        ...(nextCursor ? { after: nextCursor } : {}),
      });

      try {
        const response = await this.fetchWithRetry(`${url}?${params.toString()}`);
        const data = await response.json();
        allForms = allForms.concat(data.data || []);
        nextCursor = data.paging?.cursors?.after || null;
      } catch (error: any) {
        logger.error({ pageId, platform, error: error.message }, 'Failed to fetch forms');
        throw error;
      }
    } while (nextCursor);

    return allForms;
  }

  /**
   * Fetch with retry logic for handling rate limits
   */
  private static async fetchWithRetry(url: string, retries = 3, delay = 1000) {
    for (let i = 0; i < retries; i++) {
      const response = await fetch(url);
      if (response.status === 429) {
        logger.warn({ url, attempt: i + 1 }, 'Rate limit hit, retrying');
        await setTimeout(delay * Math.pow(2, i));
        continue;
      }
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`Failed to fetch: ${errorData.error?.message || 'Unknown error'}`);
      }
      return response;
    }
    throw new Error('Max retries exceeded');
  }

  /**
   * Get all Meta forms for an organization
   */
  static async getFormsByOrganization(organizationId: string): Promise<MetaForm[]> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) {
        logger.error({ organizationId, error }, 'Error fetching Meta forms');
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error({ organizationId, error }, 'Error in getFormsByOrganization');
      throw error;
    }
  }

  /**
   * Get Meta forms with their configuration details
   */
  static async getFormsWithConfig(organizationId: string): Promise<MetaFormWithConfig[]> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select(`
          *,
          meta_config:meta_config_id (
            id,
            app_id,
            page_id,
            page_token
          )
        `)
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (error) {
        logger.error({ organizationId, error }, 'Error fetching Meta forms with config');
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error({ organizationId, error }, 'Error in getFormsWithConfig');
      throw error;
    }
  }

  /**
   * Get a specific Meta form by ID
   */
  static async getFormById(formId: string): Promise<MetaForm | null> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select('*')
        .eq('id', formId)
        .single();

      if (error) {
        logger.error({ formId, error }, 'Error fetching Meta form by ID');
        throw error;
      }

      return data;
    } catch (error) {
      logger.error({ formId, error }, 'Error in getFormById');
      throw error;
    }
  }

  /**
   * Create a new Meta form
   */
  static async createForm(formData: MetaFormInsert): Promise<MetaForm> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .insert(formData)
        .select()
        .single();

      if (error) {
        logger.error({ formData, error }, 'Error creating Meta form');
        throw error;
      }

      logger.info({ formName: data.form_name }, 'Meta form created successfully');
      return data;
    } catch (error) {
      logger.error({ formData, error }, 'Error in createForm');
      throw error;
    }
  }

  /**
   * Update an existing Meta form
   */
  static async updateForm(formId: string, updates: MetaFormUpdate): Promise<MetaForm> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .update(updates)
        .eq('id', formId)
        .select()
        .single();

      if (error) {
        logger.error({ formId, updates, error }, 'Error updating Meta form');
        throw error;
      }

      logger.info({ formName: data.form_name }, 'Meta form updated successfully');
      return data;
    } catch (error) {
      logger.error({ formId, updates, error }, 'Error in updateForm');
      throw error;
    }
  }

  /**
   * Delete a Meta form
   */
  static async deleteForm(formId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('meta_forms')
        .delete()
        .eq('id', formId);

      if (error) {
        logger.error({ formId, error }, 'Error deleting Meta form');
        throw error;
      }

      logger.info({ formId }, 'Meta form deleted successfully');
    } catch (error) {
      logger.error({ formId, error }, 'Error in deleteForm');
      throw error;
    }
  }

  /**
   * Get all active Meta forms across all organizations
   */
  static async getAllActiveForms(): Promise<MetaFormWithConfig[]> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select(`
          *,
          meta_config:meta_config_id (
            id,
            app_id,
            page_id,
            page_token,
            organization_id
          )
        `)
        .eq('status', 'active')
        .order('created_at', { ascending: false });

      if (error) {
        logger.error({ error }, 'Error fetching all active Meta forms');
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error({ error }, 'Error in getAllActiveForms');
      throw error;
    }
  }

  /**
   * Get forms by platform (facebook or instagram)
   */
  static async getFormsByPlatform(organizationId: string, platform: 'facebook' | 'instagram'): Promise<MetaForm[]> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('platform', platform)
        .order('created_at', { ascending: false });

      if (error) {
        logger.error({ organizationId, platform, error }, 'Error fetching Meta forms by platform');
        throw error;
      }

      return data || [];
    } catch (error) {
      logger.error({ organizationId, platform, error }, 'Error in getFormsByPlatform');
      throw error;
    }
  }

  /**
   * Set assignment rule for a form
   */
  static async setFormAssignmentRule(formId: string, ruleId: string | null): Promise<MetaForm> {
    try {
      // Get current form to merge settings
      const current = await this.getFormById(formId);
      if (!current) {
        throw new Error('Form not found');
      }

      const currentSettings = (current.settings as Record<string, any>) || {};
      const newSettings = { ...currentSettings };
      
      if (ruleId) {
        newSettings.assignment_rule_id = ruleId;
      } else {
        delete newSettings.assignment_rule_id;
      }

      return await this.updateForm(formId, { settings: newSettings });
    } catch (error) {
      logger.error({ formId, ruleId, error }, 'Error in setFormAssignmentRule');
      throw error;
    }
  }

  /**
   * Get assignment rule for a form
   */
  static async getFormAssignmentRule(formId: string): Promise<string | null> {
    try {
      const form = await this.getFormById(formId);
      if (!form || !form.settings) {
        return null;
      }
      const settings = form.settings as Record<string, any>;
      return settings.assignment_rule_id || null;
    } catch (error) {
      logger.error({ formId, error }, 'Error in getFormAssignmentRule');
      return null;
    }
  }

  /**
   * Get assignment rule by form_id (for webhook lookup)
   */
  static async getFormAssignmentRuleByFormId(organizationId: string, formId: string): Promise<string | null> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select('settings')
        .eq('organization_id', organizationId)
        .eq('form_id', formId)
        .maybeSingle();

      if (error || !data || !data.settings) {
        return null;
      }

      const settings = data.settings as Record<string, any>;
      return settings.assignment_rule_id || null;
    } catch (error) {
      logger.error({ organizationId, formId, error }, 'Error in getFormAssignmentRuleByFormId');
      return null;
    }
  }

  /**
   * Update form status
   */
  static async updateFormStatus(formId: string, status: 'active' | 'inactive' | 'paused'): Promise<MetaForm> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .update({ status })
        .eq('id', formId)
        .select()
        .single();

      if (error) {
        logger.error({ formId, status, error }, 'Error updating Meta form status');
        throw error;
      }

      logger.info({ formName: data.form_name, status }, 'Meta form status updated');
      return data;
    } catch (error) {
      logger.error({ formId, status, error }, 'Error in updateFormStatus');
      throw error;
    }
  }

  /**
   * Get form statistics for an organization
   */
  static async getFormStatistics(organizationId: string): Promise<{
    total: number;
    active: number;
    inactive: number;
    paused: number;
    facebook: number;
    instagram: number;
  }> {
    try {
      const { data, error } = await supabase
        .from('meta_forms')
        .select('status, platform')
        .eq('organization_id', organizationId);

      if (error) {
        logger.error({ organizationId, error }, 'Error fetching Meta form statistics');
        throw error;
      }

      const stats = {
        total: data?.length || 0,
        active: 0,
        inactive: 0,
        paused: 0,
        facebook: 0,
        instagram: 0,
      };

      data?.forEach((form) => {
        if (form.status === 'active') stats.active++;
        else if (form.status === 'inactive') stats.inactive++;
        else if (form.status === 'paused') stats.paused++;

        if (form.platform === 'facebook') stats.facebook++;
        else if (form.platform === 'instagram') stats.instagram++;
      });

      return stats;
    } catch (error) {
      logger.error({ organizationId, error }, 'Error in getFormStatistics');
      throw error;
    }
  }

  /**
   * Fetch and save active forms from Meta Graph API
   */
  static async fetchAndSaveActiveFormsFromMeta(
    organizationId: string,
    metaConfigId: string,
    pageId: string,
    pageToken: string,
    platform: 'facebook' | 'instagram'
  ): Promise<{ fetched: number; saved: number; updated: number; forms: MetaForm[] }> {
    try {
      // Trim page ID to remove any trailing spaces
      const trimmedPageId = pageId.trim();
      
      logger.info({ organizationId, pageId: trimmedPageId, platform }, 'Fetching active forms from Meta API');

      const forms = await this.fetchAllForms(trimmedPageId, pageToken, platform);
      logger.info({ organizationId, formCount: forms.length }, 'Found forms from Meta API');

      let savedCount = 0;
      let updatedCount = 0;
      const savedForms: MetaForm[] = [];

      for (const metaForm of forms) {
        try {
          logger.info({ formId: metaForm.id, formName: metaForm.name }, 'Processing form');

          // For now, do not filter by ACTIVE status to support legacy schemas

          // Check if form exists in database
          const { data: existingForm, error: queryError } = await supabase
            .from('meta_forms')
            .select('*')
            .eq('form_id', metaForm.id)
            .eq('organization_id', organizationId)
            .maybeSingle();

          if (queryError && queryError.code !== 'PGRST116') {
            logger.error({ formId: metaForm.id, error: queryError }, 'Error checking for existing form');
            // Continue anyway
          }

          if (existingForm) {
            if (existingForm.form_name !== metaForm.name || existingForm.status !== 'active') {
              logger.info({ formId: metaForm.id, formName: metaForm.name }, 'Updating existing form');
              try {
                const updatedForm = await this.updateForm(existingForm.id, {
                  form_name: metaForm.name,
                  status: 'active',
                });
                savedForms.push(updatedForm);
                updatedCount++;
              } catch (updateError) {
                logger.error({ formId: metaForm.id, error: updateError }, 'Error updating form');
              }
            } else {
              logger.info({ formId: metaForm.id, formName: metaForm.name }, 'Form already exists and is up-to-date');
            }
            continue;
          }

          // Create new form in database
          // Insert minimal fields to support schemas without platform/status columns
          const formData: any = {
            organization_id: organizationId,
            meta_config_id: metaConfigId,
            form_id: metaForm.id,
            form_name: metaForm.name,
          };

          try {
            const newForm = await this.createForm(formData);
            savedForms.push(newForm);
            savedCount++;
            logger.info({ formId: metaForm.id, formName: metaForm.name }, '✅ Saved form to database');
          } catch (createError) {
            logger.error({ formId: metaForm.id, error: createError }, '❌ Error saving form to database');
            // Continue processing other forms
          }
        } catch (error: any) {
          logger.error({ formId: metaForm.id, error: error.message }, 'Error processing form');
          continue;
        }
      }

      logger.info({ organizationId, fetched: forms.length, saved: savedCount, updated: updatedCount }, 'Summary of form fetch and save');
      return {
        fetched: forms.length,
        saved: savedCount,
        updated: updatedCount,
        forms: savedForms,
      };
    } catch (error: any) {
      logger.error({ organizationId, pageId, platform, error }, 'Error in fetchAndSaveActiveFormsFromMeta');
      throw error;
    }
  }
}

export default MetaFormsService;
