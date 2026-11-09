import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import { usePermissions } from '@core/auth/permissions-context'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import Loader from '@shared/components/Loader'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { EmployeeService } from '@hrms/employees/api/employeeService'
import { ShiftService } from '@hrms/attendance/api/shiftService'
import { PayrollService } from '../../../../services/payrollService'
import { BiometricService } from '@hrms/attendance/api/biometricService'
import { WorkingDayPlanService, DAY_LABELS } from '@hrms/attendance/api/workingDayPlanService'

import type {
  AttendanceRecord,
  AttendanceSummary,
  WorkingShift,
  EmployeePayroll,
  WorkingDayPlan,
  WeekDay,
  LeaveRequest
} from '@hrms/types'

interface BiometricReportDay {
  date: string
  checkIn: string | null
  checkOut: string | null
  totalHours: number
  status: 'complete' | 'incomplete'
}

interface BiometricReport {
  success: boolean
  employeeId: string
  employeeName: string
  currentMonth: BiometricReportDay[]
  previousMonth: BiometricReportDay[]
}
import * as XLSX from 'xlsx'
import { toast } from 'react-toastify'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3002'
import type { CrmUserProfile } from '@shared/types/user'
import { getAuthHeaders } from '@core/http/api'
import { LeaveRequestService } from '@hrms/leaves/api/leaveRequestService'
import { StatCard } from '@hrms/dashboard/components/StatCard'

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

/** A virtual row for a working day with no record (no punch, no leave, no holiday) */
interface AbsentRow {
  type: 'absent_nopunch'
  date: string  // YYYY-MM-DD
}

type TableRow = AttendanceRow | HolidayRow | LeaveRow | AbsentRow

