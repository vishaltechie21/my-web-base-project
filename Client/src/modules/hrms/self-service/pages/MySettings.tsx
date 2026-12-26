import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { useAuth } from '@core/auth/auth-context'
import { useTheme } from '@shared/hooks/useTheme'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import { EssService } from '../api/essService'
import PageHeader from '@shared/components/ui/PageHeader'
import FormField from '@shared/components/ui/FormField'
import StatusBadge from '@shared/components/ui/StatusBadge'
import ConfirmDialog from '@shared/components/ui/ConfirmDialog'
import { toast } from 'sonner'
import { Button, Input, EntryForm } from '@shared/components/ui'
import { EntryGrid } from '@shared/components/workbench'

export default function MySettings() {
  const { data: profile } = useProfile()
  const { signOut } = useAuth()
  const { theme, setTheme } = useTheme()
  const { data: portalSettings } = usePortalSettings()
  const queryClient = useQueryClient()

  const pwMinLen = portalSettings?.security_policy?.pw_min_length || 8
  const pwMinClasses = portalSettings?.security_policy?.pw_min_classes || 3

  // Preferences loaded from server users.preferences JSONB
  const [emailAlerts, setEmailAlerts] = useState(true)
  const [inAppAlerts, setInAppAlerts] = useState(true)
  const [leaveUpdates, setLeaveUpdates] = useState(true)
  const [ticketReplies, setTicketReplies] = useState(true)

  const { data: prefs } = useQuery({
    queryKey: ['ess-preferences', profile?.id],
    queryFn: () => EssService.getPreferences(),
    enabled: Boolean(profile?.id),
  })

  useEffect(() => {
    if (!prefs) return
    const n = (prefs.notifications || {}) as Record<string, unknown>
    if (typeof n.email === 'boolean') setEmailAlerts(n.email)
    if (typeof n.push_website === 'boolean') setInAppAlerts(n.push_website)
    if (typeof n.leave_updates === 'boolean') setLeaveUpdates(n.leave_updates)
    if (typeof n.ticket_replies === 'boolean') setTicketReplies(n.ticket_replies)
  }, [prefs])

  const savePrefsMutation = useMutation({
    mutationFn: () =>
      EssService.updatePreferences({
        notifications: {
          ...((prefs?.notifications as Record<string, unknown>) || {}),
          email: emailAlerts,
          push_website: inAppAlerts,
          leave_updates: leaveUpdates,
          ticket_replies: ticketReplies,
        },
      }),
    onSuccess: () => {
      toast.success('Notification preferences saved')
      queryClient.invalidateQueries({ queryKey: ['ess-preferences'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to save preferences'),
  })

  // Real active sessions from user_sessions
  const { data: sessions = [], isLoading: sessionsLoading } = useQuery({
    queryKey: ['ess-sessions', profile?.id],
    queryFn: () => EssService.getSessions(),
    enabled: Boolean(profile?.id),
  })

  const revokeMutation = useMutation({
    mutationFn: (id: string) => EssService.revokeSession(id),
    onSuccess: () => {
      toast.success('Session signed out')
      queryClient.invalidateQueries({ queryKey: ['ess-sessions'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to sign out device'),
  })

  // Real password change
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [exportingData, setExportingData] = useState(false)

  const pwChecks = [
    { label: `At least ${pwMinLen} characters`, ok: newPassword.length >= pwMinLen },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(newPassword) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(newPassword) },
    { label: 'Number', ok: /[0-9]/.test(newPassword) },
    { label: 'Symbol', ok: /[^A-Za-z0-9]/.test(newPassword) },
  ]
  const classCount = pwChecks.slice(1).filter((c) => c.ok).length

  const pwMutation = useMutation({
    mutationFn: () => EssService.changePassword(currentPassword, newPassword),
    onSuccess: () => {
      toast.success('Password updated. All other active sessions have been signed out.')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      queryClient.invalidateQueries({ queryKey: ['ess-sessions'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to update password'),
  })

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword.length < pwMinLen) {
      toast.error(`Password must be at least ${pwMinLen} characters`)
      return
    }
    if (classCount < pwMinClasses) {
      toast.error(`Include at least ${pwMinClasses} character types (upper, lower, number, symbol)`)
      return
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match')
      return
    }
    pwMutation.mutate()
  }

  const handleDownloadMyData = async () => {
    setExportingData(true)
    try {
      const data = await EssService.exportMyData()
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `my-data-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('Personal data export downloaded')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to export data')
    } finally {
      setExportingData(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Preferences"
        subtitle="Manage your theme, server-synced notifications, password, active sessions, and personal data."
        icon="fa-solid fa-sliders"
      />

      {/* Account Pill */}
      <div className="p-4 rounded-2xl bg-white border border-neutral-200/80 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-full bg-teal-100 text-teal-800 flex items-center justify-center font-bold text-base">
            {profile?.name?.charAt(0).toUpperCase() || 'U'}
          </div>
          <div>
            <h3 className="font-bold text-neutral-900 text-sm">{profile?.name}</h3>
            <p className="text-xs text-neutral-400">{profile?.email}</p>
          </div>
        </div>
        <StatusBadge label={profile?.role?.toUpperCase() || 'EMPLOYEE'} tone="teal" />
      </div>

      {/* Appearance */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-neutral-200/80 shadow-sm space-y-4">
        <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2 pb-2 border-b border-neutral-100">
          <i className="fa-solid fa-palette text-teal-600" /> Appearance & Theme
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {([
            { id: 'default', label: 'Clean Classic', desc: 'High-contrast enterprise teal UI' },
            { id: 'aurora', label: 'Aurora Dynamic', desc: 'Vibrant glassmorphic accents' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTheme(t.id)}
              className={`p-4 rounded-2xl border text-left transition flex items-center justify-between cursor-pointer ${
                theme === t.id ? 'border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/20' : 'border-neutral-200 hover:border-neutral-300'
              }`}
            >
              <div>
                <p className="font-semibold text-xs text-neutral-900">{t.label}</p>
                <p className="text-[11px] text-neutral-400 mt-0.5">{t.desc}</p>
              </div>
              {theme === t.id && <i className="fa-solid fa-circle-check text-teal-600 text-sm" />}
            </button>
          ))}
        </div>
      </div>

      {/* Notification Preferences */}
      <EntryForm onSubmit={(e) => { e.preventDefault(); savePrefsMutation.mutate() }}>
        <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2 pb-2 border-b border-neutral-100">
          <i className="fa-solid fa-bell text-teal-600" /> Notification Channels
        </h2>
        <div className="space-y-2">
          {[
            { checked: emailAlerts, set: setEmailAlerts, title: 'Email Notifications', desc: 'Announcements and important updates via email.' },
            { checked: inAppAlerts, set: setInAppAlerts, title: 'In-App Alerts', desc: 'Unread badges and bell notifications.' },
            { checked: leaveUpdates, set: setLeaveUpdates, title: 'Leave Decisions', desc: 'Notify when leaves are approved or rejected.' },
            { checked: ticketReplies, set: setTicketReplies, title: 'Helpdesk Replies', desc: 'Notify when HR or IT replies to tickets.' },
          ].map((item) => (
            <label key={item.title} className="flex items-start gap-3 cursor-pointer p-2.5 rounded-xl hover:bg-neutral-50 transition">
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => item.set(e.target.checked)}
                className="mt-0.5 w-4 h-4 text-teal-600 rounded border-neutral-300 focus:ring-teal-500"
              />
              <div className="text-xs">
                <p className="font-semibold text-neutral-800">{item.title}</p>
                <p className="text-neutral-400">{item.desc}</p>
              </div>
            </label>
          ))}
        </div>
        <div className="flex justify-end pt-2">
          <Button size="sm" type="submit" disabled={savePrefsMutation.isPending}>
            {savePrefsMutation.isPending ? 'Saving...' : 'Save Preferences'}
          </Button>
        </div>
      </EntryForm>

      {/* Real Password Change */}
      <EntryForm onSubmit={handlePasswordSubmit}>
        <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2 pb-2 border-b border-neutral-100">
          <i className="fa-solid fa-lock text-teal-600" /> Security & Password
        </h2>
        <div className="space-y-2">
          <FormField label="Current Password" required>
            <div className="relative">
              <Input
                type={showPassword ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder="Enter current password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 text-xs cursor-pointer"
              >
                <i className={`fa-regular ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} />
              </button>
            </div>
          </FormField>
          <EntryGrid className="!p-0">
            <FormField label="New Password" required>
              <Input type={showPassword ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required placeholder="Enter new password" />
            </FormField>
            <FormField label="Confirm New Password" required>
              <Input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required placeholder="Re-type new password" />
            </FormField>
          </EntryGrid>
          {newPassword && (
            <div className="flex flex-wrap gap-2 pt-1">
              {pwChecks.map((c) => (
                <span key={c.label} className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${c.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-500'}`}>
                  {c.ok ? '✓' : '○'} {c.label}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="flex justify-end pt-2">
          <Button size="sm" type="submit" disabled={pwMutation.isPending || !currentPassword || !newPassword || !confirmPassword}>
            {pwMutation.isPending ? 'Updating...' : 'Update Password'}
          </Button>
        </div>
      </EntryForm>

      {/* Active Sessions */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-neutral-200/80 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
          <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2">
            <i className="fa-solid fa-shield-halved text-teal-600" /> Active Sessions & Devices
          </h2>
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-600 font-semibold text-xs hover:bg-rose-50 transition cursor-pointer"
          >
            Sign Out This Device
          </button>
        </div>

        {sessionsLoading ? (
          <p className="text-xs text-neutral-400">Loading active sessions...</p>
        ) : sessions.length === 0 ? (
          <p className="text-xs text-neutral-500">No tracked active sessions found.</p>
        ) : (
          <div className="space-y-2.5">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between p-3 rounded-xl bg-neutral-50 text-xs gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-neutral-800 truncate">
                    {s.browser || 'Browser'} on {s.os || s.device || 'Device'}
                    {s.is_current && <span className="ml-2 text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">Current</span>}
                  </p>
                  <p className="text-[11px] text-neutral-400">
                    IP: {s.ip_address || '—'} • Last seen: {new Date(s.last_activity_at).toLocaleString()}
                  </p>
                </div>
                {!s.is_current && (
                  <button
                    type="button"
                    onClick={() => revokeMutation.mutate(s.id)}
                    disabled={revokeMutation.isPending}
                    className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer shrink-0"
                  >
                    Sign out
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* DPDP My Data */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-neutral-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-sm text-neutral-900 flex items-center gap-2">
            <i className="fa-solid fa-database text-teal-600" /> My Personal Data (DPDP)
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">Download a copy of your profile, attendance, leaves, documents, and requests.</p>
        </div>
        <Button size="sm" variant="secondary" disabled={exportingData} onClick={handleDownloadMyData}>
          <i className="fa-solid fa-download text-xs" />
          <span>{exportingData ? 'Preparing...' : 'Download JSON'}</span>
        </Button>
      </div>

      <ConfirmDialog
        isOpen={confirmLogout}
        title="Sign Out"
        message="Are you sure you want to sign out of this session?"
        confirmLabel="Sign out"
        tone="danger"
        onConfirm={async () => {
          await signOut()
          window.location.assign('/login')
        }}
        onCancel={() => setConfirmLogout(false)}
      />
    </div>
  )
}
