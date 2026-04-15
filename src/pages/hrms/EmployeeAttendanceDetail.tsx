import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../hooks/useProfile'
import { useHRMSOrganization } from '../../hooks/useHRMSOrganization'
import Loader from '../../components/Loader'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import { ShiftService } from '../../services/shiftService'
import { WorkingDayPlanService, DAY_LABELS } from '../../services/workingDayPlanService'
import { supabase } from '../../../supabase/lib/supabase'
import type {
  AttendanceRecord,
  AttendanceSummary,
  WorkingShift,
  WorkingDayPlan,
  WeekDay,
  LeaveRequest
} from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'

/** A virtual row representing an off-day (holiday) in the table */
interface HolidayRow {
  type: 'holiday'
  date: string          // YYYY-MM-DD
  dayLabel: string      // e.g. 'Sun'
  shiftHours: number    // paid hours for that day
}

/** A virtual row representing a leave day */
interface LeaveRow {
  type: 'leave'
  date: string          // YYYY-MM-DD
  leaveTypeName: string // e.g. 'Casual Leave'
  isShortLeave: boolean
}

/** A real attendance row */
interface AttendanceRow {
  type: 'attendance'
  record: AttendanceRecord
}

type TableRow = AttendanceRow | HolidayRow | LeaveRow

