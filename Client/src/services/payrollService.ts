import { API_BASE_URL, getAuthHeaders } from '../api'
import type { CrmUserProfile } from '../types/user'
import type {
  PayrollConfig,
  PayrollSyncLog,
  PayrollConfigFormData,
  PayrollSyncType
} from '../types/hrms'

export class PayrollService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Configure payroll integration
   */
  async configurePayroll(
    organizationId: string,
    config: PayrollConfigFormData
  ): Promise<PayrollConfig> {
    try {
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to configure payroll')
      }

      const response = await fetch(`${API_BASE_URL}/api/payroll/config`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          organization_id: organizationId,
          ...config
        })
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to configure payroll')
      }

      const result = await response.json()
      return result.data as PayrollConfig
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
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to view payroll config')
      }

      const response = await fetch(`${API_BASE_URL}/api/payroll/config/${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch payroll config')
      }

      const result = await response.json()
      return (result.data as PayrollConfig) || null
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
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to sync payroll data')
      }

      const response = await fetch(`${API_BASE_URL}/api/payroll/sync`, {
        method: 'POST',
        headers: this.getHeaders(),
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
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to view payroll sync logs')
      }

      const params = new URLSearchParams()
      if (filters?.sync_type) params.append('sync_type', filters.sync_type)
      if (filters?.limit) params.append('limit', filters.limit.toString())

      const response = await fetch(`${API_BASE_URL}/api/payroll/logs/${organizationId}?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch payroll sync logs')
      }

      const result = await response.json()
      return (result.data as PayrollSyncLog[]) || []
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
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to test payroll connection')
      }

      const response = await fetch(`${API_BASE_URL}/api/payroll/test-connection`, {
        method: 'POST',
        headers: this.getHeaders(),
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

