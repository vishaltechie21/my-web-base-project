import { Response } from 'express'
import crypto from 'crypto'
import type { CustomRequest } from '../middleware/auth.js'
import { invalidateSessionCache } from '../middleware/auth.js'
import { supabase } from '../config/database.js'
import { hashPassword, verifyPassword } from '../utils/passwordHash.js'
import { getClientIp } from '../utils/sessionUtils.js'
import { getOrgPortalSetting } from './portalSettingsController.js'
import { holidaysBetween } from '../utils/holidayCalendar.js'
import { addDays, clockOutInstant, currentRecord, indiaClock, indiaInstant, type ShiftHours, workDate } from '../utils/shiftDay.js'

const SENSITIVE_USER_COLUMNS = new Set([
  'password_hash',
  'temp_password',
  'bank_account_number',
  'bank_ifsc',
  'bank_name',
  'pan_number',
  'aadhaar_number',
  'uan_number',
  'esi_number',
  'salary',
  'per_day_salary',
  'per_hour_salary',
  'overtime_rate',
  'deduction_per_late',
  'salary_allowances',
  'salary_deductions',
  'fcm_token',
  'expo_push_token',
  'callerdesk_token',
])

const ALLOWED_PROFILE_CHANGE_FIELDS = new Set([
  'name',
  'bank_account_number',
  'bank_ifsc',
  'bank_name',
  'pan_number',
  'aadhaar_number',
  'designation',
  'department',
  'date_of_birth',
])

type EssMeta = {
  type: 'ess_meta'
  kind: string
  [key: string]: unknown
}

function getEssMeta(attachments: unknown): EssMeta | null {
  if (!Array.isArray(attachments)) return null
  for (const item of attachments) {
    if (item && typeof item === 'object' && (item as Record<string, unknown>).type === 'ess_meta') {
      return item as EssMeta
    }
  }
  return null
}

function isAdminOrHrRole(role?: string): boolean {
  return role === 'administrator' || role === 'organization' || role === 'hr'
}

function resolveOrgId(req: CustomRequest): string | null {
  return req.organizationId || (req.userRole === 'organization' ? req.userId || null : null)
}

interface AttendanceRow {
  id: string
  date: string
  check_in_time: string | null
  check_out_time: string | null
  status: string
  remarks: string | null
  location?: string | null
  break_duration_minutes?: number | null
}

function todayDateStr(): string {
  return indiaClock(new Date()).date
}

/** The shift of a person and the record a punch now belongs to. For a night shift that can be yesterday's. */
async function getPunchDay(userId: string, now: Date, columns: string) {
  const { date } = indiaClock(now)
  const [{ data: user, error: userError }, { data: records, error }] = await Promise.all([
    supabase.from('users').select('working_shifts:shift_id (start_time, end_time)').eq('id', userId).single(),
    supabase.from('attendance').select(columns).eq('user_id', userId).in('date', [addDays(date, -1), date, addDays(date, 1)]),
  ])
  if (userError || error) throw userError || error
  const shift = [user?.working_shifts].flat()[0] as ShiftHours | null | undefined
  return {
    date: workDate(now, shift),
    record: currentRecord((records || []) as unknown as AttendanceRow[], now, shift),
  }
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2)
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function maskValue(value: unknown, visibleTail = 4): string {
  const str = String(value ?? '').trim()
  if (!str) return ''
  if (str.length <= visibleTail) return '•'.repeat(str.length)
  return `${'•'.repeat(Math.max(4, str.length - visibleTail))}${str.slice(-visibleTail)}`
}

async function generateTicketNumber(): Promise<string> {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const { data } = await supabase
    .from('support_tickets')
    .select('ticket_number')
    .like('ticket_number', `TKT-${today}-%`)
    .order('ticket_number', { ascending: false })
    .limit(1)

  const latest = data && data[0]?.ticket_number ? String(data[0].ticket_number) : ''
  const match = latest.match(/-(\d{3})$/)
  const nextSeq = match ? parseInt(match[1] ?? '0', 10) + 1 : 1
  return `TKT-${today}-${String(nextSeq).padStart(3, '0')}`
}

async function findAssignee(
  organizationId: string,
  requesterId: string,
  preferManager: boolean
): Promise<string> {
  if (preferManager) {
    const { data: me } = await supabase
      .from('users')
      .select('reporting_manager_id, hr_manager_id')
      .eq('id', requesterId)
      .maybeSingle()
    if (me?.reporting_manager_id && me.reporting_manager_id !== requesterId) {
      return me.reporting_manager_id
    }
    if (me?.hr_manager_id && me.hr_manager_id !== requesterId) {
      return me.hr_manager_id
    }
  }

  const { data: hrUsers } = await supabase
    .from('users')
    .select('id')
    .eq('organization_id', organizationId)
    .in('role', ['hr', 'organization', 'administrator'])
    .eq('status', 'active')
    .limit(5)

  const hrCandidate = (hrUsers || []).find((u: { id: string }) => u.id !== requesterId)
  if (hrCandidate?.id) return hrCandidate.id

  // Fallback to organization root row
  if (organizationId !== requesterId) return organizationId
  return requesterId
}

async function insertEssTicket(params: {
  organizationId: string
  createdBy: string
  assignedTo: string
  subject: string
  description: string
  priority?: 'low' | 'medium' | 'high' | 'urgent'
  tags: string[]
  meta: EssMeta
  deadlineHours?: number
}): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const ticketNumber = await generateTicketNumber()
    const deadline = params.deadlineHours
      ? new Date(Date.now() + params.deadlineHours * 3600 * 1000).toISOString()
      : null

    const { data, error } = await supabase
      .from('support_tickets')
      .insert({
        ticket_number: ticketNumber,
        subject: params.subject,
        description: params.description,
        priority: params.priority || 'medium',
        status: 'pending',
        created_by: params.createdBy,
        assigned_to: params.assignedTo,
        organization_id: params.organizationId,
        tags: params.tags,
        attachments: [params.meta],
        image_urls: [],
        deadline,
      })
      .select()
      .single()

    if (!error) {
      if (params.description) {
        await supabase.from('support_ticket_messages').insert({
          ticket_id: data.id,
          user_id: params.createdBy,
          message: params.description,
          is_internal: false,
        })
      }
      return { data: data as Record<string, unknown>, error: null }
    }

    // Retry on ticket_number unique violation
    if (error.code === '23505' && attempt < 2) continue
    return { data: null, error: error.message }
  }
  return { data: null, error: 'Failed to generate unique ticket number' }
}

async function getTeamMemberIds(organizationId: string, viewerId: string, role?: string): Promise<string[]> {
  if (isAdminOrHrRole(role)) {
    const { data } = await supabase
      .from('users')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('status', 'active')
    return (data || []).map((u: { id: string }) => u.id).filter((id: string) => id !== viewerId)
  }

  const { data } = await supabase
    .from('users')
    .select('id')
    .eq('organization_id', organizationId)
    .or(`reporting_manager_id.eq.${viewerId},hr_manager_id.eq.${viewerId}`)
    .eq('status', 'active')

  return (data || []).map((u: { id: string }) => u.id).filter((id: string) => id !== viewerId)
}

function checkPasswordPolicy(
  password: string,
  minLength: number,
  minClasses: number
): string | null {
  if (password.length < minLength) {
    return `Password must be at least ${minLength} characters long.`
  }
  let classes = 0
  if (/[a-z]/.test(password)) classes++
  if (/[A-Z]/.test(password)) classes++
  if (/[0-9]/.test(password)) classes++
  if (/[^A-Za-z0-9]/.test(password)) classes++
  if (classes < minClasses) {
    return `Password must contain at least ${minClasses} of: lowercase, uppercase, number, symbol.`
  }
  return null
}

function countWorkedHours(checkInIso: string, checkOutIso: string, breakMinutes = 0): number {
  const diffMs = new Date(checkOutIso).getTime() - new Date(checkInIso).getTime()
  const hours = diffMs / 3600000 - breakMinutes / 60
  return Math.max(0, Math.round(hours * 100) / 100)
}

