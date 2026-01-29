import { API_BASE_URL } from '../api'
import { supabase } from '../../supabase/lib/supabase'
import type {
  AttendanceRecord,
  LeaveRequest,
  LeaveBalance,
  Appraisal,
  HrmsTask
} from '../types/hrms'
import type { UpcomingBirthday } from '../components/hrms/UpcomingBirthdaysWidget'
import type { EmployeePerformanceSummary } from '../components/hrms/EmployeePerformanceWidget'
import type { AttendanceSummaryData } from '../components/hrms/AttendanceSummaryWidget'

type DashboardSuccessResponse<T> = {
  success: true
  data: T
}

type DashboardErrorResponse = {
  success: false
  error: string
}

type ApiResponse<T> = DashboardSuccessResponse<T> | DashboardErrorResponse

export interface OrganizationDashboardStats {
  totalEmployees: number
  presentToday: number
  onLeave: number
  pendingLeaveRequests: number
  upcomingAppraisals: number
  activeOnboardings: number
  activeOffboardings: number
  birthdaysThisMonth: number
  contractsExpiring: number
}

export interface HrDashboardStats {
  totalAssignedEmployees: number
  presentToday: number
  onLeave: number
  pendingLeaveRequests: number
  activeOnboarding: number
  activeOffboarding: number
  birthdaysThisMonth: number
}

export interface ManagerDashboardStats {
  totalTeamMembers: number
  presentToday: number
  onLeave: number
  pendingTeamLeaveRequests: number
  upcomingAppraisals: number
  totalTasks: number
}

export interface AgentDocumentSummary {
  id: string
  title: string
  document_type: string
  expiry_date: string | null
  created_at: string
}

export interface AgentTaskSummary {
  id: string
  title: string
  status: HrmsTask['status']
  due_date: string
  priority: HrmsTask['priority']
}

export interface AgentDashboardData {
  attendanceToday: AttendanceRecord | null
  leaveBalances: LeaveBalance[]
  pendingLeaveRequests: LeaveRequest[]
  upcomingAppraisal: Appraisal | null
  documents: AgentDocumentSummary[]
  tasks: AgentTaskSummary[]
}

const BASE_URL = `${API_BASE_URL}/api/hrms/dashboard`

export class HrmsDashboardService {
  private static buildHeaders(organizationId?: string | null): HeadersInit {
    const savedSession = localStorage.getItem('user_session')
    const headers: HeadersInit = {
      'Content-Type': 'application/json'
    }

    if (savedSession) {
      try {
        const parsed = JSON.parse(savedSession) as { user_id?: string; role?: string }
        headers['X-User-Id'] = parsed.user_id ?? ''
        headers['X-User-Role'] = parsed.role ?? ''
      } catch (error) {
        console.error('Failed to parse user session', error)
      }
    } else {
      headers['X-User-Id'] = ''
      headers['X-User-Role'] = ''
    }

    // Add organization ID header if provided (for administrators viewing specific organization)
    if (organizationId) {
      headers['X-Organization-Id'] = organizationId
    }

    return headers
  }