export default function EmployeeAttendanceDetail() {
  const { employeeId } = useParams<{ employeeId: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { data: profile, loading: profileLoading } = useProfile()
  const { hasPermission } = usePermissions()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()

  const [loading, setLoading] = useState(true)
  const [_updatingPayroll, setUpdatingPayroll] = useState(false)
  const [employee, setEmployee] = useState<CrmUserProfile | null>(null)
  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [summary, setSummary] = useState<AttendanceSummary | null>(null)
  const [shift, setShift] = useState<WorkingShift | null>(null)
  const [workingDayPlan, setWorkingDayPlan] = useState<WorkingDayPlan | null>(null)
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([])
  const [availableShifts, setAvailableShifts] = useState<WorkingShift[]>([])
  const [assigningShift, setAssigningShift] = useState(false)
  
  const [selectedMonth, setSelectedMonth] = useState(() => {
    const monthParam = searchParams.get('month')
    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      return monthParam
    }
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [biometricReport, setBiometricReport] = useState<BiometricReport | null>(null)
  const [isSyncing, setIsSyncing] = useState(false)
  const [showBioDetails, setShowBioDetails] = useState(false)
  const [payrollRecord, setPayrollRecord] = useState<EmployeePayroll | null>(null)
  const [activeFilter, setActiveFilter] = useState<'present' | 'absent' | 'leave' | 'late' | null>(null)

  // Generate month options (last 12 months)
  const monthOptions = Array.from({ length: 12 }, (_, i) => {
    const date = new Date()
    date.setMonth(date.getMonth() - i)
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    const label = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    return { value, label }
  })

  // Permission check
  const canView =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    hasPermission('manage_attendance') ||
    profile?.id === employeeId

  useEffect(() => {
    if (!profile || !employeeId || !organizationId) return
    loadData()
    loadPayrollData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, employeeId, organizationId, selectedMonth])

  const loadPayrollData = async () => {
    if (!profile || !employeeId || !organizationId) return
    try {
      const payrollService = new PayrollService(profile)
      const [yearStr, monthStr] = selectedMonth.split('-')
      const year = parseInt(yearStr, 10)
      const month = parseInt(monthStr, 10)

      const payrollRecords = await payrollService.getPayrollRecords({
        organizationId,
        month,
        year,
        userId: employeeId
      })

      if (payrollRecords && payrollRecords.length > 0) {
        setPayrollRecord(payrollRecords[0])
      } else {
        setPayrollRecord(null)
      }
    } catch (error) {
      console.error('Error loading payroll data:', error)
    }
  }

  const [editingRemarkId, setEditingRemarkId] = useState<string | null>(null)
  const [editedRemark, setEditedRemark] = useState('')

  const handleRemarkEdit = (id: string, currentRemark: string | null) => {
    setEditingRemarkId(id)
    setEditedRemark(currentRemark || '')
  }

  const handleRemarkCancel = () => {
    setEditingRemarkId(null)
    setEditedRemark('')
  }

  const handleRemarkSave = async (recordId: string, _status: string) => {
    if (!profile) return
    try {
      const attendanceService = new AttendanceService(profile)
      await attendanceService.updateAttendance(recordId, { remarks: editedRemark || null })
      
      setRecords(records.map(r => 
        r.id === recordId ? { ...r, remarks: editedRemark || null } : r
      ))
      toast.success('Remark updated successfully')
      handleRemarkCancel()
    } catch (error) {
      console.error('Error saving remark:', error)
      toast.error('Failed to update remark')
    }
  }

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

      // Load summary — fetch independently so a failure here doesn't block the rest
      let attendanceSummary: AttendanceSummary | null = null
      try {
        attendanceSummary = await attendanceService.getAttendanceSummary(
          employeeId,
          month,
          year
        )
      } catch (summaryError) {
        console.error('Error loading attendance summary:', summaryError)
        // Build a fallback summary from the already-loaded records
        const presentRecords = attendanceRecords.filter(r => r.status === 'present')
        const totalWorkHours = attendanceRecords.reduce((sum, r) => sum + (r.total_work_hours || 0), 0)
        const lateCount = attendanceRecords.filter(r => r.remarks?.includes('Late')).length
        attendanceSummary = {
          total_days: attendanceRecords.length,
          present_days: presentRecords.length,
          absent_days: attendanceRecords.filter(r => r.status === 'absent').length,
          half_days: attendanceRecords.filter(r => r.status === 'half_day').length,
          on_leave_days: attendanceRecords.filter(r => r.status === 'on_leave').length,
          total_work_hours: totalWorkHours,
          average_work_hours: presentRecords.length > 0 ? totalWorkHours / presentRecords.length : 0,
          early_days: attendanceRecords.filter(r => r.remarks?.includes('Early')).length,
          on_time_days: attendanceRecords.filter(r => r.remarks?.includes('On Time')).length,
          late_days: lateCount,
          late_penalty_hours: 0,
        }
      }
      setSummary(attendanceSummary)

      // Load approved leave requests that overlap with the selected month
      const monthStartStr = `${year}-${String(month).padStart(2, '0')}-01`
      const monthEndStr = `${year}-${String(month).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`
      const leaveRequestService = new LeaveRequestService(profile)
      const leaveResult = await leaveRequestService.getLeaveRequests({
        userId: employeeId,
        status: 'approved',
        startDate: monthStartStr,
        endDate: monthEndStr
      })

      if (leaveResult.success && leaveResult.data) {
        setLeaveRequests(leaveResult.data)
      }
    } catch (error) {
      console.error('Error loading employee attendance:', error)
    } finally {
      setLoading(false)
    }
  }

  const _handleAddWorkingDay = async () => {
    if (!employeeId || !profile || !organizationId) return

    const { value: formValues } = await Swal.fire({
      title: 'Add Working Day',
      html: `
        <div class="text-left">
          <label class="block text-sm font-medium text-neutral-700 mb-1">Date</label>
          <input id="swal-input-date" type="date" class="w-full px-3 py-2 border rounded-lg mb-3" max="${new Date().toISOString().split('T')[0]}" value="${new Date().toISOString().split('T')[0]}">
          
          <div class="grid grid-cols-2 gap-3 mb-3">
            <div>
              <label class="block text-sm font-medium text-neutral-700 mb-1">Check In</label>
              <input id="swal-input-checkin" type="time" class="w-full px-3 py-2 border rounded-lg" value="09:00">
            </div>
            <div>
              <label class="block text-sm font-medium text-neutral-700 mb-1">Check Out</label>
              <input id="swal-input-checkout" type="time" class="w-full px-3 py-2 border rounded-lg" value="18:00">
            </div>
          </div>
          
          <label class="block text-sm font-medium text-neutral-700 mb-1">Note / Remark</label>
          <input id="swal-input-remark" type="text" class="w-full px-3 py-2 border rounded-lg" placeholder="Manual entry, missed punch etc.">
        </div>
      `,
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Save Attendance',
      preConfirm: () => {
        const dateStr = (document.getElementById('swal-input-date') as HTMLInputElement).value
        const checkInTime = (document.getElementById('swal-input-checkin') as HTMLInputElement).value
        const checkOutTime = (document.getElementById('swal-input-checkout') as HTMLInputElement).value
        const remark = (document.getElementById('swal-input-remark') as HTMLInputElement).value

        if (!dateStr || !checkInTime) {
          Swal.showValidationMessage('Date and Check-in time are required')
          return false
        }

        // Create full ISO strings
        const checkInDate = new Date(`${dateStr}T${checkInTime}:00`)
        const checkOutDate = checkOutTime ? new Date(`${dateStr}T${checkOutTime}:00`) : null

        return { checkInDate, checkOutDate, remark, dateStr }
      }
    })

    if (formValues) {
      try {
        setLoading(true)
        const attendanceService = new AttendanceService(profile)
        
        // 1. Mark attendance
        const createdRecord = await attendanceService.markAttendance(
          employeeId,
          formValues.checkInDate,
          'manual',
          {
            remarks: formValues.remark || undefined,
          }
        )

        if (formValues.checkOutDate) {
          await attendanceService.markCheckOut(
            employeeId,
            createdRecord.id,
            formValues.checkOutDate,
            { remarks: formValues.remark || undefined }
          )
        }

        // 2. Force status to present (if it was marked otherwise)
        // Note: The service typically handles this, but since we're in management mode
        // we want to ensure it's "present"
        await attendanceService.updateAttendanceStatus(
          createdRecord.id,
          'present',
          formValues.remark || undefined
        )

        // 3. Refresh payroll if it exists
        const [yearStr, monthStr] = selectedMonth.split('-')
        const year = parseInt(yearStr, 10)
        const month = parseInt(monthStr, 10)
        
        const payrollService = new PayrollService(profile)
        await payrollService.generatePayroll({
          organization_id: organizationId,
          month,
          year,
          user_id: employeeId
        })

        await Swal.fire('Success', 'Working day added and salary updated.', 'success')
        loadData()
        loadPayrollData()
      } catch (error) {
        console.error('Error adding working day:', error)
        Swal.fire('Error', 'Failed to add attendance record.', 'error')
      } finally {
        setLoading(false)
      }
    }
  }

  const _handleEditSalary = async () => {
    if (!payrollRecord) {
      Swal.fire('Error', 'No payroll record found for the selected month. Generate payroll first.', 'warning')
      return
    }

    const { value: formValues } = await Swal.fire({
      title: `Edit Salary - ${employee?.name}`,
      html: `
        <div class="text-left">
          <div class="mb-4 p-3 bg-primary/5 rounded-lg border border-primary/10">
            <p class="text-xs font-bold text-primary uppercase tracking-tight mb-1">Current Totals</p>
            <div class="grid grid-cols-2 gap-4">
              <div>
                <span class="text-[10px] text-neutral-500 block">Gross Salary</span>
                <span class="font-bold text-neutral-800">₹${payrollRecord.gross_salary.toLocaleString()}</span>
              </div>
              <div>
                <span class="text-[10px] text-neutral-500 block">Net Salary</span>
                <span class="font-bold text-success">₹${payrollRecord.net_salary.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label class="block text-xs font-bold text-neutral-600 uppercase mb-1">Fine / Other Deduction</label>
              <input id="swal-fine" type="number" class="w-full px-3 py-2 border rounded-lg" value="${payrollRecord.other_deductions_total || 0}">
            </div>
            <div>
              <label class="block text-xs font-bold text-neutral-600 uppercase mb-1">Other Allowance</label>
              <input id="swal-allowance" type="number" class="w-full px-3 py-2 border rounded-lg" value="${payrollRecord.allowances_total || 0}">
            </div>
          </div>

          <label class="block text-xs font-bold text-neutral-600 uppercase mb-1">Note (Reason for change)</label>
          <textarea id="swal-note" class="w-full px-3 py-2 border rounded-lg h-20 text-sm" placeholder="Reason for salary edit...">${payrollRecord.metadata?.edit_reason || ''}</textarea>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: 'Update Salary',
      preConfirm: () => {
        const fine = parseFloat((document.getElementById('swal-fine') as HTMLInputElement).value) || 0
        const allowance = parseFloat((document.getElementById('swal-allowance') as HTMLInputElement).value) || 0
        const note = (document.getElementById('swal-note') as HTMLTextAreaElement).value

        return { fine, allowance, note }
      }
    })

    if (formValues) {
      try {
        setUpdatingPayroll(true)
        
        // Calculate new totals
        const baseGross = payrollRecord.base_pay + payrollRecord.overtime_pay
        const newGross = baseGross + formValues.allowance
        const totalDeductions = payrollRecord.absent_deduction + payrollRecord.late_penalty_deduction + payrollRecord.statutory_deductions_total + formValues.fine
        const newNet = newGross - totalDeductions

        if (!profile) {
          throw new Error('User profile not found')
        }

        const payrollService = new PayrollService(profile)
        await payrollService.updatePayroll(payrollRecord.id, {
          allowances_total: formValues.allowance,
          other_deductions_total: formValues.fine,
          gross_salary: newGross,
          net_salary: newNet,
          metadata: {
            ...(payrollRecord.metadata || {}),
            edit_reason: formValues.note
          }
        })

        await Swal.fire('Updated', 'Salary record has been updated successfully.', 'success')
        loadPayrollData()
      } catch (error) {
        console.error('Error updating salary:', error)
        Swal.fire('Error', 'Failed to update salary record.', 'error')
      } finally {
        setUpdatingPayroll(false)
      }
    }
  }

  const _handleDownloadReport = () => {
    if (!employee || !records.length || !summary) {
      toast.error('No data available to export')
      return
    }

    try {
      // Create Summary Sheet
      const summaryData = [
        ['Attendance Report', `${employee.name} (${employee.employee_id || 'No ID'})`],
        ['Month', monthOptions.find(o => o.value === selectedMonth)?.label || selectedMonth],
        [],
        ['Summary Statistics'],
        ['Metric', 'Value'],
        ['Present Days', summary.present_days],
        ['Absent Days', summary.absent_days],
        ['On Leave', summary.on_leave_days],
        ['Total Work Hours', `${effectiveTotalHours.toFixed(1)}h`],
        ['Arrived Late', summary.late_days],
        ['Penalty Hours', `${penaltyHours.toFixed(1)}h`],
        [],
        ['Report Generated on', new Date().toLocaleString()]
      ]

      // Create Detailed Records Sheet
      const detailedHeaders = ['Date', 'Check In', 'Check Out', 'Work Hours', 'Status', 'Remarks', 'Source']
      const detailedData = records.map(record => [
        new Date(record.date).toLocaleDateString(),
        record.check_in_time ? formatTime(record.check_in_time) : '-',
        record.check_out_time ? formatTime(record.check_out_time) : '-',
        record.total_work_hours ? `${record.total_work_hours.toFixed(2)}h` : '-',
        record.status.replace('_', ' ').toUpperCase(),
        record.remarks || '-',
        record.attendance_source.replace('_', ' ')
      ])

      // Create WorkBook
      const wb = XLSX.utils.book_new()
      
      // Add Summary Sheet
      const wsSummary = XLSX.utils.aoa_to_sheet(summaryData)
      XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary')

      // Add Detailed Sheet
      const wsDetailed = XLSX.utils.aoa_to_sheet([detailedHeaders, ...detailedData])
      XLSX.utils.book_append_sheet(wb, wsDetailed, 'Daily Attendance')

      // Save file
      XLSX.writeFile(wb, `${employee.name}_Attendance_${selectedMonth}.xlsx`)
      toast.success('Report downloaded successfully')
    } catch (error) {
      console.error('Error generating report:', error)
      toast.error('Failed to generate report')
    }
  }


  const fetchBiometricAnalysis = async () => {
    if (!employee?.employee_id) {
      toast.error('Employee ID missing')
      return
    }

    setIsSyncing(true)
    try {
      // 1. Calculate Month Range for Sync
      const [yearStr, monthStr] = selectedMonth.split('-')
      const year = parseInt(yearStr ?? '2026', 10)
      const month = parseInt(monthStr ?? '1', 10)
      
      const startDate = new Date(year, month - 1, 1)
      startDate.setHours(0, 0, 0, 0)
      const endDate = new Date(year, month, 0)
      endDate.setHours(23, 59, 59, 999)

      // 2. Get Biometric Device ID
      if (!organizationId) {
        toast.error('Organization ID not found')
        setIsSyncing(false)
        return
      }
      const biometricServiceInstance = new BiometricService(profile!)
      const devices = await biometricServiceInstance.getBiometricDevices(organizationId)
      const activeDevice = devices.find((d: { id: string; is_active: boolean }) => d.is_active)

      if (!activeDevice) {
        toast.warn('No active biometric device found for automated sync')
      } else {
        toast.info(`Fetching latest logs for ${monthOptions.find(o => o.value === selectedMonth)?.label}...`, { autoClose: 2000 })
        
        const syncResult = await biometricServiceInstance.syncBiometricDataRange(
          activeDevice.id, 
          startDate, 
          endDate
        )
        
        if (syncResult.success) {
          if (syncResult.records > 0) {
            toast.success(`Success! Imported ${syncResult.records} new/updated records.`)
            // Refresh main table data
            await loadData()
          } else {
            toast.success('Attendance for this month is already up to date.')
          }
        }
      }

      // 4. Fetch the Analysis Report (Same as before but now data is fresh)
      // Note: We use 'both' for the report to show current/previous context if needed
      const response = await fetch(`${API_BASE_URL}/api/attendance/${employee.employee_id}?range=both`, {
        headers: getAuthHeaders()
      })
      const result = await response.json()
      
      if (result.success) {
        setBiometricReport(result)
        setShowBioDetails(true)
      } else {
        toast.error(result.message || 'Failed to generate biometric report')
      }
    } catch (error) {
      console.error('Error in biometric flow:', error)
      toast.error('Automated sync failed. Please check network connection.')
    } finally {
      setIsSyncing(false)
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

  // Permission to assign shifts
  const canAssignShift =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    hasPermission('manage_attendance')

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

    // Build a set of all dates already accounted for (attendance + holiday + leave)
    const leaveDateSet = new Set<string>()
    for (const leave of leaveRequests) {
      if (leave.is_short_leave && leave.sl_date) {
        leaveDateSet.add(leave.sl_date)
        continue
      }
      const leaveStart = new Date(leave.start_date + 'T00:00:00')
      const leaveEnd = new Date(leave.end_date + 'T00:00:00')
      const rangeStart = leaveStart < new Date(year, month - 1, 1) ? new Date(year, month - 1, 1) : leaveStart
      const rangeEnd = leaveEnd > new Date(year, month, 0) ? new Date(year, month, 0) : leaveEnd
      const cur = new Date(rangeStart)
      while (cur <= rangeEnd) {
        const ds = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
        leaveDateSet.add(ds)
        cur.setDate(cur.getDate() + 1)
      }
    }

    // Add virtual absent rows for every past working day with no record
    const daysInMonthForAbsent = new Date(year, month, 0).getDate()
    const todayForAbsent = new Date()
    todayForAbsent.setHours(0, 0, 0, 0)
    // Get holiday days set (from working day plan if available)
    const planHolidayDays = workingDayPlan
      ? WorkingDayPlanService.getHolidayDays(workingDayPlan)
      : []
    for (let day = 1; day <= daysInMonthForAbsent; day++) {
      const d = new Date(year, month - 1, day)
      // Only past days (strictly before today, excluding today)
      if (d >= todayForAbsent) break
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      const dayOfWeek = d.getDay() as WeekDay
      // Skip if already has attendance record, is a holiday, or is a leave day
      if (
        attendanceDateSet.has(dateStr) ||
        holidayDateSet.has(dateStr) ||
        leaveDateSet.has(dateStr) ||
        planHolidayDays.includes(dayOfWeek)
      ) continue
      rows.push({ type: 'absent_nopunch', date: dateStr })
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

  // total_work_hours from summary may be 0 if no checkouts exist yet;
  // fall back to summing directly from the loaded records
  const totalWorkHoursFromRecords = records.reduce((sum, r) => sum + (r.total_work_hours || 0), 0)
  const resolvedTotalWorkHours = summary
    ? (summary.total_work_hours > 0 ? summary.total_work_hours : totalWorkHoursFromRecords)
    : totalWorkHoursFromRecords

  const effectiveTotalHours = resolvedTotalWorkHours > 0 || paidHolidayHours > 0
    ? Math.max(0, resolvedTotalWorkHours + paidHolidayHours - penaltyHours)
    : 0

  const filteredTableRows = useMemo(() => {
    if (!activeFilter) return tableRows
    return tableRows.filter(row => {
      if (activeFilter === 'leave') return row.type === 'leave'
      if (activeFilter === 'present') return row.type === 'attendance' && row.record.status === 'present'
      if (activeFilter === 'absent') return (
        (row.type === 'attendance' && row.record.status === 'absent') ||
        row.type === 'absent_nopunch'
      )
      if (activeFilter === 'late') return row.type === 'attendance' && row.record.remarks?.includes('Late')
      return false
    })
  }, [tableRows, activeFilter])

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
    <div className="mx-auto w-full max-w-7xl p-3 sm:p-6">
      {/* Back Button + Header */}
      <div className="mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center min-w-0 flex-1 w-full sm:w-auto">
            <button
              onClick={() => navigate(-1)}
              className="inline-flex items-center text-md font-medium transition-colors text-neutral-600 hover:text-neutral-900 shrink-0 mr-1.5 sm:mr-2"
              aria-label="Back"
            >
              <i className="fas fa-arrow-left"></i>
            </button>
            <div className="w-9 h-9 sm:w-12 sm:h-12 bg-primary rounded-lg sm:rounded-xl flex items-center justify-center mr-2.5 sm:mr-4 shadow-sm sm:shadow-lg shrink-0">
              <i className="fas fa-user-clock text-white text-sm sm:text-xl"></i>
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-bold text-neutral-800 mb-0.5 sm:mb-2 truncate" title={`${employee?.name || 'Employee'} — Attendance Detail`}>
                {employee?.name || 'Employee'} — Attendance Detail
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-0.5 sm:mt-1 text-xs sm:text-sm">
                {employee?.employee_id && (
                  <span className="text-xs sm:text-sm text-primary font-medium shrink-0">ID: {employee.employee_id}</span>
                )}
                {shift && (
                  <span className="text-xs sm:text-sm text-neutral-600">
                    <i className="fas fa-business-time mr-1 text-[11px] sm:text-xs"></i>
                    {shift.shift_name} ({formatShiftTime(shift.start_time)} - {formatShiftTime(shift.end_time)})
                  </span>
                )}
                {!shift && (
                  <span className="text-xs sm:text-sm text-warning font-medium">
                    <i className="fas fa-exclamation-triangle mr-1 text-[11px] sm:text-xs"></i>
                    No shift assigned
                  </span>
                )}
                {workingDayPlan && (
                  <span className="text-xs sm:text-sm text-info">
                    <i className="fas fa-calendar-week mr-1 text-[11px] sm:text-xs"></i>
                    {workingDayPlan.plan_name}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Controls Container */}
          <div className="flex flex-wrap items-end gap-3 w-full sm:w-auto mt-1 sm:mt-0 no-print">
            {/* Quick Assign Shift - only when no shift is assigned */}
            {!shift && canAssignShift && availableShifts.length > 0 && (
              <div className="flex flex-col w-full sm:w-auto">
                <label className="text-xs font-medium text-neutral-500 mb-1">
                  <i className="fas fa-business-time mr-1 text-xs"></i>
                  Assign Shift
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleAssignShift(e.target.value)
                  }}
                  disabled={assigningShift}
                  className="w-full sm:w-auto px-3 sm:px-4 py-2 border border-warning rounded-lg focus:outline-none focus:ring-2 focus:ring-warning/50 focus:border-warning text-base sm:text-sm font-medium bg-warning/5 text-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed h-10"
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
            <div className="flex flex-col w-full sm:w-auto">
              <label className="text-xs font-medium text-neutral-500 mb-1">Select Month</label>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full sm:w-auto px-3 sm:px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary text-base sm:text-sm font-medium h-10 bg-white"
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {/* Advance Biometric button — dev only */}
            {import.meta.env.DEV && (
              <div className="flex items-center w-full sm:w-auto">
                <button
                  onClick={fetchBiometricAnalysis}
                  disabled={isSyncing || !employee?.employee_id}
                  className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 bg-primary/10 text-primary border border-primary/30 rounded-lg hover:bg-primary/20 transition-all text-sm font-semibold shadow-sm active:scale-95 disabled:opacity-50 h-10"
                >
                  <i className={`fas ${isSyncing ? 'fa-spinner fa-spin' : 'fa-microchip'} mr-2 text-xs`}></i>
                  Biometric Analysis
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <Loader />
      ) : (
        <>
          {/* Summary Cards */}
          {summary && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-4 mb-6">
              <StatCard
                title="Present"
                value={summary.present_days}
                icon="fas fa-check-circle"
                variant="success"
                minimal={true}
                isActive={activeFilter === 'present'}
                onClick={() => setActiveFilter(prev => prev === 'present' ? null : 'present')}
              />
              <StatCard
                title="Absent"
                value={summary.absent_days}
                icon="fas fa-times-circle"
                variant="error"
                minimal={true}
                isActive={activeFilter === 'absent'}
                onClick={() => setActiveFilter(prev => prev === 'absent' ? null : 'absent')}
              />
              <StatCard
                title="On Leave"
                value={tableRows.filter(row => row.type === 'leave').length}
                icon="fas fa-calendar-minus"
                variant="warning"
                minimal={true}
                isActive={activeFilter === 'leave'}
                onClick={() => setActiveFilter(prev => prev === 'leave' ? null : 'leave')}
              />
              <StatCard
                title="Total Hours"
                value={`${effectiveTotalHours.toFixed(1)}h`}
                icon="fas fa-hourglass-half"
                variant="primary"
                minimal={true}
                hoverEffect={false}
              />
              <StatCard
                title="Arrived Late"
                value={summary.late_days}
                icon="fas fa-arrow-down"
                variant="error"
                minimal={true}
                isActive={activeFilter === 'late'}
                onClick={() => setActiveFilter(prev => prev === 'late' ? null : 'late')}
              />
              <StatCard
                title="Penalty Hours"
                value={`${penaltyHours.toFixed(1)}h`}
                icon="fas fa-exclamation-circle"
                variant="info"
                minimal={true}
                hoverEffect={false}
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
          <div className="bg-background-secondary p-3 sm:p-6 rounded-lg shadow-lg border">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base sm:text-lg font-semibold text-neutral-900 flex items-center">
                <i className="fas fa-calendar-alt mr-2 text-neutral-600 text-sm sm:text-base"></i>
                Day-wise Attendance
              </h2>
              <span className="text-xs sm:text-sm text-neutral-500">
                {filteredTableRows.length} record{filteredTableRows.length !== 1 ? 's' : ''}
                {offDayCount > 0 && <span className="text-info ml-1">(incl. {offDayCount} holiday{offDayCount !== 1 ? 's' : ''})</span>}
              </span>
            </div>

            {filteredTableRows.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <i className="fas fa-calendar-check text-neutral-400 text-2xl"></i>
                </div>
                <p className="text-neutral-600 text-lg">No attendance records found for this month</p>
              </div>
            ) : (
              <>
                {/* Desktop Table (md+) */}
                <div className="hidden md:block overflow-x-auto" style={{ scrollbarWidth: 'thin' }}>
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
                      {filteredTableRows.map((row, index) => {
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

                        if (row.type === 'absent_nopunch') {
                          const absentDate = new Date(row.date + 'T00:00:00')
                          return (
                            <tr
                              key={`absent-nopunch-${row.date}`}
                              className="border-b border-neutral-200 bg-error/5 hover:bg-error/10 transition-colors"
                            >
                              <td className="py-4 px-5 whitespace-nowrap">
                                <div className="font-medium text-neutral-900 text-sm">
                                  {absentDate.toLocaleDateString('en-US', {
                                    weekday: 'short',
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric'
                                  })}
                                </div>
                              </td>
                              <td className="py-4 px-5">
                                <span className="text-error italic text-sm">Not checked in</span>
                              </td>
                              <td className="py-4 px-5"></td>
                              <td className="py-4 px-5">
                                <span className="text-neutral-400 text-sm">-</span>
                              </td>
                              <td className="py-4 px-5 whitespace-nowrap">
                                <span className="px-3 py-1.5 rounded-md text-xs font-semibold inline-block bg-error/10 text-error">
                                  Absent
                                </span>
                              </td>
                              <td className="py-4 px-5">
                                <span className="text-xs text-neutral-400 italic">No Punch</span>
                              </td>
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
                              {editingRemarkId === record.id ? (
                                      <div className="flex flex-col space-y-1">
                                        {record.status === 'present' ? (
                                          <div className="flex items-center space-x-1">
                                            <select
                                              value={['Arrived Early', 'Arrived On Time', 'Arrived Late'].includes(editedRemark) ? editedRemark : 'Custom Remark'}
                                              onChange={(e) => {
                                                if (e.target.value !== 'Custom Remark') {
                                                  setEditedRemark(e.target.value)
                                                } else {
                                                  setEditedRemark('')
                                                }
                                              }}
                                              className="w-32 px-2 py-1 text-xs border border-neutral-300 rounded focus:outline-none focus:ring-1 focus:ring-primary"
                                            >
                                              <option value="">Automatic</option>
                                              <option value="Arrived Early">Arrived Early</option>
                                              <option value="Arrived On Time">Arrived On Time</option>
                                              <option value="Arrived Late">Arrived Late</option>
                                              <option value="Custom Remark">Custom Remark</option>
                                            </select>
                                            <button onClick={() => handleRemarkSave(record.id, record.status)} className="text-success hover:text-success/80" title="Save"><i className="fas fa-check text-xs"></i></button>
                                            <button onClick={handleRemarkCancel} className="text-neutral-400 hover:text-neutral-600" title="Cancel"><i className="fas fa-times text-xs"></i></button>
                                          </div>
                                        ) : (
                                          <div className="flex items-center space-x-1">
                                            <input
                                              type="text"
                                              value={editedRemark}
                                              onChange={(e) => setEditedRemark(e.target.value)}
                                              placeholder="Enter reason for absence"
                                              className="w-24 px-2 py-1 text-xs border border-neutral-300 rounded focus:outline-none focus:ring-1 focus:ring-primary"
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleRemarkSave(record.id, record.status)
                                                if (e.key === 'Escape') handleRemarkCancel()
                                              }}
                                            />
                                            <button onClick={() => handleRemarkSave(record.id, record.status)} className="text-success hover:text-success/80" title="Save"><i className="fas fa-check text-xs"></i></button>
                                            <button onClick={handleRemarkCancel} className="text-neutral-400 hover:text-neutral-600" title="Cancel"><i className="fas fa-times text-xs"></i></button>
                                          </div>
                                        )}
                                        {record.status === 'present' && !['Arrived Early', 'Arrived On Time', 'Arrived Late'].includes(editedRemark) && (
                                          <div className="flex items-center space-x-1">
                                            <input
                                              type="text"
                                              value={editedRemark}
                                              onChange={(e) => setEditedRemark(e.target.value)}
                                              placeholder="Custom remark"
                                              className="w-32 px-2 py-1 text-xs border border-neutral-300 rounded focus:outline-none focus:ring-1 focus:ring-primary"
                                              onKeyDown={(e) => {
                                                if (e.key === 'Enter') handleRemarkSave(record.id, record.status)
                                                if (e.key === 'Escape') handleRemarkCancel()
                                              }}
                                            />
                                          </div>
                                        )}
                                      </div>
                              ) : (
                                <div className="flex items-center">
                                  <span className={`text-xs font-medium px-2 py-1 rounded-lg ${record.remarks?.includes('Early') ? 'bg-green-600/10 text-success' :
                                      record.remarks?.includes('Late') ? 'bg-red-600/10 text-error' :
                                        record.remarks?.includes('On Time') ? 'bg-blue-600/10 text-blue-600' :
                                          'text-neutral-600'
                                    }`}>
                                    {record.remarks || '-'}
                                  </span>
                                  {(profile?.role === 'hr' || profile?.role === 'organization') && (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation()
                                        handleRemarkEdit(record.id, record.remarks || null)
                                      }}
                                      className="ml-1 text-neutral-400 hover:text-primary"
                                      title="Edit remark"
                                    >
                                      <i className="fas fa-edit text-xs"></i>
                                    </button>
                                  )}
                                </div>
                              )}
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

                {/* Mobile Card List (< md) */}
                <div className="md:hidden space-y-2.5">
                  {filteredTableRows.map((row) => {
                    if (row.type === 'holiday') {
                      const holidayDate = new Date(row.date + 'T00:00:00')
                      return (
                        <div
                          key={`mob-holiday-${row.date}`}
                          className="p-3 bg-info/5 rounded-xl border border-info/20 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-semibold text-neutral-900 text-xs">
                              {holidayDate.toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                              })}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-info/10 text-info">
                              Off Day
                            </span>
                          </div>
                          <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-info/10 text-xs">
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check In</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check Out</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Hours</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                          </dl>
                        </div>
                      )
                    }

                    if (row.type === 'absent_nopunch') {
                      const absentDate = new Date(row.date + 'T00:00:00')
                      return (
                        <div
                          key={`mob-absent-${row.date}`}
                          className="p-3 bg-error/5 rounded-xl border border-error/20 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-semibold text-neutral-900 text-xs">
                              {absentDate.toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                              })}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-error/10 text-error">
                              Absent
                            </span>
                          </div>
                          <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-error/10 text-xs">
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check In</dt>
                              <dd className="text-error italic text-xs">Not checked in</dd>
                            </div>
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check Out</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Hours</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                          </dl>
                          <div className="mt-2 pt-1.5 border-t border-error/10 flex items-center justify-between text-[11px] text-neutral-400">
                            <span className="italic">No Punch</span>
                          </div>
                        </div>
                      )
                    }

                    if (row.type === 'leave') {
                      const leaveDate = new Date(row.date + 'T00:00:00')
                      return (
                        <div
                          key={`mob-leave-${row.date}`}
                          className="p-3 bg-warning/5 rounded-xl border border-warning/20 shadow-xs"
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="font-semibold text-neutral-900 text-xs">
                              {leaveDate.toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                              })}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-warning/10 text-warning">
                              On Leave
                            </span>
                          </div>
                          <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-warning/10 text-xs">
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check In</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check Out</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                            <div>
                              <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Hours</dt>
                              <dd className="font-medium text-neutral-400 text-xs">-</dd>
                            </div>
                          </dl>
                          <div className="mt-2 pt-1.5 border-t border-warning/10 flex items-center justify-between text-[11px]">
                            <span className="px-2 py-0.5 bg-neutral-100 rounded text-neutral-700 font-medium">{row.leaveTypeName}</span>
                          </div>
                        </div>
                      )
                    }

                    // Attendance row
                    const record = row.record
                    const recordDate = new Date(record.date)
                    const isToday = recordDate.toDateString() === new Date().toDateString()

                    return (
                      <div
                        key={`mob-att-${record.id}`}
                        className={`p-3 bg-white rounded-xl border transition-colors shadow-xs ${
                          isToday ? 'border-primary/40 bg-primary/[0.02]' : 'border-neutral-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-neutral-900 text-xs">
                              {recordDate.toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric'
                              })}
                            </span>
                            {isToday && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold text-primary bg-primary/10 rounded shrink-0">
                                Today
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold capitalize shrink-0 ${
                              record.status === 'present'
                                ? 'bg-success/10 text-green-600'
                                : record.status === 'absent'
                                ? 'bg-error/10 text-error'
                                : record.status === 'on_leave'
                                ? 'bg-warning/10 text-warning'
                                : 'bg-info/10 text-info'
                            }`}
                          >
                            {record.status.replace('_', ' ')}
                          </span>
                        </div>

                        <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-100 text-xs">
                          <div>
                            <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check In</dt>
                            <dd className="text-xs">
                              {record.check_in_time ? (
                                <span className="font-semibold text-neutral-900">{formatTime(record.check_in_time)}</span>
                              ) : (
                                <span className="text-warning italic text-xs">Not checked in</span>
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Check Out</dt>
                            <dd className="text-xs">
                              {record.check_out_time ? (
                                <span className="font-semibold text-neutral-900">{formatTime(record.check_out_time)}</span>
                              ) : (
                                <span className="text-neutral-400 italic text-xs">Not checked out</span>
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-neutral-400 text-[10px] uppercase font-bold tracking-wider mb-0.5">Hours</dt>
                            <dd className="text-xs">
                              {record.total_work_hours ? (
                                <span className="font-bold text-primary">{record.total_work_hours.toFixed(1)}h</span>
                              ) : (
                                <span className="text-neutral-400">-</span>
                              )}
                            </dd>
                          </div>
                        </dl>

                        {(record.remarks || record.attendance_source) && (
                          <div className="mt-2 pt-2 border-t border-neutral-100 flex items-center justify-between text-xs text-neutral-500">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                              {record.remarks && (
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium truncate ${
                                    record.remarks?.includes('Early')
                                      ? 'bg-green-600/10 text-success'
                                      : record.remarks?.includes('Late')
                                      ? 'bg-red-600/10 text-error'
                                      : record.remarks?.includes('On Time')
                                      ? 'bg-blue-600/10 text-blue-600'
                                      : 'text-neutral-600 bg-neutral-100'
                                  }`}
                                >
                                  {record.remarks}
                                </span>
                              )}
                            </div>
                            {record.attendance_source && (
                              <span className="flex items-center gap-1 text-[10px] text-neutral-400 shrink-0 capitalize">
                                <i
                                  className={`fas ${
                                    record.attendance_source === 'biometric'
                                      ? 'fa-fingerprint'
                                      : record.attendance_source === 'mobile_app'
                                      ? 'fa-mobile-alt'
                                      : 'fa-edit'
                                  } text-[10px]`}
                                ></i>
                                {record.attendance_source.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* Biometric Analysis Modal */}
      {showBioDetails && biometricReport && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden border border-neutral-200">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-neutral-50 border-b border-neutral-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <i className="fas fa-microchip text-primary text-lg"></i>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-neutral-900">Advanced Biometric Analysis</h3>
                  <p className="text-xs text-neutral-500">Processed punch data for {biometricReport.employeeName} ({biometricReport.employeeId})</p>
                </div>
              </div>
              <button 
                onClick={() => setShowBioDetails(false)}
                className="w-10 h-10 rounded-full hover:bg-neutral-200 flex items-center justify-center transition-colors text-neutral-500"
              >
                <i className="fas fa-times"></i>
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-8">
                {/* Current Month Section */}
                {biometricReport.currentMonth && (
                  <div>
                    <h4 className="text-sm font-bold text-neutral-800 uppercase tracking-wider mb-4 flex items-center">
                      <i className="fas fa-calendar-day mr-2 text-primary"></i>
                      Current Month Sync Data
                    </h4>
                    <div className="overflow-hidden border border-neutral-200 rounded-xl">
                      <table className="min-w-full divide-y divide-neutral-200">
                        <thead className="bg-neutral-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Date</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Check In</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Check Out</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Hours</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Status</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-neutral-200">
                          {biometricReport.currentMonth.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-8 text-center text-neutral-400 italic">No sync records found for current month</td>
                            </tr>
                          ) : (
                            biometricReport.currentMonth.map((day, idx) => (
                              <tr key={idx} className="hover:bg-neutral-50 transition-colors">
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-neutral-900">{day.date}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-600">{day.checkIn ? new Date(day.checkIn).toLocaleTimeString() : '-'}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-600">{day.checkOut ? new Date(day.checkOut).toLocaleTimeString() : '-'}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-primary">{day.totalHours}h</td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${day.status === 'complete' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                                    {day.status}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Previous Month Section */}
                {biometricReport.previousMonth && (
                  <div>
                    <h4 className="text-sm font-bold text-neutral-800 uppercase tracking-wider mb-4 flex items-center">
                      <i className="fas fa-history mr-2 text-primary"></i>
                      Previous Month Compiled Data
                    </h4>
                    <div className="overflow-hidden border border-neutral-200 rounded-xl">
                      <table className="min-w-full divide-y divide-neutral-200">
                        <thead className="bg-neutral-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Date</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Check In</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Check Out</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Hours</th>
                            <th className="px-4 py-3 text-left text-xs font-bold text-neutral-500 uppercase tracking-wider">Status</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-neutral-200">
                           {biometricReport.previousMonth.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="px-4 py-8 text-center text-neutral-400 italic">No historical records found</td>
                            </tr>
                          ) : (
                            biometricReport.previousMonth.map((day, idx) => (
                              <tr key={idx} className="hover:bg-neutral-50 transition-colors">
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-neutral-900">{day.date}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-600">{day.checkIn ? new Date(day.checkIn).toLocaleTimeString() : '-'}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm text-neutral-600">{day.checkOut ? new Date(day.checkOut).toLocaleTimeString() : '-'}</td>
                                <td className="px-4 py-3 whitespace-nowrap text-sm font-bold text-primary">{day.totalHours}h</td>
                                <td className="px-4 py-3 whitespace-nowrap">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${day.status === 'complete' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}`}>
                                    {day.status}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-100 flex items-center justify-end">
              <button 
                onClick={() => setShowBioDetails(false)}
                className="px-6 py-2 bg-neutral-900 text-white rounded-lg hover:bg-black transition-all text-sm font-semibold shadow-md active:scale-95"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}


