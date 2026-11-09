import { useState, useMemo } from 'react'

// Robust helpers for safe data extraction regardless of prop object structures
const getLeaveEmployee = (leave) => {
  return leave.employee || leave.user?.name || leave.employeeName || ''
}

const getLeaveType = (leave) => {
  return leave.leaveType || leave.leave_type?.name || leave.leaveTypeName || ''
}

const getLeaveStatus = (leave) => {
  return (leave.status || '').toLowerCase()
}

const parseDateString = (str) => {
  if (!str) return new Date()
  const parts = str.split('T')[0].split('-')
  if (parts.length === 3) {
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
  }
  return new Date(str)
}

const isDateOnLeave = (date, leave) => {
  const startStr = leave.start_date || leave.startDate
  const endStr = leave.end_date || leave.endDate
  if (!startStr || !endStr) return false

  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()

  const start = parseDateString(startStr)
  const startTime = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()

  const end = parseDateString(endStr)
  const endTime = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()

  return d >= startTime && d <= endTime
}

const isSameDay = (d1, d2) => {
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  )
}

const overlapsMonth = (leave, year, month) => {
  const startStr = leave.start_date || leave.startDate
  const endStr = leave.end_date || leave.endDate
  if (!startStr || !endStr) return false

  const start = parseDateString(startStr)
  const startTime = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()

  const end = parseDateString(endStr)
  const endTime = new Date(end.getFullYear(), end.getMonth(), end.getDate()).getTime()

  const monthStart = new Date(year, month, 1).getTime()
  const monthEnd = new Date(year, month + 1, 0).getTime()

  return startTime <= monthEnd && endTime >= monthStart
}

