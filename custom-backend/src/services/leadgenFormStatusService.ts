import { supabase } from '../config/database.js';

interface FormStatusRecord {
  id?: string;
  form_id: string;
  form_name: string;
  account_id: string;
  platform: string;
  status: 'ACTIVE' | 'PAUSED' | 'DELETED';
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  campaign_id?: string;
  campaign_name?: string;
  last_checked_at: string;
  last_lead_time?: string;
  lead_count: number;
  last_fetch_time?: string;
  last_fetch_lead_id?: string;
  total_fetched: number;
  last_error?: string;
  is_active: boolean;
}

export class LeadgenFormStatusService {
  
  /**
   * Store or update form status in database
   */
  static async storeFormStatus(formStatus: FormStatusRecord): Promise<void> {
    try {
      const { error } = await supabase
        .from('leadgen_form_status')
        .upsert({
          form_id: formStatus.form_id,
          form_name: formStatus.form_name,
          account_id: formStatus.account_id,
          platform: formStatus.platform,
          status: formStatus.status,
          confidence: formStatus.confidence,
          campaign_id: formStatus.campaign_id,
          campaign_name: formStatus.campaign_name,
          last_checked_at: formStatus.last_checked_at,
          last_lead_time: formStatus.last_lead_time,
          lead_count: formStatus.lead_count,
          last_fetch_time: formStatus.last_fetch_time,
          last_fetch_lead_id: formStatus.last_fetch_lead_id,
          total_fetched: formStatus.total_fetched,
          last_error: formStatus.last_error,
          is_active: formStatus.is_active
        }, {
          onConflict: 'form_id'
        });

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      console.log(`💾 Stored form status for ${formStatus.form_id}: ${formStatus.status}`);
      
    } catch (error) {
      console.error(`❌ Error storing form status for ${formStatus.form_id}:`, error);
    }
  }

  /**
   * Get form status from database
   */
  static async getFormStatus(formId: string): Promise<FormStatusRecord | null> {
    try {
      const { data, error } = await supabase
        .from('leadgen_form_status')
        .select('*')
        .eq('form_id', formId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No record found
          return null;
        }
        throw new Error(`Database error: ${error.message}`);
      }

      return data as FormStatusRecord;
      
    } catch (error) {
      console.error(`❌ Error getting form status for ${formId}:`, error);
      return null;
    }
  }

  /**
   * Get all active forms
   */
  static async getActiveForms(): Promise<FormStatusRecord[]> {
    try {
      const { data, error } = await supabase
        .from('leadgen_form_status')
        .select('*')
        .eq('status', 'ACTIVE')
        .eq('is_active', true)
        .order('last_checked_at', { ascending: false });

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      return data as FormStatusRecord[];
      
    } catch (error) {
      console.error('❌ Error getting active forms:', error);
      return [];
    }
  }

  /**
   * Update form fetch record
   */
  static async updateFetchRecord(formId: string, fetchData: {
    last_fetch_time: string;
    last_fetch_lead_id?: string;
    total_fetched: number;
    last_error?: string;
  }): Promise<void> {
    try {
      const { error } = await supabase
        .from('leadgen_form_status')
        .update({
          last_fetch_time: fetchData.last_fetch_time,
          last_fetch_lead_id: fetchData.last_fetch_lead_id,
          total_fetched: fetchData.total_fetched,
          last_error: fetchData.last_error
        })
        .eq('form_id', formId);

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      console.log(`📊 Updated fetch record for form ${formId}`);
      
    } catch (error) {
      console.error(`❌ Error updating fetch record for ${formId}:`, error);
    }
  }

  /**
   * Get forms that need status check (older than cache duration)
   */
  static async getFormsNeedingStatusCheck(cacheDurationMinutes: number = 5): Promise<FormStatusRecord[]> {
    try {
      const cacheThreshold = new Date(Date.now() - (cacheDurationMinutes * 60 * 1000)).toISOString();
      
      const { data, error } = await supabase
        .from('leadgen_form_status')
        .select('*')
        .or(`last_checked_at.is.null,last_checked_at.lt.${cacheThreshold}`)
        .eq('is_active', true)
        .order('last_checked_at', { ascending: true });

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      return data as FormStatusRecord[];
      
    } catch (error) {
      console.error('❌ Error getting forms needing status check:', error);
      return [];
    }
  }

  /**
   * Get form statistics for monitoring
   */
  static async getFormStatistics(): Promise<{
    totalForms: number;
    activeForms: number;
    pausedForms: number;
    deletedForms: number;
    totalLeadsFetched: number;
    formsWithErrors: number;
    averageConfidence: number;
  }> {
    try {
      const { data, error } = await supabase
        .from('leadgen_form_status')
        .select('status, confidence, total_fetched, last_error');

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      const stats = {
        totalForms: data.length,
        activeForms: 0,
        pausedForms: 0,
        deletedForms: 0,
        totalLeadsFetched: 0,
        formsWithErrors: 0,
        averageConfidence: 0
      };

      let confidenceSum = 0;
      
      data.forEach((form: any) => {
        stats.totalLeadsFetched += form.total_fetched || 0;
        
        if (form.last_error) {
          stats.formsWithErrors++;
        }
        
        switch (form.status) {
          case 'ACTIVE':
            stats.activeForms++;
            break;
          case 'PAUSED':
            stats.pausedForms++;
            break;
          case 'DELETED':
            stats.deletedForms++;
            break;
        }
        
        // Calculate confidence score (HIGH=3, MEDIUM=2, LOW=1)
        switch (form.confidence) {
          case 'HIGH':
            confidenceSum += 3;
            break;
          case 'MEDIUM':
            confidenceSum += 2;
            break;
          case 'LOW':
            confidenceSum += 1;
            break;
        }
      });
      
      stats.averageConfidence = data.length > 0 ? confidenceSum / data.length : 0;
      
      return stats;
      
    } catch (error) {
      console.error('❌ Error getting form statistics:', error);
      return {
        totalForms: 0,
        activeForms: 0,
        pausedForms: 0,
        deletedForms: 0,
        totalLeadsFetched: 0,
        formsWithErrors: 0,
        averageConfidence: 0
      };
    }
  }

  /**
   * Clean up old/inactive forms
   */
  static async cleanupInactiveForms(daysInactive: number = 30): Promise<void> {
    try {
      const cutoffDate = new Date(Date.now() - (daysInactive * 24 * 60 * 60 * 1000)).toISOString();
      
      const { error } = await supabase
        .from('leadgen_form_status')
        .update({ is_active: false })
        .eq('status', 'DELETED')
        .lt('last_checked_at', cutoffDate);

      if (error) {
        throw new Error(`Database error: ${error.message}`);
      }

      console.log(`🧹 Cleaned up inactive forms older than ${daysInactive} days`);
      
    } catch (error) {
      console.error('❌ Error cleaning up inactive forms:', error);
    }
  }
}
