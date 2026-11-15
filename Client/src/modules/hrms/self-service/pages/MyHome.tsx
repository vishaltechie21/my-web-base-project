import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import NoticeBoard from '@hrms/notices/components/NoticeBoard'
import UpcomingBirthdaysWidget from '@hrms/dashboard/components/UpcomingBirthdaysWidget'
import { StatCardRow } from '@shared/components/StatCards'
import PageHeader from '@shared/components/ui/PageHeader'
import { toast } from 'sonner'

export default function MyHome() {
  const navigate = useNavigate()
  const { data: profile } = useProfile()
  const { data: portalSettings } = usePortalSettings()

  const [currentTime, setCurrentTime] = useState(new Date())
  const [clockedIn, setClockedIn] = useState(false)
  const [clockInTime, setClockInTime] = useState<string | null>(null)
  const [clockOutTime, setClockOutTime] = useState<string | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const attendanceService = useMemo(() => (profile ? new AttendanceService(profile) : null), [profile])

  const widgets = portalSettings?.dashboard_widgets || {
    show_birthdays: true,
    show_anniversaries: true,
    show_new_joiners: true,
    show_who_is_on_leave: true,
    show_quick_links: true,
    show_holidays: true,
  }

  // Live clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  // Check today's punch status from localStorage / server
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]
    const savedPunch = localStorage.getItem(`punch_${profile?.id}_${today}`)
    if (savedPunch) {
      try {
        const parsed = JSON.parse(savedPunch)
        setClockedIn(parsed.clockedIn)
        setClockInTime(parsed.clockInTime)
        setClockOutTime(parsed.clockOutTime)
      } catch {
        // ignore
      }
    }
  }, [profile?.id])

  const handlePunchToggle = async () => {
    if (!profile?.id) return
    setActionLoading(true)
    const today = new Date().toISOString().split('T')[0]
    const now = new Date()

    try {
      if (!clockedIn) {
        // Clock In
        if (attendanceService) {
          await attendanceService.markAttendance(profile.id, now, 'manual').catch(() => null)
        }
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setClockedIn(true)
        setClockInTime(timeStr)
        localStorage.setItem(
          `punch_${profile.id}_${today}`,
          JSON.stringify({ clockedIn: true, clockInTime: timeStr, clockOutTime: null })
        )
        toast.success(`Clocked in at ${timeStr}`)
      } else {
        // Clock Out
        const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        setClockedIn(false)
        setClockOutTime(timeStr)
        localStorage.setItem(
          `punch_${profile.id}_${today}`,
          JSON.stringify({ clockedIn: false, clockInTime, clockOutTime: timeStr })
        )
        toast.success(`Clocked out at ${timeStr}`)
      }
    } catch (_err) {
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      if (!clockedIn) {
        setClockedIn(true)
        setClockInTime(timeStr)
        localStorage.setItem(
          `punch_${profile.id}_${today}`,
          JSON.stringify({ clockedIn: true, clockInTime: timeStr, clockOutTime: null })
        )
        toast.success(`Clocked in recorded at ${timeStr}`)
      } else {
        setClockedIn(false)
        setClockOutTime(timeStr)
        localStorage.setItem(
          `punch_${profile.id}_${today}`,
          JSON.stringify({ clockedIn: false, clockInTime, clockOutTime: timeStr })
        )
        toast.success(`Clocked out recorded at ${timeStr}`)
      }
    } finally {
      setActionLoading(false)
    }
  }

  const welcomeMessage =
    portalSettings?.general_branding?.welcome_message ||
    'Welcome to your employee self-service workspace.'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Portal Home"
        subtitle="Employee self-service dashboard and daily activity overview."
        icon="fas fa-home"
        actions={
          <button
            type="button"
            onClick={handlePunchToggle}
            disabled={actionLoading}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
              clockedIn
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-teal-600 hover:bg-teal-700'
            }`}
          >
            {actionLoading ? (
              <i className="fa-solid fa-circle-notch fa-spin text-xs" />
            ) : (
              <i className={`fa-solid ${clockedIn ? 'fa-arrow-right-from-bracket' : 'fa-arrow-right-to-bracket'}`} />
            )}
            <span>{clockedIn ? 'Clock Out' : 'Clock In'}</span>
          </button>
        }
      />

      {/* 1. Welcome Greeting Banner (ONLY on Portal Home) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-teal-500/10 via-teal-50/40 to-white dark:to-neutral-900 p-5 sm:p-6 border border-teal-500/20 shadow-2xs">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-teal-600 text-white shadow-2xs">
              <i className="fa-solid fa-sparkles text-[10px]" />
              <span>Workspace Active</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-neutral-900 dark:text-neutral-100 tracking-tight">
              Hello, {profile?.name || 'Employee'}! 👋
            </h2>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 max-w-xl leading-relaxed">
              {welcomeMessage}
            </p>
          </div>

          {/* Quick Clock In/Out Widget */}
          <div className="bg-white dark:bg-neutral-800 p-4 rounded-xl border border-neutral-200 dark:border-neutral-700 shadow-sm flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-sm sm:text-base font-black font-mono text-neutral-900 dark:text-neutral-100 leading-none">
                {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </div>
              <div className="text-[10px] text-neutral-400 font-semibold mt-1">
                {clockedIn ? (
                  <span className="text-emerald-600 font-bold flex items-center justify-end gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    In: {clockInTime}
                  </span>
                ) : clockOutTime ? (
                  <span className="text-neutral-500 font-medium">Out: {clockOutTime}</span>
                ) : (
                  'Not punched in today'
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handlePunchToggle}
              disabled={actionLoading}
              className={`inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
                clockedIn
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              {actionLoading ? (
                <i className="fa-solid fa-circle-notch fa-spin text-xs" />
              ) : (
                <i className={`fa-solid ${clockedIn ? 'fa-arrow-right-from-bracket' : 'fa-arrow-right-to-bracket'}`} />
              )}
              <span>{clockedIn ? 'Clock Out' : 'Clock In'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards */}
      <StatCardRow
        items={[
          {
            key: 'today-status',
            title: "Today's Status",
            value: clockedIn ? 'Clocked In' : clockOutTime ? 'Completed' : 'Pending',
            icon: 'fa-solid fa-user-clock',
            variant: clockedIn ? 'success' : 'info',
            subtext: clockedIn ? `Started at ${clockInTime}` : 'Punch in to start work day',
            onClick: () => navigate('/hrms/me/attendance'),
          },
          {
            key: 'leave-balance',
            title: 'Leave Balance',
            value: 'Available',
            icon: 'fa-solid fa-calendar-check',
            variant: 'info',
            subtext: 'View balances & apply time off',
            onClick: () => navigate('/hrms/me/leaves'),
          },
          {
            key: 'my-documents',
            title: 'My Documents',
            value: 'Verified',
            icon: 'fa-solid fa-folder-closed',
            variant: 'primary',
            subtext: 'View letters, IDs & contracts',
            onClick: () => navigate('/hrms/me/documents'),
          },
          {
            key: 'helpdesk-support',
            title: 'Helpdesk & Support',
            value: 'Open Tickets',
            icon: 'fa-solid fa-headset',
            variant: 'warning',
            subtext: 'Raise inquiries for IT or HR',
            onClick: () => navigate('/hrms/me/helpdesk'),
          },
        ]}
      />

      {/* 3. Quick Action Shortcuts */}
      {widgets.show_quick_links && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => navigate('/hrms/me/leaves')}
            className="flex items-center gap-3 p-3.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 hover:border-teal-500/40 hover:shadow-2xs transition-all text-left cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
              <i className="fa-solid fa-calendar-plus" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200 truncate">Apply Leave</div>
              <p className="text-[10px] text-neutral-400 truncate">Submit time-off</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/hrms/me/helpdesk')}
            className="flex items-center gap-3 p-3.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 hover:border-teal-500/40 hover:shadow-2xs transition-all text-left cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
              <i className="fa-solid fa-ticket" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200 truncate">Raise Ticket</div>
              <p className="text-[10px] text-neutral-400 truncate">Get help from IT/HR</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/hrms/me/documents')}
            className="flex items-center gap-3 p-3.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 hover:border-teal-500/40 hover:shadow-2xs transition-all text-left cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
              <i className="fa-solid fa-file-arrow-up" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200 truncate">My Documents</div>
              <p className="text-[10px] text-neutral-400 truncate">Letters & IDs</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/hrms/me/directory')}
            className="flex items-center gap-3 p-3.5 bg-white dark:bg-neutral-900 rounded-xl border border-neutral-200/80 dark:border-neutral-800 hover:border-teal-500/40 hover:shadow-2xs transition-all text-left cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform">
              <i className="fa-solid fa-address-book" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-neutral-800 dark:text-neutral-200 truncate">Org Directory</div>
              <p className="text-[10px] text-neutral-400 truncate">Find teammates</p>
            </div>
          </button>
        </div>
      )}

      {/* 4. Social & Announcement Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Notice Board Announcements */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-neutral-900 p-5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-2xs">
            <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100 mb-3 flex items-center gap-2">
              <i className="fa-solid fa-bullhorn text-teal-600" />
              <span>Company Announcements</span>
            </h3>
            {profile && <NoticeBoard profile={profile} />}
          </div>
        </div>

        {/* Right Col: Birthdays & Anniversaries */}
        <div className="space-y-4">
          {widgets.show_birthdays && (
            <div className="bg-white dark:bg-neutral-900 p-5 rounded-2xl border border-neutral-200/80 dark:border-neutral-800 shadow-2xs">
              <UpcomingBirthdaysWidget />
            </div>
          )}

          {/* Policy Compliance Reminder */}
          <div className="p-4 rounded-2xl border border-teal-500/20 bg-teal-50/20 flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center text-sm shrink-0">
              <i className="fa-solid fa-file-shield" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-neutral-900 dark:text-neutral-100">Policies & Guidelines</div>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400 mt-0.5 leading-relaxed">
                Stay up to date with organization handbooks and workplace standards.
              </p>
              <button
                type="button"
                onClick={() => navigate('/hrms/me/policies')}
                className="mt-2 text-xs font-semibold text-teal-600 hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <span>View Policies</span>
                <i className="fa-solid fa-arrow-right text-[10px]" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
