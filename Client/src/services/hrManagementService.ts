import { API_BASE_URL } from '../api'
import { supabase } from '../../supabase/lib/supabase'
import type { CrmRole, OrganizationPermission } from '../types/user'
import { hashPassword } from '../utils/hash'

export interface HrUser {
  id: string
  name: string
  email: string
  role: string
  status: string
  organization_id: string
  created_at: string
  updated_at: string
  permissions?: OrganizationPermission[]
}

export interface HrEmployee extends HrUser {
  hr_manager_id?: string | null
  department?: string | null
  designation?: string | null
}

export interface HrLeaveRequest {
  id: string
  user_id: string
  leave_type_id: string
  start_date: string
  end_date: string
  total_days: number
  reason: string
  status: 'pending' | 'approved' | 'rejected' | 'cancelled'
  approved_by?: string | null
  approved_at?: string | null
  rejection_reason?: string | null
  created_at: string
  updated_at: string
  leave_types?: {
    id: string
    name: string
  } | null
  user?: {
    id: string
    name: string
    email: string
    role: string
  } | null
}

export interface HrAttendanceRecord {
  id: string
  user_id: string
  date: string
  check_in_time: string
  check_out_time?: string | null
  total_work_hours?: number | null
  status: string
  attendance_source: string
  remarks?: string | null
  created_at: string
  updated_at: string
  user?: {
    id: string
    name: string
    email: string
    role: string
  } | null
}

interface CreateHrPayload {
  name: string
  email: string
  password?: string
  permissions?: OrganizationPermission[]
}

interface LeaveStatusPayload {
  status: 'approved' | 'rejected'
  reason?: string
}

interface SessionContext {
  userId: string | null
  role: CrmRole | ''
  organizationId: string | null
}

type UserRow = {
  id: string
  name: string
  email: string
  role: CrmRole
  status: string
  organization_id: string | null
  created_at: string
  updated_at: string
  department?: string | null
  designation?: string | null
  hr_manager_id?: string | null
  permissions?: OrganizationPermission[] | null
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }
interface ApiResponse<T> {
  data?: T
  success?: boolean
  error?: string
  [key: string]: JsonValue | undefined | T
}

export class HrManagementService {
  private static readonly BASE_URL = `${API_BASE_URL}/api/hr`
  private static readonly USER_FIELDS =
    'id,name,email,role,status,organization_id,created_at,updated_at,department,designation,hr_manager_id,permissions'

  private static getAuthHeaders(): HeadersInit {
    const savedSession = localStorage.getItem('user_session')
    let userId = ''
    let userRole = ''

    if (savedSession) {
      try {
        const session = JSON.parse(savedSession)
        userId = session.user_id || ''
        userRole = session.role || ''
      } catch (error) {
        console.error('Error parsing session:', error)
      }
    }

    return {
      'Content-Type': 'application/json',
      'X-User-Id': userId,
      'X-User-Role': userRole
    }
  }

  private static getSessionContext(): SessionContext {
    const savedSession = localStorage.getItem('user_session')
    if (savedSession) {
      try {
        const session = JSON.parse(savedSession) as {
          user_id?: string
          role?: CrmRole
          organization_id?: string | null
        }
        return {
          userId: session.user_id ?? null,
          role: session.role ?? '',
          organizationId: session.organization_id ?? session.user_id ?? null
        }
      } catch (error) {
        console.error('Error parsing session:', error)
        localStorage.removeItem('user_session')
      }
    }

    return { userId: null, role: '', organizationId: null }
  }

