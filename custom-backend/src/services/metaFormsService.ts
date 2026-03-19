import { supabase } from '../config/database.js';
import type { MetaForm, MetaFormInsert, MetaFormUpdate, MetaFormWithConfig } from '../types/metaForms.js';
import pino from 'pino';
import { setTimeout } from 'timers/promises';
import { AssignmentService } from './assignmentService.js';
import { DuplicateLeadService } from './duplicateLeadService.js';
import { notifyNewLeadToOrganization, type NewLeadNotificationData } from './notificationService.js';
import { getMetaLeadsSinceTimestamp, isLeadWithinLookback, META_LEADS_LOOKBACK_HOURS } from '../utils/metaLeadWindow.js';

// Structured logger
const logger = pino();

// API version from environment variable or default to v20.0
const API_VERSION = process.env.META_API_VERSION || 'v20.0';

// Meta Graph API response types
interface MetaGraphAPIForm {
  id: string;
  name: string;
  status: string;
  created_time?: string;
  leads_count?: number;
}

interface MetaGraphAPIPaging {
  cursors: {
    before?: string;
    after?: string;
  };
  next?: string;
  previous?: string;
}

interface MetaLeadFieldData {
  name: string;
  values: string[];
}

interface MetaLead {
  id: string;
  created_time: string;
  field_data: MetaLeadFieldData[];
  campaign_name?: string;
  adset_name?: string;
  ad_name?: string;
  platform?: string;
  form_id?: string;
  ad_id?: string;
}

interface MetaLeadsResponse {
  data: MetaLead[];
  paging?: MetaGraphAPIPaging;
}

interface TimelineLead {
  id: string;
  organization_id: string | null;
  assigned_to?: string | null;
  full_name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  created_at?: string | null;
  purpose_of_buying?: string | null;
  interested_in_location?: string | null;
  subsource?: string | null;
}

interface MetaGraphAPIResponse {
  data: MetaGraphAPIForm[];
  paging?: MetaGraphAPIPaging;
}

// Consolidated with types at the top