const getInitials = (name) => {
  if (!name) return '??'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

const getFirstName = (name) => {
  if (!name) return ''
  return name.trim().split(/\s+/)[0]
}

const getDaysInMonthGrid = (date) => {
  const year = date.getFullYear()
  const month = date.getMonth()
  
  const firstDay = new Date(year, month, 1)
  const firstDayIndex = firstDay.getDay()
  
  const days = []
  
  const prevMonthDate = new Date(year, month, 0)
  const prevMonthDaysCount = prevMonthDate.getDate()
  const prevMonth = prevMonthDate.getMonth()
  const prevYear = prevMonthDate.getFullYear()
  
  for (let i = firstDayIndex - 1; i >= 0; i--) {
    days.push({
      date: new Date(prevYear, prevMonth, prevMonthDaysCount - i),
      isCurrentMonth: false
    })
  }
  
  const currentMonthDaysCount = new Date(year, month + 1, 0).getDate()
  for (let i = 1; i <= currentMonthDaysCount; i++) {
    days.push({
      date: new Date(year, month, i),
      isCurrentMonth: true
    })
  }
  
  let nextMonthDayNum = 1
  const nextMonthDate = new Date(year, month + 1, 1)
  const nextMonth = nextMonthDate.getMonth()
  const nextYear = nextMonthDate.getFullYear()
  
  while (days.length % 7 !== 0) {
    days.push({
      date: new Date(nextYear, nextMonth, nextMonthDayNum++),
      isCurrentMonth: false
    })
  }
  
  return days
}

export default function LeaveCalendar({ leaves = [], employees = [], leaveTypes = [] }) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedEmployee, setSelectedEmployee] = useState('all')
  const [selectedLeaveType, setSelectedLeaveType] = useState('all')
  const [selectedStatus, setSelectedStatus] = useState('all')

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()

  const monthsList = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]
  const monthYearLabel = `${monthsList[month]} ${year}`

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1))
  }

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1))
  }

  const handleToday = () => {
    setCurrentDate(new Date())
  }

  // Filter leaves that match selected employee and leave type dropdowns (for stats cards)
  const leavesFilteredByDropdowns = useMemo(() => {
    return leaves.filter((leave) => {
      const empName = getLeaveEmployee(leave)
      if (selectedEmployee !== 'all' && empName !== selectedEmployee) return false

      const typeName = getLeaveType(leave)
      if (selectedLeaveType !== 'all' && typeName !== selectedLeaveType) return false

      return true
    })
  }, [leaves, selectedEmployee, selectedLeaveType])

  // Overlap stats counts for the currently selected month
  const stats = useMemo(() => {
    const monthLeaves = leavesFilteredByDropdowns.filter((leave) => overlapsMonth(leave, year, month))
    return {
      total: monthLeaves.length,
      pending: monthLeaves.filter(l => getLeaveStatus(l) === 'pending').length,
      approved: monthLeaves.filter(l => getLeaveStatus(l) === 'approved').length,
      rejected: monthLeaves.filter(l => getLeaveStatus(l) === 'rejected').length
    }
  }, [leavesFilteredByDropdowns, year, month])

  const daysGrid = useMemo(() => {
    return getDaysInMonthGrid(currentDate)
  }, [currentDate])

  return (
    <div className="bg-background-secondary rounded-2xl p-6 border border-neutral-200 shadow-lg">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-lg text-white text-xl">
            <i className="fas fa-calendar-alt"></i>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-neutral-800">Leave Calendar</h2>
            <p className="text-sm text-neutral-500 font-medium">Track and manage leave requests in calendar view</p>
          </div>
        </div>
        <div className="bg-neutral-100 p-1 rounded-lg flex gap-1 self-start md:self-auto select-none border border-neutral-200">
          <button
            type="button"
            disabled
            className="px-3.5 py-1.5 text-xs font-semibold text-neutral-400 rounded-md cursor-not-allowed"
          >
            Week
          </button>
          <button
            type="button"
            className="px-3.5 py-1.5 text-xs font-semibold text-neutral-900 bg-white shadow-sm rounded-md"
          >
            Month
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          {/* Employee Dropdown */}
          <div className="flex flex-col min-w-[200px]">
            <label className="text-xs font-semibold text-neutral-500 mb-1.5">Employee</label>
            <select
              value={selectedEmployee}
              onChange={(e) => setSelectedEmployee(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer font-medium"
            >
              <option value="all">All Employees</option>
              {employees.map((emp) => (
                <option key={emp} value={emp}>
                  {emp}
                </option>
              ))}
            </select>
          </div>

          {/* Leave Type Dropdown */}
          <div className="flex flex-col min-w-[200px]">
            <label className="text-xs font-semibold text-neutral-500 mb-1.5">Leave Type</label>
            <select
              value={selectedLeaveType}
              onChange={(e) => setSelectedLeaveType(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-700 shadow-sm focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer font-medium"
            >
              <option value="all">All Leave Types</option>
              {leaveTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status Segmented Switcher */}
        <div className="flex flex-col">
          <label className="text-xs font-semibold text-neutral-500 mb-1.5">Status</label>
          <div className="bg-neutral-100 p-1 rounded-lg flex gap-1 border border-neutral-200">
            {['all', 'pending', 'approved', 'rejected', 'cancelled'].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setSelectedStatus(status)}
                className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all duration-200 capitalize ${
                  selectedStatus === status
                    ? 'bg-white text-neutral-900 shadow-sm font-bold'
                    : 'text-neutral-500 hover:text-neutral-800'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {/* Total Leaves Card */}
        <div className="bg-background-secondary p-5 rounded-xl border border-neutral-200 shadow-sm hover:shadow-md transition-shadow duration-200 flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-neutral-800">{stats.total}</p>
            <p className="text-xs font-medium text-neutral-500 mt-0.5">Total Leaves</p>
          </div>
          <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white" style={{ backgroundColor: 'var(--color-chart-purple)' }}>
            <i className="fas fa-calendar-alt"></i>
          </div>
        </div>

        {/* Pending Card */}
        <div className="bg-background-secondary p-5 rounded-xl border border-neutral-200 shadow-sm hover:shadow-md transition-shadow duration-200 flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-warning">{stats.pending}</p>
            <p className="text-xs font-medium text-neutral-500 mt-0.5">Pending</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-warning-light flex items-center justify-center text-warning">
            <i className="fas fa-clock"></i>
          </div>
        </div>

        {/* Approved Card */}
        <div className="bg-background-secondary p-5 rounded-xl border border-neutral-200 shadow-sm hover:shadow-md transition-shadow duration-200 flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-success">{stats.approved}</p>
            <p className="text-xs font-medium text-neutral-500 mt-0.5">Approved</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-success-light flex items-center justify-center text-success">
            <i className="fas fa-check-circle"></i>
          </div>
        </div>

        {/* Rejected Card */}
        <div className="bg-background-secondary p-5 rounded-xl border border-neutral-200 shadow-sm hover:shadow-md transition-shadow duration-200 flex items-center justify-between">
          <div>
            <p className="text-2xl font-bold text-error">{stats.rejected}</p>
            <p className="text-xs font-medium text-neutral-500 mt-0.5">Rejected</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-error-light flex items-center justify-center text-error">
            <i className="fas fa-times-circle"></i>
          </div>
        </div>
      </div>

      {/* Calendar Area */}
      <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-hidden mb-6">
        {/* Calendar Nav */}
        <div className="flex items-center justify-between p-4 border-b border-neutral-200">
          <div className="flex items-center gap-4">
            <h3 className="text-lg font-bold text-neutral-800">{monthYearLabel}</h3>
            <button
              type="button"
              onClick={handleToday}
              className="px-3.5 py-1.5 bg-neutral-100 hover:bg-neutral-200 rounded-lg text-xs font-semibold text-neutral-700 transition-colors border border-neutral-200"
            >
              Today
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-2 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors flex items-center justify-center text-neutral-600"
            >
              <i className="fas fa-chevron-left text-xs"></i>
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-2 border border-neutral-200 hover:bg-neutral-50 rounded-lg transition-colors flex items-center justify-center text-neutral-600"
            >
              <i className="fas fa-chevron-right text-xs"></i>
            </button>
          </div>
        </div>

        {/* Grid Container */}
        <div className="p-4 overflow-x-auto">
          <div className="min-w-[700px]">
            {/* Day Header Row */}
            <div className="grid grid-cols-7 gap-2 mb-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <div key={day} className="text-center text-xs font-semibold text-neutral-500 py-1">
                  {day}
                </div>
              ))}
            </div>

            {/* Day Cells Grid */}
            <div className="grid grid-cols-7 gap-2">
              {daysGrid.map((dayObj, index) => {
                const { date, isCurrentMonth } = dayObj
                const isWeekend = date.getDay() === 0 || date.getDay() === 6
                const isToday = isSameDay(date, new Date())
                
                // Filter leaves active for this day matching dropdowns and status filters
                const dayLeaves = leaves.filter((leave) => {
                  const empName = getLeaveEmployee(leave)
                  if (selectedEmployee !== 'all' && empName !== selectedEmployee) return false

                  const typeName = getLeaveType(leave)
                  if (selectedLeaveType !== 'all' && typeName !== selectedLeaveType) return false

                  const status = getLeaveStatus(leave)
                  if (selectedStatus !== 'all' && status !== selectedStatus) return false

                  return isDateOnLeave(date, leave)
                })

                return (
                  <div
                    key={index}
                    className={`min-h-[120px] border border-neutral-200 p-2 flex flex-col justify-between transition-colors ${
                      !isCurrentMonth
                        ? 'bg-neutral-50/30 opacity-40'
                        : isWeekend
                        ? 'bg-neutral-50/60'
                        : 'bg-white'
                    }`}
                  >
                    {/* Date label top-left */}
                    <div className="flex items-start justify-start">
                      {isToday ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-white font-bold text-xs shadow-sm">
                          {date.getDate()}
                        </span>
                      ) : (
                        <span className={`text-xs font-semibold ${isCurrentMonth ? 'text-neutral-700' : 'text-neutral-400'}`}>
                          {date.getDate()}
                        </span>
                      )}
                    </div>

                    {/* Stacked leave chips */}
                    <div className="flex-1 flex flex-col gap-1 overflow-hidden mt-2 justify-end">
                      {dayLeaves.slice(0, 2).map((leave, chipIdx) => {
                        const empName = getLeaveEmployee(leave)
                        const status = getLeaveStatus(leave)
                        const leaveType = getLeaveType(leave)
                        const initials = getInitials(empName)
                        const firstName = getFirstName(empName)
                        
                        const isHolidayLeave = status === 'holiday' || (leaveType || '').toLowerCase() === 'holiday'
                        
                        let borderClass = 'border-l-4'
                        let style = {}
                        
                        if (isHolidayLeave) {
                          style = {
                            borderLeftColor: 'var(--color-chart-purple)',
                            backgroundColor: 'color-mix(in srgb, var(--color-chart-purple) 8%, transparent)',
                            color: 'var(--color-chart-purple)',
                          }
                        } else if (status === 'approved') {
                          borderClass += ' border-success bg-success-light text-success-dark'
                        } else if (status === 'pending') {
                          borderClass += ' border-warning bg-warning-light text-warning-dark'
                        } else if (status === 'rejected') {
                          borderClass += ' border-error bg-error-light text-error-dark'
                        } else {
                          borderClass += ' border-neutral-400 bg-neutral-100 text-neutral-600'
                        }

                        return (
                          <div
                            key={chipIdx}
                            className={`flex items-center gap-1.5 px-2 py-1 text-[10px] font-semibold rounded-none truncate select-none shadow-sm ${borderClass}`}
                            style={style}
                            title={`${empName} - ${leaveType} (${status})`}
                          >
                            <div className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-extrabold bg-white text-neutral-600 border border-neutral-200 flex-shrink-0">
                              {initials}
                            </div>
                            <span className="truncate">{firstName}</span>
                          </div>
                        )
                      })}
                      
                      {dayLeaves.length > 2 && (
                        <div className="text-[9px] text-neutral-400 font-bold px-1 select-none">
                          +{dayLeaves.length - 2} more
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-neutral-500 px-6 py-4 border-t border-neutral-200 bg-neutral-50/50">
          <span className="text-neutral-600 font-bold">Legend:</span>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 border-l-4 rounded-none shadow-sm" style={{ borderLeftColor: 'var(--color-chart-purple)', backgroundColor: 'color-mix(in srgb, var(--color-chart-purple) 10%, transparent)' }}></div>
            <span>Holiday</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 border-l-4 border-success bg-success-light rounded-none shadow-sm"></div>
            <span>Approved</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 border-l-4 border-warning bg-warning-light rounded-none shadow-sm"></div>
            <span>Pending</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 border-l-4 border-error bg-error-light rounded-none shadow-sm"></div>
            <span>Rejected</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3.5 h-3.5 border-l-4 border-neutral-400 bg-neutral-100 rounded-none shadow-sm"></div>
            <span>Cancelled</span>
          </div>
        </div>
      </div>
    </div>
  )
}
