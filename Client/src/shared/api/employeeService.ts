import { API_BASE_URL, getAuthHeaders } from '@core/http/api'
import type { CrmUserProfile } from '@shared/types/user'
import { normalizeRole } from '@shared/types/user'
import type {
  EmployeeProfile,
  EmploymentType,
  EmploymentStatus
} from '@shared/types/hrms'

interface RawUser {
  id: string
  role: string | null
  [key: string]: unknown
}

export class EmployeeService {
  constructor(private user: CrmUserProfile) { }

  private getHeaders() {
    return getAuthHeaders()
  }

  /**
   * Get a single employee by ID
   */
  async getEmployeeById(userId: string): Promise<CrmUserProfile | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/${userId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) return null

      const result = await response.json()
      const userData = result.data as RawUser
      if (!userData) return null
      
      return {
        ...(userData as unknown as CrmUserProfile),
        role: normalizeRole(userData.role)
      } as CrmUserProfile
    } catch (error) {
      console.error('Error in getEmployeeById:', error)
      return null
    }
  }

  /**
   * Get employee profile with all employee fields
   */
  async getEmployeeProfile(userId: string): Promise<EmployeeProfile | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/profile/${userId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch employee profile')
      }

      const result = await response.json()
      return result.data as EmployeeProfile | null
    } catch (error) {
      console.error('Error in getEmployeeProfile:', error)
      throw error
    }
  }

  /**
   * Update employee profile
   */
  async updateEmployeeProfile(
    userId: string,
    data: Partial<EmployeeProfile>
  ): Promise<EmployeeProfile> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/profile/${userId}`, {
        method: 'PUT',
        headers: this.getHeaders(),
        body: JSON.stringify(data)
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to update employee profile')
      }

      const result = await response.json()
      return result.data as EmployeeProfile
    } catch (error) {
      console.error('Error in updateEmployeeProfile:', error)
      throw error
    }
  }

  /**
   * Get employees by organization with filters
   */
  async getEmployeesByOrganization(
    organizationId: string,
    filters?: {
      department?: string
      designation?: string
      employment_type?: EmploymentType
      employment_status?: EmploymentStatus
      search?: string
      roles?: string[]
      reporting_manager_id?: string
      hr_manager_id?: string
      /** Exclude users with hrms_team_only from attendance/leave rosters. */
      for_hrms_roster?: boolean
    }
  ): Promise<CrmUserProfile[]> {
    try {
      const params = new URLSearchParams()
      params.append('organizationId', organizationId)
      if (filters?.for_hrms_roster) {
        params.append('for_hrms_roster', 'true')
      }
      if (filters?.department) params.append('department', filters.department)
      if (filters?.designation) params.append('designation', filters.designation)
      if (filters?.employment_type) params.append('employment_type', filters.employment_type)
      if (filters?.employment_status) params.append('employment_status', filters.employment_status)
      if (filters?.search) params.append('search', filters.search)
      if (filters?.roles) filters.roles.forEach(r => params.append('role', r))
      if (filters?.reporting_manager_id) params.append('reporting_manager_id', filters.reporting_manager_id)
      if (filters?.hr_manager_id) params.append('hr_manager_id', filters.hr_manager_id)

      const response = await fetch(`${API_BASE_URL}/api/users?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch employees')
      }

      const result = await response.json()
      const rawData = (result.data as RawUser[]) || []
      
      return rawData.map(userData => ({
        ...(userData as unknown as CrmUserProfile),
        role: normalizeRole(userData.role)
      })) as CrmUserProfile[]
    } catch (error) {
      console.error('Error in getEmployeesByOrganization:', error)
      throw error
    }
  }

  /**
   * Get employee hierarchy (reporting manager chain)
   */
  async getEmployeeHierarchy(userId: string): Promise<{
    employee: CrmUserProfile | null
    reportingManager: CrmUserProfile | null
    hrManager: CrmUserProfile | null
  }> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/hierarchy/${userId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error || 'Failed to fetch employee hierarchy')
      }

      const result = await response.json()
      const data = result.data as {
        employee: RawUser;
        reportingManager: RawUser;
        hrManager: RawUser;
      }

      return {
        employee: data.employee ? {
          ...(data.employee as unknown as CrmUserProfile),
          role: normalizeRole(data.employee.role)
        } : null,
        reportingManager: data.reportingManager ? {
          ...(data.reportingManager as unknown as CrmUserProfile),
          role: normalizeRole(data.reportingManager.role)
        } : null,
        hrManager: data.hrManager ? {
          ...(data.hrManager as unknown as CrmUserProfile),
          role: normalizeRole(data.hrManager.role)
        } : null
      } as { employee: CrmUserProfile | null; reportingManager: CrmUserProfile | null; hrManager: CrmUserProfile | null }
    } catch (error) {
      console.error('Error in getEmployeeHierarchy:', error)
      throw error
    }
  }

  /**
   * Search employees
   */
  async searchEmployees(
    query: string,
    organizationId: string
  ): Promise<CrmUserProfile[]> {
    return this.getEmployeesByOrganization(organizationId, { search: query })
  }

  /**
   * Get departments in organization
   */
  async getDepartments(organizationId: string): Promise<string[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/departments?organizationId=${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) return []

      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getDepartments:', error)
      return []
    }
  }

  /**
   * Get designations in organization
   */
  async getDesignations(organizationId: string): Promise<string[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/users/designations?organizationId=${organizationId}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) return []

      const result = await response.json()
      return result.data || []
    } catch (error) {
      console.error('Error in getDesignations:', error)
      return []
    }
  }
}