export class MetaFormsService {
  /**
   * Subscribe Page to the App for Webhook events
   */
  static async subscribePageToApp(pageId: string, pageToken: string): Promise<{ success: boolean; message: string }> {
    try {
      // Use the internal fetchWithRetry for reliability
      const url = `https://graph.facebook.com/${API_VERSION}/${pageId}/subscribed_apps`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: pageToken,
          subscribed_fields: ['leadgen']
        })
      });

      const data = await response.json() as { success?: boolean; error?: { message: string } };
      if (response.ok && data.success) {
        logger.info({ pageId }, 'Successfully subscribed Page to App');
        return { success: true, message: 'Successfully subscribed Page to App' };
      } else {
        const errorMsg = data.error?.message || 'Failed to subscribe Page';
        logger.error({ pageId, error: errorMsg }, 'Failed to subscribe Page to App');
        return { success: false, message: errorMsg };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ pageId, error: errorMessage }, 'Exception during Page subscription');
      return { success: false, message: errorMessage };
    }
  }

  /**
   * Fetch all pages of forms from Meta Graph API with retry logic
   */
  private static async fetchAllForms(pageId: string, pageToken: string, platform: string): Promise<MetaGraphAPIForm[]> {
    let allForms: MetaGraphAPIForm[] = [];
    let nextCursor: string | null = null;
    let pageNumber = 0;

    do {
      pageNumber++;
      const url = `https://graph.facebook.com/${API_VERSION}/${pageId}/leadgen_forms`;
      const params = new URLSearchParams({
        fields: 'id,name,status,created_time,leads_count',
        limit: '100', // Maximum limit per Meta API
        access_token: pageToken,
        ...(nextCursor ? { after: nextCursor } : {}),
      });

      try {
        const response = await this.fetchWithRetry(`${url}?${params.toString()}`);
        const data = (await response.json()) as MetaGraphAPIResponse;
        const formsThisPage = data.data || [];
        allForms = allForms.concat(formsThisPage);
        nextCursor = data.paging?.cursors?.after || null;

        logger.info({
          pageId,
          platform,
          page: pageNumber,
          formsThisPage: formsThisPage.length,
          totalForms: allForms.length,
          hasNextPage: !!nextCursor
        }, 'Fetched Meta forms page');

      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        logger.error({ pageId, platform, page: pageNumber, error: errorMessage }, 'Failed to fetch forms');
        throw error;
      }
    } while (nextCursor);

    logger.info({ pageId, platform, totalForms: allForms.length }, 'Finished fetching all Meta forms');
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
   * Fetch leads for a specific form from Meta Graph API
   */
  static async fetchLeadsForForm(formId: string, pageToken: string, limit = 100, after?: string): Promise<MetaLeadsResponse> {
    const url = `https://graph.facebook.com/${API_VERSION}/${formId}/leads`;
    const params = new URLSearchParams({
      access_token: pageToken,
      limit: limit.toString(),
      fields: 'id,created_time,field_data,campaign_name,adset_name,ad_name,platform,form_id', // Typical fields
      ...(after ? { after } : {})
    });

    try {
      const response = await this.fetchWithRetry(`${url}?${params.toString()}`);
      return await response.json();
    } catch (error) {
      logger.error({ formId, error }, 'Failed to fetch leads for form');
      throw error;
    }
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
   * Get a specific Meta form with config by ID
   */
  static async getFormWithConfigById(formId: string): Promise<MetaFormWithConfig | null> {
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
        .eq('id', formId)
        .single();

      if (error) {
        logger.error({ formId, error }, 'Error fetching Meta form with config by ID');
        throw error;
      }

      return data;
    } catch (error) {
      logger.error({ formId, error }, 'Error in getFormWithConfigById');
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
        .order('created_at', { ascending: false });

      if (error) {
        logger.error({ organizationId, platform, error }, 'Error fetching Meta forms');
        throw error;
      }

      return (data || []) as MetaForm[];
    } catch (error) {
      logger.error({ organizationId, platform, error }, 'Error in getFormsByPlatform');
      throw error;
    }
  }

  /**
   * Set assignment rule for a form and optionally assign existing leads
   */
  static async setFormAssignmentRule(formId: string, ruleId: string | null, assignExistingLeads: boolean = true): Promise<MetaForm> {
    try {
      // Trim and clean formId
      formId = formId.trim();

      console.log('🔍 Searching for form:', {
        formId,
        length: formId.length,
        isUUID: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(formId)
      });

      // First, try to get the form by UUID id
      // Use maybeSingle() first to avoid throwing error if not found, then check result
      let { data: formData, error: formError } = await supabase
        .from('meta_forms')
        .select('id, form_id, form_name, organization_id')
        .eq('id', formId)
        .maybeSingle(); // Use maybeSingle() instead of single() to avoid throwing on not found

      // If not found by UUID, try searching by form_name (for debugging/fallback)
      // Check for PGRST116 error code (no rows found) or any other error
      const _isNotFoundError = formError?.code === 'PGRST116' || formError?.message?.includes('No rows') || !formData;

      if (formError || !formData) {
        console.log('⚠️ Form not found by UUID:', formId);
        console.log('⚠️ Error details:', {
          code: formError?.code,
          message: formError?.message,
          details: formError?.details,
          hint: formError?.hint,
          fullError: formError
        });
        console.log('⚠️ Trying form_name search as fallback...');

        // Try exact match first
        const { data: formByName, error: nameError } = await supabase
          .from('meta_forms')
          .select('id, form_id, form_name, organization_id')
          .eq('form_name', formId)
          .maybeSingle();

        let resolvedFormByName = formByName;

        // If not found, try case-insensitive search
        if (!formByName && !nameError) {
          console.log('⚠️ Exact form_name match not found, trying case-insensitive...');
          const { data: formsList } = await supabase
            .from('meta_forms')
            .select('id, form_id, form_name, organization_id')
            .ilike('form_name', formId);

          if (formsList && formsList.length > 0) {
            const matchedForm = formsList[0];
            if (matchedForm) {
              resolvedFormByName = matchedForm;
              console.log(` Found ${formsList.length} form(s) with case-insensitive match, using first one`);
            }
          }
        }

        if (resolvedFormByName) {
          console.log('Form found by form_name, using UUID:', resolvedFormByName.id);
          console.log(' Form details:', {
            id: resolvedFormByName.id,
            form_name: resolvedFormByName.form_name,
            organization_id: resolvedFormByName.organization_id
          });
          formData = resolvedFormByName;
          formError = null;
        } else {
          // Still not found - get all forms for debugging
          console.log('❌ Form not found by UUID or form_name, fetching all forms for debugging...');
          const { data: allForms, error: allFormsError } = await supabase
            .from('meta_forms')
            .select('id, form_id, form_name, organization_id')
            .limit(50);

          console.log('📋 All forms in database:', allForms?.length || 0);
          if (allForms) {
            console.log('📋 Forms list:', allForms.map(f => ({
              id: f.id,
              form_name: f.form_name,
              form_id: f.form_id,
              organization_id: f.organization_id
            })));
          }

          logger.error({
            formId,
            formError: formError || null,
            nameError: nameError || null,
            allFormsError: allFormsError || null,
            searchedBy: 'UUID then form_name (exact and case-insensitive)',
            availableForms: allForms?.map(f => ({ id: f.id, form_name: f.form_name, form_id: f.form_id, organization_id: f.organization_id })) || []
          }, 'Form not found');

          const availableFormNames = allForms?.map(f => `${f.form_name} (${f.id})`).join(', ') || 'none';
          throw new Error(`Form not found. Searched for ID/name: "${formId}". Available forms: ${availableFormNames}`);
        }
      }

      console.log('📋 Form found:', {
        id: formData.id,
        form_name: formData.form_name,
        organization_id: formData.organization_id,
        ruleId
      });

      // If ruleId is provided, validate it exists and belongs to the same organization
      if (ruleId) {
        const { data: ruleData, error: ruleError } = await supabase
          .from('assignment_rules')
          .select('id, rule_name, organization_id')
          .eq('id', ruleId)
          .eq('organization_id', formData.organization_id)
          .single();

        if (ruleError || !ruleData) {
          logger.error({ ruleId, organizationId: formData.organization_id, ruleError }, 'Assignment rule not found or does not belong to organization');
          throw new Error(`Assignment rule not found or does not belong to this organization`);
        }

        console.log('✅ Assignment rule validated:', {
          ruleId: ruleData.id,
          rule_name: ruleData.rule_name,
          organization_id: ruleData.organization_id
        });
      }

      // Update the assignment rule - use formData.id (the actual UUID) instead of formId parameter
      // This ensures we use the correct UUID even if we found the form by form_name
      const actualFormId = formData.id;

      console.log('💾 Updating assignment_rule in database:', {
        actualFormId,
        ruleId,
        ruleIdType: typeof ruleId,
        ruleIdIsNull: ruleId === null,
        ruleIdIsUndefined: ruleId === undefined
      });

      // Prepare update payload - explicitly handle NULL values
      const updatePayload: { assignment_rule: string | null } = {
        assignment_rule: ruleId || null // Ensure null instead of undefined
      };

      console.log('💾 Update payload:', updatePayload);

      const { data, error } = await supabase
        .from('meta_forms')
        .update(updatePayload)
        .eq('id', actualFormId)
        .select()
        .single();

      if (error) {
        logger.error({
          actualFormId,
          ruleId,
          updatePayload,
          error,
          errorCode: error.code,
          errorMessage: error.message,
          errorDetails: error.details,
          errorHint: error.hint,
          errorDetailsString: JSON.stringify(error)
        }, 'Error updating assignment_rule column');
        console.error('❌ Database error details:', {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
          fullError: error
        });
        throw new Error(`Database error: ${error.message || 'Failed to update assignment rule'}`);
      }

      if (!data) {
        console.error('❌ Update succeeded but no data returned. Form might have been deleted.');
        throw new Error('Form not found after update');
      }

      console.log('✅ Assignment rule updated successfully:', {
        formId: data.id,
        form_name: data.form_name,
        assignment_rule: data.assignment_rule
      });

      // Assign existing leads if rule is provided and assignExistingLeads is true
      if (ruleId && assignExistingLeads && formData.form_id && formData.organization_id) {
        try {
          console.log('🔄 Assigning existing leads for form:', {
            formId: formData.id,
            form_id: formData.form_id,
            form_name: formData.form_name,
            organization_id: formData.organization_id,
            ruleId
          });

          // Find existing leads that match this form
          // Try multiple matching strategies:
          // 1. Match by form_name (for leads saved via saveLeadToDatabase)
          // 2. Match by industry field (webhook leads store form name in industry field)
          // Get leads matching either form_name OR industry field
          const { data: existingLeadsByName, error: leadsErrorByName } = await supabase
            .from('leads')
            .select('id, full_name, email, phone, assigned_to, organization_id, form_name, lead_source, subsource, industry')
            .eq('organization_id', formData.organization_id)
            .or(`form_name.eq.${formData.form_name},industry.eq.${formData.form_name}`)
            .is('assigned_to', null); // Only assign unassigned leads

          const existingLeads = existingLeadsByName;
          const leadsError = leadsErrorByName;

          if (leadsError) {
            console.error('❌ Error fetching existing leads:', leadsError);
          } else if (existingLeads && existingLeads.length > 0) {
            console.log(`📋 Found ${existingLeads.length} unassigned leads matching form "${formData.form_name}"`);

            // Import AssignmentService dynamically to avoid circular dependencies
            const { AssignmentService } = await import('./assignmentService.js');

            let assignedCount = 0;
            let skippedCount = 0;

            // Assign each lead one by one (AssignmentService handles round-robin logic)
            for (const lead of existingLeads) {
              try {
                const assignedAgentId = await AssignmentService.assignLeadToRule(
                  lead,
                  formData.organization_id,
                  ruleId
                );

                if (assignedAgentId) {
                  // Update the lead with assigned agent
                  const { error: updateError } = await supabase
                    .from('leads')
                    .update({ assigned_to: assignedAgentId })
                    .eq('id', lead.id);

                  if (updateError) {
                    console.error(`❌ Failed to update lead ${lead.id}:`, updateError);
                    skippedCount++;
                  } else {
                    assignedCount++;
                    console.log(`✅ Assigned lead ${lead.id} (${lead.full_name || 'Unknown'}) to agent ${assignedAgentId}`);
                  }
                } else {
                  console.warn(`⚠️ No agent assigned for lead ${lead.id} - rule may have no agents configured`);
                  skippedCount++;
                }
              } catch (leadError) {
                console.error(`❌ Error assigning lead ${lead.id}:`, leadError);
                skippedCount++;
              }
            }

            console.log(`✅ Assignment complete for form "${formData.form_name}": ${assignedCount} assigned, ${skippedCount} skipped`);
          } else {
            console.log(`ℹ️ No unassigned leads found for form "${formData.form_name}"`);
          }
        } catch (assignError) {
          console.error('❌ Error assigning existing leads (non-blocking):', assignError);
          // Don't throw - assignment of existing leads is optional, rule update should still succeed
        }
      }

      return data as MetaForm;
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
      const { data, error } = await supabase
        .from('meta_forms')
        .select('assignment_rule')
        .eq('id', formId)
        .maybeSingle();

      if (error || !data) {
        return null;
      }

      return data.assignment_rule || null;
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
      // Ensure formId is explicitly converted to string for consistent querying
      const formIdString = String(formId);
      console.log('🔍 getFormAssignmentRuleByFormId called:', {
        organizationId,
        formId,
        formIdString,
        formIdType: typeof formId,
        formIdStringType: typeof formIdString
      });

      const { data, error } = await supabase
        .from('meta_forms')
        .select('assignment_rule, form_id, form_name')
        .eq('organization_id', organizationId)
        .eq('form_id', formIdString)
        .maybeSingle();

      if (error) {
        console.error('❌ Error fetching assignment rule by form_id:', {
          error,
          code: error.code,
          message: error.message,
          organizationId,
          formId: formIdString,
          queryFormId: formIdString
        });
        return null;
      }

      if (!data) {
        console.log('ℹ️ No form found with form_id:', formIdString, 'for organization:', organizationId);
        // Try to find any forms for this organization to help debug
        const { data: orgForms } = await supabase
          .from('meta_forms')
          .select('form_id, form_name')
          .eq('organization_id', organizationId)
          .limit(5);
        console.log('📋 Available forms for organization:', orgForms?.map(f => ({ form_id: f.form_id, form_name: f.form_name })) || []);
        return null;
      }

      const ruleId = data.assignment_rule || null;
      console.log('✅ Assignment rule found:', {
        formId: formIdString,
        formName: data.form_name,
        organizationId,
        ruleId,
        ruleIdType: typeof ruleId
      });

      return ruleId;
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
        .select('status')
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

        // Default to facebook as platform info is not in DB
        stats.facebook++;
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
          const formData: MetaFormInsert = {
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
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Unknown error';
          logger.error({ formId: metaForm.id, error: errorMessage }, 'Error processing form');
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
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      logger.error({ organizationId, pageId, platform, error: errorMessage }, 'Error in fetchAndSaveActiveFormsFromMeta');
      throw error;
    }
  }

  /**
   * Sync leads for ALL forms of an organization (even those without assignment rules)
   * This is useful for initial data capture after OAuth login.
   */
  static async syncAllOrganizationLeads(organizationId: string): Promise<{
    formsProcessed: number;
    totalNewLeads: number;
    totalExistingLeads: number;
    errors: string[];
  }> {
    try {
      logger.info({ organizationId }, '🔄 Starting full sync for all organization forms');

      // 1. Get all forms for this organization
      const { data: forms, error: formsError } = await supabase
        .from('meta_forms')
        .select('*, meta_webhook_config(*)')
        .eq('organization_id', organizationId);

      if (formsError) {
        logger.error({ organizationId, error: formsError }, 'Error fetching forms for sync');
        throw formsError;
      }

      if (!forms || forms.length === 0) {
        logger.info({ organizationId }, 'No forms found for sync');
        return { formsProcessed: 0, totalNewLeads: 0, totalExistingLeads: 0, errors: [] };
      }

      logger.info({ organizationId, count: forms.length }, `Found ${forms.length} forms to sync`);

      let totalNewLeads = 0;
      let totalExistingLeads = 0;
      const errors: string[] = [];

      // Import Webhook logic dynamically to avoid circular dependencies
      const { FacebookLeadAdsWebhook } = await import('../webhook/facebookLeadAdsWebhook.js');

      // 2. Process each form
      for (const form of forms) {
        try {
          const config = form.meta_webhook_config;
          if (!config || !config.page_token) {
            logger.warn({ formId: form.form_id }, 'Missing config or page token for form');
            continue;
          }

          // Calculate UTC timestamp for lookback window
          const since = getMetaLeadsSinceTimestamp();

          logger.info({ formId: form.form_id, since, lookbackHours: META_LEADS_LOOKBACK_HOURS }, `Syncing leads for form: ${form.form_name}`);

          const response = await fetch(
            `https://graph.facebook.com/${API_VERSION}/${form.form_id}/leads?fields=created_time,id,ad_id,form_id,field_data,platform&since=${since}&access_token=${config.page_token}`
          );

          const data = await response.json() as MetaLeadsResponse & { error?: { message: string } };

          if (data.error) {
            const msg = `Meta API Error for form ${form.form_name}: ${data.error.message}`;
            logger.error({ formId: form.form_id, error: data.error }, msg);
            errors.push(msg);
            continue;
          }

          const leads = data.data || [];
          const recentLeads = leads.filter((lead) => isLeadWithinLookback(lead.created_time));

          if (recentLeads.length !== leads.length) {
            logger.info({
              formId: form.form_id,
              total: leads.length,
              recent: recentLeads.length,
              lookbackHours: META_LEADS_LOOKBACK_HOURS
            }, 'Skipping leads older than lookback window');
          }

          for (const lead of recentLeads) {
            try {
              const transformedLead = await FacebookLeadAdsWebhook.transformFacebookLeadToCRMFormat(
                lead as unknown as MetaLead,
                organizationId,
                config,
                form.form_id
              );

              // Check for duplicate by ad_lead_id
              const { data: existingLead } = await supabase
                .from('leads')
                .select('id')
                .eq('ad_lead_id', lead.id)
                .maybeSingle();

              if (existingLead) {
                totalExistingLeads++;
                continue;
              }

              // Check email/phone duplicates
              const duplicateCheck = await DuplicateLeadService.shouldCreateLead({
                email: (transformedLead['email'] as string) || null,
                phone: (transformedLead['phone'] as string) || null,
                mobile: (transformedLead['mobile'] as string) || null,
                organization_id: organizationId
              }, 'reject');

              if (!duplicateCheck.shouldCreate) {
                totalExistingLeads++;
                continue;
              }

              // Assign if rule exists
              const ruleId = form.assignment_rule;
              if (ruleId) {
                const assignedAgentId = await AssignmentService.assignLeadToRule(transformedLead, organizationId, ruleId);
                if (assignedAgentId) {
                  transformedLead['assigned_to'] = assignedAgentId;
                }
              }

              // Insert
              const { data: insertedLead, error: insertError } = await supabase
                .from('leads')
                .insert(transformedLead)
                .select()
                .single();

              if (insertError) {
                errors.push(`Error saving lead ${lead.id}: ${insertError.message}`);
                continue;
              }

              totalNewLeads++;
              await this.createTimelineAndNotify(insertedLead, form, ruleId);
            } catch (err) {
              logger.error({ leadId: lead.id, error: err }, 'Error processing lead');
            }
          }
        } catch (formError) {
          errors.push(`Form ${form.form_name} sync error: ${formError instanceof Error ? formError.message : 'Unknown error'}`);
        }
      }

      return { formsProcessed: forms.length, totalNewLeads, totalExistingLeads, errors };
    } catch (error) {
      logger.error({ organizationId, error }, 'Error in syncAllOrganizationLeads');
      throw error;
    }
  }

  /**
   * Sync leads for all forms that have an assignment rule configured
   * Fetches only leads from the last 24 hours
   */
  static async syncAllLeadsForConfiguredForms(organizationId: string): Promise<{
    formsProcessed: number;
    totalNewLeads: number;
    totalExistingLeads: number;
    errors: string[];
  }> {
    try {
      logger.info({ organizationId }, '🔄 Starting 24h sync for all configured forms');

      // 1. Get all forms for this organization that have an assignment rule
      const { data: forms, error: formsError } = await supabase
        .from('meta_forms')
        .select('*, meta_webhook_config(*)')
        .eq('organization_id', organizationId)
        .not('assignment_rule', 'is', null);

      if (formsError) {
        logger.error({ organizationId, error: formsError }, 'Error fetching configured forms');
        throw formsError;
      }

      if (!forms || forms.length === 0) {
        logger.info({ organizationId }, 'No forms with assignment rules found');
        return { formsProcessed: 0, totalNewLeads: 0, totalExistingLeads: 0, errors: [] };
      }

      logger.info({ organizationId, count: forms.length }, `Found ${forms.length} forms to sync`);

      let totalNewLeads = 0;
      let totalExistingLeads = 0;
      const errors: string[] = [];

      // Import Webhook logic dynamically to avoid circular dependencies
      const { FacebookLeadAdsWebhook } = await import('../webhook/facebookLeadAdsWebhook.js');

      // 2. Process each form
      for (const form of forms) {
        try {
          const config = form.meta_webhook_config;
          if (!config || !config.page_token) {
            logger.warn({ formId: form.form_id }, 'Missing config or page token for form');
            continue;
          }

          // Calculate UTC timestamp for lookback window
          const since = getMetaLeadsSinceTimestamp();

          logger.info({ formId: form.form_id, since, lookbackHours: META_LEADS_LOOKBACK_HOURS }, `Fetching recent leads for form: ${form.form_name}`);

          const response = await fetch(
            `https://graph.facebook.com/${API_VERSION}/${form.form_id}/leads?fields=created_time,id,ad_id,form_id,field_data,platform&since=${since}&access_token=${config.page_token}`
          );

          const data = await response.json() as MetaLeadsResponse & { error?: { message: string } };

          if (data.error) {
            const msg = `Meta API Error for form ${form.form_name}: ${data.error.message}`;
            logger.error({ formId: form.form_id, error: data.error }, msg);
            errors.push(msg);
            continue;
          }

          const leads = data.data || [];
          const recentLeads = leads.filter((lead) => isLeadWithinLookback(lead.created_time));

          if (recentLeads.length !== leads.length) {
            logger.info({
              formId: form.form_id,
              total: leads.length,
              recent: recentLeads.length,
              lookbackHours: META_LEADS_LOOKBACK_HOURS
            }, 'Skipping leads older than lookback window');
          }

          for (const lead of recentLeads) {
            try {
              const transformedLead = await FacebookLeadAdsWebhook.transformFacebookLeadToCRMFormat(
                lead as unknown as MetaLead,
                organizationId,
                config,
                form.form_id
              );

              // Check for duplicate by ad_lead_id
              const { data: existingLeadByAdId } = await supabase
                .from('leads')
                .select('*')
                .eq('ad_lead_id', lead.id)
                .maybeSingle();

              let leadToUpdateId: string | null = null;
              let currentLeadData = null;

              if (existingLeadByAdId) {
                totalExistingLeads++;
                leadToUpdateId = existingLeadByAdId.id;
                currentLeadData = existingLeadByAdId;
              } else {
                const duplicateCheck = await DuplicateLeadService.shouldCreateLead({
                  email: (transformedLead['email'] as string) || null,
                  phone: (transformedLead['phone'] as string) || null,
                  mobile: (transformedLead['mobile'] as string) || null,
                  organization_id: organizationId
                }, 'reject');

                if (!duplicateCheck.shouldCreate && duplicateCheck.duplicateResult?.existingLead) {
                  totalExistingLeads++;
                  leadToUpdateId = duplicateCheck.duplicateResult.existingLead.id;
                  const { data: fullLead } = await supabase
                    .from('leads')
                    .select('*')
                    .eq('id', leadToUpdateId)
                    .maybeSingle();
                  currentLeadData = fullLead;
                }
              }

              const ruleId = form.assignment_rule;
              if (!leadToUpdateId) {
                if (ruleId) {
                  const assignedAgentId = await AssignmentService.assignLeadToRule(transformedLead, organizationId, ruleId);
                  if (assignedAgentId) transformedLead['assigned_to'] = assignedAgentId;
                }

                const { data: insertedLead, error: insertError } = await supabase
                  .from('leads')
                  .insert(transformedLead)
                  .select()
                  .single();

                if (insertError) {
                  errors.push(`Error saving lead ${lead.id}: ${insertError.message}`);
                  continue;
                }

                totalNewLeads++;
                await this.createTimelineAndNotify(insertedLead, form, ruleId);
              } else {
                let needsUpdate = false;
                const updateData: Record<string, unknown> = {};
                if (currentLeadData && !currentLeadData.assigned_to && ruleId) {
                  const assignedAgentId = await AssignmentService.assignLeadToRule(currentLeadData as unknown as Record<string, unknown>, organizationId, ruleId);
                  if (assignedAgentId) {
                    updateData.assigned_to = assignedAgentId;
                    needsUpdate = true;
                  }
                }
                if (needsUpdate) {
                  await supabase.from('leads').update(updateData).eq('id', leadToUpdateId);
                }
              }
            } catch (err) {
              logger.error({ leadId: lead.id, error: err }, 'Error processing lead');
            }
          }
        } catch (formError) {
          errors.push(`Form ${form.form_name} sync error: ${formError instanceof Error ? formError.message : 'Unknown error'}`);
        }
      }

      return { formsProcessed: forms.length, totalNewLeads, totalExistingLeads, errors };
    } catch (error) {
      logger.error({ organizationId, error }, 'Error in syncAllLeadsForConfiguredForms');
      throw error;
    }
  }

  /**
   * Helper to create creation timeline events and notifications
   */
  private static async createTimelineAndNotify(lead: TimelineLead, form: MetaForm, ruleId: string | null, isBackfill = false) {
    const orgUuid = lead.organization_id;
    const agentUuid = lead.assigned_to || orgUuid;

    if (!orgUuid) {
      logger.error({ leadId: lead.id }, '❌ Cannot create timeline event: Missing organization_id');
      return;
    }

    try {
      const timelineEventData = {
        lead_id: lead.id,
        organization_id: orgUuid,
        agent_id: agentUuid,
        event_type: 'status_change',
        event_subtype: 'status_updated',
        title: 'Lead Created',
        description: isBackfill ? `Lead reclaimed and assigned (${form.form_name})` : `Lead captured from Meta Ads (${form.form_name})`,
        metadata: {
          source: 'Meta Ads',
          form_id: form.form_id,
          form_name: form.form_name,
          reclaimed: isBackfill
        },
        event_date: lead.created_at || new Date().toISOString(),
        priority: 'normal',
        is_private: false
      };

      const { error: tlError } = await supabase
        .from('timeline_events')
        .insert(timelineEventData);

      if (tlError) logger.error({ error: tlError, leadId: lead.id }, '❌ Failed to create timeline event');
      else logger.info({ leadId: lead.id }, `✅ Timeline event created ${isBackfill ? '(Backfill)' : ''}`);

      if (!isBackfill) {
        const leadName = (lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim()) || 'Unknown Lead';

        const notificationData: NewLeadNotificationData = {
          leadId: lead.id,
          leadName: leadName,
          leadSource: 'Meta Ads',
          organizationId: orgUuid,
          organizationName: 'Meta Integration'
        };

        if (lead.email) notificationData.leadEmail = lead.email as string;
        if (lead.phone) notificationData.leadPhone = lead.phone as string;
        if (lead.company) notificationData.leadCompany = lead.company as string;

        await notifyNewLeadToOrganization(notificationData);
      }
    } catch (e) {
      logger.error({ error: e, leadId: lead.id }, '❌ Exception in createTimelineAndNotify');
    }
  }

  /**
   * Validate and refresh Page Access Token using Long-lived User Token.
   */
  static async validateAndRefreshPageTokens(organizationId: string): Promise<{ success: boolean; refreshed: number; message: string }> {
    try {
      logger.info({ organizationId }, '🔍 Validating Meta tokens for organization');

      const { data: configs, error } = await supabase
        .from('meta_webhook_config')
        .select('id, page_id, page_token, user_access_token')
        .eq('organization_id', organizationId);

      if (error) throw error;
      if (!configs || configs.length === 0) {
        return { success: true, refreshed: 0, message: 'No Meta configurations found' };
      }

      let refreshedCount = 0;
      for (const config of configs) {
        if (!config.user_access_token) continue;
        try {
          const url = `https://graph.facebook.com/${API_VERSION}/${config.page_id}?fields=access_token&access_token=${config.user_access_token}`;
          const response = await fetch(url);
          const data = await response.json() as { access_token?: string; error?: Record<string, unknown> };

          if (data.error) {
            logger.error({ configId: config.id, error: data.error }, '❌ Meta API Error while refreshing token');
            continue;
          }

          const newToken = data.access_token;
          if (newToken && newToken !== config.page_token) {
            await supabase
              .from('meta_webhook_config')
              .update({
                page_token: newToken,
                last_refreshed_at: new Date().toISOString()
              })
              .eq('id', config.id);
            refreshedCount++;
          }
        } catch (innerError) {
          logger.error({ configId: config.id, error: innerError }, 'Error processing individual config refresh');
        }
      }

      return {
        success: true,
        refreshed: refreshedCount,
        message: refreshedCount > 0 ? `Successfully refreshed ${refreshedCount} tokens` : 'All tokens are up to date'
      };
    } catch (error) {
      logger.error({ organizationId, error }, 'Error in validateAndRefreshPageTokens');
      return { success: false, refreshed: 0, message: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
}

export default MetaFormsService;
