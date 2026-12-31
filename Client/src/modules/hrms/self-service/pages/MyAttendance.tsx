import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useProfile } from '@shared/hooks/useProfile'
import { usePortalSettings } from '@hrms/portal/hooks/usePortalSettings'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { useHolidayLookup } from '@hrms/attendance/hooks/useHolidayLookup'
import { isOutsideEmployment } from '@hrms/attendance/utils/attendanceCalendar'
import MonthlyAttendanceSpreadsheet from '@hrms/attendance/pages/MonthlyAttendanceSpreadsheet'
import { EssService } from '../api/essService'
import { StatCardRow } from '@shared/components/StatCards'
import PageHeader from '@shared/components/ui/PageHeader'
import StatusBadge from '@shared/components/ui/StatusBadge'
import FormField from '@shared/components/ui/FormField'
import { Button, Input, Modal, Select, Textarea } from '@shared/components/ui'
import type { AttendanceRecord, LeaveRequest } from '@hrms/types'
import { toast } from 'sonner'

function getBrowserLocation(): Promise<{ latitude: number; longitude: number; accuracy: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null)
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 10000 }
    )
  })
}

export default function MyAttendance() {
  const { data: profile } = useProfile()
  const { holidayOn } = useHolidayLookup()
  const { data: portalSettings } = usePortalSettings()
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<'calendar' | 'regularise' | 'roster'>('calendar')
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [viewMode, setViewMode] = useState<'sheet' | 'emp_monthly'>('emp_monthly')

  // Regularisation modal state
  const [regOpen, setRegOpen] = useState(false)
  const [regForm, setRegForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    kind: 'MISSED_PUNCH' as 'MISSED_PUNCH' | 'STATUS' | 'ON_DUTY',
    requested_in: '09:30',
    requested_out: '18:30',
    target_status: 'present',
    reason: '',
  })

  // Geofence outside reason modal
  const [reasonModalOpen, setReasonModalOpen] = useState(false)
  const [outsideReason, setOutsideReason] = useState('')
  const [pendingCoords, setPendingCoords] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null)
  const [punching, setPunching] = useState(false)

  const monthOptions = useMemo(() => {
    const options = []
    const now = new Date()
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      options.push({
        value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('default', { month: 'long', year: 'numeric' }),
      })
    }
    return options
  }, [])

  const attendanceService = useMemo(() => (profile ? new AttendanceService(profile) : null), [profile])
  const leaveService = useMemo(() => (profile ? new LeaveService(profile) : null), [profile])

  const { data: attendanceRecords = [], isLoading: attLoading } = useQuery<AttendanceRecord[]>({
    queryKey: ['my-attendance', profile?.id, selectedMonth],
    queryFn: async () => {
      if (!profile?.id || !attendanceService) return []
      const [year, month] = selectedMonth.split('-')
      const startDate = new Date(`${year}-${month}-01`)
      const endDate = new Date(`${year}-${month}-${new Date(parseInt(year), parseInt(month), 0).getDate()}`)
      return (await attendanceService.getAttendanceRecords(profile.id, startDate, endDate)) || []
    },
    enabled: Boolean(profile?.id && attendanceService),
  })

  const { data: leaves = [] } = useQuery<LeaveRequest[]>({
    queryKey: ['my-attendance-leaves', profile?.id],
    queryFn: async () => {
      if (!profile?.id || !leaveService) return []
      return (await leaveService.getLeaveRequests({ userId: profile.id, status: 'approved' })) || []
    },
    enabled: Boolean(profile?.id && leaveService),
  })

  const { data: regularisations = [], isLoading: regLoading } = useQuery({
    queryKey: ['ess-regularisations', profile?.id],
    queryFn: () => EssService.getRegularisations(),
    enabled: Boolean(profile?.id),
  })

  const { data: roster, isLoading: rosterLoading } = useQuery({
    queryKey: ['ess-roster', profile?.id],
    queryFn: () => EssService.getRoster(),
    enabled: Boolean(profile?.id && tab === 'roster'),
  })

  const todayStr = new Date().toISOString().slice(0, 10)
  const todayRecord = attendanceRecords.find((r) => String(r.date).slice(0, 10) === todayStr)
  const isClockedIn = Boolean(todayRecord && !todayRecord.check_out_time)
  const isCompleted = Boolean(todayRecord && todayRecord.check_out_time)
  const clockInLabel = todayRecord?.check_in_time
    ? new Date(todayRecord.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null
  const clockOutLabel = todayRecord?.check_out_time
    ? new Date(todayRecord.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null

  const submitPunch = async (coords?: { latitude: number; longitude: number; accuracy: number } | null, reason?: string) => {
    setPunching(true)
    try {
      const action = isClockedIn ? 'out' : 'in'
      await EssService.punch({ action, ...(coords || {}), ...(reason ? { outside_reason: reason } : {}) })
      toast.success(action === 'in' ? 'Clocked in successfully' : 'Clocked out successfully')
      setReasonModalOpen(false)
      setOutsideReason('')
      setPendingCoords(null)
      queryClient.invalidateQueries({ queryKey: ['my-attendance'] })
      queryClient.invalidateQueries({ queryKey: ['ess-home'] })
    } catch (err) {
      const e = err as Error & { requires_reason?: boolean }
      if (e.requires_reason) {
        setPendingCoords(coords || null)
        setReasonModalOpen(true)
        toast.warning(e.message)
      } else {
        toast.error(e.message || 'Failed to record attendance punch')
      }
    } finally {
      setPunching(false)
    }
  }

  const handlePunch = async () => {
    const coords = portalSettings?.punch_geofence?.enabled ? await getBrowserLocation() : null
    await submitPunch(coords)
  }

  const regMutation = useMutation({
    mutationFn: () => EssService.createRegularisation(regForm),
    onSuccess: () => {
      toast.success('Regularisation request submitted')
      setRegOpen(false)
      setRegForm((prev) => ({ ...prev, reason: '' }))
      queryClient.invalidateQueries({ queryKey: ['ess-regularisations'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to submit regularisation'),
  })

  const withdrawMutation = useMutation({
    mutationFn: (id: string) => EssService.withdrawRequest(id),
    onSuccess: () => {
      toast.success('Regularisation withdrawn')
      queryClient.invalidateQueries({ queryKey: ['ess-regularisations'] })
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to withdraw'),
  })

  const presentCount = attendanceRecords.filter((r) => r.status === 'present').length
  const halfDayCount = attendanceRecords.filter((r) => r.status === 'half_day').length
  const absentCount = attendanceRecords.filter((r) => {
    const date = String(r.date).slice(0, 10)
    return r.status === 'absent' && !holidayOn(date) && !isOutsideEmployment(profile, date)
  }).length
  const totalHours = attendanceRecords.reduce((acc, r) => acc + (Number(r.total_work_hours) || 0), 0)

  return (
    <div className="space-y-3">
      <PageHeader
        title="My Attendance"
        subtitle="Track daily punches, request regularisations, and view your shift roster."
        icon="fas fa-calendar-check"
        actions={
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button variant="secondary" size="sm" onClick={() => setRegOpen(true)}>
              <i className="fa-solid fa-clock-rotate-left text-xs" />
              <span>Regularise</span>
            </Button>
            <button
              type="button"
              onClick={handlePunch}
              disabled={punching}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
                isClockedIn ? 'bg-amber-600 hover:bg-amber-700' : 'bg-primary-600 hover:bg-primary-700'
              }`}
            >
              <i className={`fa-solid ${punching ? 'fa-circle-notch fa-spin' : isClockedIn ? 'fa-arrow-right-from-bracket' : 'fa-arrow-right-to-bracket'}`} />
              <span>{isClockedIn ? 'Clock Out' : isCompleted ? 'Completed' : 'Clock In'}</span>
            </button>
          </div>
        }
      />

      {/* Today Status Card */}
      <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-neutral-900">Today's Attendance</h2>
            {isClockedIn ? (
              <StatusBadge label="CLOCKED IN" tone="teal" />
            ) : isCompleted ? (
              <StatusBadge label="COMPLETED" tone="neutral" />
            ) : (
              <StatusBadge label="NOT PUNCHED" tone="amber" />
            )}
          </div>
          <p className="text-xs text-neutral-500">
            {clockInLabel ? `In: ${clockInLabel}` : 'No punch recorded yet today.'}
            {clockOutLabel ? ` • Out: ${clockOutLabel} • ${Number(todayRecord?.total_work_hours || 0).toFixed(1)} hrs` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-lg">
          {([
            { id: 'calendar', label: 'Calendar' },
            { id: 'regularise', label: `Regularisations (${regularisations.length})` },
            { id: 'roster', label: 'Shift Roster' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                tab === t.id ? 'bg-white text-primary-700 shadow-xs' : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Stat Cards */}
      <StatCardRow
        items={[
          { key: 'present', title: 'Days Present', value: presentCount, icon: 'fa-solid fa-calendar-check', variant: 'success', subtext: 'Full working days' },
          { key: 'half-days', title: 'Half Days', value: halfDayCount, icon: 'fa-solid fa-business-time', variant: 'info', subtext: 'Short shifts' },
          { key: 'absent', title: 'Days Absent', value: absentCount, icon: 'fa-solid fa-circle-xmark', variant: absentCount > 0 ? 'error' : 'info', subtext: 'Recorded absences' },
          { key: 'total-hours', title: 'Hours Worked', value: `${totalHours.toFixed(1)} hrs`, icon: 'fa-solid fa-hourglass-half', variant: 'primary', subtext: 'Selected month' },
        ]}
      />

      {tab === 'calendar' && (
        <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
          {profile && (
            <MonthlyAttendanceSpreadsheet
              employees={[profile]}
              attendanceRecords={attendanceRecords}
              leaves={leaves}
              selectedMonth={selectedMonth}
              onMonthChange={setSelectedMonth}
              monthOptions={monthOptions}
              loading={attLoading}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />
          )}
        </div>
      )}

      {tab === 'regularise' && (
        <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-neutral-900">My Regularisation Requests</h3>
            <Button size="sm" onClick={() => setRegOpen(true)}>New Request</Button>
          </div>
          {regLoading ? (
            <p className="text-xs text-neutral-400">Loading...</p>
          ) : regularisations.length === 0 ? (
            <p className="text-xs text-neutral-500 py-4">No regularisation requests submitted yet.</p>
          ) : (
            <div className="divide-y divide-neutral-100">
              {regularisations.map((r) => {
                const meta = (r.meta || {}) as Record<string, unknown>
                return (
                  <div key={r.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-primary-700 bg-primary-50 px-2 py-0.5 rounded">{r.ticket_number}</span>
                        <span className="font-semibold text-neutral-900">{String(meta.date || '')}</span>
                        <span className="text-neutral-400">{String(meta.reg_kind || '')}</span>
                      </div>
                      <p className="text-neutral-600 mt-0.5">
                        In: {String(meta.requested_in || '—')} • Out: {String(meta.requested_out || '—')} • {String(meta.reason || '')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge
                        label={r.status === 'resolved' ? 'APPROVED' : r.status === 'cancelled' ? 'WITHDRAWN' : r.status.toUpperCase()}
                        tone={r.status === 'resolved' ? 'teal' : r.status === 'pending' ? 'amber' : 'neutral'}
                      />
                      {r.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => withdrawMutation.mutate(r.id)}
                          className="px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'roster' && (
        <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900">5-Week Shift Roster</h3>
              <p className="text-xs text-neutral-500">{roster?.plan_name || 'Schedule'}</p>
            </div>
            {roster && <span className="text-xs font-mono text-neutral-500">{roster.start} to {roster.end}</span>}
          </div>
          {rosterLoading ? (
            <p className="text-xs text-neutral-400">Loading roster...</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {(roster?.days || []).map((d) => {
                const bg =
                  d.kind === 'HOLIDAY'
                    ? 'bg-purple-50 border-purple-200 text-purple-800'
                    : d.kind === 'LEAVE'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : d.kind === 'WEEKLY_OFF'
                    ? 'bg-neutral-100 border-neutral-200 text-neutral-500'
                    : 'bg-primary-50/40 border-primary-200/60 text-neutral-800'
                const isToday = d.date === todayStr
                return (
                  <div key={d.date} className={`p-2.5 rounded-lg border text-xs ${bg} ${isToday ? 'ring-2 ring-primary-500' : ''}`}>
                    <div className="flex items-center justify-between font-mono text-[10px] opacity-75">
                      <span>{d.date.slice(5)}</span>
                      {isToday && <span className="font-bold text-primary-700">TODAY</span>}
                    </div>
                    <p className="font-semibold truncate mt-1">{d.label}</p>
                    {d.shift_time && <p className="text-[10px] font-mono opacity-75 mt-0.5">{d.shift_time}</p>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Regularisation Modal */}
      {regOpen && (
        <Modal
          isOpen
          onClose={() => setRegOpen(false)}
          title="Request Attendance Regularisation"
          subtitle="Sent to your reporting manager for approval."
          size="md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              regMutation.mutate()
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Date" required>
                <Input
                  type="date"
                  max={todayStr}
                  value={regForm.date}
                  onChange={(e) => setRegForm({ ...regForm, date: e.target.value })}
                  required
                />
              </FormField>
              <FormField label="Request Kind" required>
                <Select
                  value={regForm.kind}
                  onChange={(e) => setRegForm({ ...regForm, kind: e.target.value as 'MISSED_PUNCH' | 'STATUS' | 'ON_DUTY' })}
                >
                  <option value="MISSED_PUNCH">Missed Punch</option>
                  <option value="STATUS">Status Correction</option>
                  <option value="ON_DUTY">On Duty / Field Work</option>
                </Select>
              </FormField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField label="Requested In Time">
                <Input
                  type="time"
                  value={regForm.requested_in}
                  onChange={(e) => setRegForm({ ...regForm, requested_in: e.target.value })}
                />
              </FormField>
              <FormField label="Requested Out Time">
                <Input
                  type="time"
                  value={regForm.requested_out}
                  onChange={(e) => setRegForm({ ...regForm, requested_out: e.target.value })}
                />
              </FormField>
            </div>
            <FormField label="Reason" required>
              <Textarea
                rows={3}
                value={regForm.reason}
                onChange={(e) => setRegForm({ ...regForm, reason: e.target.value })}
                placeholder="Explain missed punch or on-duty reason..."
                required
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setRegOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" disabled={regMutation.isPending || !regForm.reason.trim()}>
                {regMutation.isPending ? 'Submitting...' : 'Submit Request'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Geofence Outside Reason Modal */}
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
              placeholder="e.g. Client visit, field assignment..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setReasonModalOpen(false)}>Cancel</Button>
              <Button size="sm" disabled={!outsideReason.trim() || punching} onClick={() => submitPunch(pendingCoords, outsideReason.trim())}>
                Submit Punch
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