export class EssController {
  /**
   * GET /api/ess/home
   * Aggregated real-time dashboard payload for the authenticated employee.
   */
  static async getHome(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role

      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const today = todayDateStr()
      const now = new Date()
      const year = now.getFullYear()
      const monthStart = `${year}-${String(now.getMonth() + 1).padStart(2, '0')}-01`
      const lastDay = new Date(year, now.getMonth() + 1, 0).getDate()
      const monthEnd = `${year}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

      const [
        todayAttRes,
        monthAttRes,
        balancesRes,
        recentLeavesRes,
        holidaysRes,
        ticketsRes,
        noticesRes,
        teamIds,
        dpdpConfig,
        dpdpAckRes,
        latestPayslipRes,
        myTasksRes,
        orgUsersBdayRes,
      ] = await Promise.all([
        getPunchDay(userId, now, 'id, date, check_in_time, check_out_time, total_work_hours, status, attendance_source, remarks'),
        supabase
          .from('attendance')
          .select('status, total_work_hours')
          .eq('user_id', userId)
          .gte('date', monthStart)
          .lte('date', monthEnd),
        supabase
          .from('leave_balances')
          .select('id, year, allocated_days, used_days, carried_forward_days, available_days, leave_types (id, name)')
          .eq('user_id', userId)
          .eq('year', year),
        supabase
          .from('leave_requests')
          .select('id, start_date, end_date, total_days, status, created_at, leave_types (name)')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(5),
        supabase
          .from('holidays')
          .select('id, name, date, is_recurring')
          .eq('organization_id', organizationId),
        supabase
          .from('support_tickets')
          .select('id, status, tags')
          .eq('created_by', userId)
          .in('status', ['pending', 'read', 'in_progress']),
        supabase
          .from('notices')
          .select('id, title, content, priority, created_at, expires_at')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(3),
        getTeamMemberIds(organizationId, userId, userRole),
        getOrgPortalSetting<{ enabled: boolean; notice_version: string; notice_text: string }>(
          organizationId,
          'dpdp_config'
        ),
        supabase
          .from('policy_acknowledgements')
          .select('policy_id, acknowledged_at')
          .eq('organization_id', organizationId)
          .eq('user_id', userId)
          .like('policy_id', 'dpdp:%'),
        supabase
          .from('payroll_run_employees')
          .select(`
            id,
            net_pay,
            gross,
            total_deductions,
            paid_days,
            lop_days,
            status,
            payroll_runs!inner (id, month, year, status)
          `)
          .eq('employee_id', userId)
          .in('payroll_runs.status', ['approved', 'locked', 'paid'])
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('hrms_tasks')
          .select('id, status, due_date')
          .eq('assigned_to', userId)
          .in('status', ['pending', 'in_progress', 'overdue']),
        // Privacy-safe celebrations: ONLY select name, designation, date_of_birth, date_of_joining (strip year before returning!)
        supabase
          .from('users')
          .select('id, name, designation, department, profile_image, date_of_birth, date_of_joining')
          .eq('organization_id', organizationId)
          .eq('status', 'active'),
      ])

      const monthRows = monthAttRes.data || []
      const monthSummary = {
        present: monthRows.filter((r) => r.status === 'present').length,
        half_day: monthRows.filter((r) => r.status === 'half_day').length,
        absent: monthRows.filter((r) => r.status === 'absent').length,
        on_leave: monthRows.filter((r) => r.status === 'on_leave').length,
        late: monthRows.filter((r) => r.status === 'late').length,
        total_hours: Math.round(monthRows.reduce((sum, r) => sum + (Number(r.total_work_hours) || 0), 0) * 10) / 10,
      }

      // Celebrations: today/next 7 days birthdays & work anniversaries WITHOUT birth year / age
      const celebrations: Array<{
        user_id: string
        name: string
        designation: string | null
        profile_image: string | null
        type: 'birthday' | 'anniversary'
        month_day: string
        is_today: boolean
        years?: number
      }> = []

      const todayMd = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      for (const u of orgUsersBdayRes.data || []) {
        if (u.date_of_birth && typeof u.date_of_birth === 'string') {
          const md = u.date_of_birth.slice(5, 10)
          const [mm, dd] = md.split('-').map((n) => parseInt(n, 10))
          if (mm && dd) {
            const candidate = new Date(year, mm - 1, dd)
            const diffDays = Math.floor((candidate.getTime() - new Date(year, now.getMonth(), now.getDate()).getTime()) / 86400000)
            if (diffDays >= 0 && diffDays <= 7) {
              celebrations.push({
                user_id: u.id,
                name: u.name,
                designation: u.designation,
                profile_image: u.profile_image,
                type: 'birthday',
                month_day: md,
                is_today: md === todayMd,
              })
            }
          }
        }
        if (u.date_of_joining && typeof u.date_of_joining === 'string') {
          const md = u.date_of_joining.slice(5, 10)
          const joinYear = parseInt(u.date_of_joining.slice(0, 4), 10)
          const [mm, dd] = md.split('-').map((n) => parseInt(n, 10))
          if (mm && dd && joinYear && year - joinYear >= 1) {
            const candidate = new Date(year, mm - 1, dd)
            const diffDays = Math.floor((candidate.getTime() - new Date(year, now.getMonth(), now.getDate()).getTime()) / 86400000)
            if (diffDays >= 0 && diffDays <= 7) {
              celebrations.push({
                user_id: u.id,
                name: u.name,
                designation: u.designation,
                profile_image: u.profile_image,
                type: 'anniversary',
                month_day: md,
                is_today: md === todayMd,
                years: year - joinYear,
              })
            }
          }
        }
      }
      celebrations.sort((a, b) => Number(b.is_today) - Number(a.is_today) || a.month_day.localeCompare(b.month_day))

      // Pending approvals count if manager/HR/admin
      let pendingApprovals = { total: 0, leaves: 0, regularisations: 0, profile_changes: 0, loan_requests: 0 }
      if (teamIds.length > 0 || isAdminOrHrRole(userRole)) {
        const [pLeaves, pTickets] = await Promise.all([
          teamIds.length > 0
            ? supabase
                .from('leave_requests')
                .select('id', { count: 'exact', head: true })
                .in('user_id', teamIds)
                .eq('status', 'pending')
            : Promise.resolve({ count: 0 }),
          supabase
            .from('support_tickets')
            .select('id, tags, created_by')
            .eq('organization_id', organizationId)
            .eq('assigned_to', userId)
            .eq('status', 'pending')
            .contains('tags', ['ess']),
        ])

        const essAssigned = (pTickets.data || []).filter((t) => t.created_by !== userId)
        const regCount = essAssigned.filter((t) => Array.isArray(t.tags) && t.tags.includes('regularisation')).length
        const profCount = essAssigned.filter((t) => Array.isArray(t.tags) && t.tags.includes('profile_change')).length
        const loanCount = essAssigned.filter((t) => Array.isArray(t.tags) && t.tags.includes('loan_request')).length
        const leaveCount = pLeaves.count || 0
        pendingApprovals = {
          total: leaveCount + regCount + profCount + loanCount,
          leaves: leaveCount,
          regularisations: regCount,
          profile_changes: profCount,
          loan_requests: loanCount,
        }
      }

      const requiredDpdpKey = `dpdp:${dpdpConfig.notice_version || '2026-1'}`
      const dpdpAccepted = (dpdpAckRes.data || []).some((a) => a.policy_id === requiredDpdpKey)

      // Format latest payslip
      let latestPayslip: Record<string, unknown> | null = null
      if (latestPayslipRes.data) {
        const lp = latestPayslipRes.data as Record<string, unknown>
        const runObj = Array.isArray(lp.payroll_runs) ? lp.payroll_runs[0] : lp.payroll_runs
        if (runObj) {
          latestPayslip = {
            id: lp.id,
            run_employee_id: lp.id,
            month: (runObj as { month: number }).month,
            year: (runObj as { year: number }).year,
            net_pay: Number(lp.net_pay || 0),
            gross: Number(lp.gross || 0),
            total_deductions: Number(lp.total_deductions || 0),
            paid_days: Number(lp.paid_days || 0),
            status: lp.status,
          }
        }
      }

      const tasks = myTasksRes.data || []
      const overdueTasks = tasks.filter((t) => t.status === 'overdue' || (t.due_date && String(t.due_date).slice(0, 10) < today)).length

      // Unread announcements indicator not stored in a separate table; check active non-expired notices
      const activeNotices = (noticesRes.data || []).filter((n) => !n.expires_at || String(n.expires_at).slice(0, 10) >= today)

      // Policy acknowledgement pending count
      const { data: orgMembers } = await supabase
        .from('users')
        .select('id')
        .or(`id.eq.${organizationId},organization_id.eq.${organizationId}`)
      const memberIds = (orgMembers || []).map((m) => m.id)
      const { data: orgPolicies } = await supabase
        .from('hrms_documents')
        .select('id, metadata')
        .eq('document_type', 'policy')
        .in('user_id', memberIds.length > 0 ? memberIds : [organizationId])

      const mandatoryPolicyIds = (orgPolicies || [])
        .filter((p) => {
          const meta = (p.metadata || {}) as Record<string, unknown>
          return Boolean(meta.mandatory ?? meta.is_mandatory)
        })
        .map((p) => p.id)

      let pendingPolicies = 0
      if (mandatoryPolicyIds.length > 0) {
        const { data: acks } = await supabase
          .from('policy_acknowledgements')
          .select('policy_id')
          .eq('organization_id', organizationId)
          .eq('user_id', userId)
          .in('policy_id', mandatoryPolicyIds)
        const ackSet = new Set((acks || []).map((a) => a.policy_id))
        pendingPolicies = mandatoryPolicyIds.filter((id) => !ackSet.has(id)).length
      }

      res.json({
        success: true,
        data: {
          today: todayAttRes.record,
          month_summary: monthSummary,
          leave_balances: balancesRes.data || [],
          recent_leaves: recentLeavesRes.data || [],
          upcoming_holidays: holidaysBetween(holidaysRes.data || [], today, `${year + 1}-12-31`).slice(0, 3),
          open_tickets_count: (ticketsRes.data || []).length,
          announcements: activeNotices,
          celebrations: celebrations.slice(0, 8),
          latest_payslip: latestPayslip,
          tasks_summary: {
            open: tasks.length,
            overdue: overdueTasks,
          },
          pending_policies_count: pendingPolicies,
          is_manager: teamIds.length > 0 || isAdminOrHrRole(userRole),
          team_count: teamIds.length,
          pending_approvals: pendingApprovals,
          consent: {
            required: Boolean(dpdpConfig.enabled) && !dpdpAccepted,
            version: dpdpConfig.notice_version || '2026-1',
            notice_text: dpdpConfig.notice_text || '',
          },
        },
      })
    } catch (error) {
      console.error('[EssController.getHome] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to load ESS home dashboard' })
    }
  }

  /**
   * POST /api/ess/punch
   * Server-truth Clock In / Clock Out with optional geofence validation from portal_settings.punch_geofence.
   */
  static async punch(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { action, latitude, longitude, accuracy, outside_reason } = req.body || {}
      const now = new Date()
      const nowIso = now.toISOString()

      // Check geofence config
      const fence = await getOrgPortalSetting<{
        enabled: boolean
        site_name: string
        latitude: number | null
        longitude: number | null
        radius_meters: number
        max_accuracy_meters: number
        outside_policy: 'BLOCK' | 'ALLOW_WITH_REASON' | 'WARN'
      }>(organizationId, 'punch_geofence')

      let locationNote = ''
      let distanceM: number | null = null
      let outsideFence = false

      if (fence.enabled && fence.latitude !== null && fence.longitude !== null) {
        const lat = typeof latitude === 'number' ? latitude : NaN
        const lng = typeof longitude === 'number' ? longitude : NaN
        if (Number.isNaN(lat) || Number.isNaN(lng)) {
          if (fence.outside_policy === 'BLOCK') {
            res.status(400).json({
              success: false,
              error: 'Location permission is required to punch in/out for this organization.',
            })
            return
          }
          locationNote = 'Location unavailable'
        } else {
          if (typeof accuracy === 'number' && fence.max_accuracy_meters > 0 && accuracy > fence.max_accuracy_meters && fence.outside_policy === 'BLOCK') {
            res.status(400).json({
              success: false,
              error: `GPS accuracy too low (${Math.round(accuracy)}m). Move to an open area (max ${fence.max_accuracy_meters}m).`,
            })
            return
          }
          distanceM = Math.round(haversineMeters(lat, lng, Number(fence.latitude), Number(fence.longitude)))
          outsideFence = distanceM > (Number(fence.radius_meters) || 250)
          locationNote = `${lat.toFixed(5)},${lng.toFixed(5)} (${distanceM}m from ${fence.site_name || 'Office'})`
          if (outsideFence) {
            if (fence.outside_policy === 'BLOCK') {
              res.status(403).json({
                success: false,
                error: `You are ${distanceM}m away from ${fence.site_name || 'Office'} (allowed radius ${fence.radius_meters}m).`,
                distance_meters: distanceM,
              })
              return
            }
            if (fence.outside_policy === 'ALLOW_WITH_REASON' && !String(outside_reason || '').trim()) {
              res.status(400).json({
                success: false,
                error: `Outside geofence (${distanceM}m). Please provide a reason to continue.`,
                requires_reason: true,
                distance_meters: distanceM,
              })
              return
            }
            locationNote += ` [OUTSIDE: ${String(outside_reason || 'warned').trim()}]`
          }
        }
      }

      const { date: punchDate, record: existing } = await getPunchDay(userId, now, '*')

      const effectiveAction =
        action === 'out' || (!action && existing?.check_in_time && !existing.check_out_time) ? 'out' : 'in'

      let record: Record<string, unknown> | null = null

      if (effectiveAction === 'in') {
        if (existing?.check_in_time) {
          res.json({ success: true, data: existing, already_checked_in: true })
          return
        }
        // Only the automatic "absent" may be replaced by a late clock-in. What a person entered stays.
        const wasAutoAbsent = existing?.status === 'absent' && existing.remarks === 'No Reason'
        if (existing && !wasAutoAbsent) {
          res.status(400).json({
            success: false,
            error: 'Your attendance for today is already entered. Please send a regularisation request to change it.',
          })
          return
        }
        const remarks = [
          wasAutoAbsent ? 'Clocked in after being marked absent' : '',
          outsideFence ? String(outside_reason || '').trim() || 'Outside geofence' : '',
        ].filter(Boolean).join(' | ')
        const entry = {
          user_id: userId,
          date: punchDate,
          check_in_time: nowIso,
          status: 'present' as const,
          attendance_source: 'manual' as const,
          location: locationNote || null,
          remarks: remarks || null,
          updated_at: nowIso,
        }
        const { data, error } = await (existing
          ? supabase.from('attendance').update(entry).eq('id', existing.id)
          : supabase.from('attendance').insert(entry)
        )
          .select()
          .single()
        if (error) throw error
        record = data as Record<string, unknown>
      } else {
        if (!existing?.check_in_time) {
          res.status(400).json({ success: false, error: 'You must clock in before clocking out.' })
          return
        }
        const workedHours = countWorkedHours(existing.check_in_time, nowIso, existing.break_duration_minutes || 0)
        const remarksParts = [existing.remarks, locationNote && outsideFence ? `OUT: ${String(outside_reason || '').trim()}` : ''].filter(Boolean)
        const { data, error } = await supabase
          .from('attendance')
          .update({
            check_out_time: nowIso,
            total_work_hours: workedHours,
            location: existing.location || locationNote || null,
            remarks: remarksParts.length > 0 ? remarksParts.join(' | ') : existing.remarks,
            updated_at: nowIso,
          })
          .eq('id', existing.id)
          .select()
          .single()
        if (error) throw error
        record = data as Record<string, unknown>
      }

      // Write raw punch log (best effort)
      try {
        await supabase.from('attendance_logs').insert({
          employee_id: userId,
          timestamp: nowIso,
          punch_type: effectiveAction === 'in' ? 'IN' : 'OUT',
          device_serial: 'ESS_WEB',
        })
      } catch {
        // Ignore duplicate-second constraint or missing optional table
      }

      // Write timeline event (best effort)
      try {
        await supabase.from('employee_timeline_events').insert({
          employee_id: userId,
          organization_id: organizationId,
          event_type: effectiveAction === 'in' ? 'attendance_checkin' : 'attendance_checkout',
          title: effectiveAction === 'in' ? 'ESS Clock In' : 'ESS Clock Out',
          description: locationNote || 'Web self-service punch',
          metadata: { distance_meters: distanceM, outside_fence: outsideFence, source: 'ess' },
          created_by: userId,
        })
      } catch {
        // Best effort
      }

      res.json({
        success: true,
        action: effectiveAction,
        data: record,
        outside_fence: outsideFence,
        distance_meters: distanceM,
      })
    } catch (error) {
      console.error('[EssController.punch] Error:', error)
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to record attendance punch',
      })
    }
  }

  /**
   * POST /api/ess/password
   * Real self-service password change — verifies current password, enforces policy,
   * updates users.password_hash, and revokes all other active user_sessions.
   */
  static async changePassword(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      const { current_password, new_password } = req.body || {}

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }
      if (!current_password || !new_password) {
        res.status(400).json({ success: false, error: 'Current password and new password are required.' })
        return
      }

      const policy = organizationId
        ? await getOrgPortalSetting<{ pw_min_length: number; pw_min_classes: number }>(
            organizationId,
            'security_policy'
          )
        : { pw_min_length: 8, pw_min_classes: 3 }

      const policyErr = checkPasswordPolicy(
        String(new_password),
        Math.max(6, Number(policy.pw_min_length) || 8),
        Math.min(4, Math.max(1, Number(policy.pw_min_classes) || 3))
      )
      if (policyErr) {
        res.status(400).json({ success: false, error: policyErr })
        return
      }

      const { data: user, error: userErr } = await supabase
        .from('users')
        .select('id, password_hash')
        .eq('id', userId)
        .single()

      if (userErr || !user || !user.password_hash) {
        res.status(404).json({ success: false, error: 'User account not found or password login unavailable.' })
        return
      }

      if (!verifyPassword(String(current_password), user.password_hash)) {
        res.status(401).json({ success: false, error: 'Current password is incorrect.' })
        return
      }

      if (verifyPassword(String(new_password), user.password_hash)) {
        res.status(400).json({ success: false, error: 'New password must be different from your current password.' })
        return
      }

      const newHash = hashPassword(String(new_password))
      const { error: updateErr } = await supabase
        .from('users')
        .update({ password_hash: newHash, updated_at: new Date().toISOString() })
        .eq('id', userId)

      if (updateErr) throw updateErr

      // Revoke all other active sessions for this user
      const nowIso = new Date().toISOString()
      let revokeQuery = supabase
        .from('user_sessions')
        .update({ is_active: false, logout_at: nowIso })
        .eq('user_id', userId)
        .eq('is_active', true)

      if (req.sessionId) {
        revokeQuery = revokeQuery.neq('id', req.sessionId)
      }
      await revokeQuery
      invalidateSessionCache(undefined, userId)

      res.json({ success: true, message: 'Password updated and other active sessions signed out.' })
    } catch (error) {
      console.error('[EssController.changePassword] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to update password' })
    }
  }

  /**
   * GET /api/ess/sessions — caller's own active sessions from user_sessions
   */
  static async getMySessions(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { data, error } = await supabase
        .from('user_sessions')
        .select('id, ip_address, browser, device, os, location_city, location_country, is_active, login_at, last_activity_at')
        .eq('user_id', userId)
        .eq('is_active', true)
        .order('last_activity_at', { ascending: false })
        .limit(20)

      if (error) throw error

      const sessions = (data || []).map((s) => ({
        ...s,
        is_current: Boolean(req.sessionId && s.id === req.sessionId),
      }))

      res.json({ success: true, data: sessions })
    } catch (error) {
      console.error('[EssController.getMySessions] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to load sessions' })
    }
  }

  /**
   * POST /api/ess/sessions/:id/revoke — revoke caller's own session
   */
  static async revokeMySession(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const { id } = req.params
      if (!userId || !id) {
        res.status(400).json({ success: false, error: 'Session ID is required' })
        return
      }

      const { data, error } = await supabase
        .from('user_sessions')
        .update({ is_active: false, logout_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', userId)
        .select('id, session_token')
        .maybeSingle()

      if (error) throw error
      if (!data) {
        res.status(404).json({ success: false, error: 'Session not found' })
        return
      }

      invalidateSessionCache(data.session_token || undefined, userId)
      res.json({ success: true, message: 'Session signed out' })
    } catch (error) {
      console.error('[EssController.revokeMySession] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to revoke session' })
    }
  }

  /**
   * GET /api/ess/preferences & PUT /api/ess/preferences — stored in users.preferences JSONB
   */
  static async getPreferences(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }
      const { data, error } = await supabase
        .from('users')
        .select('preferences')
        .eq('id', userId)
        .single()
      if (error) throw error
      res.json({ success: true, data: data?.preferences || {} })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to load preferences' })
    }
  }

  static async updatePreferences(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { data: existing } = await supabase
        .from('users')
        .select('preferences')
        .eq('id', userId)
        .single()

      const currentPrefs = (existing?.preferences && typeof existing.preferences === 'object')
        ? (existing.preferences as Record<string, unknown>)
        : {}

      const nextPrefs = {
        ...currentPrefs,
        ...(req.body && typeof req.body === 'object' ? req.body : {}),
      }

      const { error } = await supabase
        .from('users')
        .update({ preferences: nextPrefs, updated_at: new Date().toISOString() })
        .eq('id', userId)
      if (error) throw error

      res.json({ success: true, data: nextPrefs })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to save preferences' })
    }
  }

  /**
   * GET /api/ess/consent & POST /api/ess/consent — DPDP privacy notice stored in policy_acknowledgements
   */
  static async getConsent(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const dpdp = await getOrgPortalSetting<{ enabled: boolean; notice_version: string; notice_text: string }>(
        organizationId,
        'dpdp_config'
      )
      const policyId = `dpdp:${dpdp.notice_version || '2026-1'}`
      const { data: ack } = await supabase
        .from('policy_acknowledgements')
        .select('acknowledged_at, metadata')
        .eq('organization_id', organizationId)
        .eq('user_id', userId)
        .eq('policy_id', policyId)
        .maybeSingle()

      res.json({
        success: true,
        data: {
          enabled: Boolean(dpdp.enabled),
          required: Boolean(dpdp.enabled) && !ack,
          version: dpdp.notice_version || '2026-1',
          notice_text: dpdp.notice_text || '',
          acknowledged_at: ack?.acknowledged_at || null,
        },
      })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to load privacy consent status' })
    }
  }

  static async acceptConsent(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const dpdp = await getOrgPortalSetting<{ enabled: boolean; notice_version: string; notice_text: string }>(
        organizationId,
        'dpdp_config'
      )
      const version = dpdp.notice_version || '2026-1'
      const policyId = `dpdp:${version}`
      const noticeSha = crypto.createHash('sha256').update(dpdp.notice_text || '').digest('hex')
      const nowIso = new Date().toISOString()

      const { error } = await supabase
        .from('policy_acknowledgements')
        .upsert(
          {
            organization_id: organizationId,
            policy_id: policyId,
            user_id: userId,
            acknowledged_at: nowIso,
            metadata: {
              kind: 'dpdp_consent',
              version,
              notice_sha256: noticeSha,
              ip_address: getClientIp(req),
              user_agent: String(req.headers['user-agent'] || '').slice(0, 300),
            },
          },
          { onConflict: 'policy_id,user_id' }
        )
      if (error) throw error

      res.json({ success: true, data: { version, acknowledged_at: nowIso } })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to record consent' })
    }
  }

  /**
   * GET /api/ess/my-data — DPDP personal data export (caller's own rows only)
   */
  static async getMyData(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const [userRes, attRes, leavesRes, balancesRes, docsRes, ticketsRes] = await Promise.all([
        supabase
          .from('users')
          .select('id, employee_id, name, email, phone, role, department, designation, date_of_joining, address, city, state, pincode, emergency_contact_name, emergency_contact_phone, emergency_contact_relation, bank_name, bank_ifsc, bank_account_number, pan_number, aadhaar_number, uan_number, esi_number, preferences, created_at')
          .eq('id', userId)
          .single(),
        supabase.from('attendance').select('date, check_in_time, check_out_time, total_work_hours, status, remarks').eq('user_id', userId).order('date', { ascending: false }).limit(365),
        supabase.from('leave_requests').select('start_date, end_date, total_days, reason, status, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(200),
        supabase.from('leave_balances').select('year, allocated_days, used_days, carried_forward_days, available_days, leave_types (name)').eq('user_id', userId),
        supabase.from('hrms_documents').select('title, document_type, file_name, file_size, created_at').eq('user_id', userId),
        supabase.from('support_tickets').select('ticket_number, subject, description, status, priority, tags, created_at').eq('created_by', userId).limit(200),
      ])

      const profileSafe = userRes.data ? {
        ...userRes.data,
        bank_account_number: maskValue(userRes.data.bank_account_number),
        aadhaar_number: maskValue(userRes.data.aadhaar_number),
        pan_number: maskValue(userRes.data.pan_number),
      } : null

      res.json({
        success: true,
        data: {
          exported_at: new Date().toISOString(),
          profile: profileSafe,
          attendance_last_year: attRes.data || [],
          leave_balances: balancesRes.data || [],
          leave_requests: leavesRes.data || [],
          documents: docsRes.data || [],
          tickets_and_requests: ticketsRes.data || [],
        },
      })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to export personal data' })
    }
  }

  /**
   * GET /api/ess/directory — privacy-safe colleague list (NEVER leaks bank/PAN/Aadhaar/password/salary/birth year)
   */
  static async getDirectory(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      if (!organizationId) {
        res.status(400).json({ success: false, error: 'Organization ID is required' })
        return
      }

      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, phone, role, designation, department, profile_image, status, employee_id, reporting_manager_id')
        .eq('organization_id', organizationId)
        .eq('status', 'active')
        .order('name', { ascending: true })

      if (error) throw error

      // Belt-and-suspenders strip
      const sanitized = (data || []).map((row) => {
        const clean: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(row)) {
          if (!SENSITIVE_USER_COLUMNS.has(k)) clean[k] = v
        }
        return clean
      })

      res.json({ success: true, data: sanitized })
    } catch (error) {
      console.error('[EssController.getDirectory] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to load company directory' })
    }
  }

  /**
   * GET /api/ess/profile-requests & POST /api/ess/profile-requests & POST /api/ess/profile-requests/:id/withdraw
   */
  static async getMyProfileRequests(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }
      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, ticket_number, subject, description, status, tags, attachments, created_at, updated_at, assigned_to, users:assigned_to (name)')
        .eq('created_by', userId)
        .contains('tags', ['ess', 'profile_change'])
        .order('created_at', { ascending: false })

      if (error) throw error
      res.json({
        success: true,
        data: (data || []).map((t) => ({
          ...t,
          meta: getEssMeta(t.attachments),
        })),
      })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to fetch profile change requests' })
    }
  }

  static async createProfileRequest(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { field, new_value, reason } = req.body || {}
      if (!field || !ALLOWED_PROFILE_CHANGE_FIELDS.has(String(field))) {
        res.status(400).json({ success: false, error: 'Unsupported or invalid field for change request.' })
        return
      }
      if (!String(new_value ?? '').trim() || !String(reason ?? '').trim()) {
        res.status(400).json({ success: false, error: 'Proposed new value and reason are required.' })
        return
      }

      const { data: me } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single()

      const oldValue = me ? (me as Record<string, unknown>)[String(field)] ?? '' : ''
      const assignedTo = await findAssignee(organizationId, userId, false)

      const { data, error } = await insertEssTicket({
        organizationId,
        createdBy: userId,
        assignedTo,
        subject: `Profile Change: ${String(field).replace(/_/g, ' ')}`,
        description: `Requested change for ${field}.\nCurrent: ${String(oldValue || '(empty)')}\nProposed: ${String(new_value).trim()}\nReason: ${String(reason).trim()}`,
        priority: 'medium',
        tags: ['ess', 'profile_change'],
        meta: {
          type: 'ess_meta',
          kind: 'profile_change',
          field: String(field),
          old_value: String(oldValue ?? ''),
          new_value: String(new_value).trim(),
          reason: String(reason).trim(),
        },
        deadlineHours: 72,
      })

      if (error) {
        res.status(500).json({ success: false, error })
        return
      }
      res.status(201).json({ success: true, data })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to submit profile change request' })
    }
  }

  /**
   * GET /api/ess/regularisations & POST /api/ess/regularisations
   */
  static async getMyRegularisations(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, ticket_number, subject, description, status, tags, attachments, created_at, updated_at, assigned_to, users:assigned_to (name)')
        .eq('created_by', userId)
        .contains('tags', ['ess', 'regularisation'])
        .order('created_at', { ascending: false })

      if (error) throw error
      res.json({
        success: true,
        data: (data || []).map((t) => ({
          ...t,
          meta: getEssMeta(t.attachments),
        })),
      })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to fetch regularisation requests' })
    }
  }

  static async createRegularisation(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { date, kind = 'MISSED_PUNCH', requested_in, requested_out, target_status = 'present', reason } = req.body || {}
      if (!date || !String(reason || '').trim()) {
        res.status(400).json({ success: false, error: 'Date and reason are required.' })
        return
      }
      if (String(date) > todayDateStr()) {
        res.status(400).json({ success: false, error: 'Cannot regularise a future date.' })
        return
      }

      const assignedTo = await findAssignee(organizationId, userId, true)
      const { data, error } = await insertEssTicket({
        organizationId,
        createdBy: userId,
        assignedTo,
        subject: `Attendance Regularisation (${date})`,
        description: `Kind: ${kind}\nDate: ${date}\nIn: ${requested_in || '—'} | Out: ${requested_out || '—'}\nStatus: ${target_status}\nReason: ${String(reason).trim()}`,
        priority: 'medium',
        tags: ['ess', 'regularisation'],
        meta: {
          type: 'ess_meta',
          kind: 'regularisation',
          date: String(date),
          reg_kind: String(kind),
          requested_in: requested_in ? String(requested_in) : null,
          requested_out: requested_out ? String(requested_out) : null,
          target_status: String(target_status),
          reason: String(reason).trim(),
        },
        deadlineHours: 48,
      })

      if (error) {
        res.status(500).json({ success: false, error })
        return
      }
      res.status(201).json({ success: true, data })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to submit regularisation request' })
    }
  }

  /**
   * POST /api/ess/requests/:id/withdraw — withdraw caller's own pending ESS ticket request
   */
  static async withdrawEssTicket(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const { id } = req.params
      if (!userId || !id) {
        res.status(400).json({ success: false, error: 'Request ID is required' })
        return
      }

      const { data: ticket, error: findErr } = await supabase
        .from('support_tickets')
        .select('id, created_by, status')
        .eq('id', id)
        .maybeSingle()

      if (findErr || !ticket) {
        res.status(404).json({ success: false, error: 'Request not found' })
        return
      }
      if (ticket.created_by !== userId) {
        res.status(403).json({ success: false, error: 'You can only withdraw your own requests.' })
        return
      }
      if (ticket.status !== 'pending') {
        res.status(400).json({ success: false, error: 'Only pending requests can be withdrawn.' })
        return
      }

      const { error } = await supabase
        .from('support_tickets')
        .update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', id)

      if (error) throw error
      res.json({ success: true, message: 'Request withdrawn' })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to withdraw request' })
    }
  }

  /**
   * GET /api/ess/roster — 5-week schedule built from working_day_plans, working_shifts, holidays, leave_requests
   */
  static async getRoster(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const startParam = typeof req.query.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.start)
        ? new Date(`${req.query.start}T00:00:00Z`)
        : new Date()
      // Snap to Monday of the week
      const dayOfWeek = startParam.getUTCDay()
      const diffToMonday = (dayOfWeek + 6) % 7
      const start = new Date(Date.UTC(startParam.getUTCFullYear(), startParam.getUTCMonth(), startParam.getUTCDate() - diffToMonday))
      const end = new Date(start.getTime() + 34 * 86400000) // 5 weeks = 35 days
      const startStr = start.toISOString().slice(0, 10)
      const endStr = end.toISOString().slice(0, 10)

      const [{ data: me }, { data: holidays }, { data: leaves }] = await Promise.all([
        supabase
          .from('users')
          .select('shift_id, working_day_plan_id, working_shifts:shift_id (shift_name, start_time, end_time), working_day_plans:working_day_plan_id (plan_name, working_days)')
          .eq('id', userId)
          .single(),
        supabase
          .from('holidays')
          .select('id, name, date, is_recurring')
          .eq('organization_id', organizationId),
        supabase
          .from('leave_requests')
          .select('start_date, end_date, leave_types (name)')
          .eq('user_id', userId)
          .eq('status', 'approved')
          .lte('start_date', endStr)
          .gte('end_date', startStr),
      ])

      const plan = Array.isArray(me?.working_day_plans) ? me?.working_day_plans[0] : me?.working_day_plans
      const shift = Array.isArray(me?.working_shifts) ? me?.working_shifts[0] : me?.working_shifts
      const workingDays: number[] = (plan as { working_days?: number[] } | null)?.working_days?.length
        ? ((plan as { working_days: number[] }).working_days)
        : [1, 2, 3, 4, 5, 6]

      const holidayMap = new Map(holidaysBetween(holidays || [], startStr, endStr).map((h) => [h.date, h]))

      const days: Array<{
        date: string
        weekday: number
        kind: 'SHIFT' | 'WEEKLY_OFF' | 'HOLIDAY' | 'LEAVE'
        label: string
        shift_time?: string
      }> = []

      for (let i = 0; i < 35; i++) {
        const d = new Date(start.getTime() + i * 86400000)
        const ds = d.toISOString().slice(0, 10)
        const wd = d.getUTCDay()
        const hol = holidayMap.get(ds)
        const lv = (leaves || []).find((l) => l.start_date <= ds && l.end_date >= ds)
        if (hol) {
          days.push({ date: ds, weekday: wd, kind: 'HOLIDAY', label: hol.name })
        } else if (lv) {
          const lt = Array.isArray(lv.leave_types) ? lv.leave_types[0] : lv.leave_types
          days.push({ date: ds, weekday: wd, kind: 'LEAVE', label: (lt as { name?: string } | null)?.name || 'Approved Leave' })
        } else if (!workingDays.includes(wd)) {
          days.push({ date: ds, weekday: wd, kind: 'WEEKLY_OFF', label: 'Weekly Off' })
        } else {
          const shiftObj = shift as { shift_name?: string; start_time?: string; end_time?: string } | null
          const entry: { date: string; weekday: number; kind: 'SHIFT'; label: string; shift_time?: string } = {
            date: ds,
            weekday: wd,
            kind: 'SHIFT',
            label: shiftObj?.shift_name || 'General Shift',
          }
          if (shiftObj?.start_time && shiftObj?.end_time) {
            entry.shift_time = `${shiftObj.start_time.slice(0, 5)} – ${shiftObj.end_time.slice(0, 5)}`
          }
          days.push(entry)
        }
      }

      res.json({
        success: true,
        data: {
          start: startStr,
          end: endStr,
          plan_name: (plan as { plan_name?: string } | null)?.plan_name || 'Default Schedule',
          days,
        },
      })
    } catch (error) {
      console.error('[EssController.getRoster] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to load shift roster' })
    }
  }

  /**
   * GET /api/ess/loans & POST /api/ess/loans/request
   */
  static async getMyLoans(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const [loansRes, requestsRes] = await Promise.all([
        supabase
          .from('employee_loans')
          .select('*, employee_loan_repayments (id, amount, repayment_date, notes)')
          .eq('employee_id', userId)
          .order('created_at', { ascending: false }),
        supabase
          .from('support_tickets')
          .select('id, ticket_number, subject, description, status, attachments, created_at')
          .eq('created_by', userId)
          .contains('tags', ['ess', 'loan_request'])
          .order('created_at', { ascending: false }),
      ])

      res.json({
        success: true,
        data: {
          loans: loansRes.data || [],
          requests: (requestsRes.data || []).map((r) => ({ ...r, meta: getEssMeta(r.attachments) })),
        },
      })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to load loans' })
    }
  }

  static async createLoanRequest(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { kind = 'ADVANCE', amount, tenure_months = 1, reason } = req.body || {}
      const numericAmount = Number(amount)
      const numericTenure = Math.max(1, Math.min(60, Number(tenure_months) || 1))
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || !String(reason || '').trim()) {
        res.status(400).json({ success: false, error: 'Valid amount and reason are required.' })
        return
      }

      const emi = Math.round((numericAmount / numericTenure) * 100) / 100
      const assignedTo = await findAssignee(organizationId, userId, false)

      const { data, error } = await insertEssTicket({
        organizationId,
        createdBy: userId,
        assignedTo,
        subject: `${kind === 'LOAN' ? 'Loan' : 'Salary Advance'} Request: ₹${numericAmount.toLocaleString('en-IN')}`,
        description: `Kind: ${kind}\nAmount: ₹${numericAmount.toLocaleString('en-IN')}\nTenure: ${numericTenure} month(s)\nEstimated EMI: ₹${emi.toLocaleString('en-IN')}\nReason: ${String(reason).trim()}`,
        priority: 'medium',
        tags: ['ess', 'loan_request'],
        meta: {
          type: 'ess_meta',
          kind: 'loan_request',
          loan_kind: kind === 'LOAN' ? 'LOAN' : 'ADVANCE',
          amount: numericAmount,
          tenure_months: numericTenure,
          estimated_emi: emi,
          reason: String(reason).trim(),
        },
        deadlineHours: 96,
      })

      if (error) {
        res.status(500).json({ success: false, error })
        return
      }
      res.status(201).json({ success: true, data })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to submit loan request' })
    }
  }

  /**
   * POST /api/ess/tickets — create Query / Grievance / POSH / DPDP data request ticket
   */
  static async createEssTicket(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const {
        subject,
        description,
        category = 'HR Query',
        priority = 'medium',
        ticket_kind = 'QUERY', // 'QUERY' | 'GRIEVANCE' | 'POSH' | 'DATA_REQUEST'
        anonymous = false,
      } = req.body || {}

      if (!String(subject || '').trim() || !String(description || '').trim()) {
        res.status(400).json({ success: false, error: 'Subject and description are required.' })
        return
      }

      const helpdeskCfg = await getOrgPortalSetting<{
        sla_hours: Record<string, number>
        allow_anonymous_grievance: boolean
        grievance_sla_hours: Record<string, number>
      }>(organizationId, 'helpdesk_notifications')

      const normalizedKind = String(ticket_kind).toUpperCase()
      const tags = ['ess']
      if (normalizedKind === 'GRIEVANCE') tags.push('grievance')
      else if (normalizedKind === 'POSH') tags.push('grievance', 'posh')
      else if (normalizedKind === 'DATA_REQUEST') tags.push('data_request')
      else tags.push('query')

      // Strictly route grievances/POSH/data requests to HR/org admin (NEVER line manager!)
      const assignedTo = await findAssignee(organizationId, userId, false)
      const safePriority = (['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium') as
        | 'low'
        | 'medium'
        | 'high'
        | 'urgent'

      const slaHours =
        normalizedKind === 'GRIEVANCE' || normalizedKind === 'POSH'
          ? helpdeskCfg.grievance_sla_hours?.received || 24
          : helpdeskCfg.sla_hours?.[safePriority] || 24

      const { data, error } = await insertEssTicket({
        organizationId,
        createdBy: userId,
        assignedTo,
        subject: String(subject).trim(),
        description: String(description).trim(),
        priority: safePriority,
        tags,
        meta: {
          type: 'ess_meta',
          kind: normalizedKind.toLowerCase(),
          category: String(category),
          anonymous: Boolean(anonymous && helpdeskCfg.allow_anonymous_grievance !== false),
          is_posh: normalizedKind === 'POSH',
          grievance_stage: normalizedKind === 'GRIEVANCE' || normalizedKind === 'POSH' ? 'RECEIVED' : null,
        },
        deadlineHours: slaHours,
      })

      if (error) {
        res.status(500).json({ success: false, error })
        return
      }
      res.status(201).json({ success: true, data })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to create ticket' })
    }
  }

  /**
   * POST /api/ess/tickets/:id/stage — update grievance stage
   * Employees may only confirm SATISFIED from RESOLUTION. HR/Admin advance stages.
   */
  static async updateGrievanceStage(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const userRole = req.userRole || req.user?.role
      const { id } = req.params
      const { stage } = req.body || {}
      const validStages = ['RECEIVED', 'INVESTIGATION', 'RESOLUTION', 'SATISFIED']
      if (!userId || !id || !validStages.includes(String(stage))) {
        res.status(400).json({ success: false, error: 'Valid grievance stage is required.' })
        return
      }

      const { data: ticket, error: fetchErr } = await supabase
        .from('support_tickets')
        .select('id, created_by, organization_id, tags, attachments')
        .eq('id', id)
        .maybeSingle()

      if (fetchErr || !ticket) {
        res.status(404).json({ success: false, error: 'Ticket not found' })
        return
      }

      const isAdmin = isAdminOrHrRole(userRole) && (ticket.organization_id === resolveOrgId(req) || userRole === 'administrator')
      const isOwner = ticket.created_by === userId
      if (!isAdmin && !(isOwner && stage === 'SATISFIED')) {
        res.status(403).json({ success: false, error: 'Not authorized to change this stage.' })
        return
      }

      const currentAttachments = Array.isArray(ticket.attachments) ? [...ticket.attachments] : []
      const metaIdx = currentAttachments.findIndex(
        (a) => a && typeof a === 'object' && (a as Record<string, unknown>).type === 'ess_meta'
      )
      const nextMeta: EssMeta =
        metaIdx >= 0
          ? { ...(currentAttachments[metaIdx] as EssMeta), grievance_stage: String(stage) }
          : { type: 'ess_meta', kind: 'grievance', grievance_stage: String(stage) }
      if (metaIdx >= 0) currentAttachments[metaIdx] = nextMeta
      else currentAttachments.push(nextMeta)

      const nextStatus = stage === 'SATISFIED' ? 'resolved' : stage === 'INVESTIGATION' ? 'in_progress' : 'in_progress'
      const { error } = await supabase
        .from('support_tickets')
        .update({
          attachments: currentAttachments,
          status: nextStatus,
          ...(stage === 'SATISFIED' ? { resolved_at: new Date().toISOString() } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)

      if (error) throw error
      res.json({ success: true, data: { id, stage, status: nextStatus } })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to update grievance stage' })
    }
  }

  /**
   * GET /api/ess/offboarding & POST /api/ess/resignation
   */
  static async getMyOffboarding(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }
      const { data, error } = await supabase
        .from('employee_offboarding')
        .select('*, offboarding_checklists:checklist_template_id (name, items), hr:assigned_hr_id (name, email)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (error) throw error
      res.json({ success: true, data: data || null })
    } catch (error) {
      res.status(500).json({ success: false, error: 'Failed to load resignation status' })
    }
  }

  static async submitResignation(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const { exit_date, exit_reason, comments } = req.body || {}
      if (!exit_date || !String(exit_reason || '').trim()) {
        res.status(400).json({ success: false, error: 'Proposed last working day and exit reason are required.' })
        return
      }

      // Check existing active offboarding
      const { data: existing } = await supabase
        .from('employee_offboarding')
        .select('id, status')
        .eq('user_id', userId)
        .in('status', ['pending', 'in_progress'])
        .maybeSingle()

      if (existing) {
        res.status(409).json({ success: false, error: 'You already have an active resignation/offboarding request.' })
        return
      }

      // Pick default org offboarding checklist template if present
      const { data: checklist } = await supabase
        .from('offboarding_checklists')
        .select('id')
        .eq('organization_id', organizationId)
        .order('is_default', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (!checklist?.id) {
        // Fallback: log resignation as an HR ticket if no checklist template exists yet
        const assignedTo = await findAssignee(organizationId, userId, false)
        const { data: ticket, error: tErr } = await insertEssTicket({
          organizationId,
          createdBy: userId,
          assignedTo,
          subject: `Resignation Notice (Proposed LWD: ${exit_date})`,
          description: `Reason: ${String(exit_reason).trim()}\nComments: ${String(comments || '').trim() || '—'}`,
          priority: 'high',
          tags: ['ess', 'resignation'],
          meta: {
            type: 'ess_meta',
            kind: 'resignation',
            exit_date: String(exit_date),
            exit_reason: String(exit_reason).trim(),
            comments: String(comments || '').trim(),
          },
          deadlineHours: 48,
        })
        if (tErr) {
          res.status(500).json({ success: false, error: tErr })
          return
        }
        res.status(201).json({ success: true, mode: 'ticket', data: ticket })
        return
      }

      const assignedHrId = await findAssignee(organizationId, userId, false)
      const { data, error } = await supabase
        .from('employee_offboarding')
        .insert({
          user_id: userId,
          checklist_template_id: checklist.id,
          status: 'pending',
          exit_date: new Date(`${String(exit_date)}T00:00:00Z`).toISOString(),
          exit_reason: String(exit_reason).trim(),
          assigned_hr_id: assignedHrId,
          progress: { comments: String(comments || '').trim(), initiated_by_employee: true },
        })
        .select()
        .single()

      if (error) throw error
      res.status(201).json({ success: true, mode: 'offboarding', data })
    } catch (error) {
      console.error('[EssController.submitResignation] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to submit resignation' })
    }
  }

  /**
   * GET /api/ess/team — manager / HR live team overview
   */
  static async getTeamOverview(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const teamIds = await getTeamMemberIds(organizationId, userId, userRole)
      if (teamIds.length === 0) {
        res.json({ success: true, data: { members: [], away_upcoming: [] } })
        return
      }

      const today = todayDateStr()
      const twoWeeksOut = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)

      const [membersRes, todayAttRes, leavesRes] = await Promise.all([
        supabase
          .from('users')
          .select('id, name, email, phone, designation, department, profile_image, employee_id, role')
          .in('id', teamIds)
          .order('name'),
        supabase
          .from('attendance')
          .select('user_id, check_in_time, check_out_time, total_work_hours, status, location, remarks')
          .in('user_id', teamIds)
          .eq('date', today),
        supabase
          .from('leave_requests')
          .select('id, user_id, start_date, end_date, total_days, status, leave_types (name), users:user_id (name)')
          .in('user_id', teamIds)
          .eq('status', 'approved')
          .lte('start_date', twoWeeksOut)
          .gte('end_date', today),
      ])

      const attMap = new Map<string, Record<string, unknown>>()
      for (const a of todayAttRes.data || []) {
        attMap.set(a.user_id, a as Record<string, unknown>)
      }

      const members = (membersRes.data || []).map((m) => ({
        ...m,
        today_attendance: attMap.get(m.id) || null,
        on_leave_today: (leavesRes.data || []).some(
          (l) => l.user_id === m.id && l.start_date <= today && l.end_date >= today
        ),
      }))

      res.json({
        success: true,
        data: {
          members,
          away_upcoming: leavesRes.data || [],
        },
      })
    } catch (error) {
      console.error('[EssController.getTeamOverview] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to load team overview' })
    }
  }

  /**
   * GET /api/ess/approvals — unified manager/HR approvals inbox (SoD: never includes caller's own requests)
   */
  static async getApprovalsInbox(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role
      if (!userId || !organizationId) {
        res.status(401).json({ success: false, error: 'Unauthorized' })
        return
      }

      const isAdmin = isAdminOrHrRole(userRole)
      const teamIds = await getTeamMemberIds(organizationId, userId, userRole)

      const leavesQuery =
        teamIds.length > 0
          ? supabase
              .from('leave_requests')
              .select('id, user_id, start_date, end_date, total_days, reason, status, created_at, leave_types (name), users:user_id (name, designation, department)')
              .in('user_id', teamIds)
              .eq('status', 'pending')
              .neq('user_id', userId)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] as Record<string, unknown>[] })

      let ticketQuery = supabase
        .from('support_tickets')
        .select('id, ticket_number, subject, description, status, priority, tags, attachments, created_by, assigned_to, created_at, users:created_by (name, designation, department)')
        .eq('organization_id', organizationId)
        .eq('status', 'pending')
        .neq('created_by', userId)
        .contains('tags', ['ess'])
        .order('created_at', { ascending: false })

      if (!isAdmin) {
        ticketQuery = ticketQuery.eq('assigned_to', userId)
      }

      const [leavesRes, ticketsRes] = await Promise.all([leavesQuery, ticketQuery])

      const items: Array<Record<string, unknown>> = []

      for (const lv of (leavesRes.data || []) as Array<Record<string, unknown>>) {
        const lt = Array.isArray(lv.leave_types) ? lv.leave_types[0] : lv.leave_types
        const u = Array.isArray(lv.users) ? lv.users[0] : lv.users
        items.push({
          id: lv.id,
          kind: 'leave',
          reference: `LV-${String(lv.id).slice(0, 6).toUpperCase()}`,
          title: `${(lt as { name?: string } | null)?.name || 'Leave'} (${lv.total_days}d)`,
          requester_id: lv.user_id,
          requester_name: (u as { name?: string } | null)?.name || 'Employee',
          requester_dept: (u as { department?: string } | null)?.department || '',
          summary: `${lv.start_date} to ${lv.end_date}`,
          reason: lv.reason,
          created_at: lv.created_at,
          meta: lv,
        })
      }

      for (const tk of (ticketsRes.data || []) as Array<Record<string, unknown>>) {
        const tags = Array.isArray(tk.tags) ? (tk.tags as string[]) : []
        // Strictly hide POSH tickets from non-admin/HR line managers
        if (tags.includes('posh') && !isAdmin) continue
        if (tags.includes('query') || tags.includes('grievance') || tags.includes('data_request')) continue
        const kind = tags.includes('regularisation')
          ? 'regularisation'
          : tags.includes('profile_change')
          ? 'profile_change'
          : tags.includes('loan_request')
          ? 'loan_request'
          : tags.includes('resignation')
          ? 'resignation'
          : null
        if (!kind) continue
        const u = Array.isArray(tk.users) ? tk.users[0] : tk.users
        const meta = getEssMeta(tk.attachments)
        items.push({
          id: tk.id,
          kind,
          reference: tk.ticket_number,
          title: tk.subject,
          requester_id: tk.created_by,
          requester_name: (u as { name?: string } | null)?.name || 'Employee',
          requester_dept: (u as { department?: string } | null)?.department || '',
          summary: tk.description,
          reason: (meta?.reason as string) || tk.description,
          created_at: tk.created_at,
          meta,
        })
      }

      items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
      res.json({ success: true, data: items })
    } catch (error) {
      console.error('[EssController.getApprovalsInbox] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to load approvals inbox' })
    }
  }

  /**
   * POST /api/ess/approvals/:kind/:id/decision — approve/reject with Segregation of Duties
   */
  static async decideApproval(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role
      const { kind, id } = req.params
      const { decision, note = '' } = req.body || {}

      if (!userId || !organizationId || !id || !['approve', 'reject'].includes(String(decision))) {
        res.status(400).json({ success: false, error: 'Valid kind, id, and decision (approve|reject) are required.' })
        return
      }

      const isAdmin = isAdminOrHrRole(userRole)
      const teamIds = await getTeamMemberIds(organizationId, userId, userRole)

      if (kind === 'leave') {
        const { data: lv } = await supabase
          .from('leave_requests')
          .select('id, user_id, status')
          .eq('id', id)
          .maybeSingle()

        if (!lv) {
          res.status(404).json({ success: false, error: 'Leave request not found' })
          return
        }
        if (lv.user_id === userId) {
          res.status(403).json({ success: false, error: 'Segregation of Duties: you cannot approve your own request.' })
          return
        }
        if (!isAdmin && !teamIds.includes(lv.user_id)) {
          res.status(403).json({ success: false, error: 'You are not authorized to decide this leave request.' })
          return
        }

        const nextStatus = decision === 'approve' ? 'approved' : 'rejected'
        const { error } = await supabase
          .from('leave_requests')
          .update({
            status: nextStatus,
            approved_by: userId,
            approved_at: new Date().toISOString(),
            rejection_reason: decision === 'reject' ? String(note || 'Rejected') : null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', id)
        if (error) throw error
        res.json({ success: true, status: nextStatus })
        return
      }

      // Ticket-backed ESS approvals: regularisation, profile_change, loan_request, resignation
      const { data: ticket } = await supabase
        .from('support_tickets')
        .select('*')
        .eq('id', id)
        .eq('organization_id', organizationId)
        .maybeSingle()

      if (!ticket) {
        res.status(404).json({ success: false, error: 'Request not found' })
        return
      }
      if (ticket.created_by === userId) {
        res.status(403).json({ success: false, error: 'Segregation of Duties: you cannot approve your own request.' })
        return
      }
      if (!isAdmin && ticket.assigned_to !== userId && !teamIds.includes(ticket.created_by)) {
        res.status(403).json({ success: false, error: 'You are not authorized to decide this request.' })
        return
      }

      const meta = getEssMeta(ticket.attachments)
      const nowIso = new Date().toISOString()

      if (decision === 'approve' && meta) {
        if (kind === 'profile_change' && meta.field && ALLOWED_PROFILE_CHANGE_FIELDS.has(String(meta.field))) {
          if (!isAdmin) {
            res.status(403).json({ success: false, error: 'Only HR or Admin can finalize profile identity/financial changes.' })
            return
          }
          await supabase
            .from('users')
            .update({ [String(meta.field)]: meta.new_value, updated_at: nowIso })
            .eq('id', ticket.created_by)
        }

        if (kind === 'regularisation' && meta.date) {
          const regDate = String(meta.date)
          // The person types Indian times. A clock-out not later than the clock-in is the next morning.
          const checkIn = indiaInstant(regDate, String(meta.requested_in || '09:30'))
          const checkInIso = checkIn.toISOString()
          const checkOutIso = meta.requested_out ? clockOutInstant(regDate, checkIn, String(meta.requested_out)).toISOString() : null
          const worked = checkOutIso ? countWorkedHours(checkInIso, checkOutIso) : null
          await supabase
            .from('attendance')
            .upsert(
              {
                user_id: ticket.created_by,
                date: regDate,
                check_in_time: checkInIso,
                check_out_time: checkOutIso,
                total_work_hours: worked,
                status: String(meta.target_status || 'present'),
                attendance_source: 'manual',
                remarks: `Regularised (${ticket.ticket_number}): ${String(meta.reason || '')}`,
                updated_at: nowIso,
              },
              { onConflict: 'user_id,date' }
            )
        }

        if (kind === 'loan_request' && isAdmin) {
          const amount = Number(meta.amount || 0)
          const tenure = Math.max(1, Number(meta.tenure_months || 1))
          const emi = Math.round((amount / tenure) * 100) / 100
          const nowDate = new Date()
          await supabase.from('employee_loans').insert({
            organization_id: organizationId,
            employee_id: ticket.created_by,
            principal: amount,
            emi,
            start_month: nowDate.getMonth() + 1,
            start_year: nowDate.getFullYear(),
            outstanding: amount,
            status: 'active',
            reason: String(meta.reason || `Approved via ${ticket.ticket_number}`),
          })
        }
      }

      const nextStatus = decision === 'approve' ? 'resolved' : 'cancelled'
      await supabase
        .from('support_tickets')
        .update({
          status: nextStatus,
          resolved_at: decision === 'approve' ? nowIso : null,
          updated_at: nowIso,
        })
        .eq('id', id)

      await supabase.from('support_ticket_messages').insert({
        ticket_id: id,
        user_id: userId,
        message: `${decision === 'approve' ? 'Approved' : 'Rejected'}${note ? `: ${String(note).trim()}` : ''}`,
        is_internal: false,
      })

      res.json({ success: true, status: nextStatus })
    } catch (error) {
      console.error('[EssController.decideApproval] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to process approval decision' })
    }
  }

  /**
   * GET /api/ess/usage — HR/Admin portal usage analytics from user_sessions + user_activity_logs
   */
  static async getUsageReport(req: CustomRequest, res: Response): Promise<void> {
    try {
      const organizationId = resolveOrgId(req)
      const userRole = req.userRole || req.user?.role
      if (!organizationId || !isAdminOrHrRole(userRole)) {
        res.status(403).json({ success: false, error: 'Admin or HR permission required.' })
        return
      }

      const days = Math.min(90, Math.max(1, parseInt(String(req.query.days || '30'), 10) || 30))
      const sinceIso = new Date(Date.now() - days * 86400000).toISOString()

      const { data: orgUsers } = await supabase
        .from('users')
        .select('id')
        .eq('organization_id', organizationId)
      const userIds = (orgUsers || []).map((u) => u.id)
      if (userIds.length === 0) {
        res.json({
          success: true,
          data: { total_sessions: 0, unique_active_users: 0, devices: {}, daily_active: [], recent_sessions: [] },
        })
        return
      }

      const { data: sessions } = await supabase
        .from('user_sessions')
        .select('id, user_id, device, browser, os, is_active, login_at, last_activity_at')
        .in('user_id', userIds)
        .gte('login_at', sinceIso)
        .order('login_at', { ascending: false })
        .limit(500)

      const rows = sessions || []
      const devices: Record<string, number> = {}
      const uniqueUsers = new Set<string>()
      const dailyMap = new Map<string, Set<string>>()

      for (const s of rows) {
        uniqueUsers.add(s.user_id)
        const dev = String(s.device || 'Desktop')
        devices[dev] = (devices[dev] || 0) + 1
        const day = String(s.login_at || '').slice(0, 10)
        if (day) {
          if (!dailyMap.has(day)) dailyMap.set(day, new Set())
          dailyMap.get(day)?.add(s.user_id)
        }
      }

      const dailyActive = Array.from(dailyMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, set]) => ({ date, users: set.size }))

      res.json({
        success: true,
        data: {
          days,
          total_sessions: rows.length,
          unique_active_users: uniqueUsers.size,
          devices,
          daily_active: dailyActive,
          active_now: rows.filter((r) => r.is_active).length,
        },
      })
    } catch (error) {
      console.error('[EssController.getUsageReport] Error:', error)
      res.status(500).json({ success: false, error: 'Failed to generate usage report' })
    }
  }
}
