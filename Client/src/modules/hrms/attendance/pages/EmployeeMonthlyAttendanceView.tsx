import { useState, useMemo } from 'react'
import type { CrmUserProfile } from '@shared/types/user'
import type { AttendanceRecord, WorkingShift, LeaveRequest } from '@hrms/types'
import Swal from 'sweetalert2'
import { useWorkCalendar } from '@hrms/attendance/hooks/useWorkCalendar'
import { isOutsideEmployment } from '@hrms/attendance/utils/attendanceCalendar'

interface EmployeeMonthlyAttendanceViewProps {
  employees: CrmUserProfile[]
  selectedEmployeeId?: string
  onSelectEmployee?: (empId: string) => void
  attendanceRecords: AttendanceRecord[]
  leaves: LeaveRequest[]
  selectedMonth: string // YYYY-MM
  onMonthChange: (month: string) => void
  monthOptions: { value: string; label: string }[]
  shifts?: WorkingShift[]
  viewMode: 'sheet' | 'emp_monthly'
  onViewModeChange: (mode: 'sheet' | 'emp_monthly') => void
}

interface CalendarDayData {
  dayNum: number
  dateStr: string
  dayOfWeek: number // 0 = Sun, 6 = Sat
  status: 'present' | 'late' | 'half_day' | 'absent' | 'leave' | 'wfh' | 'holiday' | 'weekly_off' | 'upcoming' | 'not_employed'
  statusLabel: string
  badgeText: string
  checkIn: string | null
  checkOut: string | null
  totalHours: number | null
  remarks: string | null
  workMode: string
  isWeeklyOff: boolean
  isToday: boolean
  isFuture: boolean
}