  private static async request<T>(path: string, organizationId?: string | null): Promise<T> {
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'GET',
      headers: this.buildHeaders(organizationId)
    })

    const body = (await response.json()) as ApiResponse<T>

    if (!response.ok || !body.success) {
      const message = 'error' in body ? body.error : response.statusText
      throw new Error(message || 'Failed to load dashboard data')
    }

    return body.data
  }

  static async getOrganizationDashboard(organizationId?: string | null): Promise<OrganizationDashboardStats> {
    const data = await this.request<{ stats: OrganizationDashboardStats }>('/org', organizationId)
    return data.stats
  }

  static async getHrDashboard(): Promise<HrDashboardStats> {
    const data = await this.request<{ stats: HrDashboardStats }>('/hr')
    return data.stats
  }

  static async getManagerDashboard(): Promise<ManagerDashboardStats> {
    const data = await this.request<{ stats: ManagerDashboardStats }>('/manager')
    return data.stats
  }

  static async getAgentDashboard(): Promise<AgentDashboardData> {
    const data = await this.request<{ data: AgentDashboardData }>('/agent')
    return data.data
  }

  /**
   * Get upcoming birthdays for employees
   */
  static async getUpcomingBirthdays(
    days: number = 30,
    organizationId?: string | null,
    userIds?: string[]
  ): Promise<UpcomingBirthday[]> {
    try {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const endDate = new Date(today)
      endDate.setDate(endDate.getDate() + days)

      // Build query
      let query = supabase
        .from('users')
        .select('id, name, email, department, designation, date_of_birth')
        .not('date_of_birth', 'is', null)
        .eq('status', 'active')

      // Filter by user IDs if provided (for HR/Manager roles)
      if (userIds !== undefined) {
        // If userIds is explicitly provided (even if empty), use it
        if (userIds.length === 0) {
          return [] // No employees assigned, return empty
        }
        query = query.in('id', userIds)
      } else if (organizationId) {
        // Filter by organization
        query = query.eq('organization_id', organizationId)
      } else {
        // No filters provided, return empty array
        return []
      }

      const { data, error } = await query

      if (error) {
        throw new Error(`Failed to fetch birthdays: ${error.message}`)
      }

      if (!data || data.length === 0) {
        return []
      }

      // Calculate upcoming birthdays
      const upcomingBirthdays: UpcomingBirthday[] = []

      for (const employee of data) {
        if (!employee.date_of_birth) continue

        const birthDate = new Date(employee.date_of_birth)
        const currentYear = today.getFullYear()
        const thisYearBirthday = new Date(currentYear, birthDate.getMonth(), birthDate.getDate())
        const nextYearBirthday = new Date(currentYear + 1, birthDate.getMonth(), birthDate.getDate())

        // Determine which birthday is next
        let nextBirthday: Date
        if (thisYearBirthday >= today) {
          nextBirthday = thisYearBirthday
        } else {
          nextBirthday = nextYearBirthday
        }

        // Check if birthday is within the date range
        if (nextBirthday <= endDate) {
          const daysUntil = Math.ceil((nextBirthday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))

          upcomingBirthdays.push({
            id: employee.id,
            name: employee.name || 'Unknown',
            email: employee.email,
            department: employee.department,
            designation: employee.designation,
            date_of_birth: employee.date_of_birth,
            days_until: daysUntil,
            birthday_date: nextBirthday.toLocaleDateString('en-CA')
          })
        }
      }

      // Sort by days until birthday (soonest first)
      return upcomingBirthdays.sort((a, b) => a.days_until - b.days_until)
    } catch (error) {
      console.error('Error in getUpcomingBirthdays:', error)
      throw error
    }
  }

  /**
   * Get employee performance summary
   */
  static async getEmployeePerformanceSummary(
    organizationId?: string | null,
    userIds?: string[]
  ): Promise<EmployeePerformanceSummary> {
    try {
      // Get employee user IDs
      let employeeIds: string[] = []

      if (userIds && userIds.length > 0) {
        employeeIds = userIds
      } else if (organizationId) {
        const { data, error } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', organizationId)
          .in('role', ['manager', 'agent', 'hr', 'other'])
          .eq('status', 'active')

        if (error) {
          throw new Error(`Failed to fetch employees: ${error.message}`)
        }

        employeeIds = (data || []).map((u) => u.id)
      }

      if (employeeIds.length === 0) {
        return {
          topPerformers: [],
          ratingDistribution: {
            excellent: 0,
            good: 0,
            average: 0,
            needsImprovement: 0
          },
          recentAppraisals: [],
          totalEmployees: 0
        }
      }

      // Get KPIs and appraisals
      const [kpisData, appraisalsData] = await Promise.all([
        supabase
          .from('employee_kpis')
          .select('user_id, actual_value, target_value, status')
          .in('user_id', employeeIds),
        supabase
          .from('appraisals')
          .select('id, user_id, appraisal_period, overall_rating, status, end_date, user:users!appraisals_user_id_fkey(id, name)')
          .in('user_id', employeeIds)
          .order('end_date', { ascending: false })
          .limit(10)
      ])

      if (kpisData.error) {
        console.error('Error fetching KPIs:', kpisData.error)
      }

      if (appraisalsData.error) {
        console.error('Error fetching appraisals:', appraisalsData.error)
      }

      // Get user details for top performers
      const { data: usersData } = await supabase
        .from('users')
        .select('id, name, email, department')
        .in('id', employeeIds)

      const usersMap = new Map((usersData || []).map((u) => [u.id, u]))

      // Calculate performance ratings from KPIs
      const performanceMap = new Map<string, { rating: number; kpiScore: number | null; taskCompletion: number | null }>()

      // Process KPIs to calculate ratings
      const kpis = kpisData.data || []
      for (const kpi of kpis) {
        if (!kpi.user_id) continue

        const achievement = kpi.target_value > 0 && kpi.actual_value !== null
          ? (kpi.actual_value / kpi.target_value) * 100
          : null

        // Convert achievement to rating (1-5 scale)
        let rating = 3.0 // Default average
        if (achievement !== null) {
          if (achievement >= 100) rating = 5.0
          else if (achievement >= 90) rating = 4.5
          else if (achievement >= 80) rating = 4.0
          else if (achievement >= 70) rating = 3.5
          else if (achievement >= 60) rating = 3.0
          else if (achievement >= 50) rating = 2.5
          else if (achievement >= 40) rating = 2.0
          else rating = 1.5
        }

        const existing = performanceMap.get(kpi.user_id)
        if (!existing || rating > existing.rating) {
          performanceMap.set(kpi.user_id, {
            rating,
            kpiScore: achievement,
            taskCompletion: null
          })
        }
      }

      // Build top performers list
      const topPerformers = Array.from(performanceMap.entries())
        .map(([userId, perf]) => {
          const user = usersMap.get(userId)
          return {
            id: userId,
            name: user?.name || 'Unknown',
            email: user?.email || null,
            department: user?.department || null,
            performance_rating: perf.rating,
            kpi_score: perf.kpiScore,
            task_completion_rate: perf.taskCompletion
          }
        })
        .sort((a, b) => b.performance_rating - a.performance_rating)
        .slice(0, 10)

      // Calculate rating distribution
      const ratingDistribution = {
        excellent: 0, // 4.5-5.0
        good: 0, // 3.5-4.5
        average: 0, // 2.5-3.5
        needsImprovement: 0 // 1.0-2.5
      }

      for (const [, perf] of performanceMap) {
        if (perf.rating >= 4.5) {
          ratingDistribution.excellent++
        } else if (perf.rating >= 3.5) {
          ratingDistribution.good++
        } else if (perf.rating >= 2.5) {
          ratingDistribution.average++
        } else {
          ratingDistribution.needsImprovement++
        }
      }

      // Process recent appraisals
<<<<<<< HEAD
      const recentAppraisals = (appraisalsData.data || []).map((appraisal: Record<string, unknown>) => {
        const userName = (appraisal.user as Record<string, unknown> | null)?.name;
        return {
          id: appraisal.id as string,
          user_id: appraisal.user_id as string,
          user_name: typeof userName === 'string' ? userName : 'Unknown',
          appraisal_period: appraisal.appraisal_period as string,
          overall_rating: appraisal.overall_rating as number,
          status: appraisal.status as string,
          end_date: appraisal.end_date as string
        };
      })
=======
      const recentAppraisals = (appraisalsData.data || []).map((appraisal: Record<string, any>) => ({
        id: appraisal.id,
        user_id: appraisal.user_id,
        user_name: (Array.isArray(appraisal.user) ? appraisal.user[0]?.name : appraisal.user?.name) || 'Unknown',
        appraisal_period: appraisal.appraisal_period,
        overall_rating: appraisal.overall_rating,
        status: appraisal.status,
        end_date: appraisal.end_date
      }))
>>>>>>> 121b3c8440a7321746951e1c2d2fdad7691e0ee6

      return {
        topPerformers,
        ratingDistribution,
        recentAppraisals,
        totalEmployees: employeeIds.length
      }
    } catch (error) {
      console.error('Error in getEmployeePerformanceSummary:', error)
      throw error
    }
  }

  /**
   * Get attendance summary for today
   */
  static async getAttendanceSummary(
    organizationId?: string | null,
    userIds?: string[]
  ): Promise<AttendanceSummaryData> {
    try {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todayStr = today.toLocaleDateString('en-CA')

      // Get employee user IDs
      let employeeIds: string[] = []

      if (userIds && userIds.length > 0) {
        employeeIds = userIds
      } else if (organizationId) {
        const { data, error } = await supabase
          .from('users')
          .select('id')
          .eq('organization_id', organizationId)
          .in('role', ['manager', 'agent', 'hr', 'other'])
          .eq('status', 'active')

        if (error) {
          throw new Error(`Failed to fetch employees: ${error.message}`)
        }

        employeeIds = (data || []).map((u) => u.id)
      }

      if (employeeIds.length === 0) {
        return {
          presentToday: 0,
          absentToday: 0,
          onLeaveToday: 0,
          lateArrivals: 0,
          totalEmployees: 0,
          attendancePercentage: 0,
          last7DaysTrend: []
        }
      }

      // Get today's attendance
      const { data: todayAttendance, error: attendanceError } = await supabase
        .from('attendance')
        .select('user_id, status, check_in_time')
        .eq('date', todayStr)
        .in('user_id', employeeIds)

      if (attendanceError) {
        console.error('Error fetching attendance:', attendanceError)
      }

      // Get today's approved leaves
      const { data: todayLeaves, error: leavesError } = await supabase
        .from('leave_requests')
        .select('user_id')
        .eq('status', 'approved')
        .lte('start_date', todayStr)
        .gte('end_date', todayStr)
        .in('user_id', employeeIds)

      if (leavesError) {
        console.error('Error fetching leaves:', leavesError)
      }

      const attendanceMap = new Map((todayAttendance || []).map((a) => [a.user_id, a]))
      const onLeaveIds = new Set((todayLeaves || []).map((l) => l.user_id))

      let presentToday = 0
      let absentToday = 0
      let onLeaveToday = 0
      let lateArrivals = 0

      for (const userId of employeeIds) {
        if (onLeaveIds.has(userId)) {
          onLeaveToday++
        } else {
          const attendance = attendanceMap.get(userId)
          if (attendance) {
            if (attendance.status === 'present') {
              presentToday++
              // Check for late arrival (check-in after 9:30 AM)
              if (attendance.check_in_time) {
                const checkInTime = new Date(attendance.check_in_time)
                const expectedTime = new Date(today)
                expectedTime.setHours(9, 30, 0, 0)
                if (checkInTime > expectedTime) {
                  lateArrivals++
                }
              }
            } else if (attendance.status === 'absent') {
              absentToday++
            } else {
              presentToday++ // half_day counts as present
            }
          } else {
            absentToday++
          }
        }
      }

      const totalEmployees = employeeIds.length
      const employeesExpected = totalEmployees - onLeaveToday
      const attendancePercentage = employeesExpected > 0
        ? ((presentToday / employeesExpected) * 100)
        : 0

      // Get last 7 days trend
      const last7Days: Date[] = []
      for (let i = 6; i >= 0; i--) {
        const date = new Date(today)
        date.setDate(date.getDate() - i)
        last7Days.push(date)
      }

      const last7DaysTrend = await Promise.all(
        last7Days.map(async (date) => {
          const dateStr = date.toLocaleDateString('en-CA')

          const [attendanceData, leavesData] = await Promise.all([
            supabase
              .from('attendance')
              .select('user_id, status')
              .eq('date', dateStr)
              .in('user_id', employeeIds),
            supabase
              .from('leave_requests')
              .select('user_id')
              .eq('status', 'approved')
              .lte('start_date', dateStr)
              .gte('end_date', dateStr)
              .in('user_id', employeeIds)
          ])

          const dayAttendance = new Map((attendanceData.data || []).map((a) => [a.user_id, a]))
          const dayOnLeave = new Set((leavesData.data || []).map((l) => l.user_id))

          let present = 0
          let absent = 0
          let onLeave = 0

          for (const userId of employeeIds) {
            if (dayOnLeave.has(userId)) {
              onLeave++
            } else {
              const att = dayAttendance.get(userId)
              if (att && (att.status === 'present' || att.status === 'half_day')) {
                present++
              } else {
                absent++
              }
            }
          }

          return {
            date: dateStr,
            present,
            absent,
            onLeave
          }
        })
      )

      return {
        presentToday,
        absentToday,
        onLeaveToday,
        lateArrivals,
        totalEmployees,
        attendancePercentage,
        last7DaysTrend
      }
    } catch (error) {
      console.error('Error in getAttendanceSummary:', error)
      throw error
    }
  }
}


