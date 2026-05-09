// Payroll Service
// Handles integration with external payroll systems and internal configuration

import { supabase } from '../config/database.js';
import type { 
  PayrollConfig, 
  PayrollSyncLog, 
  PayrollConfigFormData, 
  PayrollSyncType 
} from '../types/hrms.js';

export interface PayrollSyncResult {
  status: 'success' | 'failed' | 'partial';
  records_processed: number;
  records_synced: number;
  error_message?: string;
}

export interface PayrollConnectionTest {
  success: boolean;
  message: string;
}

export class PayrollService {
  /**
   * Configure payroll integration
   */
  static async configurePayroll(
    organizationId: string,
    config: PayrollConfigFormData
  ): Promise<PayrollConfig> {
    try {
      // Check if config already exists
      const { data: existing } = await supabase
        .from('payroll_config')
        .select('id')
        .eq('organization_id', organizationId)
        .single();

      let data: PayrollConfig;

      if (existing) {
        // Update existing config
        const { data: updated, error } = await supabase
          .from('payroll_config')
          .update({
            payroll_provider: config.payroll_provider,
            api_endpoint: config.api_endpoint,
            api_key: config.api_key,
            api_secret: config.api_secret,
            sync_frequency: config.sync_frequency,
            sync_enabled: config.sync_enabled,
            metadata: config.metadata || {}
          })
          .eq('id', existing.id)
          .select()
          .single();

        if (error) {
          console.error('Error updating payroll config:', error);
          throw new Error(`Failed to update payroll config: ${error.message}`);
        }

        data = updated as PayrollConfig;
      } else {
        // Create new config
        const { data: created, error } = await supabase
          .from('payroll_config')
          .insert({
            organization_id: organizationId,
            payroll_provider: config.payroll_provider,
            api_endpoint: config.api_endpoint,
            api_key: config.api_key,
            api_secret: config.api_secret,
            sync_frequency: config.sync_frequency,
            sync_enabled: config.sync_enabled,
            metadata: config.metadata || {}
          })
          .select()
          .single();

        if (error) {
          console.error('Error creating payroll config:', error);
          throw new Error(`Failed to create payroll config: ${error.message}`);
        }

        data = created as PayrollConfig;
      }

      return data;
    } catch (error) {
      console.error('Error in configurePayroll:', error);
      throw error;
    }
  }

  /**
   * Get payroll configuration
   */
  static async getPayrollConfig(organizationId: string): Promise<PayrollConfig | null> {
    try {
      const { data, error } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organizationId)
        .single();

      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching payroll config:', error);
        throw new Error(`Failed to fetch payroll config: ${error.message}`);
      }

      return (data as PayrollConfig) || null;
    } catch (error) {
      console.error('Error in getPayrollConfig:', error);
      throw error;
    }
  }

  /**
   * Sync payroll data from external system
   */
  static async syncPayrollData(
    config: { payroll_provider: string; api_endpoint: string; api_key: string; api_secret: string },
    syncType: 'salary' | 'incentive' | 'attendance' | 'full' | string
  ): Promise<PayrollSyncResult> {
    try {
      // Route to appropriate provider
      switch (config.payroll_provider) {
        case 'razorpay_payroll':
          return await this.syncRazorpayPayroll(config, syncType);
        case 'greytip':
          return await this.syncGreytip(config, syncType);
        case 'zoho_payroll':
          return await this.syncZohoPayroll(config, syncType);
        default:
          return await this.syncGenericPayroll(config, syncType);
      }
    } catch (error) {
      console.error('Error in syncPayrollData:', error);
      return {
        status: 'failed',
        records_processed: 0,
        records_synced: 0,
        error_message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Test connection to payroll system
   */
  static async testConnection(config: { api_endpoint: string; api_key: string }): Promise<PayrollConnectionTest> {
    try {
      const response = await fetch(`${config.api_endpoint}/health`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${config.api_key}`,
          'Content-Type': 'application/json'
        }
      });

      if (response.ok) {
        return {
          success: true,
          message: 'Connection successful'
        };
      } else {
        return {
          success: false,
          message: `Connection failed: ${response.statusText}`
        };
      }
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Connection failed'
      };
    }
  }

  // --- Private Provider Implementations ---

  private static async syncRazorpayPayroll(config: any, syncType: string): Promise<PayrollSyncResult> {
    // Placeholder for Razorpay API integration
    return { status: 'success', records_processed: 0, records_synced: 0 };
  }

  private static async syncGreytip(config: any, syncType: string): Promise<PayrollSyncResult> {
    // Placeholder for Greytip API integration
    return { status: 'success', records_processed: 0, records_synced: 0 };
  }

  private static async syncZohoPayroll(config: any, syncType: string): Promise<PayrollSyncResult> {
    // Placeholder for Zoho API integration
    return { status: 'success', records_processed: 0, records_synced: 0 };
  }

  private static async syncGenericPayroll(config: any, syncType: string): Promise<PayrollSyncResult> {
    try {
      const response = await fetch(`${config.api_endpoint}/sync`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${config.api_key}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          sync_type: syncType,
          api_secret: config.api_secret
        })
      });

      if (!response.ok) {
        throw new Error(`API request failed: ${response.statusText}`);
      }

      const data = await response.json() as any;

      return {
        status: data.status || 'success',
        records_processed: data.records_processed || 0,
        records_synced: data.records_synced || 0,
        error_message: data.error_message
      };
    } catch (error) {
      return {
        status: 'failed',
        records_processed: 0,
        records_synced: 0,
        error_message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}