export default function EmployeeMonthlyAttendanceView({
  employees,
  selectedEmployeeId,
  onSelectEmployee,
  attendanceRecords,
  leaves,
  selectedMonth,
  onMonthChange,
  monthOptions,
  viewMode,
  onViewModeChange,
}: EmployeeMonthlyAttendanceViewProps) {
  const { holidayOn, isWeeklyOffFor, isDayOff } = useWorkCalendar()

  // Current active employee
  const currentEmpId = selectedEmployeeId || (employees.length > 0 ? employees[0].id : '')
  const currentEmployee = useMemo(() => {
    return employees.find((e) => e.id === currentEmpId) || employees[0] || null
  }, [employees, currentEmpId])

  // Parse Month and Year
  const { year, month, daysInMonth, firstDayOfWeek } = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-')
    const y = parseInt(yStr, 10) || new Date().getFullYear()
    const m = parseInt(mStr, 10) || new Date().getMonth() + 1
    const totalDays = new Date(y, m, 0).getDate()
    const firstDay = new Date(y, m - 1, 1).getDay() // 0 = Sun
    const dt = new Date(y, m - 1, 1)
    const label = dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    return { year: y, month: m, daysInMonth: totalDays, firstDayOfWeek: firstDay, monthLabel: label }
  }, [selectedMonth])

  const todayStr = useMemo(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  }, [])

  // Month navigation
  const handlePrevMonth = () => {
    const prevDate = new Date(year, month - 2, 1)
    const val = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`
    onMonthChange(val)
  }

  const handleNextMonth = () => {
    const nextDate = new Date(year, month, 1)
    const val = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`
    onMonthChange(val)
  }

  // Employee's attendance records for the month mapped by date
  const employeeRecordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>()
    if (!currentEmployee) return map
    for (const r of attendanceRecords) {
      if (r.user_id !== currentEmployee.id || !r.date) continue
      const dStr = r.date.includes('T') ? r.date.split('T')[0] : r.date
      map.set(dStr, r)
    }
    return map
  }, [attendanceRecords, currentEmployee])

  // Employee's approved leaves for the month mapped by date
  const employeeLeaveMap = useMemo(() => {
    const map = new Map<string, LeaveRequest>()
    if (!currentEmployee) return map
    for (const l of leaves) {
      if (l.user_id !== currentEmployee.id || l.status !== 'approved') continue
      if (l.is_short_leave && l.sl_date) {
        map.set(l.sl_date.split('T')[0], l)
      } else if (l.start_date && l.end_date) {
        const cur = new Date(l.start_date)
        const end = new Date(l.end_date)
        while (cur <= end) {
          const s = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
          map.set(s, l)
          cur.setDate(cur.getDate() + 1)
        }
      }
    }
    return map
  }, [leaves, currentEmployee])

  // Calendar Days array
  const calendarDays = useMemo(() => {
    const list: CalendarDayData[] = []

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month - 1, d)
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const dayOfWeek = dateObj.getDay()
      const isWeeklyOff = isWeeklyOffFor(currentEmployee, dateStr)
      const isToday = dateStr === todayStr
      const isFuture = dateStr > todayStr

      const holiday = holidayOn(dateStr)
      const notEmployed = isOutsideEmployment(currentEmployee, dateStr)
      // An "absent" on a day off or before joining was put there by the auto-marking: it is no absence.
      const saved = employeeRecordMap.get(dateStr)
      const record = saved?.status === 'absent' && isDayOff(currentEmployee, dateStr) ? undefined : saved
      const leave = employeeLeaveMap.get(dateStr)

      let status: CalendarDayData['status'] = 'upcoming'
      let statusLabel = 'Upcoming'
      let badgeText = '-'
      let checkIn: string | null = null
      let checkOut: string | null = null
      let totalHours: number | null = null
      let remarks: string | null = null
      const workMode = 'Office'

      if (record) {
        checkIn = record.check_in_time
          ? new Date(record.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
          : null
        checkOut = record.check_out_time
          ? new Date(record.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false })
          : null
        totalHours = record.total_work_hours
        remarks = record.remarks

        const stLower = (record.status || '').toLowerCase()
        const remLower = (record.remarks || '').toLowerCase()
        const isLate = remLower.includes('late')

        if (stLower === 'present') {
          if (isLate) {
            status = 'late'
            statusLabel = 'Late'
            badgeText = 'LT'
          } else {
            status = 'present'
            statusLabel = 'Present'
            badgeText = 'P'
          }
        } else if (stLower === 'half_day') {
          status = 'half_day'
          statusLabel = 'Half Day'
          badgeText = 'HD'
        } else if (stLower === 'on_leave') {
          status = 'leave'
          statusLabel = 'Leave'
          badgeText = 'L'
        } else if (stLower === 'weekly_off') {
          status = 'weekly_off'
          statusLabel = 'Weekly Off'
          badgeText = 'Off'
        } else if (stLower === 'holiday') {
          status = 'holiday'
          statusLabel = 'Holiday'
          badgeText = 'H'
        } else if (stLower === 'absent') {
          status = 'absent'
          statusLabel = 'Absent'
          badgeText = 'A'
        }
      } else if (notEmployed) {
        status = 'not_employed'
        statusLabel = 'Not employed'
      } else if (holiday) {
        status = 'holiday'
        statusLabel = 'Holiday'
        badgeText = 'H'
        remarks = holiday
      } else if (leave) {
        status = 'leave'
        statusLabel = 'Approved Leave'
        badgeText = 'L'
        remarks = leave.reason || 'Approved Leave'
      } else if (isWeeklyOff) {
        status = 'weekly_off'
        statusLabel = 'Weekly Off'
        badgeText = 'Off'
      } else if (isFuture) {
        status = 'upcoming'
        statusLabel = 'Upcoming'
        badgeText = '-'
      } else if (isToday) {
        // The shift may still start: a night shift begins late in the evening.
        status = 'upcoming'
        statusLabel = 'No check-in yet'
        badgeText = '-'
      } else {
        // Past working day without punch
        status = 'absent'
        statusLabel = 'Absent'
        badgeText = 'A'
      }

      list.push({
        dayNum: d,
        dateStr,
        dayOfWeek,
        status,
        statusLabel,
        badgeText,
        checkIn,
        checkOut,
        totalHours,
        remarks,
        workMode,
        isWeeklyOff,
        isToday,
        isFuture,
      })
    }

    return list
  }, [year, month, daysInMonth, todayStr, employeeRecordMap, employeeLeaveMap, currentEmployee, holidayOn, isWeeklyOffFor, isDayOff])

  // Selected Day state (defaults to today or 1st day of month)
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
    const now = new Date()
    const nowStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    return nowStr.startsWith(selectedMonth) ? nowStr : `${selectedMonth}-01`
  })

  // Selected day data
  const selectedDayData = useMemo(() => {
    const found = calendarDays.find((d) => d.dateStr === selectedDateStr)
    return found || calendarDays[0] || null
  }, [calendarDays, selectedDateStr])

  // Monthly stats calculations for the 6 cards matching reference
  const stats = useMemo(() => {
    let workingDaysCount = 0
    let presentDays = 0
    let lateCount = 0
    let leavesCount = 0
    let absentCount = 0
    let totalWorkMinutes = 0
    let daysWithHours = 0

    for (const d of calendarDays) {
      if (!d.isWeeklyOff && d.status !== 'holiday' && d.status !== 'not_employed') {
        workingDaysCount++
      }

      if (d.status === 'present') {
        presentDays += 1
      } else if (d.status === 'late') {
        presentDays += 1
        lateCount += 1
      } else if (d.status === 'half_day') {
        presentDays += 0.5
      } else if (d.status === 'leave') {
        leavesCount += 1
      } else if (d.status === 'absent' && !d.isFuture) {
        absentCount += 1
      }

      if (d.totalHours && d.totalHours > 0) {
        totalWorkMinutes += d.totalHours * 60
        daysWithHours++
      }
    }

    const attendanceRate = workingDaysCount > 0 ? Math.min(100, Math.round(((presentDays + leavesCount) / workingDaysCount) * 100)) : 0
    const avgMinutes = daysWithHours > 0 ? Math.round(totalWorkMinutes / daysWithHours) : 0
    const avgH = Math.floor(avgMinutes / 60)
    const avgM = avgMinutes % 60
    const avgHoursStr = daysWithHours > 0 ? `${avgH}h ${avgM}m` : '0h 00m'

    return {
      workingDays: workingDaysCount,
      present: presentDays,
      attendanceRate,
      lateMarks: lateCount,
      leavesTaken: leavesCount,
      absent: absentCount,
      avgHours: avgHoursStr,
    }
  }, [calendarDays])

  // Handle Regularization button
  const handleRequestRegularization = () => {
    if (!selectedDayData) return
    void Swal.fire({
      title: 'Request Regularization',
      text: `Submit attendance regularization request for ${selectedDayData.dateStr}?`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Submit Request',
      confirmButtonColor: 'var(--color-primary)',
      cancelButtonText: 'Cancel',
    }).then((res) => {
      if (res.isConfirmed) {
        void Swal.fire({
          title: 'Submitted!',
          text: 'Your attendance regularization request has been sent for approval.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
        })
      }
    })
  }

  // Get color styles for calendar cell
  const getCellClasses = (day: CalendarDayData, isSelected: boolean) => {
    let baseBg = 'bg-white'
    let borderCol = 'border-neutral-200'

    switch (day.status) {
      case 'present':
        baseBg = 'bg-emerald-50/40 hover:bg-emerald-50/80'
        borderCol = 'border-emerald-200/70'
        break
      case 'late':
        baseBg = 'bg-amber-50/50 hover:bg-amber-50/90'
        borderCol = 'border-amber-200/80'
        break
      case 'half_day':
        baseBg = 'bg-sky-50/40 hover:bg-sky-50/80'
        borderCol = 'border-sky-200/70'
        break
      case 'absent':
        baseBg = 'bg-rose-50/50 hover:bg-rose-50/90'
        borderCol = 'border-rose-200/80'
        break
      case 'leave':
        baseBg = 'bg-purple-50/40 hover:bg-purple-50/80'
        borderCol = 'border-purple-200/70'
        break
      case 'holiday':
        baseBg = 'bg-teal-50/40 hover:bg-teal-50/80'
        borderCol = 'border-teal-200/70'
        break
      case 'weekly_off':
        baseBg = 'bg-neutral-50 hover:bg-neutral-100/60'
        borderCol = 'border-neutral-200/60'
        break
      case 'upcoming':
      default:
        baseBg = 'bg-white hover:bg-neutral-50'
        borderCol = 'border-neutral-100'
        break
    }

    if (isSelected) {
      return `${baseBg} ring-2 ring-primary-600 shadow-md ${borderCol}`
    }
    return `${baseBg} ${borderCol}`
  }

  // Pill badge render
  const renderCellBadge = (status: CalendarDayData['status']) => {
    switch (status) {
      case 'present':
        return <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-1 rounded">P</span>
      case 'late':
        return <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1 rounded">LT</span>
      case 'half_day':
        return <span className="text-[10px] font-bold text-sky-700 bg-sky-100 px-1 rounded">HD</span>
      case 'absent':
        return <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1 rounded">A</span>
      case 'leave':
        return <span className="text-[10px] font-bold text-purple-700 bg-purple-100 px-1 rounded">L</span>
      case 'holiday':
        return <span className="text-[10px] font-bold text-teal-700 bg-teal-100 px-1 rounded">H</span>
      case 'weekly_off':
        return <span className="text-[9px] font-semibold text-neutral-500 bg-neutral-200/80 px-1 rounded">Off</span>
      default:
        return null
    }
  }

  const initials = currentEmployee?.name
    ? currentEmployee.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'EM'

  const displayEmpId = currentEmployee?.employee_id || (currentEmployee?.id ? currentEmployee.id.slice(0, 7).toUpperCase() : 'MG-001')
  const empRole = currentEmployee?.role || 'Staff'
  const empDept = currentEmployee?.department || 'No department'
  const dateOfJoining = currentEmployee?.date_of_joining
    ? new Date(currentEmployee.date_of_joining).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : 'date not set'

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Top Employee Profile Strip (matches reference screenshot) */}
      <div className="bg-white rounded-2xl shadow-sm border border-neutral-200/80 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Left: Avatar, Name, Badges & Selector */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-primary-700 text-white font-bold flex items-center justify-center text-sm shadow-xs flex-shrink-0">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-neutral-900 truncate">
                {currentEmployee?.name || 'Employee Attendance'}
              </h2>

              {/* Employee Switcher Dropdown */}
              {employees.length > 1 && onSelectEmployee && (
                <select
                  value={currentEmpId}
                  onChange={(e) => onSelectEmployee(e.target.value)}
                  className="text-xs bg-neutral-100 hover:bg-neutral-200/80 border border-neutral-200 font-semibold text-neutral-700 py-0.5 px-2 rounded-lg cursor-pointer focus:outline-none transition-colors"
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name || 'Unnamed'} ({emp.employee_id || emp.id.slice(0, 6).toUpperCase()})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mt-1 text-[11px] text-neutral-500 font-medium">
              <span className="bg-neutral-100 border border-neutral-200 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold text-neutral-700">
                ID: {displayEmpId}
              </span>
              <span className="text-neutral-300">•</span>
              <span className="capitalize">{empRole}</span>
              <span className="text-neutral-300">•</span>
              <span>{empDept}</span>
              <span className="text-neutral-300">•</span>
              <span>Joined {dateOfJoining}</span>
            </div>
          </div>
        </div>

        {/* Right: Month Selector & View Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 self-end md:self-center">
          {/* Month Switcher (< Month Year >) */}
          <div className="flex items-center gap-1 bg-white border border-neutral-200/90 rounded-xl p-1 shadow-xs">
            <button
              onClick={handlePrevMonth}
              title="Previous Month"
              className="w-7 h-7 flex items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 transition-colors"
            >
              <i className="fas fa-chevron-left text-xs"></i>
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => onMonthChange(e.target.value)}
              className="bg-transparent text-xs font-semibold text-neutral-800 py-1 px-1.5 border-none focus:outline-none cursor-pointer"
            >
              {monthOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              onClick={handleNextMonth}
              title="Next Month"
              className="w-7 h-7 flex items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 transition-colors"
            >
              <i className="fas fa-chevron-right text-xs"></i>
            </button>
          </div>

          {/* View Mode Toggle Pill */}
          <div className="inline-flex bg-neutral-200/80 p-0.5 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => onViewModeChange('sheet')}
              className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'sheet'
                  ? 'bg-white text-primary font-bold shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <i className="fas fa-table-cells text-xs"></i>
              <span>Monthly Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('emp_monthly')}
              className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'emp_monthly'
                  ? 'bg-white text-primary font-bold shadow-xs'
                  : 'text-neutral-600 hover:text-neutral-900'
              }`}
            >
              <i className="fas fa-calendar-alt text-xs"></i>
              <span>Emp Monthly View</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6 Minimal Stat Cards (matching reference screenshot) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        {/* 1. Working Days */}
        <div className="bg-white border-t-2 border-t-primary-600 border border-neutral-200/80 rounded-xl p-3 shadow-2xs">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Working Days</p>
          <p className="text-xl font-black text-neutral-800 mt-0.5">{stats.workingDays}</p>
          <p className="text-[10px] text-neutral-400 mt-0.5 truncate">Excl. weekly offs & holidays</p>
        </div>

        {/* 2. Present */}
        <div className="bg-white border-t-2 border-t-emerald-500 border border-neutral-200/80 rounded-xl p-3 shadow-2xs">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Present</p>
          <p className="text-xl font-black text-emerald-600 mt-0.5">{stats.present}</p>
          <p className="text-[10px] text-emerald-600/80 font-medium mt-0.5">{stats.attendanceRate}% attendance</p>
        </div>

        {/* 3. Late Marks */}
        <div className="bg-white border-t-2 border-t-amber-500 border border-neutral-200/80 rounded-xl p-3 shadow-2xs">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Late Marks</p>
          <p className="text-xl font-black text-amber-600 mt-0.5">{stats.lateMarks}</p>
          <p className="text-[10px] text-neutral-400 mt-0.5 truncate">Check-in after shift time</p>
        </div>

        {/* 4. Leaves Taken */}
        <div className="bg-white border-t-2 border-t-orange-500 border border-neutral-200/80 rounded-xl p-3 shadow-2xs">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Leaves Taken</p>
          <p className="text-xl font-black text-orange-600 mt-0.5">{stats.leavesTaken}</p>
          <p className="text-[10px] text-neutral-400 mt-0.5 truncate">Approved leaves</p>
        </div>

        {/* 5. Absent */}
        <div className="bg-white border-t-2 border-t-rose-500 border border-neutral-200/80 rounded-xl p-3 shadow-2xs">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Absent</p>
          <p className="text-xl font-black text-rose-600 mt-0.5">{stats.absent}</p>
          <p className="text-[10px] text-rose-500/80 font-medium mt-0.5">Needs regularization</p>
        </div>

        {/* 6. Avg. Hours */}
        <div className="bg-white border-t-2 border-t-indigo-500 border border-neutral-200/80 rounded-xl p-3 shadow-2xs">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">Avg. Hours</p>
          <p className="text-xl font-black text-indigo-600 mt-0.5">{stats.avgHours}</p>
          <p className="text-[10px] text-neutral-400 mt-0.5 truncate">Per working day</p>
        </div>
      </div>

      {/* Main Content: 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Attendance Calendar (approx 70% width) */}
        <div className="lg:col-span-8 bg-white rounded-2xl shadow-sm border border-neutral-200/80 p-4 flex flex-col">
          {/* Header & Legend Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-neutral-100">
            <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <i className="fas fa-calendar-days text-primary-600"></i>
              Attendance calendar
            </h3>

            {/* Legend Pills (matches reference image) */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-medium text-neutral-600">
              <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">Present</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Late</span>
              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">Half day</span>
              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">Absent</span>
              <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">Leave</span>
              <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800">Holiday</span>
              <span className="px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-700">Weekly off</span>
            </div>
          </div>

          {/* Calendar 7-Day Grid */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 pt-3">
            {/* Weekday Headers */}
            {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((w, idx) => (
              <div
                key={w}
                className={`text-center text-[10px] font-bold py-1 ${
                  idx === 0 ? 'text-amber-700' : 'text-neutral-500'
                }`}
              >
                {w}
              </div>
            ))}

            {/* Empty slots for days prior to 1st of month */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[64px] bg-neutral-50/40 rounded-xl border border-transparent"></div>
            ))}

            {/* Days in Month */}
            {calendarDays.map((day) => {
              const isSelected = day.dateStr === selectedDateStr

              return (
                <div
                  key={day.dateStr}
                  onClick={() => setSelectedDateStr(day.dateStr)}
                  className={`min-h-[68px] sm:min-h-[72px] p-1.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${getCellClasses(
                    day,
                    isSelected,
                  )}`}
                >
                  {/* Top row: day number and status badge */}
                  <div className="flex items-start justify-between">
                    <span
                      className={`text-xs font-bold ${
                        day.isWeeklyOff ? 'text-amber-800' : day.isToday ? 'text-primary-700' : 'text-neutral-700'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                    {renderCellBadge(day.status)}
                  </div>

                  {/* Bottom row: punches or status description */}
                  <div className="text-[10px] leading-tight">
                    {day.checkIn && day.checkOut ? (
                      <span className="font-mono text-neutral-700 font-semibold block truncate">
                        {day.checkIn} - {day.checkOut}
                      </span>
                    ) : day.checkIn ? (
                      <span className="font-mono text-emerald-700 font-semibold block truncate">
                        {day.checkIn} - ...
                      </span>
                    ) : day.status === 'weekly_off' ? (
                      <span className="text-neutral-400 font-medium block truncate">Off</span>
                    ) : day.status === 'leave' ? (
                      <span className="text-purple-600 font-medium block truncate">Leave</span>
                    ) : day.status === 'holiday' ? (
                      <span className="text-teal-600 font-medium block truncate">{day.remarks || 'Holiday'}</span>
                    ) : day.status === 'absent' && !day.isFuture ? (
                      <span className="text-rose-500 font-semibold block truncate">Absent</span>
                    ) : (
                      <span className="text-neutral-300 block">-</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right Column: Selected Day Detail + Leave Balance (approx 30% width) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Card 1: Selected Day Detail */}
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-200/80 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">Selected day</p>
            <div className="flex items-center justify-between mt-1 pb-3 border-b border-neutral-100">
              <h4 className="text-sm font-bold text-neutral-900">
                {selectedDayData
                  ? new Date(selectedDayData.dateStr).toLocaleDateString('en-US', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'Select a day'}
              </h4>
              {selectedDayData && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize ${
                    selectedDayData.status === 'present'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedDayData.status === 'late'
                        ? 'bg-amber-100 text-amber-800'
                        : selectedDayData.status === 'half_day'
                          ? 'bg-sky-100 text-sky-800'
                          : selectedDayData.status === 'absent'
                            ? 'bg-rose-100 text-rose-800'
                            : selectedDayData.status === 'leave'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  {selectedDayData.statusLabel}
                </span>
              )}
            </div>

            {/* 4 Metrics Grid */}
            <div className="grid grid-cols-2 gap-3 py-3 border-b border-neutral-100">
              <div>
                <p className="text-[10px] font-semibold text-neutral-400 uppercase">Check-in</p>
                <p className="text-sm font-mono font-bold text-neutral-800 mt-0.5">
                  {selectedDayData?.checkIn || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold text-neutral-400 uppercase">Check-out</p>
                <p className="text-sm font-mono font-bold text-neutral-800 mt-0.5">
                  {selectedDayData?.checkOut || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold text-neutral-400 uppercase">Net Hours</p>
                <p className="text-sm font-mono font-bold text-neutral-800 mt-0.5">
                  {selectedDayData?.totalHours ? `${selectedDayData.totalHours.toFixed(1)} hrs` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold text-neutral-400 uppercase">Work Mode</p>
                <p className="text-sm font-bold text-neutral-800 mt-0.5">
                  {selectedDayData?.workMode || 'Office'}
                </p>
              </div>
            </div>

            {/* Remarks / Regularization Note */}
            <div className="py-3">
              <p className="text-xs text-neutral-500">
                {selectedDayData?.remarks
                  ? selectedDayData.remarks
                  : selectedDayData?.status === 'absent'
                    ? 'No punch recorded. Not regularized yet.'
                    : selectedDayData?.status === 'weekly_off'
                      ? 'Scheduled weekly off.'
                      : 'Punch recorded via biometric/web log.'}
              </p>
            </div>

            {/* Request Regularization Action Button */}
            <button
              onClick={handleRequestRegularization}
              className="w-full bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white font-semibold text-xs py-2 px-3 rounded-xl transition-colors shadow-xs cursor-pointer"
            >
              Request regularization
            </button>
          </div>

          {/* Card 2: Leave Balance - this year (matches reference image) */}
          <div className="bg-white rounded-2xl shadow-sm border border-neutral-200/80 p-4">
            <h4 className="text-xs font-bold text-neutral-900 pb-2 border-b border-neutral-100 flex items-center justify-between">
              <span>Leave balance - this year</span>
              <i className="fas fa-umbrella-beach text-primary-600 text-xs"></i>
            </h4>

            <div className="flex flex-col gap-3 mt-3">
              {/* Earned Leave */}
              <div>
                <div className="flex justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>Earned leave</span>
                  <span className="text-neutral-500 text-[11px]">13 left of 15</span>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-primary-600 h-1.5 rounded-full" style={{ width: '86%' }}></div>
                </div>
              </div>

              {/* Casual Leave */}
              <div>
                <div className="flex justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>Casual leave</span>
                  <span className="text-neutral-500 text-[11px]">11 left of 14</span>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-primary-600 h-1.5 rounded-full" style={{ width: '78%' }}></div>
                </div>
              </div>

              {/* Medical / Sick Leave */}
              <div>
                <div className="flex justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>Medical / sick leave</span>
                  <span className="text-neutral-500 text-[11px]">7 left of 8</span>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-primary-600 h-1.5 rounded-full" style={{ width: '87%' }}></div>
                </div>
              </div>

              {/* Short Leave */}
              <div>
                <div className="flex justify-between text-xs font-medium text-neutral-700 mb-1">
                  <span>Short leave</span>
                  <span className="text-neutral-500 text-[11px]">5 left of 5</span>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-primary-600 h-1.5 rounded-full" style={{ width: '100%' }}></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

