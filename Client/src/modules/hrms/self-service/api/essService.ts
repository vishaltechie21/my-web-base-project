import { API_BASE_URL, getAuthHeaders } from '@core/http/api'

export interface EssTodayAttendance {
  id: string
  date: string
  check_in_time: string | null
  check_out_time: string | null
  total_work_hours: number | null
  status: string
  attendance_source: string
  remarks: string | null
}

export interface EssLeaveBalance {
  id: string
  year: number
  allocated_days: number
  used_days: number
  carried_forward_days: number
  available_days: number
  leave_types: { id: string; name: string; code?: string } | null
}

export interface EssCelebration {
  user_id: string
  name: string
  designation: string | null
  profile_image: string | null
  type: 'birthday' | 'anniversary'
  month_day: string
  is_today: boolean
  years?: number
}

export interface EssHomeData {
  today: EssTodayAttendance | null
  month_summary: {
    present: number
    half_day: number
    absent: number
    on_leave: number
    late: number
    total_hours: number
  }
  leave_balances: EssLeaveBalance[]
  recent_leaves: Array<{
    id: string
    start_date: string
    end_date: string
    total_days: number
    status: string
    created_at: string
    leave_types: { name: string } | null
  }>
  upcoming_holidays: Array<{
    id: string
    name: string
    date: string
    is_optional?: boolean
  }>
  open_tickets_count: number
  announcements: Array<{
    id: string
    title: string
    content: string
    priority: string
    created_at: string
    expires_at: string | null
  }>
  celebrations: EssCelebration[]
  latest_payslip: {
    id: string
    run_employee_id: string
    month: number
    year: number
    net_pay: number
    gross: number
    total_deductions: number
    paid_days: number
    status: string
  } | null
  tasks_summary: {
    open: number
    overdue: number
  }
  pending_policies_count: number
  is_manager: boolean
  team_count: number
  pending_approvals: {
    total: number
    leaves: number
    regularisations: number
    profile_changes: number
    loan_requests: number
  }
  consent: {
    required: boolean
    version: string
    notice_text: string
  }
}

export interface EssSession {
  id: string
  ip_address: string | null
  browser: string | null
  device: string | null
  os: string | null
  location_city: string | null
  location_country: string | null
  is_active: boolean
  login_at: string
  last_activity_at: string
  is_current: boolean
}

export interface EssTicketRequest {
  id: string
  ticket_number: string
  subject: string
  description: string
  status: string
  tags: string[]
  created_at: string
  updated_at?: string
  users?: { name?: string } | null
  meta: Record<string, unknown> | null
}

export interface EssRosterDay {
  date: string
  weekday: number
  kind: 'SHIFT' | 'WEEKLY_OFF' | 'HOLIDAY' | 'LEAVE'
  label: string
  shift_time?: string
}

export interface EssDirectoryMember {
  id: string
  name: string
  email: string
  phone?: string | null
  role: string
  designation?: string | null
  department?: string | null
  profile_image?: string | null
  status?: string
  employee_id?: string | null
  reporting_manager_id?: string | null
}

export interface EssApprovalItem {
  id: string
  kind: 'leave' | 'regularisation' | 'profile_change' | 'loan_request' | 'resignation'
  reference: string
  title: string
  requester_id: string
  requester_name: string
  requester_dept: string
  summary: string
  reason: string
  created_at: string
  meta: Record<string, unknown> | null
}

export interface EssLoanRecord {
  id: string
  principal: number
  emi: number
  start_month: number
  start_year: number
  outstanding: number
  status: string
  reason: string | null
  created_at: string
  employee_loan_repayments?: Array<{
    id: string
    amount: number
    repayment_date: string
    notes: string | null
  }>
}

export interface EssTeamMember {
  id: string
  name: string
  email: string
  phone?: string | null
  designation?: string | null
  department?: string | null
  profile_image?: string | null
  employee_id?: string | null
  role: string
  today_attendance: EssTodayAttendance | null
  on_leave_today: boolean
}

