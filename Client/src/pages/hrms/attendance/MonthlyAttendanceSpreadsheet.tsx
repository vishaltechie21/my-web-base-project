import React, { useState, useMemo } from 'react'
import type { CrmUserProfile } from '../../../types/user'
import type { AttendanceRecord, WorkingShift } from '../../../types/hrms'
import type { LeaveRequest } from '../../../types/hrms'

interface MonthlyAttendanceSpreadsheetProps {
  employees: CrmUserProfile[]
  attendanceRecords: AttendanceRecord[]
  leaves: LeaveRequest[]
  selectedMonth: string // YYYY-MM
  onMonthChange: (month: string) => void
  monthOptions: { value: string; label: string }[]
  shifts?: WorkingShift[]
  loading?: boolean
  searchTerm?: string
  onSearchChange?: (term: string) => void
  viewMode: 'sheet' | 'emp_monthly'
  onViewModeChange: (mode: 'sheet' | 'emp_monthly') => void
  onSelectEmployee?: (empId: string) => void
}

interface CellStatus {
  badge: 'P' | 'A' | 'L' | 'HD' | 'LT' | 'WO' | '-'
  tooltip: string
  workHours?: number | null
}

export default function MonthlyAttendanceSpreadsheet({
  employees,
  attendanceRecords,
  leaves,
  selectedMonth,
  onMonthChange,
  monthOptions,
  shifts = [],
  loading = false,
  searchTerm = '',
  onSearchChange,
  viewMode,
  onViewModeChange,
  onSelectEmployee,
}: MonthlyAttendanceSpreadsheetProps) {
  const [localSearch, setLocalSearch] = useState('')
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>('all')

  const effectiveSearch = onSearchChange ? searchTerm : localSearch
  const handleSearchChange = (val: string) => {
    if (onSearchChange) {
      onSearchChange(val)
    } else {
      setLocalSearch(val)
    }
  }

  // Parse Year and Month
  const { year, month, daysInMonth, dayList } = useMemo(() => {
    const [yStr, mStr] = selectedMonth.split('-')
    const y = parseInt(yStr, 10) || new Date().getFullYear()
    const m = parseInt(mStr, 10) || new Date().getMonth() + 1
    const totalDays = new Date(y, m, 0).getDate()

    const list = Array.from({ length: totalDays }, (_, i) => {
      const dayNum = i + 1
      const dateObj = new Date(y, m - 1, dayNum)
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`
      const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' })
      const isSunday = dateObj.getDay() === 0
      const isSaturday = dateObj.getDay() === 6
      return {
        dayNum,
        dateStr,
        dayName,
        isSunday,
        isSaturday,
        isWeekend: isSunday,
      }
    })

    return { year: y, month: m, daysInMonth: totalDays, dayList: list }
  }, [selectedMonth])

  const todayStr = useMemo(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  }, [])

  // Month navigation helpers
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

  // Fast map lookups: user_id -> dateStr -> AttendanceRecord
  const attendanceMap = useMemo(() => {
    const map = new Map<string, Map<string, AttendanceRecord>>()
    for (const record of attendanceRecords) {
      if (!record.date || !record.user_id) continue
      const dStr = record.date.includes('T') ? record.date.split('T')[0] : record.date
      let userMap = map.get(record.user_id)
      if (!userMap) {
        userMap = new Map()
        map.set(record.user_id, userMap)
      }
      userMap.set(dStr, record)
    }
    return map
  }, [attendanceRecords])

  // Fast map lookups: user_id -> Set of leave date strings (YYYY-MM-DD)
  const leaveMap = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const leave of leaves) {
      if (leave.status !== 'approved' || !leave.user_id) continue
      let userSet = map.get(leave.user_id)
      if (!userSet) {
        userSet = new Set()
        map.set(leave.user_id, userSet)
      }
      if (leave.is_short_leave && leave.sl_date) {
        userSet.add(leave.sl_date.split('T')[0])
      } else if (leave.start_date && leave.end_date) {
        const cur = new Date(leave.start_date)
        const end = new Date(leave.end_date)
        while (cur <= end) {
          const s = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
          userSet.add(s)
          cur.setDate(cur.getDate() + 1)
        }
      }
    }
    return map
  }, [leaves])

  // Filter employees by search and shift
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      if (effectiveSearch) {
        const query = effectiveSearch.toLowerCase()
        const name = (emp.name || '').toLowerCase()
        const email = (emp.email || '').toLowerCase()
        const empId = (emp.employee_id || '').toLowerCase()
        if (
          !name.includes(query) &&
          !email.includes(query) &&
          !empId.includes(query)
        ) {
          return false
        }
      }

      if (selectedShiftFilter !== 'all') {
        if (selectedShiftFilter === '__unassigned__') {
          if (emp.shift_id) return false
        } else {
          if (emp.shift_id !== selectedShiftFilter) return false
        }
      }

      return true
    })
  }, [employees, effectiveSearch, selectedShiftFilter])

  // Helper to determine status of a single day cell for an employee
  const getCellStatus = (empId: string, dateStr: string, isSunday: boolean): CellStatus => {
    const record = attendanceMap.get(empId)?.get(dateStr)
    const isFuture = dateStr > todayStr
    const hasApprovedLeave = leaveMap.get(empId)?.has(dateStr)

    if (record) {
      const statusLower = (record.status || '').toLowerCase()
      const remarks = (record.remarks || '').toLowerCase()
      const isLate = remarks.includes('late')

      if (statusLower === 'present') {
        if (isLate) {
          return {
            badge: 'LT',
            tooltip: `Late Check-in${record.check_in_time ? ` at ${new Date(record.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`,
            workHours: record.total_work_hours,
          }
        }
        return {
          badge: 'P',
          tooltip: `Present${record.check_in_time ? ` (${new Date(record.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${record.check_out_time ? new Date(record.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Ongoing'})` : ''}`,
          workHours: record.total_work_hours,
        }
      }

      if (statusLower === 'half_day') {
        return {
          badge: 'HD',
          tooltip: `Half Day${record.total_work_hours ? ` (${record.total_work_hours} hrs)` : ''}`,
          workHours: record.total_work_hours,
        }
      }

      if (statusLower === 'on_leave') {
        return {
          badge: 'L',
          tooltip: `On Leave: ${record.remarks || 'Approved'}`,
        }
      }

      if (statusLower === 'weekly_off' || statusLower === 'holiday') {
        return {
          badge: 'WO',
          tooltip: statusLower === 'holiday' ? 'Holiday' : 'Weekly Off',
        }
      }

      if (statusLower === 'absent') {
        return {
          badge: 'A',
          tooltip: `Absent${record.remarks ? `: ${record.remarks}` : ''}`,
        }
      }
    }

    if (hasApprovedLeave) {
      return {
        badge: 'L',
        tooltip: 'Approved Leave',
      }
    }

    if (isSunday) {
      return {
        badge: 'WO',
        tooltip: 'Weekly Off (Sunday)',
      }
    }

    if (isFuture) {
      return {
        badge: '-',
        tooltip: 'Upcoming date',
      }
    }

    // Past working day without check-in or leave
    return {
      badge: 'A',
      tooltip: 'Absent (No Record)',
    }
  }

  // Calculate row summary totals for each employee
  const employeeSummaries = useMemo(() => {
    const summaryMap = new Map<
      string,
      {
        present: number
        absent: number
        leave: number
        halfDay: number
        late: number
        weeklyOff: number
        totalPaidDays: number
      }
    >()

    for (const emp of filteredEmployees) {
      let present = 0
      let absent = 0
      let leave = 0
      let halfDay = 0
      let late = 0
      let weeklyOff = 0

      for (const day of dayList) {
        const cell = getCellStatus(emp.id, day.dateStr, day.isSunday)
        if (cell.badge === 'P') present++
        else if (cell.badge === 'LT') {
          present++
          late++
        } else if (cell.badge === 'HD') halfDay++
        else if (cell.badge === 'L') leave++
        else if (cell.badge === 'WO') weeklyOff++
        else if (cell.badge === 'A') absent++
      }

      const totalPaidDays = present + leave + halfDay * 0.5 + weeklyOff

      summaryMap.set(emp.id, {
        present,
        absent,
        leave,
        halfDay,
        late,
        weeklyOff,
        totalPaidDays,
      })
    }

    return summaryMap
  }, [filteredEmployees, dayList, attendanceMap, leaveMap, todayStr])

  // Daily column aggregates for footer
  const dailyAggregates = useMemo(() => {
    return dayList.map((day) => {
      let countP = 0
      let countA = 0
      let countL = 0
      let countHD = 0

      for (const emp of filteredEmployees) {
        const cell = getCellStatus(emp.id, day.dateStr, day.isSunday)
        if (cell.badge === 'P' || cell.badge === 'LT') countP++
        else if (cell.badge === 'A') countA++
        else if (cell.badge === 'L') countL++
        else if (cell.badge === 'HD') countHD++
      }

      return {
        dateStr: day.dateStr,
        present: countP,
        absent: countA,
        leave: countL,
        halfDay: countHD,
      }
    })
  }, [dayList, filteredEmployees, attendanceMap, leaveMap, todayStr])

  // Export to CSV Function
  const handleExportCSV = () => {
    const headers = [
      'Employee Name',
      'Employee ID',
      'Role',
      ...dayList.map((d) => `${d.dayNum} ${d.dayName}`),
      'Total Present [P]',
      'Total Absent [A]',
      'Total Leaves [L]',
      'Total Half Day [HD]',
      'Total Late [LT]',
      'Total Paid Days',
    ]

    const rows = filteredEmployees.map((emp) => {
      const summary = employeeSummaries.get(emp.id) || {
        present: 0,
        absent: 0,
        leave: 0,
        halfDay: 0,
        late: 0,
        weeklyOff: 0,
        totalPaidDays: 0,
      }

      const dayCells = dayList.map((day) => {
        const cell = getCellStatus(emp.id, day.dateStr, day.isSunday)
        return cell.badge
      })

      return [
        `"${emp.name || ''}"`,
        `"${emp.employee_id || emp.id.slice(0, 8).toUpperCase()}"`,
        `"${emp.role || '-'}"`,
        ...dayCells,
        summary.present,
        summary.absent,
        summary.leave,
        summary.halfDay,
        summary.late,
        summary.totalPaidDays.toFixed(1),
      ].join(',')
    })

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `Monthly_Attendance_${selectedMonth}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  // Render compact badge with tight fit, zero padding, and small font
  const renderBadge = (badge: CellStatus['badge']) => {
    switch (badge) {
      case 'P':
        return (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-emerald-500 text-white font-bold text-[9px] leading-none select-none">
            P
          </span>
        )
      case 'A':
        return (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-rose-500 text-white font-bold text-[9px] leading-none select-none">
            A
          </span>
        )
      case 'L':
        return (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-amber-500 text-white font-bold text-[9px] leading-none select-none">
            L
          </span>
        )
      case 'HD':
        return (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-sky-500 text-white font-bold text-[8px] leading-none select-none">
            HD
          </span>
        )
      case 'LT':
        return (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-yellow-500 text-neutral-900 font-bold text-[8px] leading-none select-none">
            LT
          </span>
        )
      case 'WO':
        return (
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-xs bg-neutral-200 text-neutral-600 font-semibold text-[8px] leading-none select-none">
            WO
          </span>
        )
      case '-':
      default:
        return <span className="text-neutral-300 font-bold text-[10px] leading-none select-none">-</span>
    }
  }

  // Handle row click to open employee monthly view
  const handleEmployeeClick = (empId: string) => {
    if (onSelectEmployee) {
      onSelectEmployee(empId)
    }
    onViewModeChange('emp_monthly')
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-neutral-200/80 overflow-hidden flex flex-col">
      {/* Top Action Bar */}
      <div className="p-2.5 sm:p-3 border-b border-neutral-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-neutral-50/50">
        {/* Left: Month Selector & Title */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-1 bg-white border border-neutral-200/90 rounded-xl p-0.5 shadow-xs">
            <button
              onClick={handlePrevMonth}
              title="Previous Month"
              className="w-6 h-6 flex items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 active:bg-neutral-200 transition-colors"
            >
              <i className="fas fa-chevron-left text-[10px]"></i>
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
              className="w-6 h-6 flex items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 active:bg-neutral-200 transition-colors"
            >
              <i className="fas fa-chevron-right text-[10px]"></i>
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-neutral-500 font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            <span>
              {filteredEmployees.length} Employee{filteredEmployees.length !== 1 ? 's' : ''} in Roster
            </span>
          </div>
        </div>

        {/* Right: Controls & View Switcher */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Quick Search */}
          <div className="relative min-w-[150px] sm:min-w-[180px]">
            <i className="fas fa-search absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 text-[10px]"></i>
            <input
              type="text"
              value={effectiveSearch}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search emp name or ID..."
              className="w-full pl-7 pr-3 py-1 text-xs bg-white border border-neutral-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary shadow-xs"
            />
            {effectiveSearch && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-600 text-xs"
              >
                <i className="fas fa-times"></i>
              </button>
            )}
          </div>

          {/* Shift Filter Dropdown */}
          {shifts.length > 0 && (
            <select
              value={selectedShiftFilter}
              onChange={(e) => setSelectedShiftFilter(e.target.value)}
              className="text-xs bg-white border border-neutral-200 rounded-xl px-2 py-1 font-medium text-neutral-700 shadow-xs focus:outline-none"
            >
              <option value="all">All Shifts</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shift_name}
                </option>
              ))}
              <option value="__unassigned__">No Shift</option>
            </select>
          )}

          {/* Export Excel / CSV */}
          <button
            onClick={handleExportCSV}
            title="Download Monthly Attendance Sheet as CSV"
            className="flex items-center gap-1.5 bg-white hover:bg-neutral-50 active:bg-neutral-100 border border-neutral-200/90 text-neutral-700 px-2.5 py-1 rounded-xl text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <i className="fas fa-file-excel text-emerald-600 text-[11px]"></i>
            <span className="hidden sm:inline">Export Excel</span>
          </button>

          {/* View Mode Toggle Pill (Replaced daily logs with emp monthly view) */}
          <div className="inline-flex bg-neutral-200/80 p-0.5 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => onViewModeChange('sheet')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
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
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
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

      {/* Template Key / Legend Bar */}
      <div className="px-3 py-1.5 bg-neutral-100/60 border-b border-neutral-200/70 flex flex-wrap items-center justify-between gap-1.5 text-xs">
        <div className="flex items-center gap-1.5 text-neutral-500 font-semibold text-[10px] uppercase tracking-wider">
          <i className="fas fa-key text-neutral-400"></i>
          <span>Legend:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] font-medium text-neutral-700">
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[8px] rounded bg-emerald-500 text-white font-bold text-center leading-3.5">
              P
            </span>
            <span>Present</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[8px] rounded bg-rose-500 text-white font-bold text-center leading-3.5">
              A
            </span>
            <span>Absent</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[8px] rounded bg-amber-500 text-white font-bold text-center leading-3.5">
              L
            </span>
            <span>Leave</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[7px] rounded bg-sky-500 text-white font-bold text-center leading-3.5">
              HD
            </span>
            <span>Half Day</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[7px] rounded bg-yellow-500 text-neutral-900 font-bold text-center leading-3.5">
              LT
            </span>
            <span>Late</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[7px] rounded bg-neutral-300 text-neutral-700 font-semibold text-center leading-3.5">
              WO
            </span>
            <span>Weekly Off</span>
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block w-3.5 h-3.5 text-[9px] rounded bg-neutral-100 text-neutral-400 font-bold text-center leading-3.5">
              -
            </span>
            <span>Upcoming</span>
          </span>
        </div>
      </div>

      {/* Spreadsheet Matrix Table */}
      <div className="overflow-x-auto relative max-h-[calc(100vh-320px)] min-h-[380px]">
        {loading ? (
          <div className="p-12 text-center text-neutral-500">
            <i className="fas fa-spinner fa-spin text-2xl mb-2 text-primary"></i>
            <p className="text-xs">Loading attendance sheet...</p>
          </div>
        ) : filteredEmployees.length === 0 ? (
          <div className="p-12 text-center text-neutral-500">
            <i className="fas fa-users-slash text-2xl mb-2 text-neutral-300"></i>
            <p className="text-xs font-medium">No employees found matching filter</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-xs whitespace-nowrap">
            {/* Header: First two sticky columns, Days 1st..N, Totals */}
            <thead className="sticky top-0 z-30 bg-neutral-100/95 backdrop-blur-xs shadow-xs text-neutral-700 border-b border-neutral-300">
              <tr>
                {/* 1st Col: Employee Name (Sticky) - role removed, font decreased */}
                <th
                  scope="col"
                  className="sticky left-0 z-40 bg-neutral-100 px-2.5 py-1.5 min-w-[145px] max-w-[165px] font-bold text-neutral-800 border-r border-neutral-200 text-[11px]"
                >
                  Employee Name
                </th>

                {/* 2nd Col: Emp ID (Sticky) */}
                <th
                  scope="col"
                  className="sticky left-[145px] z-40 bg-neutral-100 px-1 py-1.5 min-w-[75px] max-w-[85px] font-bold text-neutral-800 border-r-2 border-neutral-300 text-center text-[10px]"
                >
                  Emp ID
                </th>

                {/* Day Columns (1..31) - padding removed, compact width */}
                {dayList.map((day) => {
                  const isCurrentDay = day.dateStr === todayStr
                  return (
                    <th
                      key={day.dayNum}
                      scope="col"
                      className={`min-w-[28px] max-w-[28px] w-[28px] p-0 py-0.5 text-center border-r border-neutral-200/80 transition-colors ${
                        isCurrentDay
                          ? 'bg-primary/10 text-primary font-black ring-1 ring-inset ring-primary/40'
                          : day.isSunday
                            ? 'bg-amber-50/60 text-amber-800 font-semibold'
                            : 'text-neutral-700'
                      }`}
                    >
                      <div className="text-[10px] font-bold leading-tight">{day.dayNum}</div>
                      <div className="text-[8px] uppercase tracking-tighter opacity-75 font-semibold leading-none">
                        {day.dayName}
                      </div>
                    </th>
                  )
                })}

                {/* Summary Totals at the Last ("talat in lata") */}
                <th
                  scope="col"
                  title="Total Present Days"
                  className="px-1.5 py-1 text-center font-bold text-emerald-700 bg-emerald-50/80 border-l-2 border-neutral-300 min-w-[32px] text-[10px]"
                >
                  P
                </th>
                <th
                  scope="col"
                  title="Total Absent Days"
                  className="px-1.5 py-1 text-center font-bold text-rose-700 bg-rose-50/80 border-r border-neutral-200 min-w-[32px] text-[10px]"
                >
                  A
                </th>
                <th
                  scope="col"
                  title="Total Approved Leaves"
                  className="px-1.5 py-1 text-center font-bold text-amber-700 bg-amber-50/80 border-r border-neutral-200 min-w-[32px] text-[10px]"
                >
                  L
                </th>
                <th
                  scope="col"
                  title="Total Half Days"
                  className="px-1.5 py-1 text-center font-bold text-sky-700 bg-sky-50/80 border-r border-neutral-200 min-w-[32px] text-[10px]"
                >
                  HD
                </th>
                <th
                  scope="col"
                  title="Total Paid Days = P + L + (HD * 0.5) + WO"
                  className="px-2 py-1 text-center font-black text-primary bg-primary/5 min-w-[55px] text-[11px]"
                >
                  Paid
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-neutral-200/80 bg-white">
              {filteredEmployees.map((emp, index) => {
                const summary = employeeSummaries.get(emp.id) || {
                  present: 0,
                  absent: 0,
                  leave: 0,
                  halfDay: 0,
                  late: 0,
                  weeklyOff: 0,
                  totalPaidDays: 0,
                }

                const displayEmpId = emp.employee_id || emp.id.slice(0, 6).toUpperCase()

                return (
                  <tr
                    key={emp.id}
                    className={`hover:bg-neutral-50/90 transition-colors ${
                      index % 2 === 0 ? 'bg-white' : 'bg-neutral-50/30'
                    }`}
                  >
                    {/* 1st Col: Name Only (Role Removed, Decreased Font, Sticky Left) */}
                    <td
                      onClick={() => handleEmployeeClick(emp.id)}
                      title={`View ${emp.name}'s monthly attendance calendar`}
                      className={`sticky left-0 z-20 px-2 py-1 min-w-[145px] max-w-[165px] border-r border-neutral-200 cursor-pointer ${
                        index % 2 === 0 ? 'bg-white' : 'bg-[#fafafa]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold flex items-center justify-center text-[10px] flex-shrink-0">
                          {emp.name ? emp.name.charAt(0).toUpperCase() : 'E'}
                        </div>
                        <span className="font-semibold text-neutral-900 truncate text-[11px] leading-tight hover:text-primary transition-colors">
                          {emp.name || 'Unnamed'}
                        </span>
                      </div>
                    </td>

                    {/* 2nd Col: Emp ID (Sticky Left) */}
                    <td
                      className={`sticky left-[145px] z-20 px-1 py-1 min-w-[75px] max-w-[85px] border-r-2 border-neutral-300 text-center ${
                        index % 2 === 0 ? 'bg-white' : 'bg-[#fafafa]'
                      }`}
                    >
                      <span className="font-mono text-[10px] font-semibold text-neutral-600 bg-neutral-100 px-1.5 py-0.2 rounded border border-neutral-200/80 inline-block">
                        {displayEmpId}
                      </span>
                    </td>

                    {/* Day Cells (1st to 31st) - padding removed, compact 28px width */}
                    {dayList.map((day) => {
                      const cell = getCellStatus(emp.id, day.dateStr, day.isSunday)
                      const isCurrentDay = day.dateStr === todayStr

                      return (
                        <td
                          key={day.dayNum}
                          title={cell.tooltip}
                          className={`min-w-[28px] max-w-[28px] w-[28px] p-0 h-6.5 text-center align-middle border-r border-neutral-100/70 ${
                            isCurrentDay
                              ? 'bg-primary/5 font-bold'
                              : day.isSunday
                                ? 'bg-amber-50/20'
                                : ''
                          }`}
                        >
                          <div className="flex items-center justify-center w-full h-full">
                            {renderBadge(cell.badge)}
                          </div>
                        </td>
                      )
                    })}

                    {/* Summary Totals at Row End */}
                    <td className="px-1.5 py-1 text-center font-bold text-emerald-700 bg-emerald-50/40 border-l-2 border-neutral-300 text-[10px]">
                      {summary.present}
                    </td>
                    <td className="px-1.5 py-1 text-center font-bold text-rose-700 bg-rose-50/40 border-r border-neutral-200 text-[10px]">
                      {summary.absent}
                    </td>
                    <td className="px-1.5 py-1 text-center font-bold text-amber-700 bg-amber-50/40 border-r border-neutral-200 text-[10px]">
                      {summary.leave}
                    </td>
                    <td className="px-1.5 py-1 text-center font-bold text-sky-700 bg-sky-50/40 border-r border-neutral-200 text-[10px]">
                      {summary.halfDay}
                    </td>
                    <td className="px-2 py-1 text-center font-black text-primary bg-primary/10 text-[11px]">
                      {summary.totalPaidDays.toFixed(1)}
                    </td>
                  </tr>
                )
              })}
            </tbody>

            {/* Sticky Summary Footer: Daily Totals Across All Employees */}
            <tfoot className="sticky bottom-0 z-30 bg-neutral-100 border-t-2 border-neutral-300 font-bold text-neutral-800 text-[10px]">
              <tr>
                <td
                  className="sticky left-0 z-30 bg-neutral-100 px-2.5 py-1.5 border-r border-neutral-200"
                  colSpan={1}
                >
                  <span className="text-neutral-800 uppercase tracking-wider text-[10px]">
                    Daily Present:
                  </span>
                </td>
                <td
                  className="sticky left-[145px] z-30 bg-neutral-100 px-1 py-1.5 border-r-2 border-neutral-300 text-center text-neutral-400"
                  colSpan={1}
                >
                  -
                </td>

                {/* Daily Present count for each date column */}
                {dailyAggregates.map((agg) => (
                  <td
                    key={agg.dateStr}
                    className="min-w-[28px] max-w-[28px] w-[28px] p-0 py-1 text-center border-r border-neutral-200"
                  >
                    <span
                      className={`inline-block text-[10px] font-bold ${
                        agg.present > 0 ? 'text-emerald-700' : 'text-neutral-400'
                      }`}
                    >
                      {agg.present}
                    </span>
                  </td>
                ))}

                {/* End Column Totals */}
                <td
                  colSpan={5}
                  className="px-2 py-1 text-right text-[10px] text-neutral-600 font-semibold border-l-2 border-neutral-300"
                >
                  Active: {filteredEmployees.length}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>
    </div>
  )
}
