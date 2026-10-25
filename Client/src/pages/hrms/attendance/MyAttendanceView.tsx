import type { AttendanceRecord, AttendanceSummary, WorkingShift } from '../../../types/hrms'
import { ShiftService } from '../../../services/shiftService'
import type { ZohoFilterData, FieldFilter } from '../../../components/filters/FilterSlidebar'

interface MyAttendanceViewProps {
  /** Today's attendance record for the current user */
  todayAttendance: AttendanceRecord | null
  /** Full month attendance records for the current user */
  attendanceRecords: AttendanceRecord[]
  /** Monthly attendance summary */
  attendanceSummary: AttendanceSummary | null
  /** Employee's assigned shift */
  employeeShift: WorkingShift | null
  /** Selected month string (YYYY-MM) */
  selectedMonth: string
  /** Month label for display */
  selectedMonthLabel: string
  /** Month options for select dropdown */
  monthOptions: { value: string; label: string }[]
  /** Whether check-in is currently in progress */
  isCheckingIn: boolean
  /** Whether check-out is currently in progress */
  isCheckingOut: boolean
  /** Whether check-out is currently allowed (4 hours must pass) */
  canCheckOut: boolean
  /** Time remaining until checkout is allowed */
  timeUntilCheckoutAllowed: { hours: number; minutes: number } | null
  /** Whether current time is within allowed marking hours */
  isWithinMarkingHours: boolean
  /** Whether the user has permission to view previous month attendance */
  canViewPreviousMonth: boolean
  /** Whether user can manage attendance */
  canManageAttendance: boolean
  /** Active Zoho filters */
  zohoFilters: ZohoFilterData | null
  /** Whether manage permission applies for HR view */
  onCheckIn: () => void
  onCheckOut: () => void
  onMonthChange: (month: string) => void
}

/** Truncate remarks to a max length and show full on hover */
function truncateRemarks(text: string | null, maxChars = 20): { display: string; isTruncated: boolean } {
  if (!text) return { display: '-', isTruncated: false }
  if (text.length <= maxChars) return { display: text, isTruncated: false }
  return { display: text.slice(0, maxChars) + '...', isTruncated: true }
}