async function essFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/ess${path}`, {
    ...init,
    headers: {
      ...getAuthHeaders(),
      ...(init?.headers || {}),
    },
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok || payload.success === false) {
    const err = new Error(payload.error || `Request failed (${response.status})`) as Error & {
      requires_reason?: boolean
      distance_meters?: number
    }
    if (payload.requires_reason) err.requires_reason = true
    if (payload.distance_meters !== undefined) err.distance_meters = payload.distance_meters
    throw err
  }
  return payload.data as T
}

export const EssService = {
  getHome: () => essFetch<EssHomeData>('/home'),

  punch: (body: {
    action?: 'in' | 'out'
    latitude?: number
    longitude?: number
    accuracy?: number
    outside_reason?: string
  }) =>
    essFetch<EssTodayAttendance>('/punch', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  changePassword: (current_password: string, new_password: string) =>
    essFetch<void>('/password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),

  getSessions: () => essFetch<EssSession[]>('/sessions'),
  revokeSession: (id: string) =>
    essFetch<void>(`/sessions/${id}/revoke`, { method: 'POST' }),

  getPreferences: () => essFetch<Record<string, unknown>>('/preferences'),
  updatePreferences: (prefs: Record<string, unknown>) =>
    essFetch<Record<string, unknown>>('/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    }),

  getConsent: () =>
    essFetch<{ enabled: boolean; required: boolean; version: string; notice_text: string; acknowledged_at: string | null }>('/consent'),
  acceptConsent: () =>
    essFetch<{ version: string; acknowledged_at: string }>('/consent', { method: 'POST' }),

  exportMyData: () => essFetch<Record<string, unknown>>('/my-data'),

  getDirectory: () => essFetch<EssDirectoryMember[]>('/directory'),

  getProfileRequests: () => essFetch<EssTicketRequest[]>('/profile-requests'),
  createProfileRequest: (body: { field: string; new_value: string; reason: string }) =>
    essFetch<EssTicketRequest>('/profile-requests', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getRegularisations: () => essFetch<EssTicketRequest[]>('/regularisations'),
  createRegularisation: (body: {
    date: string
    kind: 'MISSED_PUNCH' | 'STATUS' | 'ON_DUTY'
    requested_in?: string
    requested_out?: string
    target_status?: string
    reason: string
  }) =>
    essFetch<EssTicketRequest>('/regularisations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  withdrawRequest: (id: string) =>
    essFetch<void>(`/requests/${id}/withdraw`, { method: 'POST' }),

  getRoster: (start?: string) =>
    essFetch<{ start: string; end: string; plan_name: string; days: EssRosterDay[] }>(
      `/roster${start ? `?start=${encodeURIComponent(start)}` : ''}`
    ),

  getLoans: () => essFetch<{ loans: EssLoanRecord[]; requests: EssTicketRequest[] }>('/loans'),
  createLoanRequest: (body: {
    kind: 'ADVANCE' | 'LOAN'
    amount: number
    tenure_months: number
    reason: string
  }) =>
    essFetch<EssTicketRequest>('/loans/request', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  createTicket: (body: {
    subject: string
    description: string
    category: string
    priority: 'low' | 'medium' | 'high' | 'urgent'
    ticket_kind: 'QUERY' | 'GRIEVANCE' | 'POSH' | 'DATA_REQUEST'
    anonymous?: boolean
  }) =>
    essFetch<EssTicketRequest>('/tickets', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateGrievanceStage: (id: string, stage: 'RECEIVED' | 'INVESTIGATION' | 'RESOLUTION' | 'SATISFIED') =>
    essFetch<{ id: string; stage: string; status: string }>(`/tickets/${id}/stage`, {
      method: 'POST',
      body: JSON.stringify({ stage }),
    }),

  getMyOffboarding: () => essFetch<Record<string, unknown> | null>('/offboarding'),
  submitResignation: (body: { exit_date: string; exit_reason: string; comments?: string }) =>
    essFetch<Record<string, unknown>>('/resignation', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  getTeamOverview: () =>
    essFetch<{
      members: EssTeamMember[]
      away_upcoming: Array<{
        id: string
        user_id: string
        start_date: string
        end_date: string
        total_days: number
        leave_types?: { name?: string } | null
        users?: { name?: string } | null
      }>
    }>('/team'),

  getApprovalsInbox: () => essFetch<EssApprovalItem[]>('/approvals'),
  decideApproval: (
    kind: EssApprovalItem['kind'],
    id: string,
    decision: 'approve' | 'reject',
    note?: string
  ) =>
    essFetch<{ status: string }>(`/approvals/${kind}/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision, note }),
    }),

  getUsageReport: (days = 30) =>
    essFetch<{
      days: number
      total_sessions: number
      unique_active_users: number
      active_now: number
      devices: Record<string, number>
      daily_active: Array<{ date: string; users: number }>
    }>(`/usage?days=${days}`),
}
