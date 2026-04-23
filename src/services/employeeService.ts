import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  EmployeeProfile,
  EmploymentType,
  EmploymentStatus
} from '../types/hrms'
import { DocumentService } from './documentService'

export class EmployeeService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Get a single employee by ID
   */
  async getEmployeeById(userId: string): Promise<CrmUserProfile | null> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Error fetching employee:', error)
        return null
      }

      return data as CrmUserProfile | null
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
      const { data, error } = await supabase
        .from('users')
        .select(
          `
          employee_id,
          date_of_joining,
          date_of_birth,
          department,
          designation,
          employment_type,
          employment_status,
          salary,
          bank_account_number,
          bank_ifsc,
          pan_number,
          aadhaar_number,
          emergency_contact_name,
          emergency_contact_phone,
          emergency_contact_relation,
          address,
          city,
          state,
          pincode,
          reporting_manager_id,
          hr_manager_id,
          biometric_id,
          last_attendance_sync,
          profile_type,
          parent_id
        `
        )
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Error fetching employee profile:', error)
        throw new Error(`Failed to fetch employee profile: ${error.message}`)
      }

      return data as EmployeeProfile | null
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
    data: Partial<EmployeeProfile> & { documents?: File[] }
  ): Promise<EmployeeProfile> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization' && this.user.role !== 'hr') {
        if (this.user.id !== userId) {
          throw new Error('You do not have permission to update this employee profile')
        }
      }

      // Extract documents from data and ignore immutable identity fields
      const { documents, ...profileData } = data as (Partial<EmployeeProfile> & { documents?: File[] } & Record<string, unknown>)
      if ('email' in profileData) {
        delete (profileData as Record<string, unknown>).email
      }

      // Convert empty strings for unique constraints to null
      if (profileData.employee_id === '') {
        profileData.employee_id = null;
      }

      // Upload documents if present
      if (documents && documents.length > 0) {
        const documentService = new DocumentService(this.user)
        await Promise.all(
          documents.map(file =>
            documentService.uploadDocument(
              userId,
              file,
              'other',
              {
                title: file.name,
                is_confidential: false
              }
            )
          )
        )
      }

      // If no other data to update, return current profile
      if (Object.keys(profileData).length === 0) {
        return this.getEmployeeProfile(userId) as Promise<EmployeeProfile>
      }

      const { data: updated, error } = await supabase
        .from('users')
        .update(profileData)
        .eq('id', userId)
        .select(
          `
          employee_id,
          date_of_joining,
          date_of_birth,
          department,
          designation,
          employment_type,
          employment_status,
          salary,
          bank_account_number,
          bank_ifsc,
          pan_number,
          aadhaar_number,
          emergency_contact_name,
          emergency_contact_phone,
          emergency_contact_relation,
          address,
          city,
          state,
          pincode,
          reporting_manager_id,
          hr_manager_id,
          biometric_id,
          last_attendance_sync,
          profile_type,
          parent_id
        `
        )
        .single()

      if (error) {
        console.error('Error updating employee profile:', error)
        throw new Error(`Failed to update employee profile: ${error.message}`)
      }

      return updated as EmployeeProfile
    } catch (error) {
      console.error('Error in updateEmployeeProfile:', error)
      throw error
    }
  }

  /**
   * Get employees by organization with filters
   * By default returns managers and agents; pass roles to include additional employee types.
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
    try {
      // Check permissions - agents cannot view employees
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to view employees')
      }

      const roles = filters?.roles && filters.roles.length > 0 ? filters.roles : ['manager', 'agent', 'other']

      let query = supabase
        .from('users')
        .select('*')
        .in('role', roles)

      // 1. Base organization filter (multi-tenancy)
      // Administrators see all by default unless an organizationId is specified
      if (this.user.role !== 'administrator') {
        if (organizationId) {
          query = query.eq('organization_id', organizationId)
        } else if (this.user.organization_id) {
          query = query.eq('organization_id', this.user.organization_id)
        }
      } else if (organizationId) {
        query = query.eq('organization_id', organizationId)
      }

      // 2. Role-specific strict visibility constraints
      const isHr = this.user.role === 'hr' || 
                   (this.user.role === 'other' && this.user.profile_type?.toLowerCase().includes('hr'));
      
      const isManager = this.user.role === 'manager';

      if (isHr && this.user.id) {
        // HR: show employees assigned to them specifically via hr_manager_id OR reporting_manager_id
        query = query.or(`hr_manager_id.eq.${this.user.id},reporting_manager_id.eq.${this.user.id}`)
      } else if (isManager && this.user.id) {
        // Manager: only show team members (agents who report to them)
        query = query.or(`reporting_manager_id.eq.${this.user.id},parent_id.eq.${this.user.id}`)
      }
      // Note: Organization roles only see their own organization (handled in Step 1)

      if (filters?.department) {
        query = query.eq('department', filters.department)
      }

      if (filters?.designation) {
        query = query.eq('designation', filters.designation)
      }

      if (filters?.employment_type) {
        query = query.eq('employment_type', filters.employment_type)
      }

      if (filters?.employment_status) {
        query = query.eq('employment_status', filters.employment_status)
      }

      if (filters?.search) {
        query = query.or(
          `name.ilike.%${filters.search}%,email.ilike.%${filters.search}%,employee_id.ilike.%${filters.search}%`
        )
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching employees:', error)
        throw new Error(`Failed to fetch employees: ${error.message}`)
      }

      return (data as CrmUserProfile[]) || []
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
      const { data: employee, error: employeeError } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single()

      if (employeeError) {
        console.error('Error fetching employee:', employeeError)
        throw new Error(`Failed to fetch employee: ${employeeError.message}`)
      }

      const emp = employee as CrmUserProfile

      let reportingManager: CrmUserProfile | null = null
      let hrManager: CrmUserProfile | null = null

      if (emp.reporting_manager_id) {
        const { data: rm } = await supabase
          .from('users')
          .select('*')
          .eq('id', emp.reporting_manager_id)
          .single()
        reportingManager = (rm as CrmUserProfile) || null
      }

      if (emp.hr_manager_id) {
        const { data: hm } = await supabase
          .from('users')
          .select('*')
          .eq('id', emp.hr_manager_id)
          .single()
        hrManager = (hm as CrmUserProfile) || null
      }

      return {
        employee: emp,
        reportingManager,
        hrManager
      }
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
    try {
      // Check permissions
      if (this.user.role === 'agent') {
        throw new Error('You do not have permission to search employees')
      }

      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('organization_id', organizationId)
        .in('role', ['manager', 'agent', 'other'])
        .or(
          `name.ilike.%${query}%,email.ilike.%${query}%,employee_id.ilike.%${query}%,department.ilike.%${query}%,designation.ilike.%${query}%,profile_type.ilike.%${query}%`
        )
        .limit(50)

      if (error) {
        console.error('Error searching employees:', error)
        throw new Error(`Failed to search employees: ${error.message}`)
      }

      return (data as CrmUserProfile[]) || []
    } catch (error) {
      console.error('Error in searchEmployees:', error)
      throw error
    }
  }

  /**
   * Get departments in organization
   */
  async getDepartments(organizationId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('department')
        .eq('organization_id', organizationId)
        .in('role', ['manager', 'agent', 'other'])
        .not('department', 'is', null)

      if (error) {
        console.error('Error fetching departments:', error)
        throw new Error(`Failed to fetch departments: ${error.message}`)
      }

      const departments = new Set<string>()
      data?.forEach((row) => {
        if (row.department) {
          departments.add(row.department)
        }
      })

      return Array.from(departments).sort()
    } catch (error) {
      console.error('Error in getDepartments:', error)
      throw error
    }
  }

  /**
   * Get designations in organization
   */
  async getDesignations(organizationId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('designation, profile_type')
        .eq('organization_id', organizationId)
        .in('role', ['manager', 'agent', 'other'])

      if (error) {
        console.error('Error fetching designations:', error)
        throw new Error(`Failed to fetch designations: ${error.message}`)
      }

      const designations = new Set<string>()
      data?.forEach((row) => {
        if (row.designation) {
          designations.add(row.designation)
        }
        if (row.profile_type) {
          designations.add(row.profile_type as string)
        }
      })

      return Array.from(designations).sort()
    } catch (error) {
      console.error('Error in getDesignations:', error)
      throw error
    }
  }
}