/** Personal attendance view for employees and managers showing check-in/out + history table */
export default function MyAttendanceView({
  todayAttendance,
  attendanceRecords,
  attendanceSummary,
  employeeShift,
  selectedMonth,
  selectedMonthLabel,
  monthOptions,
  isCheckingIn,
  isCheckingOut,
  canCheckOut,
  timeUntilCheckoutAllowed,
  isWithinMarkingHours,
  canViewPreviousMonth,
  canManageAttendance,
  zohoFilters,
  onCheckIn,
  onCheckOut,
  onMonthChange,
}: MyAttendanceViewProps) {

  // Filter attendance records based on active Zoho filters
  const filteredRecords = (() => {
    let filtered = [...attendanceRecords]
    if (zohoFilters?.fieldFilters) {
      zohoFilters.fieldFilters.forEach((filter: FieldFilter) => {
        if (!filter.active) return
        if (
          filter.field === 'status' &&
          filter.type === 'multiselect' &&
          Array.isArray(filter.value) &&
          filter.value.length > 0
        ) {
          const filterValues = filter.value as string[]
          filtered =
            filter.operator === 'include'
              ? filtered.filter((r) => filterValues.includes(r.status))
              : filtered.filter((r) => !filterValues.includes(r.status))
        }
      })
    }
    return filtered
  })()

  return (
    <>
      {/* Employee Check-in/Check-out Widget */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border mb-6">
        <div className="w-full flex justify-between">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
            <i className="fas fa-clock w-5 h-5 mr-2 text-neutral-600"></i>
            Today's Attendance
          </h2>
          {/* Assigned Shift Info (read-only) */}
          {employeeShift && (
            <div className="flex items-center justify-between gap-6 mb-3 border px-4 py-2 rounded-lg">
              <div className="flex items-center">
                <i className="fas fa-business-time text-primary mr-2"></i>
                <span className="text-sm font-semibold text-neutral-800">{employeeShift.shift_name}</span>
              </div>
              <div className="flex items-center gap-4 text-sm text-neutral-600">
                <span>
                  <i className="fas fa-clock mr-1"></i>
                  {(() => {
                    const [h, m] = employeeShift.start_time.split(':')
                    const hr = parseInt(h ?? '0', 10)
                    const ampm = hr >= 12 ? 'PM' : 'AM'
                    const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                    return `${dh}:${m ?? '00'} ${ampm}`
                  })()} - {(() => {
                    const [h, m] = employeeShift.end_time.split(':')
                    const hr = parseInt(h ?? '0', 10)
                    const ampm = hr >= 12 ? 'PM' : 'AM'
                    const dh = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
                    return `${dh}:${m ?? '00'} ${ampm}`
                  })()}
                </span>
                <span className="text-warning font-medium">
                  <i className="fas fa-hourglass-half mr-1"></i>
                  Grace: {employeeShift.grace_minutes} min
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Check-in/Check-out Status */}
          <div className="mt-6">
            {todayAttendance ? (
              <div className="space-y-3">
                <div
                  className={`flex items-center justify-between px-4 py-2 rounded-lg border ${
                    todayAttendance.check_in_time
                      ? 'bg-success/10 border-success/20'
                      : 'bg-warning/10 border-warning/20'
                  }`}
                >
                  <div>
                    <p className="text-sm text-neutral-600">Check-in Time</p>
                    {todayAttendance.check_in_time ? (
                      <p className="text-xl font-bold text-success">
                        {new Date(todayAttendance.check_in_time).toLocaleTimeString()}
                      </p>
                    ) : (
                      <p className="text-xl font-bold text-warning">Not checked in</p>
                    )}
                  </div>
                  <i
                    className={`fas ${
                      todayAttendance.check_in_time
                        ? 'fa-check-circle text-success'
                        : 'fa-exclamation-circle text-warning'
                    } text-2xl`}
                  ></i>
                </div>

                {todayAttendance.check_out_time ? (
                  <div className="flex items-center justify-between px-4 py-2 bg-primary/10 rounded-lg border border-primary/20">
                    <div>
                      <p className="text-sm text-neutral-600">Check-out Time</p>
                      <p className="text-xl font-bold text-primary">
                        {new Date(todayAttendance.check_out_time).toLocaleTimeString()}
                      </p>
                    </div>
                    <i className="fas fa-sign-out-alt text-primary text-2xl"></i>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <button
                      onClick={onCheckOut}
                      disabled={isCheckingOut || todayAttendance.check_out_time !== null || !canCheckOut}
                      className="w-full px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <i className="fas fa-sign-out-alt mr-2"></i>
                      {isCheckingOut ? 'Checking Out...' : 'Check Out'}
                    </button>
                    {!canCheckOut && timeUntilCheckoutAllowed && (
                      <div className="px-4 py-2 bg-warning/10 rounded-lg border border-warning/20">
                        <p className="text-sm text-warning font-medium text-center">
                          <i className="fas fa-clock mr-2"></i>
                          Check-out will be available in {timeUntilCheckoutAllowed.hours}h{' '}
                          {timeUntilCheckoutAllowed.minutes}m
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {todayAttendance.check_out_time && todayAttendance.total_work_hours != null && (
                  <div className="px-4 py-2 bg-info/10 rounded-lg border border-info/20">
                    <p className="text-sm text-neutral-600">Total Work Hours</p>
                    <p className="text-xl font-bold text-info">
                      {todayAttendance.total_work_hours.toFixed(1)} hours
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <button
                  onClick={onCheckIn}
                  disabled={isCheckingIn || todayAttendance !== null || !isWithinMarkingHours}
                  title={
                    !isWithinMarkingHours
                      ? 'Check-in is only allowed between 9 AM and 8 PM'
                      : 'Check In'
                  }
                  className="w-full px-6 py-4 bg-success text-white rounded-lg hover:bg-success/90 transition-colors font-semibold text-lg disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <i className="fas fa-sign-in-alt mr-2"></i>
                  {isCheckingIn ? 'Checking In...' : 'Check In'}
                </button>
                <div className="px-4 py-2 bg-neutral-50 rounded-lg border border-neutral-200">
                  <p className="text-sm text-neutral-600 text-center">
                    Check out will be available after check-in
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Selected Month Summary */}
          {attendanceSummary && (
            <div>
              <p className="text-xs text-neutral-500 mb-2 font-medium">{selectedMonthLabel} Summary</p>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Present */}
                <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                  <div className="w-10 h-10 bg-success rounded-md flex items-center justify-center flex-shrink-0">
                    <i className="fas fa-check-circle text-white text-lg"></i>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-500">Present Days</p>
                    <p className="text-xl font-bold text-success">{attendanceSummary.present_days}</p>
                  </div>
                </div>

                {/* Absent */}
                <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                  <div className="w-10 h-10 bg-error rounded-md flex items-center justify-center flex-shrink-0">
                    <i className="fas fa-times-circle text-white text-lg"></i>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-500">Absent Days</p>
                    <p className="text-xl font-bold text-error">{attendanceSummary.absent_days}</p>
                  </div>
                </div>

                {/* On Leave */}
                <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                  <div className="w-10 h-10 bg-warning rounded-md flex items-center justify-center flex-shrink-0">
                    <i className="fas fa-calendar-minus text-white text-lg"></i>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-500">On Leave</p>
                    <p className="text-xl font-bold text-warning">{attendanceSummary.on_leave_days}</p>
                  </div>
                </div>

                {/* Total Hours */}
                <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                  <div className="w-10 h-10 bg-primary rounded-md flex items-center justify-center flex-shrink-0">
                    <i className="fas fa-hourglass-half text-white text-lg"></i>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-500">Total Hours</p>
                    <p className="text-xl font-bold text-primary">
                      {(() => {
                        const penaltyHrs = employeeShift
                          ? ShiftService.calculateLatePenalty(attendanceSummary.late_days, employeeShift)
                          : 0
                        const effective = Math.max(0, attendanceSummary.total_work_hours - penaltyHrs)
                        return effective.toFixed(1)
                      })()}
                      h
                      {employeeShift && attendanceSummary.late_days >= 3 && (
                        <span className="text-xs text-error font-normal ml-1">
                          (-
                          {ShiftService.calculateLatePenalty(
                            attendanceSummary.late_days,
                            employeeShift,
                          ).toFixed(1)}
                          h)
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Arrived Late */}
                <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                  <div className="w-10 h-10 bg-error rounded-md flex items-center justify-center flex-shrink-0">
                    <i className="fas fa-arrow-down text-white text-lg"></i>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-500">Arrived Late</p>
                    <p className="text-xl font-bold text-error">{attendanceSummary.late_days}</p>
                  </div>
                </div>

                {/* Penalty Hours */}
                <div className="p-4 bg-white rounded-lg border flex justify-between items-center gap-3">
                  <div className="w-10 h-10 bg-error rounded-md flex items-center justify-center flex-shrink-0">
                    <i className="fas fa-exclamation-circle text-white text-lg"></i>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-neutral-500">Penalty Hours</p>
                    <p className="text-xl font-bold text-error">
                      {employeeShift
                        ? ShiftService.calculateLatePenalty(
                            attendanceSummary.late_days,
                            employeeShift,
                          ).toFixed(1)
                        : '0'}
                      h
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Personal Attendance History Table */}
      <div className="bg-background-secondary p-2.5 sm:p-6 rounded-xl sm:rounded-lg shadow-sm sm:shadow-lg border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 mb-3 sm:mb-4">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <h2 className="text-sm sm:text-lg font-bold text-neutral-900">My Attendance History</h2>
            {attendanceRecords.length > 0 && (
              <span className="text-[10px] sm:text-xs font-semibold px-2 py-0.5 bg-primary/10 text-primary rounded-full">
                {filteredRecords.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 sm:gap-3 justify-between sm:justify-end">
            {canViewPreviousMonth && (
              <div className="flex items-center space-x-1.5 sm:space-x-2 bg-primary/5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg border border-primary/10">
                <label className="text-[11px] sm:text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <i className="fas fa-calendar-alt text-primary text-[10px] sm:text-xs"></i>
                  <span>Month:</span>
                </label>
                <select
                  value={selectedMonth}
                  onChange={(e) => onMonthChange(e.target.value)}
                  className="px-1.5 py-0.5 bg-white border border-primary/30 rounded text-xs font-medium text-neutral-800 shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary h-7 sm:h-8 cursor-pointer"
                >
                  {monthOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {attendanceRecords.length > 0 && (
              <p className="text-xs sm:text-sm text-neutral-500 hidden sm:block whitespace-nowrap">
                Showing {filteredRecords.length}
                {filteredRecords.length !== attendanceRecords.length
                  ? ` of ${attendanceRecords.length}`
                  : ''}{' '}
                record{filteredRecords.length !== 1 ? 's' : ''}
              </p>
            )}
          </div>
        </div>

        {attendanceRecords.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-calendar-check text-neutral-400 text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-base sm:text-lg mb-2">No attendance records found</p>
            <p className="text-xs sm:text-sm text-neutral-500">
              Your attendance records will appear here once marked by you or your organization
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table (md+) */}
            <div
              className="hidden md:block overflow-x-auto -mx-6 px-6"
              style={{ WebkitOverflowScrolling: 'touch', scrollbarWidth: 'thin' }}
              onTouchStart={(e) => {
                const target = e.currentTarget
                const startX = e.touches[0].clientX
                const scrollLeft = target.scrollLeft

                const onTouchMove = (moveEvent: TouchEvent) => {
                  const x = moveEvent.touches[0].clientX
                  const walk = (startX - x) * 2
                  target.scrollLeft = scrollLeft + walk
                }

                const onTouchEnd = () => {
                  document.removeEventListener('touchmove', onTouchMove)
                  document.removeEventListener('touchend', onTouchEnd)
                }

                document.addEventListener('touchmove', onTouchMove, { passive: false })
                document.addEventListener('touchend', onTouchEnd)
              }}
            >
              <table className="w-full min-w-[800px]">
                <thead>
                  <tr className="border-b-2 border-neutral-300 bg-neutral-50">
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Date
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Check In
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Check Out
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Work Hours
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Status
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Remarks
                    </th>
                    <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">
                      Source
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center">
                        <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-3">
                          <i className="fas fa-filter text-neutral-400 text-lg"></i>
                        </div>
                        <p className="text-neutral-500 text-sm">No records match the selected filter</p>
                      </td>
                    </tr>
                  ) : (
                    filteredRecords.map((record, index) => {
                      const recordDate = new Date(record.date)
                      const isToday = recordDate.toDateString() === new Date().toDateString()

                      return (
                        <tr
                          key={record.id}
                          className={`border-b border-neutral-200 hover:bg-neutral-50 transition-colors ${
                            index % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'
                          } ${isToday ? 'bg-primary/5' : ''}`}
                        >
                          <td className="py-4 px-5 whitespace-nowrap">
                            <div>
                              <div className="font-medium text-neutral-900 text-sm">
                                {recordDate.toLocaleDateString('en-US', {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </div>
                              {isToday && (
                                <span className="text-xs text-primary font-medium">Today</span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            {record.check_in_time ? (
                              <span className="font-semibold text-neutral-900 text-sm">
                                {new Date(record.check_in_time).toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                            ) : (
                              <span className="text-warning italic text-sm">Not checked in</span>
                            )}
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            {record.check_out_time ? (
                              <span className="font-semibold text-neutral-900 text-sm">
                                {new Date(record.check_out_time).toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                            ) : (
                              <span className="text-neutral-400 italic text-sm">
                                {canManageAttendance ? 'Not checked out' : 'Not checked out'}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            {record.total_work_hours ? (
                              <span className="font-bold text-primary text-sm">
                                {record.total_work_hours.toFixed(1)}h
                              </span>
                            ) : (
                              <span className="text-neutral-400 text-sm">-</span>
                            )}
                          </td>
                          <td className="py-4 px-5 capitalize whitespace-nowrap">
                            <span
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-block ${
                                record.status === 'present'
                                  ? 'bg-success/10 text-success'
                                  : record.status === 'absent'
                                    ? 'bg-error/10 text-error'
                                    : record.status === 'on_leave'
                                      ? 'bg-warning/10 text-warning'
                                      : 'bg-info/10 text-info'
                              }`}
                            >
                              {record.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <span
                              className={`text-xs font-medium px-2 py-1 rounded-lg ${
                                record.remarks?.includes('Early')
                                  ? 'bg-green-600/10 text-success'
                                  : record.remarks?.includes('Late')
                                    ? 'bg-red-600/10 text-error'
                                    : record.remarks?.includes('On Time')
                                      ? 'bg-blue-600/10 text-blue-600'
                                      : 'text-neutral-600'
                              }`}
                              title={record.remarks || ''}
                            >
                              {truncateRemarks(record.remarks).display}
                            </span>
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <div className="flex items-center">
                              <i
                                className={`fas ${
                                  record.attendance_source === 'biometric'
                                    ? 'fa-fingerprint'
                                    : record.attendance_source === 'mobile_app'
                                      ? 'fa-mobile-alt'
                                      : 'fa-edit'
                                } text-neutral-500 mr-2 text-sm`}
                              ></i>
                              <span className="text-xs text-neutral-600 capitalize">
                                {record.attendance_source.replace('_', ' ')}
                              </span>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-2">
              {filteredRecords.length === 0 ? (
                <div className="py-8 text-center bg-white rounded-xl border border-neutral-200">
                  <i className="fas fa-filter text-neutral-300 text-xl mb-2"></i>
                  <p className="text-neutral-500 text-xs">No records match the filter</p>
                </div>
              ) : (
                filteredRecords.map((record) => {
                  const recordDate = new Date(record.date)
                  const isToday = recordDate.toDateString() === new Date().toDateString()

                  return (
                    <div
                      key={`mob-my-rec-${record.id}`}
                      className="p-2.5 bg-white rounded-xl border border-neutral-200/90 shadow-2xs transition-all"
                    >
                      {/* Top: Date + Status */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-neutral-900 text-xs">
                            {recordDate.toLocaleDateString('en-US', {
                              weekday: 'short',
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                          {isToday && (
                            <span className="px-1.5 py-0.2 text-[9px] font-bold text-primary bg-primary/10 rounded">
                              Today
                            </span>
                          )}
                        </div>

                        {/* Status badge */}
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize shrink-0 tracking-tight ${
                            record.status === 'present'
                              ? 'bg-success/15 text-success'
                              : record.status === 'absent'
                              ? 'bg-error/15 text-error'
                              : record.status === 'on_leave'
                              ? 'bg-warning/15 text-warning'
                              : 'bg-info/15 text-info'
                          }`}
                        >
                          {record.status.replace('_', ' ')}
                        </span>
                      </div>

                      {/* 3-column micro-grid: In / Out / Hours */}
                      <dl className="grid grid-cols-3 gap-1 py-1.5 px-2 bg-neutral-50 rounded-lg border border-neutral-100 text-center text-xs">
                        <div>
                          <dt className="text-neutral-400 text-[9px] uppercase font-bold tracking-wider">In</dt>
                          <dd className="text-[11px] mt-0.5">
                            {record.check_in_time ? (
                              <span className="font-semibold text-neutral-800">
                                {new Date(record.check_in_time).toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                            ) : (
                              <span className="text-warning italic text-[10px]">Missed</span>
                            )}
                          </dd>
                        </div>
                        <div className="border-x border-neutral-200/60">
                          <dt className="text-neutral-400 text-[9px] uppercase font-bold tracking-wider">Out</dt>
                          <dd className="text-[11px] mt-0.5">
                            {record.check_out_time ? (
                              <span className="font-semibold text-neutral-800">
                                {new Date(record.check_out_time).toLocaleTimeString('en-US', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true,
                                })}
                              </span>
                            ) : (
                              <span className="text-neutral-400 italic text-[10px]">-</span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-neutral-400 text-[9px] uppercase font-bold tracking-wider">Hours</dt>
                          <dd className="text-[11px] mt-0.5">
                            {record.total_work_hours ? (
                              <span className="font-bold text-primary">{record.total_work_hours.toFixed(1)}h</span>
                            ) : (
                              <span className="text-neutral-400 text-[10px]">-</span>
                            )}
                          </dd>
                        </div>
                      </dl>

                      {/* Bottom row: Remarks & Source */}
                      {(record.remarks || record.attendance_source) && (
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-neutral-500">
                          <div>
                            {record.remarks && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[9px] font-medium truncate max-w-[140px] inline-block ${
                                  record.remarks?.includes('Early')
                                    ? 'bg-success/10 text-success'
                                    : record.remarks?.includes('Late')
                                    ? 'bg-error/10 text-error'
                                    : record.remarks?.includes('On Time')
                                    ? 'bg-info/10 text-info'
                                    : 'text-neutral-600 bg-neutral-100'
                                }`}
                              >
                                {truncateRemarks(record.remarks, 18).display}
                              </span>
                            )}
                          </div>
                          {record.attendance_source && (
                            <span className="flex items-center gap-1 text-[10px] text-neutral-400 capitalize shrink-0 ml-2">
                              <i
                                className={`fas ${
                                  record.attendance_source === 'biometric'
                                    ? 'fa-fingerprint'
                                    : record.attendance_source === 'mobile_app'
                                    ? 'fa-mobile-alt'
                                    : 'fa-edit'
                                } text-[9px]`}
                              ></i>
                              <span>{record.attendance_source.replace('_', ' ')}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}
