import { supabase } from '../../supabase/lib/supabase'
import type { CrmUserProfile } from '../types/user'
import type {
  LeaveType,
  LeaveRequest,
  LeaveBalance,
  LeaveCalendarDay,
  LeaveRequestFormData,
  LeaveRequestStatus
} from '../types/hrms'

export class LeaveService {
  constructor(private user: CrmUserProfile) { }

  /**
   * Get leave types for organization
   */
  async getLeaveTypes(organizationId: string): Promise<LeaveType[]> {
    try {
      const { data, error } = await supabase
        .from('leave_types')
        .select('*')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .order('name', { ascending: true })

      if (error) {
        console.error('Error fetching leave types:', error)
        throw new Error(`Failed to fetch leave types: ${error.message}`)
      }

      return (data as LeaveType[]) || []
    } catch (error) {
      console.error('Error in getLeaveTypes:', error)
      throw error
    }
  }

  /**
   * Create leave type (HR only)
   */
  async createLeaveType(
    organizationId: string,
    data: {
      name: string
      max_days_per_year: number
      carry_forward_allowed: boolean
      requires_approval: boolean
    }
  ): Promise<LeaveType> {
    try {
      // Check permissions
      if (this.user.role !== 'administrator' && this.user.role !== 'organization') {
        throw new Error('You do not have permission to create leave types')
      }

      const { data: leaveType, error } = await supabase
        .from('leave_types')
        .insert({
          organization_id: organizationId,
          ...data,
          is_active: true
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating leave type:', error)
        throw new Error(`Failed to create leave type: ${error.message}`)
      }

      return leaveType as LeaveType
    } catch (error) {
      console.error('Error in createLeaveType:', error)
      throw error
    }
  }

  /**
   * Request leave
   */
  async requestLeave(userId: string, data: LeaveRequestFormData): Promise<LeaveRequest> {
    try {
      // Check permissions
      if (this.user.role === 'agent' && this.user.id !== userId) {
        throw new Error('You can only request leave for yourself')
      }

      // Calculate total days
      const startDate = new Date(data.start_date)
      const endDate = new Date(data.end_date)
      const timeDiff = endDate.getTime() - startDate.getTime()
      const totalDays = Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1

      // Check leave balance
      const currentYear = new Date().getFullYear()
      const { data: balance } = await supabase
        .from('leave_balances')
        .select('available_days')
        .eq('user_id', userId)
        .eq('leave_type_id', data.leave_type_id)
        .eq('year', currentYear)
        .single()

      if (balance && balance.available_days < totalDays) {
        throw new Error(`Insufficient leave balance. Available: ${balance.available_days} days`)
      }
      // BUSINESS RULE: Monthly limit check (configurable per leave type)
      const { data: leaveTypeInfo } = await supabase
        .from('leave_types')
        .select('name, max_days_per_month, probation_eligible, probation_months_required')
        .eq('id', data.leave_type_id)
        .single()

      // BUSINESS RULE: Probation eligibility check
      if (leaveTypeInfo && leaveTypeInfo.probation_eligible === false) {
        // Check if user is on probation
        const { data: userProfile } = await supabase
          .from('users')
          .select('date_of_joining, preferences')
          .eq('id', userId)
          .single()

        if (userProfile) {
          const isProbation = userProfile.preferences && (userProfile.preferences as Record<string, unknown>).is_probation === true
          const probationMonthsRequired = leaveTypeInfo.probation_months_required || 3

          if (isProbation) {
            throw new Error(`${leaveTypeInfo.name} is not available during probation period. You need to complete ${probationMonthsRequired} months of service.`)
          }

          // Also check based on date_of_joining if probation_months_required is set
          if (userProfile.date_of_joining && probationMonthsRequired > 0) {
            const joiningDate = new Date(userProfile.date_of_joining)
            const eligibleDate = new Date(joiningDate)
            eligibleDate.setMonth(eligibleDate.getMonth() + probationMonthsRequired)

            if (new Date() < eligibleDate) {
              const monthsRemaining = Math.ceil((eligibleDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24 * 30))
              throw new Error(`${leaveTypeInfo.name} requires ${probationMonthsRequired} months of service. You have approximately ${monthsRemaining} month(s) remaining.`)
            }
          }
        }
      }

      if (leaveTypeInfo && leaveTypeInfo.max_days_per_month && leaveTypeInfo.max_days_per_month > 0) {
        const reqMonth = startDate.getMonth() // 0-indexed
        const reqYear = startDate.getFullYear()
        const monthStart = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-01`
        const monthEndDate = new Date(reqYear, reqMonth + 1, 0)
        const monthEndStr = `${reqYear}-${String(reqMonth + 1).padStart(2, '0')}-${String(monthEndDate.getDate()).padStart(2, '0')}`

        const { data: monthlyRequests, error: monthlyError } = await supabase
          .from('leave_requests')
          .select('id, total_days')
          .eq('user_id', userId)
          .eq('leave_type_id', data.leave_type_id)
          .in('status', ['pending', 'approved'])
          .gte('start_date', monthStart)
          .lte('start_date', monthEndStr)

        if (!monthlyError && monthlyRequests) {
          const usedDaysThisMonth = monthlyRequests.reduce((sum, r) => sum + (r.total_days || 0), 0)

          if (usedDaysThisMonth + totalDays > leaveTypeInfo.max_days_per_month) {
            throw new Error(`You can only apply for a maximum of ${leaveTypeInfo.max_days_per_month} day(s) of ${leaveTypeInfo.name} per month. You have already used ${usedDaysThisMonth} day(s) this month.`)
          }
        }
      }

      const { data: leaveRequest, error } = await supabase
        .from('leave_requests')
        .insert({
          user_id: userId,
          leave_type_id: data.leave_type_id,
          start_date: data.start_date,
          end_date: data.end_date,
          total_days: totalDays,
          reason: data.reason,
          status: 'pending'
        })
        .select()
        .single()

      if (error) {
        console.error('Error creating leave request:', error)
        throw new Error(`Failed to create leave request: ${error.message}`)
      }

      return leaveRequest as LeaveRequest
    } catch (error) {
      console.error('Error in requestLeave:', error)
      throw error
    }
  }

  /**
   * Get leave requests with filters
   */
  async getLeaveRequests(filters?: {
    userId?: string
    managerId?: string
    status?: LeaveRequestStatus
    startDate?: string
    endDate?: string
    organizationId?: string
    hrManagerId?: string
  }): Promise<LeaveRequest[]> {
    try {
      let query = supabase
        .from('leave_requests')
        .select(
          `
          *,
          leave_type:leave_types (*),
          user:users!leave_requests_user_id_fkey (id, name, email),
          approver:users!leave_requests_approved_by_fkey (id, name, email)
        `
        )

      if (filters?.managerId) {
        const { data: managerAgents, error: managerAgentsError } = await supabase
          .from('users')
          .select('id')
          .eq('role', 'agent')
          .or(`parent_id.eq.${filters.managerId},reporting_manager_id.eq.${filters.managerId}`)

        if (managerAgentsError) {
          console.error('Error fetching manager team members:', managerAgentsError)
          throw new Error('Failed to fetch manager leave requests')
        }

        const userIds = [filters.managerId, ...(managerAgents?.map((agent) => agent.id) || [])]
        query = query.in('user_id', userIds)
      } else if (filters?.userId) {
        query = query.eq('user_id', filters.userId)
      } else if (filters?.organizationId) {
        // Get all users in organization
        const { data: orgUsers } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', filters.organizationId)
          .in('role', ['manager', 'agent', 'hr', 'other'])

        const userIds = orgUsers?.map((u) => u.id) || []
        if (userIds.length > 0) {
          query = query.in('user_id', userIds)
        } else {
          return []
        }
      } else if (filters?.hrManagerId) {
        // Get all users assigned to this HR manager
        const { data: hrEmployees, error: hrEmployeesError } = await supabase
          .from('users')
          .select('id')
          .eq('hr_manager_id', filters.hrManagerId)

        if (hrEmployeesError) {
          console.error('Error fetching HR assigned employees:', hrEmployeesError)
          throw new Error('Failed to fetch HR leave requests')
        }

        const userIds = [filters.hrManagerId, ...(hrEmployees?.map((emp) => emp.id) || [])]
        query = query.in('user_id', userIds)
      }

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      if (filters?.startDate) {
        query = query.gte('start_date', filters.startDate)
      }

      if (filters?.endDate) {
        query = query.lte('end_date', filters.endDate)
      }

      const { data, error } = await query.order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching leave requests:', error)
        throw new Error(`Failed to fetch leave requests: ${error.message}`)
      }

      return (data as LeaveRequest[]) || []
    } catch (error) {
      console.error('Error in getLeaveRequests:', error)
      throw error
    }
  }

  /**
   * Approve leave request
   */
  async approveLeaveRequest(
    requestId: string,
    approverId: string
  ): Promise<LeaveRequest> {
    try {
      // Check permissions - only organization, manager, or HR roles can approve
      if (this.user.role !== 'organization' && this.user.role !== 'manager' && this.user.role !== 'hr') {
        throw new Error('Only organization, manager, and HR accounts can approve leave requests')
      }

      // Get leave request
      const { data: leaveRequest, error: fetchError } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (fetchError || !leaveRequest) {
        throw new Error('Leave request not found')
      }

      if (leaveRequest.status !== 'pending') {
        throw new Error('Leave request is not pending')
      }

      // For managers: prevent approving their own leave requests
      if (this.user.role === 'manager') {
        // Check if manager is trying to approve their own leave
        if (leaveRequest.user_id === approverId) {
          throw new Error('Managers cannot approve their own leave requests')
        }

        // Verify that the employee is assigned to this manager
        const { data: employee, error: employeeError } = await supabase
          .from('users')
          .select('id, reporting_manager_id, parent_id')
          .eq('id', leaveRequest.user_id)
          .single()

        if (employeeError || !employee) {
          throw new Error('Employee not found')
        }

        // Check if the employee reports to this manager via reporting_manager_id or parent_id
        const isAssignedEmployee =
          employee.reporting_manager_id === approverId ||
          employee.parent_id === approverId

        if (!isAssignedEmployee) {
          throw new Error('You can only approve leave requests for employees assigned to you')
        }
      }

      // For HR: prevent approving their own leave requests and verify employee assignment
      if (this.user.role === 'hr') {
        // Check if HR is trying to approve their own leave
        if (leaveRequest.user_id === approverId) {
          throw new Error('You cannot approve your own leave requests')
        }

        // Verify that the employee is assigned to this HR manager
        const { data: employee, error: employeeError } = await supabase
          .from('users')
          .select('id, hr_manager_id')
          .eq('id', leaveRequest.user_id)
          .single()

        if (employeeError || !employee) {
          throw new Error('Employee not found')
        }

        if (employee.hr_manager_id !== approverId) {
          throw new Error('You can only approve leave requests for employees assigned to you')
        }
      }

      // Update leave request
      const { data, error } = await supabase
        .from('leave_requests')
        .update({
          status: 'approved',
          approved_by: approverId,
          approved_at: new Date().toISOString()
        })
        .eq('id', requestId)
        .select()
        .single()

      if (error) {
        console.error('Error approving leave request:', error)
        throw new Error(`Failed to approve leave request: ${error.message}`)
      }

      // Update leave balance
      const currentYear = new Date().getFullYear()
      const { data: balance } = await supabase
        .from('leave_balances')
        .select('*')
        .eq('user_id', leaveRequest.user_id)
        .eq('leave_type_id', leaveRequest.leave_type_id)
        .eq('year', currentYear)
        .single()

      if (balance) {
        await supabase
          .from('leave_balances')
          .update({
            used_days: balance.used_days + leaveRequest.total_days
          })
          .eq('id', balance.id)
      } else {
        // Create balance record if doesn't exist
        const { data: leaveType } = await supabase
          .from('leave_types')
          .select('max_days_per_year')
          .eq('id', leaveRequest.leave_type_id)
          .single()

        await supabase.from('leave_balances').insert({
          user_id: leaveRequest.user_id,
          leave_type_id: leaveRequest.leave_type_id,
          year: currentYear,
          allocated_days: leaveType?.max_days_per_year || 0,
          used_days: leaveRequest.total_days,
          carried_forward_days: 0
        })
      }

      return data as LeaveRequest
    } catch (error) {
      console.error('Error in approveLeaveRequest:', error)
      throw error
    }
  }

  /**
   * Reject leave request
   */
  async rejectLeaveRequest(
    requestId: string,
    approverId: string,
    reason: string
  ): Promise<LeaveRequest> {
    try {
      // Check permissions - only organization, manager, or HR roles can reject
      if (this.user.role !== 'organization' && this.user.role !== 'manager' && this.user.role !== 'hr') {
        throw new Error('Only organization, manager, and HR accounts can reject leave requests')
      }

      // Get leave request
      const { data: leaveRequest, error: fetchError } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('id', requestId)
        .single()

      if (fetchError || !leaveRequest) {
        throw new Error('Leave request not found')
      }

      if (leaveRequest.status !== 'pending') {
        throw new Error('Leave request is not pending')
      }

      // For managers: prevent rejecting their own leave requests
      if (this.user.role === 'manager') {
        // Check if manager is trying to reject their own leave
        if (leaveRequest.user_id === approverId) {
          throw new Error('Managers cannot reject their own leave requests')
        }

        // Verify that the employee is assigned to this manager
        const { data: employee, error: employeeError } = await supabase
          .from('users')
          .select('id, reporting_manager_id, parent_id')
          .eq('id', leaveRequest.user_id)
          .single()

        if (employeeError || !employee) {
          throw new Error('Employee not found')
        }

        // Check if the employee reports to this manager via reporting_manager_id or parent_id
        const isAssignedEmployee =
          employee.reporting_manager_id === approverId ||
          employee.parent_id === approverId

        if (!isAssignedEmployee) {
          throw new Error('You can only reject leave requests for employees assigned to you')
        }
      }

      // For HR: prevent rejecting their own leave requests and verify employee assignment
      if (this.user.role === 'hr') {
        // Check if HR is trying to reject their own leave
        if (leaveRequest.user_id === approverId) {
          throw new Error('You cannot reject your own leave requests')
        }

        // Verify that the employee is assigned to this HR manager
        const { data: employee, error: employeeError } = await supabase
          .from('users')
          .select('id, hr_manager_id')
          .eq('id', leaveRequest.user_id)
          .single()

        if (employeeError || !employee) {
          throw new Error('Employee not found')
        }

        if (employee.hr_manager_id !== approverId) {
          throw new Error('You can only reject leave requests for employees assigned to you')
        }
      }

      const { data, error } = await supabase
        .from('leave_requests')
        .update({
          status: 'rejected',
          approved_by: approverId,
          approved_at: new Date().toISOString(),
          rejection_reason: reason
        })
        .eq('id', requestId)
        .select()
        .single()

      if (error) {
        console.error('Error rejecting leave request:', error)
        throw new Error(`Failed to reject leave request: ${error.message}`)
      }

      return data as LeaveRequest
    } catch (error) {
      console.error('Error in rejectLeaveRequest:', error)
      throw error
    }
  }

  /**
   * Get leave balance for user
   */
  async getLeaveBalance(
    userId: string,
    leaveTypeId: string,
    year: number
  ): Promise<LeaveBalance | null> {
    try {
      const { data, error } = await supabase
        .from('leave_balances')
        .select(
          `
          *,
          leave_type:leave_types (*)
        `
        )
        .eq('user_id', userId)
        .eq('leave_type_id', leaveTypeId)
        .eq('year', year)
        .single()

      if (error && error.code !== 'PGRST116') {
        // PGRST116 is "not found" error
        console.error('Error fetching leave balance:', error)
        throw new Error(`Failed to fetch leave balance: ${error.message}`)
      }

      return (data as LeaveBalance) || null
    } catch (error) {
      console.error('Error in getLeaveBalance:', error)
      throw error
    }
  }

  /**
   * Get all leave balances for user
   */
  async getAllLeaveBalances(userId: string, year: number): Promise<LeaveBalance[]> {
    try {
      const { data, error } = await supabase
        .from('leave_balances')
        .select(
          `
          *,
          leave_type:leave_types (*)
        `
        )
        .eq('user_id', userId)
        .eq('year', year)
        .order('leave_type_id', { ascending: true })

      if (error) {
        console.error('Error fetching leave balances:', error)
        throw new Error(`Failed to fetch leave balances: ${error.message}`)
      }

      return (data as LeaveBalance[]) || []
    } catch (error) {
      console.error('Error in getAllLeaveBalances:', error)
      throw error
    }
  }

  /**
   * Get leave calendar for organization
   */
  async getLeaveCalendar(
    organizationId: string,
    month: number,
    year: number
  ): Promise<LeaveCalendarDay[]> {
    try {
      // Get all leave requests for the month
      const startDate = `${year}-${String(month).padStart(2, '0')}-01`
      const endDate = `${year}-${String(month).padStart(2, '0')}-${new Date(year, month, 0).getDate()}`

      const { data: leaveRequests, error } = await supabase
        .from('leave_requests')
        .select('*')
        .eq('status', 'approved')
        .lte('start_date', endDate)
        .gte('end_date', startDate)

      if (error) {
        console.error('Error fetching leave calendar:', error)
        throw new Error(`Failed to fetch leave calendar: ${error.message}`)
      }

      // Group by date
      const calendarMap = new Map<string, LeaveRequest[]>()

      leaveRequests?.forEach((request) => {
        const start = new Date(request.start_date)
        const end = new Date(request.end_date)

        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          const dateStr = d.toISOString().split('T')[0]
          if (!calendarMap.has(dateStr)) {
            calendarMap.set(dateStr, [])
          }
          calendarMap.get(dateStr)?.push(request as LeaveRequest)
        }
      })

      // Convert to array
      const daysInMonth = new Date(year, month, 0).getDate()
      const calendar: LeaveCalendarDay[] = []

      for (let day = 1; day <= daysInMonth; day++) {
        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        calendar.push({
          date: dateStr,
          leave_requests: calendarMap.get(dateStr) || []
        })
      }

      return calendar
    } catch (error) {
      console.error('Error in getLeaveCalendar:', error)
      throw error
    }
  }
}

