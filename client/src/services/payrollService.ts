import { supabase } from '../../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  PayrollConfig,
  PayrollSyncLog,
  PayrollConfigFormData,
  PayrollSyncType
} from '../types/hrms'

export class PayrollService {
  constructor(private user: CrmUserProfile) {}

  /**
   * Configure payroll integration
   */
  async configurePayroll(
    organizationId: string,
    config: PayrollConfigFormData
  ): Promise<PayrollConfig> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to configure payroll')
      }

      // Check if config already exists
      const { data: existing } = await supabase
        .from('payroll_config')
        .select('id')
        .eq('organization_id', organizationId)
        .single()

      let data: PayrollConfig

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
          .single()

        if (error) {
          console.error('Error updating payroll config:', error)
          throw new Error(`Failed to update payroll config: ${error.message}`)
        }

        data = updated as PayrollConfig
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
          .single()

        if (error) {
          console.error('Error creating payroll config:', error)
          throw new Error(`Failed to create payroll config: ${error.message}`)
        }

        data = created as PayrollConfig
      }

      return data
    } catch (error) {
      console.error('Error in configurePayroll:', error)
      throw error
    }
  }

  /**
   * Get payroll configuration
   */
  async getPayrollConfig(organizationId: string): Promise<PayrollConfig | null> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to view payroll config')
      }

      const { data, error } = await supabase
        .from('payroll_config')
        .select('*')
        .eq('organization_id', organizationId)
        .single()

      if (error && error.code !== 'PGRST116') {
        // PGRST116 is "not found" error
        console.error('Error fetching payroll config:', error)
        throw new Error(`Failed to fetch payroll config: ${error.message}`)
      }

      return (data as PayrollConfig) || null
    } catch (error) {
      console.error('Error in getPayrollConfig:', error)
      throw error
    }
  }

  /**
   * Sync payroll data
   */
  async syncPayrollData(
    organizationId: string,
    syncType: PayrollSyncType
  ): Promise<PayrollSyncLog> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to sync payroll data')
      }

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'

      const response = await fetch(`${API_BASE_URL}/api/payroll/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          organization_id: organizationId,
          sync_type: syncType
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Failed to sync payroll data')
      }

      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in syncPayrollData:', error)
      throw error
    }
  }

  /**
   * Get payroll sync logs
   */
  async getPayrollSyncLogs(
    organizationId: string,
    filters?: {
      sync_type?: PayrollSyncType
      limit?: number
    }
  ): Promise<PayrollSyncLog[]> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to view payroll sync logs')
      }

      let query = supabase
        .from('payroll_sync_logs')
        .select('*')
        .eq('organization_id', organizationId)

      if (filters?.sync_type) {
        query = query.eq('sync_type', filters.sync_type)
      }

      query = query.order('sync_started_at', { ascending: false })

      if (filters?.limit) {
        query = query.limit(filters.limit)
      } else {
        query = query.limit(50)
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching payroll sync logs:', error)
        throw new Error(`Failed to fetch payroll sync logs: ${error.message}`)
      }

      return (data as PayrollSyncLog[]) || []
    } catch (error) {
      console.error('Error in getPayrollSyncLogs:', error)
      throw error
    }
  }

  /**
   * Test payroll connection
   */
  async testPayrollConnection(organizationId: string): Promise<{ success: boolean; message: string }> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to test payroll connection')
      }

      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'

      const response = await fetch(`${API_BASE_URL}/api/payroll/test-connection`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          organization_id: organizationId
        })
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.message || 'Failed to test payroll connection')
      }

      const result = await response.json()
      return result.data
    } catch (error) {
      console.error('Error in testPayrollConnection:', error)
      throw error
    }
  }
}

