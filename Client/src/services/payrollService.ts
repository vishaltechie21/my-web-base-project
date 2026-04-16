import { API_BASE_URL, getAuthHeaders } from '../api'
import { supabase } from '../lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  PayrollConfig,
  PayrollSyncLog,
  PayrollConfigFormData,
  PayrollSyncType,
  EmployeeSalaryStructure,
  EmployeePayroll
} from '../types/hrms'

// Helper for tables not in the generated Supabase schema.
// Wraps supabase.from() to bypass strict table-name checking.
function fromUntypedTable(table: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (supabase as unknown as { from: (t: string) => ReturnType<(typeof supabase)['from']> }).from(table) as any
}

interface PayrollApprovalUpdate {
  status: string
  updated_at: string
  admin_approved_at?: string
  admin_approved_by?: string
  org_approved_at?: string
  org_approved_by?: string
  paid_at?: string
}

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
    const { data, error } = await fromUntypedTable('employee_salary_structures')
      .select('*')
      .eq('user_id', userId)
      .single()

    if (error && error.code !== 'PGRST116') {
      throw error
    }

    if (!data) {
      // Default structure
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

    return data as unknown as EmployeeSalaryStructure
  }

  /**
   * Update employee salary structure
   */
  async updateEmployeeSalaryStructure(userId: string, structure: Partial<EmployeeSalaryStructure>): Promise<void> {
    const { error } = await fromUntypedTable('employee_salary_structures')
      .upsert({
        user_id: userId,
        ...structure,
        updated_at: new Date().toISOString()
      })


    if (error) throw error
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
    let query = fromUntypedTable('payroll')
      .select('*, user:users(id, name, email, employee_id, department, designation, bank_account_number, bank_ifsc)')
      .eq('organization_id', params.organizationId)

    if (typeof params.month === 'number') {
      query = query.eq('month', params.month)
    }

    if (typeof params.year === 'number') {
      query = query.eq('year', params.year)
    }

    if (params.userId) {
      query = query.eq('user_id', params.userId)
    }

    const { data, error } = await query.order('created_at', { ascending: false })

    if (error) throw error
    return (data as unknown as EmployeePayroll[]) || []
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
    // This would typically involve a complex calculation logic, usually on the backend.
    // However, if we're doing it client-side as per instructions, we might need a separate utility.
    // For now, we'll assume there's an RPC or a sophisticated query, or we just call the API.
    // If there's an API for this, we use it. Looking at the code in NativePayrollDashboard, 
    // it calls payrollService.generatePayroll.
    
    // Attempt to call backend API first if it exists
    try {
      const response = await fetch(`${API_BASE_URL}/api/payroll/generate`, {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify(params)
      })

      if (response.ok) return

      // Fallback or error handling
      const result = await response.json()
      throw new Error(result.error || 'Failed to generate payroll via API')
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
    const statusMap: Record<string, string> = {
      admin: 'admin_approved',
      org: 'org_approved',
      paid: 'paid'
    }

    const nextStatus = statusMap[params.level] || params.level

    const updateData: PayrollApprovalUpdate = {
      status: nextStatus,
      updated_at: new Date().toISOString()
    }

    if (params.level === 'admin') {
      updateData.admin_approved_at = new Date().toISOString()
      updateData.admin_approved_by = params.approved_by
    } else if (params.level === 'org') {
      updateData.org_approved_at = new Date().toISOString()
      updateData.org_approved_by = params.approved_by
    } else if (params.level === 'paid') {
      updateData.paid_at = new Date().toISOString()
    }

    const { error } = await fromUntypedTable('payroll')
      .update(updateData)
      .eq('id', recordId)

    if (error) throw error
  }

  /**
   * Update payroll working days
   */
  async updatePayrollWorkingDays(recordId: string, params: {
    present_days: number
    total_days: number
    updated_by?: string
  }): Promise<void> {
    // We need to fetch the current record to recalculate net salary
    const { data: record, error: fetchError } = await fromUntypedTable('payroll')
      .select('*')
      .eq('id', recordId)
      .single()

    if (fetchError) throw fetchError

    const payrollRecord = record as unknown as EmployeePayroll
    const baseSalary = payrollRecord.base_pay || 0
    const totalDays = params.total_days || 30
    const workingDays = params.present_days // Here we assume this includes paid leaves if they were already added
    
    const recalculatedNet = (baseSalary / totalDays) * workingDays
    // This is a simplified calculation. Real one might include OT, Deductions etc.
    // But for a manual override, we'll update the fields.

    const { error } = await fromUntypedTable('payroll')
      .update({
        present_days: params.present_days,
        net_salary: recalculatedNet,
        metadata: {
          ...payrollRecord.metadata,
          total_days: params.total_days,
          updated_at: new Date().toISOString(),
          updated_by_user: params.updated_by
        },
        updated_at: new Date().toISOString()
      })
      .eq('id', recordId)

    if (error) throw error
  }
}

