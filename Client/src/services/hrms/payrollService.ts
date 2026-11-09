import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import type {
  EmployeeSalaryStructure,
  EmployeePayroll
} from '../../types/hrms'

export class PayrollService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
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

