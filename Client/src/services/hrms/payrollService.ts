import { API_BASE_URL, getAuthHeaders } from '../../api'
import type { CrmUserProfile } from '../../types/user'
import type {
  PayrollConfig,
  PayrollSyncLog,
  PayrollConfigFormData,
  PayrollSyncType,
  EmployeeSalaryStructure,
  EmployeePayroll
} from '../../types/hrms'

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

  /**
   * Get employee salary structure
   */
  async getEmployeeSalaryStructure(userId: string): Promise<EmployeeSalaryStructure> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/native/structure/${userId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        if (response.status === 404) {
          // Default structure if not found
          return {
            user_id: userId,
            base_salary: 0,
            per_day_salary: 0,
            per_hour_salary: 0,
            overtime_rate: 0,
            deduction_per_late: 0,
            pf_enabled: false,
            pf_amount: 0,
            esi_enabled: false,
            esi_amount: 0,
            allowances: [],
            deductions: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }
        }
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch salary structure')
      }

      const result = await response.json()
      // Note: The API might return fields mapped differently, ensure alignment with EmployeeSalaryStructure type
      return result.data as EmployeeSalaryStructure
    } catch (error) {
      console.error('Error in getEmployeeSalaryStructure:', error)
      throw error
    }
  }

  /**
   * Update employee salary structure
   */
  async updateEmployeeSalaryStructure(userId: string, structure: Partial<EmployeeSalaryStructure>): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/native/structure/${userId}`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(structure)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update salary structure')
      }
    } catch (error) {
      console.error('Error in updateEmployeeSalaryStructure:', error)
      throw error
    }
  }

  /**
   * Get payroll records
   */
  async getPayrollRecords(params: {
    organizationId: string
    month?: number
    year?: number
    userId?: string
  }): Promise<EmployeePayroll[]> {
    try {
      const queryParams = new URLSearchParams()
      if (params.month) queryParams.append('month', params.month.toString())
      if (params.year) queryParams.append('year', params.year.toString())
      if (params.userId) queryParams.append('user_id', params.userId)

      const response = await fetch(`${API_BASE_URL}/api/payroll/native/records/${params.organizationId}?${queryParams.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch payroll records')
      }

      const result = await response.json()
      return (result.data as EmployeePayroll[]) || []
    } catch (error) {
      console.error('Error in getPayrollRecords:', error)
      throw error
    }
  }

  /**
   * Generate payroll
   */
  async generatePayroll(params: {
    organization_id: string
    month: number
    year: number
    user_id?: string
  }): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/native/generate`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(params)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to generate payroll')
      }
    } catch (error) {
      console.error('Error in generatePayroll:', error)
      throw error
    }
  }

  /**
   * Approve payroll
   */
  async approvePayroll(recordId: string, params: {
    level: string
    approved_by: string
  }): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/native/approve/${recordId}`, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify(params)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to approve payroll')
      }
    } catch (error) {
      console.error('Error in approvePayroll:', error)
      throw error
    }
  }

  /**
   * Update payroll working days
   */
  async updatePayrollWorkingDays(recordId: string, params: {
    present_days: number
    total_days: number
    updated_by?: string
  }): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/native/working-days/${recordId}`, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify(params)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update working days')
      }
    } catch (error) {
      console.error('Error in updatePayrollWorkingDays:', error)
      throw error
    }
  }

  /**
   * Update payroll record
   */
  async updatePayroll(recordId: string, params: Partial<EmployeePayroll>): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/native/record/${recordId}`, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify(params)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update payroll record')
      }
    } catch (error) {
      console.error('Error in updatePayroll:', error)
      throw error
    }
  }
}

