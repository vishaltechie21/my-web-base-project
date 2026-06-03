import { Request, Response } from 'express';
import { supabase } from '../config/database.js';

export class WebsiteManagementController {
  
  /**
   * Get all websites for an organization
   */
  static async getWebsites(req: Request, res: Response): Promise<void> {
    try {
      // Decode URL-encoded token
      const organizationToken = decodeURIComponent(req.params.organizationToken || '');
      
      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, role')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Get websites with rule information
      const { data: websites, error } = await supabase
        .from('websites')
        .select(`
          *,
          assignment_rules (
            id,
            rule_name,
            description,
            is_active
          )
        `)
        .eq('organization_id', organization.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching websites:', error);
        res.status(500).json({ error: 'Failed to fetch websites' });
        return;
      }

      res.json({ websites: websites || [] });
    } catch (error) {
      console.error('Error in getWebsites:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Create a new website configuration
   */
  static async createWebsite(req: Request, res: Response): Promise<void> {
    try {
      // Decode URL-encoded token
      const organizationToken = decodeURIComponent(req.params.organizationToken || '');
      const { website_name, website_url, rule_id, source_type } = req.body;

      // Validate required fields
      if (!website_name || !website_url) {
        res.status(400).json({ error: 'Website name and URL are required' });
        return;
      }

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id, name, organization_token')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Insert website configuration
      const insertPayload: Record<string, any> = {
        organization_id: organization.id,
        website_name,
        website_url,
        organization_token: organization.organization_token,
        rule_id: rule_id || null,
        source_type: source_type || 'lead',
        is_active: true,
        updated_at: new Date().toISOString()
      };

      let { data, error } = await supabase
        .from('websites')
        .insert(insertPayload)
        .select(`
          *,
          assignment_rules (
            id,
            rule_name,
            description
          )
        `)
        .maybeSingle();

      if (error && error.code === '42703') {
        console.warn("⚠️ 'source_type' column does not exist on 'websites' table. Retrying insert without it...");
        delete insertPayload.source_type;
        const retryResult = await supabase
          .from('websites')
          .insert(insertPayload)
          .select(`
            *,
            assignment_rules (
              id,
              rule_name,
              description
            )
          `)
          .maybeSingle();
        
        data = retryResult.data;
        error = retryResult.error;
        if (data) {
          (data as any).source_type = 'lead';
        }
      }

      if (error) {
        console.error('Error creating website:', error);
        res.status(500).json({ error: error.message });
        return;
      }

      res.status(201).json({ website: data });
    } catch (error) {
      console.error('Error in createWebsite:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Update an existing website configuration
   */
  static async updateWebsite(req: Request, res: Response): Promise<void> {
    try {
      // Decode URL-encoded token
      const organizationToken = decodeURIComponent(req.params.organizationToken || '');
      const { websiteId } = req.params;
      const { website_name, website_url, rule_id, is_active, source_type } = req.body;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Update website configuration
      const updateData: Record<string, unknown> = {
        updated_at: new Date().toISOString()
      };

      if (website_name !== undefined) updateData.website_name = website_name;
      if (website_url !== undefined) updateData.website_url = website_url;
      if (rule_id !== undefined) updateData.rule_id = rule_id;
      if (is_active !== undefined) updateData.is_active = is_active;
      if (source_type !== undefined) updateData.source_type = source_type;

      let { data, error } = await supabase
        .from('websites')
        .update(updateData)
        .eq('id', websiteId)
        .eq('organization_id', organization.id)
        .select(`
          *,
          assignment_rules (
            id,
            rule_name,
            description
          )
        `)
        .maybeSingle();

      if (error && error.code === '42703' && 'source_type' in updateData) {
        console.warn("⚠️ 'source_type' column does not exist on 'websites' table. Retrying update without it...");
        delete updateData.source_type;
        const retryResult = await supabase
          .from('websites')
          .update(updateData)
          .eq('id', websiteId)
          .eq('organization_id', organization.id)
          .select(`
            *,
            assignment_rules (
              id,
              rule_name,
              description
            )
          `)
          .maybeSingle();
        
        data = retryResult.data;
        error = retryResult.error;
        if (data) {
          (data as any).source_type = 'lead';
        }
      }

      if (error) {
        console.error('Error updating website:', error);
        res.status(500).json({ error: error.message });
        return;
      }

      if (!data) {
        res.status(404).json({ error: 'Website not found' });
        return;
      }

      res.json({ website: data });
    } catch (error) {
      console.error('Error in updateWebsite:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  /**
   * Delete a website configuration
   */
  static async deleteWebsite(req: Request, res: Response): Promise<void> {
    try {
      // Decode URL-encoded token
      const organizationToken = decodeURIComponent(req.params.organizationToken || '');
      const { websiteId } = req.params;

      // Get organization by token
      const { data: organization, error: orgError } = await supabase
        .from('users')
        .select('id')
        .eq('organization_token', organizationToken)
        .eq('role', 'organization')
        .single();

      if (orgError || !organization) {
        res.status(404).json({ error: 'Organization not found' });
        return;
      }

      // Delete website
      const { error } = await supabase
        .from('websites')
        .delete()
        .eq('id', websiteId)
        .eq('organization_id', organization.id);

      if (error) {
        console.error('Error deleting website:', error);
        res.status(500).json({ error: error.message });
        return;
      }

      res.status(204).send();
    } catch (error) {
      console.error('Error in deleteWebsite:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }
}

