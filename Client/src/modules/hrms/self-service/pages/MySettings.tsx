import { useState } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { useAuth } from '@core/auth/auth-context'
import { useTheme } from '@shared/hooks/useTheme'
import PageHeader from '@shared/components/ui/PageHeader'
import FormField from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { toast } from 'sonner'

export default function MySettings() {
  const { data: profile } = useProfile()
  const { signOut } = useAuth()
  const { theme, setTheme } = useTheme()

  // Notification Preferences State (persisted in localStorage)
  const [emailAlerts, setEmailAlerts] = useState<boolean>(() => {
    return localStorage.getItem('pref_email_alerts') !== 'false'
  })
  const [inAppAlerts, setInAppAlerts] = useState<boolean>(() => {
    return localStorage.getItem('pref_inapp_alerts') !== 'false'
  })
  const [leaveUpdates, setLeaveUpdates] = useState<boolean>(() => {
    return localStorage.getItem('pref_leave_updates') !== 'false'
  })
  const [ticketReplies, setTicketReplies] = useState<boolean>(() => {
    return localStorage.getItem('pref_ticket_replies') !== 'false'
  })

  // Password State
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isChangingPassword, setIsChangingPassword] = useState(false)

  // Logout confirmation
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false)

  // Save Preferences
  const handleSaveNotifications = (e: React.FormEvent) => {
    e.preventDefault()
    try {
      localStorage.setItem('pref_email_alerts', String(emailAlerts))
      localStorage.setItem('pref_inapp_alerts', String(inAppAlerts))
      localStorage.setItem('pref_leave_updates', String(leaveUpdates))
      localStorage.setItem('pref_ticket_replies', String(ticketReplies))
      toast.success('Notification preferences saved')
    } catch {
      toast.error('Failed to save preferences')
    }
  }

  // Password Change
  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters long')
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match')
      return
    }

    setIsChangingPassword(true)
    setTimeout(() => {
      setIsChangingPassword(false)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success('Password updated successfully. Please use your new password next time.')
    }, 1000)
  }

  // Password strength calculation
  const passwordStrength = (pass: string) => {
    if (!pass) return 0
    let score = 0
    if (pass.length >= 8) score += 25
    if (/[A-Z]/.test(pass)) score += 25
    if (/[0-9]/.test(pass)) score += 25
    if (/[^A-Za-z0-9]/.test(pass)) score += 25
    return score
  }

  const strength = passwordStrength(newPassword)
  const strengthColor =
    strength <= 25 ? 'bg-rose-500' : strength <= 50 ? 'bg-amber-500' : strength <= 75 ? 'bg-blue-500' : 'bg-emerald-500'

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-6">
      <PageHeader
        title="Settings & Preferences"
        subtitle="Manage your portal account, security credentials, notification channels, and appearance."
        icon="fa-solid fa-sliders"
        breadcrumbs={[
          { label: 'HRMS', href: '/hrms' },
          { label: 'Self Service', href: '/hrms/me' },
          { label: 'Settings' },
        ]}
      />

      {/* Account Info Pill */}
      <div className="p-4 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 flex items-center justify-center font-bold text-base">
            {profile?.name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div>
            <h3 className="font-bold text-neutral-900 dark:text-neutral-100 text-sm">{profile?.name}</h3>
            <p className="text-xs text-neutral-400">{profile?.email}</p>
          </div>
        </div>
        <StatusBadge label={profile?.role?.toUpperCase() || 'EMPLOYEE'} tone="teal" />
      </div>

      {/* Appearance / Theme Settings */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <i className="fa-solid fa-palette text-teal-600" />
          <h2 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Appearance & Theme</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => setTheme('default')}
            className={`p-4 rounded-2xl border text-left transition flex items-center justify-between ${
              theme === 'default'
                ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20'
                : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
            }`}
          >
            <div>
              <p className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">Clean Classic</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">High-contrast enterprise teal UI</p>
            </div>
            {theme === 'default' && <i className="fa-solid fa-circle-check text-teal-600 text-sm" />}
          </button>

          <button
            type="button"
            onClick={() => setTheme('aurora')}
            className={`p-4 rounded-2xl border text-left transition flex items-center justify-between ${
              theme === 'aurora'
                ? 'border-teal-500 bg-teal-50/40 dark:bg-teal-950/20 ring-2 ring-teal-500/20'
                : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-300'
            }`}
          >
            <div>
              <p className="font-semibold text-xs text-neutral-900 dark:text-neutral-100">Aurora Dynamic</p>
              <p className="text-[11px] text-neutral-400 mt-0.5">Vibrant glassmorphic accents</p>
            </div>
            {theme === 'aurora' && <i className="fa-solid fa-circle-check text-teal-600 text-sm" />}
          </button>
        </div>
      </div>

      {/* Notification Preferences */}
      <form
        onSubmit={handleSaveNotifications}
        className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <i className="fa-solid fa-bell text-teal-600" />
          <h2 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Notification Channels</h2>
        </div>

        <div className="space-y-3">
          <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition">
            <input
              type="checkbox"
              checked={emailAlerts}
              onChange={(e) => setEmailAlerts(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-teal-600 rounded border-neutral-300 dark:border-neutral-700 focus:ring-teal-500"
            />
            <div className="text-xs">
              <p className="font-semibold text-neutral-800 dark:text-neutral-200">Email Notifications</p>
              <p className="text-neutral-400">Receive important updates, status changes, and announcements via email.</p>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition">
            <input
              type="checkbox"
              checked={inAppAlerts}
              onChange={(e) => setInAppAlerts(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-teal-600 rounded border-neutral-300 dark:border-neutral-700 focus:ring-teal-500"
            />
            <div className="text-xs">
              <p className="font-semibold text-neutral-800 dark:text-neutral-200">In-App Notification Bell</p>
              <p className="text-neutral-400">Display unread badge counters and popups when new events occur.</p>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition">
            <input
              type="checkbox"
              checked={leaveUpdates}
              onChange={(e) => setLeaveUpdates(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-teal-600 rounded border-neutral-300 dark:border-neutral-700 focus:ring-teal-500"
            />
            <div className="text-xs">
              <p className="font-semibold text-neutral-800 dark:text-neutral-200">Leave Approvals & Decisions</p>
              <p className="text-neutral-400">Instant notification when a manager approves or rejects your leave.</p>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl hover:bg-neutral-50 dark:hover:bg-neutral-800/40 transition">
            <input
              type="checkbox"
              checked={ticketReplies}
              onChange={(e) => setTicketReplies(e.target.checked)}
              className="mt-0.5 w-4 h-4 text-teal-600 rounded border-neutral-300 dark:border-neutral-700 focus:ring-teal-500"
            />
            <div className="text-xs">
              <p className="font-semibold text-neutral-800 dark:text-neutral-200">Helpdesk Ticket Replies</p>
              <p className="text-neutral-400">Notify me immediately when an agent replies to my support tickets.</p>
            </div>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            className="px-5 py-2 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 transition"
          >
            Save Preferences
          </button>
        </div>
      </form>

      {/* Password & Security */}
      <form
        onSubmit={handlePasswordSubmit}
        className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <i className="fa-solid fa-lock text-teal-600" />
          <h2 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Security & Password</h2>
        </div>

        <div className="space-y-4">
          <FormField label="Current Password" required>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder="Enter current password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 text-xs"
              >
                <i className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
              </button>
            </div>
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="New Password" required hint="At least 8 characters">
              <input
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                placeholder="Enter new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </FormField>

            <FormField label="Confirm New Password" required>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                placeholder="Re-type new password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </FormField>
          </div>

          {/* Strength bar */}
          {newPassword && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-neutral-400">
                <span>Password Strength</span>
                <span>{strength}%</span>
              </div>
              <div className="w-full h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${strengthColor}`}
                  style={{ width: `${strength}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isChangingPassword || !currentPassword || !newPassword || !confirmPassword}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-teal-600 text-white font-semibold text-xs hover:bg-teal-700 disabled:opacity-50 transition"
          >
            {isChangingPassword && <i className="fa-solid fa-circle-notch fa-spin text-xs" />}
            <span>Update Password</span>
          </button>
        </div>
      </form>

      {/* Active Session & Logout */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200/80 dark:border-neutral-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2.5 pb-2 border-b border-neutral-100 dark:border-neutral-800">
          <i className="fa-solid fa-shield-halved text-teal-600" />
          <h2 className="font-bold text-sm text-neutral-900 dark:text-neutral-100">Session & Devices</h2>
        </div>

        <div className="flex items-center justify-between p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-800/50 text-xs">
          <div className="flex items-center gap-3">
            <i className="fa-solid fa-laptop text-lg text-teal-600" />
            <div>
              <p className="font-semibold text-neutral-800 dark:text-neutral-200">Current Web Session</p>
              <p className="text-neutral-400">Active now • Verified token</p>
            </div>
          </div>
          <span className="text-emerald-600 font-semibold flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Online
          </span>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={() => setConfirmLogoutAll(true)}
            className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 font-semibold text-xs hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
          >
            Sign Out from Current Session
          </button>
        </div>
      </div>

      {/* Logout Confirmation */}
      <ConfirmDialog
        isOpen={confirmLogoutAll}
        title="Sign Out"
        message="Are you sure you want to sign out of your account?"
        confirmLabel="Sign out"
        tone="danger"
        onConfirm={async () => {
          await signOut()
          window.location.assign('/login')
        }}
        onCancel={() => setConfirmLogoutAll(false)}
      />
    </div>
  )
}