export default function EmployeeAttendanceDetail() {
  const { employeeId } = useParams<{ employeeId: string }>()
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()

  const [loading, setLoading] = useState(true)
  const [employee, setEmployee] = useState<CrmUserProfile | null>(null)
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [summary, setSummary] = useState<AttendanceSummary | null>(null)
  const [shift, setShift] = useState<WorkingShift | null>(null)
  const [workingDayPlan, setWorkingDayPlan] = useState<WorkingDayPlan | null>(null)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [availableShifts, setAvailableShifts] = useState<WorkingShift[]>([])
  const [assigningShift, setAssigningShift] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })

  // Permission check
  const canView =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr'

  useEffect(() => {
    if (!profile || !employeeId || !organizationId) return
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, employeeId, organizationId, selectedMonth])

  const loadData = async () => {
    if (!profile || !employeeId) return
    setLoading(true)
    try {
      const employeeService = new EmployeeService(profile)
      const attendanceService = new AttendanceService(profile)

      // Load employee info
      const emp = await employeeService.getEmployeeById(employeeId)
      setEmployee(emp)

      // Load employee's shift if assigned
      const shiftService = new ShiftService(profile)
      if (emp?.shift_id) {
        const shiftData = await shiftService.getShiftById(emp.shift_id)
        setShift(shiftData)
      } else {
        setShift(null)
      }

      // Load available shifts for quick-assign dropdown
      const orgId = profile.organization_id || profile.id
      if (orgId) {
        const shifts = await shiftService.getShifts(orgId)
        setAvailableShifts(shifts)
      }

      // Load employee's working day plan
      if (emp?.working_day_plan_id) {
        const planService = new WorkingDayPlanService(profile)
        const plan = await planService.getPlanById(emp.working_day_plan_id)
        setWorkingDayPlan(plan)
      } else {
        setWorkingDayPlan(null)
      }

      // Parse month
      const [yearStr, monthStr] = selectedMonth.split('-')
      const year = parseInt(yearStr ?? '2026', 10)
      const month = parseInt(monthStr ?? '1', 10)

      const startDate = new Date(year, month - 1, 1)
      const endDate = new Date(year, month, 0)

      // Load attendance records
      const attendanceRecords = await attendanceService.getAttendanceRecords(
        employeeId,
        startDate,
        endDate
      )
      setRecords(attendanceRecords)

      // Load summary
      const attendanceSummary = await attendanceService.getAttendanceSummary(
        employeeId,
        month,
        year
      )
      setSummary(attendanceSummary)

      // Load approved leave requests that overlap with the selected month
      const monthStartStr = `${year}-${String(month).padStart(2, '0')}-01`
      const monthEndStr = `${year}-${String(month).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`
      const { data: leaves } = await supabase
        .from('leave_requests')
        .select('*, leave_type:leave_types(name)')
        .eq('user_id', employeeId)
        .eq('status', 'approved')
        .lte('start_date', monthEndStr)
        .gte('end_date', monthStartStr)
      setLeaveRequests((leaves as LeaveRequest[]) || [])
    } catch (error) {
      console.error('Error loading employee attendance:', error)
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (timeStr: string | null) => {
    if (!timeStr) return null
    return new Date(timeStr).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  }

  const formatShiftTime = (time: string) => {
    const [hours, minutes] = time.split(':')
    const h = parseInt(hours ?? '0', 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
    return `${displayHour}:${minutes ?? '00'} ${ampm}`
  }

  // Generate month options (last 12 months)
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const date = new Date()
    date.setMonth(date.getMonth() - i)
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    return { value, label }
  })

  // Permission to assign shifts
  const canAssignShift =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr'

  const handleAssignShift = async (shiftId: string) => {
    if (!profile || !employeeId || !shiftId) return
    setAssigningShift(true)
    try {
      const shiftService = new ShiftService(profile)
      await shiftService.assignShiftToEmployee(employeeId, shiftId)

      // Reload the assigned shift
      const assignedShift = await shiftService.getShiftById(shiftId)
      setShift(assignedShift)

      // Update employee state so the "No shift" warning disappears
      if (employee) {
        setEmployee({ ...employee, shift_id: shiftId })
      }

      await Swal.fire({
        title: 'Shift Assigned!',
        text: `${assignedShift?.shift_name || 'Shift'} has been assigned successfully.`,
        icon: 'success',
        confirmButtonText: 'OK'
      })

      // Reload attendance data with the new shift context
      loadData()
    } catch (error) {
      console.error('Error assigning shift:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to assign shift',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setAssigningShift(false)
    }
  }

  // Build merged table rows: attendance records + holiday rows for off days
  const tableRows = useMemo<TableRow[]>(() => {
    const [yearStr, monthStr] = selectedMonth.split('-')
    const year = parseInt(yearStr ?? '2026', 10)
    const month = parseInt(monthStr ?? '1', 10)

    // Build a set of dates that already have attendance records
    const attendanceDateSet = new Set(records.map(r => r.date))
    // Track holiday dates so leave rows don't overlap
    const holidayDateSet = new Set<string>()

    const rows: TableRow[] = []

    // Add attendance rows
    for (const record of records) {
      rows.push({ type: 'attendance', record })
    }

    // Add holiday rows for off days (only if a plan is assigned)
    if (workingDayPlan) {
      const holidayDays = WorkingDayPlanService.getHolidayDays(workingDayPlan)
      if (holidayDays.length > 0) {
        const shiftHours = shift ? ShiftService.getShiftDurationHours(shift) : 0
        const daysInMonth = new Date(year, month, 0).getDate()
        const today = new Date()
        today.setHours(0, 0, 0, 0)

        for (let day = 1; day <= daysInMonth; day++) {
          const d = new Date(year, month - 1, day)
          // Only include off days up to today (not future)
          if (d > today) break
          const dayOfWeek = d.getDay() as WeekDay
          if (holidayDays.includes(dayOfWeek)) {
            const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
            holidayDateSet.add(dateStr)
            // Don't add a holiday row if there's already an attendance record for that date
            if (!attendanceDateSet.has(dateStr)) {
              rows.push({
                type: 'holiday',
                date: dateStr,
                dayLabel: DAY_LABELS[dayOfWeek],
                shiftHours
              })
            }
          }
        }
      }
    }

    // Add leave rows for approved leave requests
    for (const leave of leaveRequests) {
      const leaveTypeName = leave.leave_type?.name || 'Leave'

      // Short leaves are only for a single date
      if (leave.is_short_leave && leave.sl_date) {
        if (!attendanceDateSet.has(leave.sl_date)) {
          rows.push({
            type: 'leave',
            date: leave.sl_date,
            leaveTypeName: `${leaveTypeName} (Short)`,
            isShortLeave: true
          })
        }
        continue
      }

      // Regular leaves: expand date range into individual rows
      const leaveStart = new Date(leave.start_date + 'T00:00:00')
      const leaveEnd = new Date(leave.end_date + 'T00:00:00')
      // Clamp to the selected month boundaries
      const rangeStart = leaveStart < new Date(year, month - 1, 1) ? new Date(year, month - 1, 1) : leaveStart
      const rangeEnd = leaveEnd > new Date(year, month, 0) ? new Date(year, month, 0) : leaveEnd

      const current = new Date(rangeStart)
      while (current <= rangeEnd) {
        const dateStr = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`
        // Don't add leave row if there's already an attendance or holiday record for that date
        if (!attendanceDateSet.has(dateStr) && !holidayDateSet.has(dateStr)) {
          rows.push({
            type: 'leave',
            date: dateStr,
            leaveTypeName,
            isShortLeave: false
          })
        }
        current.setDate(current.getDate() + 1)
      }
    }

    // Sort all rows by date descending
    rows.sort((a, b) => {
      const dateA = a.type === 'attendance' ? a.record.date : a.date
      const dateB = b.type === 'attendance' ? b.record.date : b.date
      return new Date(dateB).getTime() - new Date(dateA).getTime()
    })

    return rows
  }, [records, workingDayPlan, shift, selectedMonth, leaveRequests])

  // Count off days in the selected month (up to today)
  const offDayCount = useMemo(() => {
    if (!workingDayPlan) return 0
    const [yearStr, monthStr] = selectedMonth.split('-')
    const year = parseInt(yearStr ?? '2026', 10)
    const month = parseInt(monthStr ?? '1', 10)
    const holidayDays = WorkingDayPlanService.getHolidayDays(workingDayPlan)
    const daysInMonth = new Date(year, month, 0).getDate()
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    let count = 0
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month - 1, day)
      if (d > today) break
      if (holidayDays.includes(d.getDay() as WeekDay)) {
        count++
      }
    }
    return count
  }, [workingDayPlan, selectedMonth])

  // Calculate penalty hours using shift data
  const penaltyHours = summary && shift
    ? ShiftService.calculateLatePenalty(summary.late_days, shift)
    : 0

  // Paid holiday hours = number of off days × shift duration
  const paidHolidayHours = (offDayCount > 0 && shift)
    ? offDayCount * ShiftService.getShiftDurationHours(shift)
    : 0

  const effectiveTotalHours = summary
    ? Math.max(0, summary.total_work_hours + paidHolidayHours - penaltyHours)
    : 0

  if (profileLoading || organizationLoading) {
    return <Loader />
  }

  if (!canView) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-lock text-error text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">You do not have permission to view this page.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Back Button + Header */}
      <div className="mb-6">
        <button
          onClick={() => navigate('/hrms/attendance')}
          className="inline-flex items-center text-md text-primary hover:text-primary-dark font-medium mb-4 transition-colors"
        >
          <i className="fas fa-arrow-left mr-2"></i>
        </button>

        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-user-clock text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-3xl font-bold text-neutral-800">
                {employee?.name || 'Employee'} — Attendance Detail
              </h1>
              <div className="flex items-center gap-4 mt-1">
                {employee?.employee_id && (
                  <span className="text-sm text-primary font-medium">ID: {employee.employee_id}</span>
                )}
                {shift && (
                  <span className="text-sm text-neutral-600">
                    <i className="fas fa-business-time mr-1"></i>
                    {shift.shift_name} ({formatShiftTime(shift.start_time)} - {formatShiftTime(shift.end_time)})
                  </span>
                )}
                {!shift && (
                  <span className="text-sm text-warning">
                    <i className="fas fa-exclamation-triangle mr-1"></i>
                    No shift assigned
                  </span>
                )}
                {workingDayPlan && (
                  <span className="text-sm text-info">
                    <i className="fas fa-calendar-week mr-1"></i>
                    {workingDayPlan.plan_name}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-end gap-3">
            {/* Quick Assign Shift - only when no shift is assigned */}
            {!shift && canAssignShift && availableShifts.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-neutral-500 mb-1">
                  <i className="fas fa-business-time mr-1"></i>
                  Assign Shift
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleAssignShift(e.target.value)
                  }}
                  disabled={assigningShift}
                  className="px-4 py-2 border border-warning rounded-lg focus:outline-none focus:ring-2 focus:ring-warning/50 focus:border-warning text-sm font-medium bg-warning/5 text-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="" disabled>
                    {assigningShift ? 'Assigning...' : '— Select a Shift —'}
                  </option>
                  {availableShifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.shift_name} ({formatShiftTime(s.start_time)} - {formatShiftTime(s.end_time)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Month Selector */}
            <div>
              <label className="block text-xs font-medium text-neutral-500 mb-1">Select Month</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary text-sm font-medium"
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <Loader />
      ) : (
        <>
          {/* Summary Cards */}
          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
              <SummaryCard
                label="Present"
                value={summary.present_days}
                icon="fas fa-check-circle"
                color="success"
              />
              <SummaryCard
                label="Absent"
                value={summary.absent_days}
                icon="fas fa-times-circle"
                color="error"
              />
              <SummaryCard
                label="On Leave"
                value={summary.on_leave_days}
                icon="fas fa-calendar-minus"
                color="warning"
              />
              <SummaryCard
                label="Total Hours"
                value={`${effectiveTotalHours.toFixed(1)}h`}
                icon="fas fa-hourglass-half"
                color="primary"
              />
              <SummaryCard
                label="Arrived Late"
                value={summary.late_days}
                icon="fas fa-arrow-down"
                color="error"
              />
              <SummaryCard
                label="Penalty Hours"
                value={`${penaltyHours.toFixed(1)}h`}
                icon="fas fa-exclamation-circle"
                color="error"
              />
            </div>
          )}

          {/* Late Penalty Info */}
          {summary && summary.late_days >= 3 && (
            <div className="bg-error/5 border border-error/20 rounded-lg p-4 mb-6 flex items-start">
              <i className="fas fa-exclamation-triangle text-error mr-3 mt-0.5"></i>
              <div>
                <p className="font-semibold text-error text-sm">
                  Late Arrival Penalty Applied
                </p>
                <p className="text-sm text-neutral-700 mt-1">
                  {summary.late_days} late arrival{summary.late_days !== 1 ? 's' : ''} this month
                  → {Math.floor(summary.late_days / 3)} penalty deduction{Math.floor(summary.late_days / 3) !== 1 ? 's' : ''}
                  {shift && (
                    <span className="font-semibold text-error"> = {penaltyHours.toFixed(1)} hours deducted</span>
                  )}
                </p>
                <p className="text-xs text-neutral-500 mt-1">
                  Rule: Every 3 late arrivals → deduct half shift duration ({shift ? `${(ShiftService.getShiftDurationHours(shift) / 2).toFixed(1)}h per penalty` : 'no shift assigned'})
                </p>
              </div>
            </div>
          )}

          {/* Day-wise Attendance Table */}
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-calendar-alt mr-2 text-neutral-600"></i>
                Day-wise Attendance
              </h2>
              <span className="text-sm text-neutral-500">
                {tableRows.length} record{tableRows.length !== 1 ? 's' : ''}
                {offDayCount > 0 && <span className="text-info ml-1">(incl. {offDayCount} holiday{offDayCount !== 1 ? 's' : ''})</span>}
              </span>
            </div>

            {tableRows.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-calendar-check text-neutral-400 text-2xl"></i>
                </div>
                <p className="text-neutral-600 text-lg">No attendance records found for this month</p>
              </div>
            ) : (
              <div className="overflow-x-auto" style={{ scrollbarWidth: 'thin' }}>
                <table className="w-full min-w-[900px]">
                  <thead>
                    <tr className="border-b-2 border-neutral-300 bg-neutral-50">
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Date</th>
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Check In</th>
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Check Out</th>
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Work Hours</th>
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Status</th>
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Remarks</th>
                      <th className="text-left py-4 px-5 font-semibold text-neutral-900 whitespace-nowrap">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((row, index) => {
                      if (row.type === 'holiday') {
                        const holidayDate = new Date(row.date + 'T00:00:00')
                        return (
                          <tr
                            key={`holiday-${row.date}`}
                            className={`border-b border-neutral-200 bg-info/5 hover:bg-info/10 transition-colors`}
                          >
                            <td className="py-4 px-5 whitespace-nowrap">
                              <div>
                                <div className="font-medium text-neutral-900 text-sm">
                                  {holidayDate.toLocaleDateString('en-US', {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric'
                                  })}
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5 capitalize whitespace-nowrap">
                              <span className="px-3 py-1.5 rounded-md text-xs font-semibold inline-block bg-info/10 text-info">
                                Off Day
                              </span>
                            </td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5"></td>
                          </tr>
                        )
                      }

                      if (row.type === 'leave') {
                        const leaveDate = new Date(row.date + 'T00:00:00')
                        return (
                          <tr
                            key={`leave-${row.date}`}
                            className="border-b border-neutral-200 bg-warning/5 hover:bg-warning/10 transition-colors"
                          >
                            <td className="py-4 px-5 whitespace-nowrap">
                              <div>
                                <div className="font-medium text-neutral-900 text-sm">
                                  {leaveDate.toLocaleDateString('en-US', {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric'
                                  })}
                                </div>
                              </div>
                            </td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5"></td>
                            <td className="py-4 px-5 capitalize whitespace-nowrap">
                              <span className="px-3 py-1.5 rounded-md text-xs font-semibold inline-block bg-warning/10 text-warning">
                                On Leave
                              </span>
                            </td>
                            <td className="py-4 px-5 whitespace-nowrap">
                              <span className="text-xs px-2 py-1 bg-neutral-100 rounded-md font-medium text-neutral-800">{row.leaveTypeName}</span>
                            </td>
                            <td className="py-4 px-5"></td>
                          </tr>
                        )
                      }

                      // Attendance row
                      const record = row.record
                      const recordDate = new Date(record.date)
                      const isToday = recordDate.toDateString() === new Date().toDateString()

                      return (
                        <tr
                          key={record.id}
                          className={`border-b border-neutral-200 hover:bg-neutral-50 transition-colors ${index % 2 === 0 ? 'bg-white' : 'bg-neutral-50/50'
                            } ${isToday ? 'bg-primary/5' : ''}`}
                        >
                          <td className="py-4 px-5 whitespace-nowrap">
                            <div>
                              <div className="font-medium text-neutral-900 text-sm">
                                {recordDate.toLocaleDateString('en-US', {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric'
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
                                {formatTime(record.check_in_time)}
                              </span>
                            ) : (
                              <span className="text-warning italic text-sm">Not checked in</span>
                            )}
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            {record.check_out_time ? (
                              <span className="font-semibold text-neutral-900 text-sm">
                                {formatTime(record.check_out_time)}
                              </span>
                            ) : (
                              <span className="text-neutral-400 italic text-sm">Not checked out</span>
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
                            <span className={`px-3 py-1.5 rounded-md text-xs font-semibold inline-block ${record.status === 'present' ? 'bg-success/10 text-green-600' :
                                record.status === 'absent' ? 'bg-error/10 text-error' :
                                  record.status === 'on_leave' ? 'bg-warning/10 text-warning' :
                                    'bg-info/10 text-info'
                              }`}>
                              {record.status.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <span className={`text-xs font-medium px-2 py-1 rounded-lg ${record.remarks?.includes('Early') ? 'bg-green-600/10 text-success' :
                                record.remarks?.includes('Late') ? 'bg-red-600/10 text-error' :
                                  record.remarks?.includes('On Time') ? 'bg-blue-600/10 text-blue-600' :
                                    'text-neutral-600'
                              }`}>
                              {record.remarks || '-'}
                            </span>
                          </td>
                          <td className="py-4 px-5 whitespace-nowrap">
                            <div className="flex items-center">
                              <i className={`fas ${record.attendance_source === 'biometric' ? 'fa-fingerprint' :
                                  record.attendance_source === 'mobile_app' ? 'fa-mobile-alt' :
                                    'fa-edit'
                                } text-neutral-500 mr-2 text-sm`}></i>
                              <span className="text-xs text-neutral-600 capitalize">
                                {record.attendance_source.replace('_', ' ')}
                              </span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function SummaryCard({
  label,
  value,
  icon,
  color
}: {
  label: string
  value: number | string
  icon: string
  color: 'primary' | 'success' | 'error' | 'warning' | 'info'
}) {
  const colorClasses: Record<string, string> = {
    primary: 'border-primary',
    success: 'border-success',
    error: 'border-error',
    warning: 'border-warning',
    info: 'border-info'
  }

  const iconBgClasses: Record<string, string> = {
    primary: 'bg-primary',
    success: 'bg-success',
    error: 'bg-error',
    warning: 'bg-warning',
    info: 'bg-info'
  }

  const iconColorClasses: Record<string, string> = {
    primary: 'text-primary',
    success: 'text-success',
    error: 'text-error',
    warning: 'text-warning',
    info: 'text-info'
  }

  return (
    <div className={`p-4 rounded-lg border bg-white flex justify-between items-center gap-3 ${colorClasses[color]}`}>
      <div className={`w-10 h-10 ${iconBgClasses[color]} rounded-md flex items-center justify-center flex-shrink-0`}>
        <i className={`${icon} text-white text-xl`}></i>
      </div>
      <div>
        <p className="text-xs font-semibold text-neutral-500">{label}</p>
        <p className={`text-xl font-bold ${iconColorClasses[color]}`}>{value}</p>
      </div>
    </div>
  )
}
