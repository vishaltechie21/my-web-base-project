import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import { EssService } from '../api/essService'
import { StatCardRow } from '@shared/components/StatCards'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import { Button, Modal, Textarea } from '@shared/components/ui'
import { toast } from 'sonner'

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function getBrowserLocation(): Promise<{ latitude: number; longitude: number; accuracy: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
    )
  })
}

export default function MyHome() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: profile } = useProfile()
  const { data: portalSettings } = usePortalSettings()

  const [currentTime, setCurrentTime] = useState(new Date())
  const [punchLoading, setPunchLoading] = useState(false)
  const [showPayslipAmount, setShowPayslipAmount] = useState(false)
  const [reasonModalOpen, setReasonModalOpen] = useState(false)
  const [outsideReason, setOutsideReason] = useState('')
  const [pendingCoords, setPendingCoords] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null)
  const [acceptingConsent, setAcceptingConsent] = useState(false)

  const { data: home, isLoading, error } = useQuery({
    queryKey: ['ess-home', profile?.id],
    queryFn: () => EssService.getHome(),
    enabled: Boolean(profile?.id),
    refetchInterval: 60000,
  })

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Auto re-mask payslip net pay after 15 seconds
  useEffect(() => {
    if (!showPayslipAmount) return
    const t = setTimeout(() => setShowPayslipAmount(false), 15000)
    return () => clearTimeout(t)
  }, [showPayslipAmount])

  const widgets = portalSettings?.dashboard_widgets || {
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true,
    show_latest_payslip: true,
  }
  const modules = portalSettings?.modules_access
  const geofenceEnabled = Boolean(portalSettings?.punch_geofence?.enabled)

  const today = home?.today || null
  const isClockedIn = Boolean(today && !today.check_out_time)
  const isCompleted = Boolean(today && today.check_out_time)
  const clockInLabel = today?.check_in_time
    ? new Date(today.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null
  const clockOutLabel = today?.check_out_time
    ? new Date(today.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null

  const submitPunch = async (coords?: { latitude: number; longitude: number; accuracy: number } | null, reason?: string) => {
    setPunchLoading(true)
    try {
      const action = isClockedIn ? 'out' : 'in'
      await EssService.punch({
        action,
        ...(coords || {}),
        ...(reason ? { outside_reason: reason } : {}),
      })
      toast.success(action === 'in' ? 'Clocked in successfully' : 'Clocked out successfully')
      setReasonModalOpen(false)
      setOutsideReason('')
      setPendingCoords(null)
      await queryClient.invalidateQueries({ queryKey: ['ess-home'] })
      await queryClient.invalidateQueries({ queryKey: ['my-attendance'] })
    } catch (err) {
      const e = err as Error & { requires_reason?: boolean; distance_meters?: number }
      if (e.requires_reason) {
        setPendingCoords(coords || null)
        setReasonModalOpen(true)
        toast.warning(e.message)
      } else {
        toast.error(e.message || 'Failed to record attendance punch')
      }
    } finally {
      setPunchLoading(false)
    }
  }

  const handlePunchClick = async () => {
    const coords = geofenceEnabled ? await getBrowserLocation() : null
    await submitPunch(coords)
  }

  const handleAcceptConsent = async () => {
    setAcceptingConsent(true)
    try {
      await EssService.acceptConsent()
      toast.success('Privacy notice accepted')
      await queryClient.invalidateQueries({ queryKey: ['ess-home'] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record consent')
    } finally {
      setAcceptingConsent(false)
    }
  }

  const totalAvailableLeaves = (home?.leave_balances || []).reduce(
    (sum, b) => sum + (Number(b.available_days) || 0),
    0
  )

  const welcomeMessage =
    portalSettings?.general_branding?.welcome_message ||
    'Welcome to your employee self-service workspace.'

  const quickActions = [
    { key: 'attendance', show: modules?.attendance !== false, label: 'Attendance', desc: 'Calendar & regularise', icon: 'fa-calendar-check', color: 'bg-primary-50 text-primary-600', to: '/hrms/me/attendance' },
    { key: 'leaves', show: modules?.leaves !== false, label: 'Apply Leave', desc: 'Balances & requests', icon: 'fa-calendar-plus', color: 'bg-emerald-50 text-emerald-600', to: '/hrms/me/leaves' },
    { key: 'payslips', show: modules?.payslips !== false, label: 'My Pay', desc: 'Payslips & loans', icon: 'fa-file-invoice-dollar', color: 'bg-blue-50 text-blue-600', to: '/hrms/me/pay' },
    { key: 'helpdesk', show: modules?.helpdesk !== false, label: 'Helpdesk', desc: 'Query & grievance', icon: 'fa-headset', color: 'bg-amber-50 text-amber-600', to: '/hrms/me/helpdesk' },
    { key: 'documents', show: modules?.documents !== false, label: 'My Documents', desc: 'Letters & proofs', icon: 'fa-folder-open', color: 'bg-indigo-50 text-indigo-600', to: '/hrms/me/documents' },
    { key: 'directory', show: modules?.directory !== false, label: 'Directory', desc: 'Find colleagues', icon: 'fa-address-book', color: 'bg-purple-50 text-purple-600', to: '/hrms/me/directory' },
  ].filter((q) => q.show)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Portal Home"
        subtitle="Employee self-service dashboard and daily activity overview."
        icon="fas fa-home"
      />

      {error && (
        <div className="p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
          <i className="fa-solid fa-triangle-exclamation" />
          <span>{error instanceof Error ? error.message : 'Unable to load dashboard data.'}</span>
        </div>
      )}

      {/* Action Alerts */}
      {((home?.pending_policies_count || 0) > 0 || (home?.pending_approvals?.total || 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(home?.pending_approvals?.total || 0) > 0 && (
            <button
              type="button"
              onClick={() => navigate('/hrms/me/approvals')}
              className="flex items-center justify-between p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 text-left hover:bg-amber-50 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center text-xs">
                  <i className="fa-solid fa-inbox" />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-900">
                    {home?.pending_approvals.total} Pending Approval{(home?.pending_approvals.total || 0) > 1 ? 's' : ''}
                  </p>
                  <p className="text-[11px] text-neutral-600">
                    {home?.pending_approvals.leaves || 0} leave • {home?.pending_approvals.regularisations || 0} regularisation • {home?.pending_approvals.profile_changes || 0} profile • {home?.pending_approvals.loan_requests || 0} loan
                  </p>
                </div>
              </div>
              <i className="fa-solid fa-chevron-right text-xs text-amber-700" />
            </button>
          )}
          {(home?.pending_policies_count || 0) > 0 && (
            <button
              type="button"
              onClick={() => navigate('/hrms/me/policies')}
              className="flex items-center justify-between p-3.5 rounded-xl border border-primary-200 bg-primary-50/70 text-left hover:bg-primary-50 transition cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary-600 text-white flex items-center justify-center text-xs">
                  <i className="fa-solid fa-file-signature" />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-900">
                    {home?.pending_policies_count} Mandatory Polic{home?.pending_policies_count === 1 ? 'y' : 'ies'} Pending Sign-off
                  </p>
                  <p className="text-[11px] text-neutral-600">Please review and acknowledge to stay compliant.</p>
                </div>
              </div>
              <i className="fa-solid fa-chevron-right text-xs text-primary-700" />
            </button>
          )}
        </div>
      )}

      {/* Greeting Hero + Single Server-Backed Punch Control */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary-500/10 via-primary-50/40 to-white p-5 sm:p-6 border border-primary-500/20 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-primary-700">
              {currentTime.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-neutral-900 tracking-tight">
              {getGreeting()}, {profile?.name?.split(' ')[0] || 'Employee'}
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 max-w-xl leading-relaxed">
              {profile?.designation ? `${profile.designation} • ` : ''}
              {welcomeMessage}
            </p>
          </div>

          <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-sm flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-sm sm:text-base font-black font-mono text-neutral-900 leading-none">
                {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
              <div className="text-[11px] font-medium mt-1">
                {isClockedIn ? (
                  <span className="text-emerald-600 font-bold inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    In: {clockInLabel}
                  </span>
                ) : isCompleted ? (
                  <span className="text-neutral-500">
                    {clockInLabel} – {clockOutLabel} ({Number(today?.total_work_hours || 0).toFixed(1)}h)
                  </span>
                ) : (
                  <span className="text-neutral-400">Not punched in today</span>
                )}
              </div>
            </div>

            {modules?.attendance !== false && (
              <button
                type="button"
                onClick={handlePunchClick}
                disabled={punchLoading || isLoading}
                className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
                  isClockedIn ? 'bg-amber-600 hover:bg-amber-700' : 'bg-primary-600 hover:bg-primary-700'
                }`}
              >
                {punchLoading ? (
                  <i className="fa-solid fa-circle-notch fa-spin text-xs" />
                ) : (
                  <i className={`fa-solid ${isClockedIn ? 'fa-arrow-right-from-bracket' : 'fa-arrow-right-to-bracket'}`} />
                )}
                <span>{isClockedIn ? 'Clock Out' : isCompleted ? 'Clocked Out' : 'Clock In'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live KPI Cards */}
      <StatCardRow
        items={[
          {
            key: 'today-status',
            title: "Month Attendance",
            value: isLoading ? '—' : `${home?.month_summary.present ?? 0} days`,
            icon: 'fa-solid fa-user-clock',
            variant: 'success',
            subtext: `${home?.month_summary.total_hours ?? 0} hrs logged • ${home?.month_summary.absent ?? 0} absent`,
            onClick: () => navigate('/hrms/me/attendance'),
          },
          {
            key: 'leave-balance',
            title: 'Available Leave',
            value: isLoading ? '—' : `${totalAvailableLeaves} days`,
            icon: 'fa-solid fa-calendar-check',
            variant: 'info',
            subtext: `${(home?.leave_balances || []).length} leave types allocated`,
            onClick: () => navigate('/hrms/me/leaves'),
          },
          {
            key: 'my-tasks',
            title: 'Open Tasks',
            value: isLoading ? '—' : home?.tasks_summary.open ?? 0,
            icon: 'fa-solid fa-list-check',
            variant: (home?.tasks_summary.overdue || 0) > 0 ? 'warning' : 'primary',
            subtext: `${home?.tasks_summary.overdue ?? 0} overdue`,
            onClick: () => navigate('/hrms/tasks'),
          },
          {
            key: 'helpdesk-support',
            title: 'Open Requests',
            value: isLoading ? '—' : home?.open_tickets_count ?? 0,
            icon: 'fa-solid fa-headset',
            variant: (home?.open_tickets_count || 0) > 0 ? 'warning' : 'info',
            subtext: 'Tickets & ESS requests',
            onClick: () => navigate('/hrms/me/requests'),
          },
        ]}
      />

      {/* Quick Actions */}
      {widgets.show_quick_links && quickActions.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickActions.map((qa) => (
            <button
              key={qa.key}
              type="button"
              onClick={() => navigate(qa.to)}
              className="flex flex-col items-start gap-2 p-3.5 bg-white rounded-xl border border-neutral-200/80 hover:border-primary-500/40 hover:shadow-2xs transition-all text-left cursor-pointer group"
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm group-hover:scale-105 transition-transform ${qa.color}`}>
                <i className={`fa-solid ${qa.icon}`} />
              </div>
              <div className="min-w-0 w-full">
                <div className="text-xs font-bold text-neutral-800 truncate">{qa.label}</div>
                <p className="text-[10px] text-neutral-400 truncate">{qa.desc}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Middle Row: Leave Balances + Latest Payslip (Masked) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-neutral-200/80 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
              <i className="fa-solid fa-calendar-days text-primary-600" />
              <span>Leave Balances</span>
            </h3>
            <button
              type="button"
              onClick={() => navigate('/hrms/me/leaves')}
              className="text-xs font-semibold text-primary-600 hover:underline cursor-pointer"
            >
              Apply leave →
            </button>
          </div>
          {(home?.leave_balances || []).length === 0 ? (
            <p className="text-xs text-neutral-500 py-4">No leave balances initialized for this year yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {home?.leave_balances.map((b) => (
                <div key={b.id} className="p-3 rounded-xl bg-neutral-50 border border-neutral-200/60">
                  <p className="text-[11px] font-semibold text-neutral-500 truncate">{b.leave_types?.name || 'Leave'}</p>
                  <p className="text-lg font-black text-neutral-900 mt-0.5">{b.available_days}</p>
                  <p className="text-[10px] text-neutral-400">
                    Used {b.used_days} of {b.allocated_days + b.carried_forward_days}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Recent Leaves */}
          {(home?.recent_leaves || []).length > 0 && (
            <div className="pt-3 border-t border-neutral-100 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">Recent Leave Requests</p>
              <div className="divide-y divide-neutral-100">
                {home?.recent_leaves.slice(0, 4).map((lv) => (
                  <div key={lv.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-neutral-800 truncate">{lv.leave_types?.name || 'Leave'} ({lv.total_days}d)</p>
                      <p className="text-[11px] text-neutral-400 font-mono">{lv.start_date} → {lv.end_date}</p>
                    </div>
                    <StatusBadge
                      label={lv.status.toUpperCase()}
                      tone={lv.status === 'approved' ? 'teal' : lv.status === 'pending' ? 'amber' : lv.status === 'rejected' ? 'rose' : 'neutral'}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Latest Payslip Card (masked by default, tap to reveal 15s) */}
        {widgets.show_latest_payslip !== false && modules?.payslips !== false && (
          <div className="bg-white p-5 rounded-2xl border border-neutral-200/80 shadow-2xs flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <i className="fa-solid fa-wallet text-primary-600" />
                  <span>Latest Payslip</span>
                </h3>
                {home?.latest_payslip && (
                  <StatusBadge
                    label={`${MONTH_SHORT[(home.latest_payslip.month || 1) - 1]} ${home.latest_payslip.year}`}
                    tone="teal"
                  />
                )}
              </div>

              {home?.latest_payslip ? (
                <>
                  <div className="p-4 rounded-xl bg-primary-50/50 border border-primary-100">
                    <p className="text-[11px] font-semibold text-primary-800">Net Pay</p>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-2xl font-black font-mono text-neutral-900">
                        {showPayslipAmount
                          ? `₹${Math.round(home.latest_payslip.net_pay).toLocaleString('en-IN')}`
                          : '₹ ••••••'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowPayslipAmount((v) => !v)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-primary-200 text-[11px] font-semibold text-primary-700 hover:bg-primary-50 cursor-pointer"
                      >
                        {showPayslipAmount ? 'Hide' : 'Reveal'}
                      </button>
                    </div>
                    <p className="text-[10px] text-neutral-500 mt-1">
                      {home.latest_payslip.paid_days} paid days • Auto-hides in 15s
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-xs text-neutral-500 py-4">No released payslip available yet.</p>
              )}
            </div>

            <Button size="sm" variant="secondary" onClick={() => navigate('/hrms/me/pay')} className="w-full">
              Open My Pay & Loans
            </Button>
          </div>
        )}
      </div>

      {/* Bottom Row: Announcements + Upcoming Holidays + Privacy-Safe Celebrations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-neutral-200/80 shadow-2xs space-y-3">
          <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
            <i className="fa-solid fa-bullhorn text-primary-600" />
            <span>Announcements</span>
          </h3>
          {(home?.announcements || []).length === 0 ? (
            <p className="text-xs text-neutral-500 py-4">No active company announcements.</p>
          ) : (
            <div className="space-y-2.5">
              {home?.announcements.map((a) => (
                <div key={a.id} className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200/60 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-neutral-900">{a.title}</p>
                    <StatusBadge
                      label={a.priority.toUpperCase()}
                      tone={a.priority === 'high' ? 'rose' : a.priority === 'medium' ? 'amber' : 'neutral'}
                    />
                  </div>
                  <p className="text-xs text-neutral-600 leading-relaxed line-clamp-2">{a.content}</p>
                  <p className="text-[10px] text-neutral-400">{new Date(a.created_at).toLocaleDateString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {widgets.show_holidays !== false && (
            <div className="bg-white p-5 rounded-2xl border border-neutral-200/80 shadow-2xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                  <i className="fa-solid fa-umbrella-beach text-primary-600" />
                  <span>Upcoming Holidays</span>
                </h3>
                <button
                  type="button"
                  onClick={() => navigate('/hrms/leaves/holidays')}
                  className="text-[11px] font-semibold text-primary-600 hover:underline cursor-pointer"
                >
                  All
                </button>
              </div>
              {(home?.upcoming_holidays || []).length === 0 ? (
                <p className="text-xs text-neutral-500">No upcoming holidays listed.</p>
              ) : (
                <div className="space-y-2">
                  {home?.upcoming_holidays.map((h) => (
                    <div key={h.id} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-neutral-50">
                      <span className="font-semibold text-neutral-800 truncate">{h.name}</span>
                      <span className="text-[11px] font-mono text-neutral-500 shrink-0 ml-2">{h.date}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {widgets.show_birthdays !== false && (
            <div className="bg-white p-5 rounded-2xl border border-neutral-200/80 shadow-2xs space-y-3">
              <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
                <i className="fa-solid fa-cake-candles text-rose-500" />
                <span>Celebrations</span>
              </h3>
              {(home?.celebrations || []).length === 0 ? (
                <p className="text-xs text-neutral-500">No birthdays or anniversaries in the next 7 days.</p>
              ) : (
                <div className="space-y-2">
                  {home?.celebrations.map((c, idx) => (
                    <div key={`${c.user_id}-${c.type}-${idx}`} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-neutral-50">
                      <div className="min-w-0">
                        <p className="font-semibold text-neutral-800 truncate">{c.name}</p>
                        <p className="text-[10px] text-neutral-500">
                          {c.type === 'birthday' ? 'Birthday' : `${c.years} yr Work Anniversary`}
                          {c.is_today ? ' • Today' : ` • ${c.month_day}`}
                        </p>
                      </div>
                      <StatusBadge label={c.type === 'birthday' ? 'BDAY' : 'ANNIV'} tone={c.type === 'birthday' ? 'rose' : 'teal'} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Outside Geofence Reason Modal */}
      {reasonModalOpen && (
        <Modal
          isOpen
          onClose={() => setReasonModalOpen(false)}
          title="Outside Office Geofence"
          subtitle="Provide a reason to continue recording this attendance punch."
          size="sm"
        >
          <div className="space-y-3">
            <Textarea
              rows={3}
              value={outsideReason}
              onChange={(e) => setOutsideReason(e.target.value)}
              placeholder="e.g. Client site visit, field work..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setReasonModalOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!outsideReason.trim() || punchLoading}
                onClick={() => submitPunch(pendingCoords, outsideReason.trim())}
              >
                Submit Punch
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* DPDP Privacy Consent Gate */}
      {home?.consent?.required && (
        <Modal
          isOpen
          onClose={() => {}}
          title="Privacy Notice & Consent"
          subtitle={`Version ${home.consent.version}`}
          size="md"
          closeOnBackdrop={false}
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700 leading-relaxed whitespace-pre-wrap">
              {home.consent.notice_text}
            </div>
            <p className="text-[11px] text-neutral-500">
              Your acceptance is recorded with timestamp and notice checksum in compliance with applicable data protection laws.
            </p>
            <Button size="sm" className="w-full" disabled={acceptingConsent} onClick={handleAcceptConsent}>
              {acceptingConsent ? 'Recording...' : 'I Understand & Accept'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
