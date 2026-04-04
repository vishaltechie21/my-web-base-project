import { API_BASE_URL, getAuthHeaders } from '../api'
import { supabase } from '../lib/supabase'
import type { CrmUserProfile } from '../types/user'
import { normalizeRole } from '../types/user'
import type {
  EmployeeProfile,
  EmploymentType,
  EmploymentStatus
} from '../types/hrms'

import type { Database } from '../../supabase/types/database.types'

type UserRole = Database['public']['Tables']['users']['Row']['role']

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
    }
  ): Promise<CrmUserProfile[]> {
    const normalizeRolesForDb = (roles?: string[]): string[] => {
      if (!roles || roles.length === 0) return []

      const mapped = roles
        .map((rawRole) => {
          const role = String(rawRole || '').trim().toLowerCase()
          if (!role) return null
          if (role === 'subadmin') return 'sub_admin'
          if (role === 'employee' || role === 'hr_manager') return 'user'
          return role
        })
        .filter((role): role is string => Boolean(role))

      return Array.from(new Set(mapped))
    }

    const fetchFromSupabaseFallback = async (): Promise<CrmUserProfile[]> => {
      let query = supabase
        .from('users')
        .select('*')
        .eq('organization_id', organizationId)

      if (filters?.department) query = query.eq('department', filters.department)
      if (filters?.designation) query = query.eq('designation', filters.designation)
      if (filters?.employment_type) query = query.eq('employment_type', filters.employment_type)
      if (filters?.employment_status) query = query.eq('employment_status', filters.employment_status)

      const normalizedRoles = normalizeRolesForDb(filters?.roles)
      if (normalizedRoles.length > 0) {
        query = query.in('role', normalizedRoles as UserRole[])
      }

      if (filters?.search) {
        const search = filters.search.trim()
        if (search) {
          query = query.or(`name.ilike.%${search}%,email.ilike.%${search}%`)
        }
      }

      const { data, error } = await query.order('name')
      if (error) throw error

      const rawData = (data as RawUser[]) || []
      return rawData.map(userData => ({
        ...(userData as unknown as CrmUserProfile),
        role: normalizeRole(userData.role)
      })) as CrmUserProfile[]
    }

    try {
      const params = new URLSearchParams()
      params.append('organizationId', organizationId)
      if (filters?.department) params.append('department', filters.department)
      if (filters?.designation) params.append('designation', filters.designation)
      if (filters?.employment_type) params.append('employment_type', filters.employment_type)
      if (filters?.employment_status) params.append('employment_status', filters.employment_status)
      if (filters?.search) params.append('search', filters.search)
      if (filters?.roles) filters.roles.forEach(r => params.append('role', r))

      const response = await fetch(`${API_BASE_URL}/api/users?${params.toString()}`, {
        headers: this.getHeaders()
      })

      if (!response.ok) {
        try {
          const result = await response.json()
          console.warn('Falling back to Supabase employee query:', result.error || 'API request failed')
        } catch {
          console.warn('Falling back to Supabase employee query: API request failed')
        }
        return await fetchFromSupabaseFallback()
      }

      const result = await response.json()
      const rawData = (result.data as RawUser[]) || []
      
      return rawData.map(userData => ({
        ...(userData as unknown as CrmUserProfile),
        role: normalizeRole(userData.role)
      })) as CrmUserProfile[]
    } catch (error) {
      try {
        return await fetchFromSupabaseFallback()
      } catch (fallbackError) {
        console.error('Error in getEmployeesByOrganization:', error)
        console.error('Supabase fallback failed:', fallbackError)
        throw fallbackError
      }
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
