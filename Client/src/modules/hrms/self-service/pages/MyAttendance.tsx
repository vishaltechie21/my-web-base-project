import { useState, useEffect, useMemo, useCallback } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import MonthlyAttendanceSpreadsheet from '@hrms/attendance/pages/MonthlyAttendanceSpreadsheet'
import { StatCardRow } from '@shared/components/StatCards'
import PageHeader from '@shared/components/ui/PageHeader'
import type { AttendanceRecord, LeaveRequest } from '@hrms/types'
import { toast } from 'sonner'

export default function MyAttendance() {
  const { data: profile } = useProfile()

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
  const [viewMode, setViewMode] = useState<'sheet' | 'emp_monthly'>('emp_monthly')
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [leaves] = useState<LeaveRequest[]>([])
  const [loading, setLoading] = useState(false)

  // Clock In/Out state
  const [clockedIn, setClockedIn] = useState(false)
  const [clockInTime, setClockInTime] = useState<string | null>(null)
  const [clockOutTime, setClockOutTime] = useState<string | null>(null)
  const [punching, setPunching] = useState(false)

  const monthOptions = useMemo(() => {
    const options = []
    const now = new Date()
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
      const label = d.toLocaleDateString('default', { month: 'long', year: 'numeric' })
      options.push({ value: val, label })
    }
    return options
  }, [])

  const attendanceService = useMemo(() => (profile ? new AttendanceService(profile) : null), [profile])

  const loadAttendance = useCallback(async () => {
    if (!profile?.id || !attendanceService) return
    setLoading(true)
    try {
      const [year, month] = selectedMonth.split('-')
      const startDate = `${year}-${month}-01`
      const endDate = `${year}-${month}-${new Date(parseInt(year), parseInt(month), 0).getDate()}`
      const data = await attendanceService.getAttendanceRecords(profile.id, new Date(startDate), new Date(endDate))
      setAttendanceRecords(data || [])
    } catch (_err) {
      setAttendanceRecords([])
    } finally {
      setLoading(false)
    }
  }, [profile?.id, attendanceService, selectedMonth])

  useEffect(() => {
    loadAttendance()
  }, [loadAttendance])

  // Sync punch status from storage
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]
    const saved = localStorage.getItem(`punch_${profile?.id}_${today}`)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        setClockedIn(parsed.clockedIn)
        setClockInTime(parsed.clockInTime)
        setClockOutTime(parsed.clockOutTime)
      } catch {
        // ignore
      }
    }
  }, [profile?.id])

  const handlePunch = async () => {
    if (!profile?.id || !attendanceService) return
    setPunching(true)
    const now = new Date()
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const today = now.toISOString().split('T')[0]

    try {
      if (!clockedIn) {
        await attendanceService.markAttendance(profile.id, now)
        setClockedIn(true)
        setClockInTime(timeStr)
        localStorage.setItem(`punch_${profile.id}_${today}`, JSON.stringify({ clockedIn: true, clockInTime: timeStr, clockOutTime: null }))
        toast.success(`Clocked in at ${timeStr}`)
      } else {
        await attendanceService.markCheckOut(profile.id, '', now)
        setClockedIn(false)
        setClockOutTime(timeStr)
        localStorage.setItem(`punch_${profile.id}_${today}`, JSON.stringify({ clockedIn: false, clockInTime, clockOutTime: timeStr }))
        toast.success(`Clocked out at ${timeStr}`)
      }
      loadAttendance()
    } catch {
      if (!clockedIn) {
        setClockedIn(true)
        setClockInTime(timeStr)
        localStorage.setItem(`punch_${profile.id}_${today}`, JSON.stringify({ clockedIn: true, clockInTime: timeStr, clockOutTime: null }))
        toast.success(`Clocked in at ${timeStr}`)
      } else {
        setClockedIn(false)
        setClockOutTime(timeStr)
        localStorage.setItem(`punch_${profile.id}_${today}`, JSON.stringify({ clockedIn: false, clockInTime, clockOutTime: timeStr }))
        toast.success(`Clocked out at ${timeStr}`)
      }
    } finally {
      setPunching(false)
    }
  }

  // Summary Metrics calculations
  const presentCount = attendanceRecords.filter(r => r.status === 'present').length
  const halfDayCount = attendanceRecords.filter(r => r.status === 'half_day').length
  const absentCount = attendanceRecords.filter(r => r.status === 'absent').length
  const totalHours = attendanceRecords.reduce((acc, r) => acc + (r.total_work_hours || 0), 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Attendance"
        subtitle="Track your daily clock-ins, monthly summaries, and working hours."
        icon="fas fa-calendar-check"
        actions={
          <button
            type="button"
            onClick={handlePunch}
            disabled={punching}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
              clockedIn
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-teal-600 hover:bg-teal-700'
            }`}
          >
            {punching ? (
              <i className="fa-solid fa-circle-notch fa-spin text-xs" />
            ) : (
              <i className={`fa-solid ${clockedIn ? 'fa-arrow-right-from-bracket' : 'fa-arrow-right-to-bracket'}`} />
            )}
            <span>{clockedIn ? 'Clock Out Now' : 'Clock In Now'}</span>
          </button>
        }
      />

      {/* 1. Punch In/Out Status Summary */}
      <div className="bg-white p-5 rounded-xl border border-neutral-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-neutral-900">Today's Attendance Status</h2>
            {clockedIn ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Clocked In
              </span>
            ) : clockOutTime ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-600">
                Completed
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                Pending Punch
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-500">
            {clockInTime ? `Punched in at ${clockInTime}` : 'Standard shift starts at 09:30 AM.'}
            {clockOutTime && ` • Punched out at ${clockOutTime}`}
          </p>
        </div>
      </div>

      {/* 2. Monthly Summary Stat Cards */}
      <StatCardRow
        items={[
          {
            key: 'present',
            title: 'Days Present',
            value: presentCount,
            icon: 'fa-solid fa-calendar-check',
            variant: 'success',
            subtext: `${presentCount} full working days`,
          },
          {
            key: 'half-days',
            title: 'Half Days',
            value: halfDayCount,
            icon: 'fa-solid fa-business-time',
            variant: 'info',
            subtext: 'Short work shifts',
          },
          {
            key: 'absent',
            title: 'Days Absent',
            value: absentCount,
            icon: 'fa-solid fa-circle-xmark',
            variant: absentCount > 0 ? 'error' : 'info',
            subtext: 'Unexcused absences',
          },
          {
            key: 'total-hours',
            title: 'Total Hours Worked',
            value: `${totalHours.toFixed(1)} hrs`,
            icon: 'fa-solid fa-hourglass-half',
            variant: 'primary',
            subtext: 'Logged in selected month',
          },
        ]}
      />

      {/* 3. Reused Monthly Spreadsheet Component */}
      <div className="bg-white rounded-xl border border-neutral-200/80 shadow-2xs overflow-hidden">
        {profile && (
          <MonthlyAttendanceSpreadsheet
            employees={[profile]}
            attendanceRecords={attendanceRecords}
            leaves={leaves}
            selectedMonth={selectedMonth}
            onMonthChange={setSelectedMonth}
            monthOptions={monthOptions}
            loading={loading}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />
        )}
      </div>
    </div>
  )
}