  private static mapUserRow(row: UserRow): HrEmployee {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      status: row.status,
      organization_id: row.organization_id ?? '',
      created_at: row.created_at,
      updated_at: row.updated_at,
      department: row.department ?? null,
      designation: row.designation ?? null,
      hr_manager_id: row.hr_manager_id ?? null,
      permissions: row.permissions ?? undefined
    }
  }

  private static async parseResponse<T = JsonValue | string>(response: Response): Promise<T> {
    const contentType = response.headers.get('content-type') ?? ''
    const rawText = await response.text()

    if (!contentType.includes('application/json')) {
      return rawText as T
    }

    if (!rawText) {
      return rawText as T
    }

    try {
      return JSON.parse(rawText) as T
    } catch {
      throw new Error('Received invalid JSON from server')
    }
  }

  private static async request<T = JsonValue | string>(path: string, options: RequestInit): Promise<T> {
    const response = await fetch(`${this.BASE_URL}${path}`, {
      ...options,
      headers: {
        ...this.getAuthHeaders(),
        ...(options.headers ?? {})
      }
    })

    const parsed = await this.parseResponse<T>(response)

    if (!response.ok) {
      const message =
        (parsed && typeof parsed === 'object' && 'error' in (parsed as Record<string, unknown>)
          ? (parsed as { error?: string }).error
          : undefined) ||
        (typeof parsed === 'string' ? parsed : undefined) ||
        response.statusText ||
        'Request failed'
      throw new Error(message)
    }

    return parsed
  }

  static async createHrUser(payload: CreateHrPayload): Promise<{ hr: HrUser; tempPassword?: string }> {
    if (!payload.password?.trim()) {
      throw new Error('Password is required')
    }

    try {
      return await this.request<{ hr: HrUser; tempPassword?: string }>('/users', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const shouldFallback = /cannot\s+post/i.test(message) || /404/.test(message)
      if (!shouldFallback) {
        throw error instanceof Error ? error : new Error('Failed to create HR user')
      }
      return this.createHrUserViaSupabase(payload)
    }
  }

  private static async createHrUserViaSupabase(
    payload: CreateHrPayload
  ): Promise<{ hr: HrUser; tempPassword?: string }> {
    const { organizationId, role } = this.getSessionContext()

    if (!organizationId || role !== 'organization') {
      throw new Error('Only organization accounts can create HR executives')
    }

    const normalizedEmail = payload.email.trim().toLowerCase()
    const trimmedName = payload.name.trim()

    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('email', normalizedEmail)
      .maybeSingle()

    if (existing) {
      throw new Error('Email already exists')
    }

    const passwordHash = await hashPassword(payload.password!.trim())

    const { data, error } = await supabase
      .from('users')
      .insert({
        name: trimmedName,
        email: normalizedEmail,
        password_hash: passwordHash,
        role: 'hr',
        parent_id: organizationId,
        organization_id: organizationId,
        status: 'active',
        permissions: payload.permissions || [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select(this.USER_FIELDS)
      .single()

    if (error) {
      throw new Error(error.message)
    }

    return { hr: this.mapUserRow(data as UserRow) }
  }

  static async getHrUsers(): Promise<HrUser[]> {
    const { role, organizationId } = this.getSessionContext()

    if (!organizationId || role !== 'organization') {
      throw new Error('Only organization accounts can view HR executives')
    }

    const { data, error } = await supabase
      .from('users')
      .select(this.USER_FIELDS)
      .eq('organization_id', organizationId)
      .eq('role', 'hr')
      .order('created_at', { ascending: true })

    if (error) {
      throw new Error(error.message)
    }

    return (data ?? []).map((row) => this.mapUserRow(row as UserRow))
  }

  static async updateHrPermissions(hrId: string, permissions: OrganizationPermission[]): Promise<HrUser> {
    const { organizationId, role } = this.getSessionContext()

    if (!organizationId || role !== 'organization') {
      throw new Error('Only organization accounts can update HR permissions')
    }

    try {
      const response = await this.request<{ hr: HrUser }>(`/users/${hrId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions })
      })
      return response.hr
    } catch (error) {
      // Fallback to Supabase if backend doesn't support it
      const message = error instanceof Error ? error.message : ''
      const shouldFallback = /cannot\s+put/i.test(message) || /404/.test(message)
      if (!shouldFallback) {
        throw error instanceof Error ? error : new Error('Failed to update HR permissions')
      }
      return this.updateHrPermissionsViaSupabase(hrId, permissions)
    }
  }

  private static async updateHrPermissionsViaSupabase(
    hrId: string,
    permissions: OrganizationPermission[]
  ): Promise<HrUser> {
    const { organizationId, role } = this.getSessionContext()

    if (!organizationId || role !== 'organization') {
      throw new Error('Only organization accounts can update HR permissions')
    }

    // Verify HR belongs to organization
    const { data: hrData, error: fetchError } = await supabase
      .from('users')
      .select('id, organization_id, role')
      .eq('id', hrId)
      .eq('role', 'hr')
      .single()

    if (fetchError || !hrData) {
      throw new Error('HR user not found')
    }

    if (hrData.organization_id !== organizationId) {
      throw new Error('HR user does not belong to this organization')
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        permissions,
        updated_at: new Date().toISOString()
      })
      .eq('id', hrId)
      .select(this.USER_FIELDS)
      .single()

    if (error) {
      throw new Error(error.message)
    }

    return this.mapUserRow(data as UserRow)
  }

  static async assignEmployee(employeeId: string, hrId: string): Promise<void> {
    await this.request('/assign', {
      method: 'POST',
      body: JSON.stringify({ employeeId, hrId })
    })
  }

  static async removeEmployee(employeeId: string): Promise<void> {
    await this.request('/unassign', {
      method: 'POST',
      body: JSON.stringify({ employeeId })
    })
  }

  static async getHrEmployees(hrId?: string): Promise<HrEmployee[]> {
    const { role, userId, organizationId } = this.getSessionContext()

    let targetHrId = hrId ?? null

    if (!targetHrId && role === 'hr' && userId) {
      targetHrId = userId
    }

    if (!targetHrId) {
      throw new Error('HR account not specified')
    }

    const query = supabase
      .from('users')
      .select(this.USER_FIELDS)
      .eq('hr_manager_id', targetHrId)
      .in('role', ['manager', 'agent', 'other'])
      .order('name', { ascending: true })

    if (role === 'organization' && organizationId) {
      query.eq('organization_id', organizationId)
    }

    const { data, error } = await query

    if (error) {
      throw new Error(error.message)
    }

    return (data ?? []).map((row) => this.mapUserRow(row as UserRow))
  }

  static async getHrLeaveRequests(): Promise<HrLeaveRequest[]> {
    const body = await this.request<ApiResponse<HrLeaveRequest[]>>('/leaves', {
      method: 'GET'
    })
    return body?.data ?? []
  }

  static async updateLeaveStatus(leaveRequestId: string, payload: LeaveStatusPayload): Promise<void> {
    await this.request(`/leaves/${leaveRequestId}/status`, {
      method: 'POST',
      body: JSON.stringify(payload)
    })
  }

  static async getHrAttendance(params?: { startDate?: string; endDate?: string }): Promise<HrAttendanceRecord[]> {
    const query = new URLSearchParams()
    if (params?.startDate) {
      query.set('startDate', params.startDate)
    }
    if (params?.endDate) {
      query.set('endDate', params.endDate)
    }
    const path = query.toString() ? `/attendance?${query.toString()}` : '/attendance'
    const body = await this.request<ApiResponse<HrAttendanceRecord[]>>(path, {
      method: 'GET'
    })
    return body?.data ?? []
  }
}

