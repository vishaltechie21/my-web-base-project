import { supabase } from '../config/database.js';

export interface MetaWebhookConfig {
  id: string;
  organization_id: string;
  app_id: string;
  app_secret: string;
  page_id: string;
  page_token: string;
  assignment_rule?: string | null; // Default assignment rule for this config
  platform?: 'facebook' | 'instagram'; // Platform for this config
  created_at: string;
  updated_at: string;
}

export class MetaConfigService {
  /**
   * Get Meta webhook configuration for a specific organization
   */
  static async getConfigByOrganization(organizationId: string): Promise<MetaWebhookConfig | null> {
    const { data, error } = await supabase
      .from('meta_webhook_config')
      .select('*')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') { // PGRST116 means no rows found
      console.error('Error fetching Meta webhook config:', error);
      throw new Error(error.message);
    }

    // Trim whitespace from page_id and page_token
    if (data) {
      data.page_id = data.page_id?.trim() || '';
      data.page_token = data.page_token?.trim() || '';
    }

    return data as MetaWebhookConfig | null;
  }

  /**
   * Get all Meta webhook configurations
   */
  static async getAllConfigs(): Promise<MetaWebhookConfig[]> {
    try {
      const { data, error } = await supabase
        .from('meta_webhook_config')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        // Check if it's a network/connection error
        if (error.message?.includes('fetch failed') || error.message?.includes('ECONNREFUSED') || error.message?.includes('ENOTFOUND')) {
          console.warn('⚠️  Supabase connection error - database may be unreachable. Returning empty configs.');
          return [];
        }
        console.error('Error fetching all Meta webhook configs:', {
          message: error.message,
          details: error.details || error.message,
          hint: error.hint || '',
          code: error.code || ''
        });
        throw new Error(error.message);
      }
      return (data as MetaWebhookConfig[]) || [];
    } catch (err) {
      // Catch network errors and other unexpected errors
      if (err instanceof TypeError && err.message?.includes('fetch failed')) {
        console.warn('⚠️  Network error connecting to Supabase. Returning empty configs.');
        return [];
      }
      // Re-throw other errors
      throw err;
    }
  }

  /**
   * Get Meta webhook configuration by ID
   */
  static async getConfigById(configId: string): Promise<MetaWebhookConfig | null> {
    const { data, error } = await supabase
      .from('meta_webhook_config')
      .select('*')
      .eq('id', configId)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching Meta webhook config by ID:', error);
      throw new Error(error.message);
    }
    return data as MetaWebhookConfig | null;
  }

  /**
   * Create a new Meta webhook configuration
   */
  static async createConfig(config: Omit<MetaWebhookConfig, 'id' | 'created_at' | 'updated_at'>): Promise<MetaWebhookConfig> {
    const { data, error } = await supabase
      .from('meta_webhook_config')
      .insert(config)
      .select()
      .single();

    if (error) {
      console.error('Error creating Meta webhook config:', error);
      throw new Error(error.message);
    }
    return data as MetaWebhookConfig;
  }

  /**
   * Update an existing Meta webhook configuration
   */
  static async updateConfig(configId: string, updates: Partial<Omit<MetaWebhookConfig, 'id' | 'created_at' | 'updated_at'>>): Promise<MetaWebhookConfig> {
    const { data, error } = await supabase
      .from('meta_webhook_config')
      .update(updates)
      .eq('id', configId)
      .select()
      .single();

    if (error) {
      console.error('Error updating Meta webhook config:', error);
      throw new Error(error.message);
    }
    return data as MetaWebhookConfig;
  }

  /**
   * Delete a Meta webhook configuration
   */
  static async deleteConfig(configId: string): Promise<void> {
    const { error } = await supabase
      .from('meta_webhook_config')
      .delete()
      .eq('id', configId);

    if (error) {
      console.error('Error deleting Meta webhook config:', error);
      throw new Error(error.message);
    }
  }

  /**
   * Get Meta webhook configuration with associated forms
   */
  static async getConfigWithForms(organizationId: string): Promise<Record<string, unknown> | null> {
    const { data, error } = await supabase
      .from('meta_webhook_config')
      .select(`
        *,
        meta_forms (
          id,
          form_id,
          form_name,
          status,
          webhook_url,
          settings
        )
      `)
      .eq('organization_id', organizationId)
      .single();

    if (error && error.code !== 'PGRST116') {
      console.error('Error fetching Meta webhook config with forms:', error);
      throw new Error(error.message);
    }
    return data;
  }
}
