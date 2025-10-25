// services/metaFormsService.ts
import { supabase } from '../config/database.js';
import type { MetaForm, MetaFormInsert, MetaFormUpdate, MetaFormWithConfig } from '../types/metaForms.js';

export class MetaFormsService {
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
        console.error('❌ Error fetching Meta forms:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ Error in getFormsByOrganization:', error);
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
        console.error('❌ Error fetching Meta forms with config:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ Error in getFormsWithConfig:', error);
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
        console.error('❌ Error fetching Meta form by ID:', error);
        throw error;
      }

      return data;
    } catch (error) {
      console.error('❌ Error in getFormById:', error);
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
        console.error('❌ Error creating Meta form:', error);
        throw error;
      }

      console.log('✅ Meta form created successfully:', data.form_name);
      return data;
    } catch (error) {
      console.error('❌ Error in createForm:', error);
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
        console.error('❌ Error updating Meta form:', error);
        throw error;
      }

      console.log('✅ Meta form updated successfully:', data.form_name);
      return data;
    } catch (error) {
      console.error('❌ Error in updateForm:', error);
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
        console.error('❌ Error deleting Meta form:', error);
        throw error;
      }

      console.log('✅ Meta form deleted successfully');
    } catch (error) {
      console.error('❌ Error in deleteForm:', error);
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
        console.error('❌ Error fetching all active Meta forms:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ Error in getAllActiveForms:', error);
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
        console.error('❌ Error fetching Meta forms by platform:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('❌ Error in getFormsByPlatform:', error);
      throw error;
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
        console.error('❌ Error updating Meta form status:', error);
        throw error;
      }

      console.log(`✅ Meta form status updated to ${status}:`, data.form_name);
      return data;
    } catch (error) {
      console.error('❌ Error in updateFormStatus:', error);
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
        console.error('❌ Error fetching Meta form statistics:', error);
        throw error;
      }

      const stats = {
        total: data?.length || 0,
        active: 0,
        inactive: 0,
        paused: 0,
        facebook: 0,
        instagram: 0
      };

      data?.forEach(form => {
        // Count by status
        if (form.status === 'active') stats.active++;
        else if (form.status === 'inactive') stats.inactive++;
        else if (form.status === 'paused') stats.paused++;

        // Count by platform
        if (form.platform === 'facebook') stats.facebook++;
        else if (form.platform === 'instagram') stats.instagram++;
      });

      return stats;
    } catch (error) {
      console.error('❌ Error in getFormStatistics:', error);
      throw error;
    }
  }
}

export default MetaFormsService;
