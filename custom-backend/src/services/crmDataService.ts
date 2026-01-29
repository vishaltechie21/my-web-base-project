import { createClient } from '@supabase/supabase-js';

// Check both VITE_ prefixed (from .env) and non-prefixed (from backend env) versions
const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || '';

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn('⚠️ Supabase credentials not found. CRM data access will be limited.');
}

const supabase = supabaseUrl && supabaseServiceKey
  ? createClient(supabaseUrl, supabaseServiceKey)
  : null;

export const crmDataService = {
  /**
   * Get lead data
   */
  getLeadData: async (leadId: string): Promise<Record<string, unknown> | null> => {
    if (!supabase) {
      return null;
    }

    try {
      const { data, error } = await supabase
        .from('leads')
        .select('*')
        .eq('id', leadId)
        .single();

      if (error) {
        console.error('Error fetching lead data:', error);
        return null;
      }

      return data;
    } catch (error: unknown) { // Changed to unknown
      console.error('Error in getLeadData:', error);
      return null;
    }
  },

  /**
   * Update lead description
   */
  updateLeadDescription: async (
    leadId: string,
    summary: string,
    requirements?: Record<string, unknown>
  ): Promise<boolean> => {
    if (!supabase) {
      return false;
    }

    try {
      // Get current description
      const { data: currentLead } = await supabase
        .from('leads')
        .select('description')
        .eq('id', leadId)
        .single();

      const currentDescription = currentLead?.description || '';

      // Append new summary with timestamp
      const timestamp = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'short',
        timeStyle: 'short'
      });

      let newDescription = currentDescription;
      if (currentDescription) {
        newDescription += '\n\n';
      }
      newDescription += `[AI Call - ${timestamp}]\n${summary}`;

      if (requirements) {
        newDescription += `\n\nRequirements: ${JSON.stringify(requirements, null, 2)}`;
      }

      // Update lead
      const { error } = await supabase
        .from('leads')
        .update({ description: newDescription })
        .eq('id', leadId);

      if (error) {
        console.error('Error updating lead description:', error);
        return false;
      }

      return true;
    } catch (error) {
      console.error('Error in updateLeadDescription:', error);
      return false;
    }
  },

  /**
   * Get projects data
   */
  getProjectsData: async (organizationToken: string): Promise<Record<string, unknown>[]> => {
    if (!supabase) {
      return [];
    }

    try {
      // Get organization ID from token (you may need to adjust this based on your schema)
      const { data: orgData } = await supabase
        .from('organizations')
        .select('id')
        .eq('token', organizationToken)
        .single();

      if (!orgData) {
        return [];
      }

      const { data, error } = await supabase
        .from('projects')
        .select('id, name, project_name, description, location, status')
        .eq('organization_id', orgData.id)
        .eq('status', 'active')
        .limit(50);

      if (error) {
        console.error('Error fetching projects:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getProjectsData:', error);
      return [];
    }
  },

  /**
   * Get project information by name
   */
  getProjectInfo: async (projectName: string, organizationToken: string): Promise<Record<string, unknown> | null> => {
    if (!supabase) {
      return null;
    }

    try {
      const { data: orgData } = await supabase
        .from('organizations')
        .select('id')
        .eq('token', organizationToken)
        .single();

      if (!orgData) {
        return null;
      }

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('organization_id', orgData.id)
        .or(`name.ilike.%${projectName}%,project_name.ilike.%${projectName}%`)
        .eq('status', 'active')
        .limit(1)
        .single();

      if (error) {
        console.error('Error fetching project info:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error in getProjectInfo:', error);
      return null;
    }
  }
};
