import { useEffect, useState } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { EmployeeService } from '@hrms/employees/api/employeeService'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { LeaveBalanceService } from '@hrms/leaves/api/leaveBalanceService'
import type { AttendanceStatus, LeaveType, LeaveBalance } from '@hrms/types'
import type { CrmUserProfile } from '@shared/types/user'
import { hasPermissionSync } from '@shared/utils/permissions'
import Swal from 'sweetalert2'

interface ManualFormState {
  employee_id: string
  date: string
  time: string
  action_type: 'check_in' | 'check_out'
  form_mode: 'attendance' | 'leave'
  status: AttendanceStatus
  remarks: string
}

export default function ManualAttendance() {
  const { data: profile } = useProfile()
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attendanceMarked, setAttendanceMarked] = useState(false)
  const [checkingAttendance, setCheckingAttendance] = useState(false)
  const [form, setForm] = useState<ManualFormState>(() => ({
    employee_id: '',
    date: new Date().toLocaleDateString('en-CA'),
    time: new Date().toTimeString().slice(0, 5),
    action_type: 'check_in',
    form_mode: 'attendance',
    status: 'present',
    remarks: ''
  }))

  const hasManualAttendancePerm = profile?.role === 'administrator' ||
                                  profile?.role === 'organization' ||
                                  hasPermissionSync(profile, 'manage_manual_attendance')
  const [employeeSearch, setEmployeeSearch] = useState('')

  useEffect(() => {
    const loadEmployees = async () => {
      if (!profile) return
      if (!hasManualAttendancePerm) {
        setError('You do not have permission to access manual attendance.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)

      try {
        const employeeService = new EmployeeService(profile)
        const organizationId = profile.organization_id || profile.id
        
        const list = await employeeService.getEmployeesByOrganization(organizationId, {
          roles: ['manager', 'agent', 'hr', 'other']
        })

        if (profile && !list.find(e => e.id === profile.id)) {
          list.unshift(profile)
        }
        setEmployees(list)
        if (list.length > 0 && !form.employee_id) {
          setForm(prev => ({ ...prev, employee_id: list[0].id }))
        }
      } catch (err) {
        console.error('Error loading HR employees for manual attendance:', err)
        setError('Failed to load assigned employees.')
        setEmployees([])
      } finally {
        setLoading(false)
      }
    }

    void loadEmployees()
  }, [profile, hasManualAttendancePerm, form.employee_id])

  // Check if attendance already exists for the selected employee and date
  useEffect(() => {
    const checkExistingAttendance = async () => {
      if (!profile || !hasManualAttendancePerm || !form.employee_id || !form.date) {
        setAttendanceMarked(false)
        return
      }

      setCheckingAttendance(true)
      try {
        const attendanceService = new AttendanceService(profile)
        const selectedDate = new Date(form.date)
        selectedDate.setHours(0, 0, 0, 0)

        const existingRecords = await attendanceService.getAttendanceRecords(
          form.employee_id,
          selectedDate,
          selectedDate
        )

        // For separate actions, we check based on the type
        const existing = existingRecords[0]
        if (form.action_type === 'check_in') {
          setAttendanceMarked(!!existing?.check_in_time)
        } else {
          setAttendanceMarked(!!existing?.check_out_time)
        }
      } catch (err) {
        console.error('Error checking existing attendance:', err)
        setAttendanceMarked(false)
      } finally {
        setCheckingAttendance(false)
      }
    }

    void checkExistingAttendance()
  }, [profile, hasManualAttendancePerm, form.employee_id, form.date, form.action_type, form.form_mode])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!profile || !hasManualAttendancePerm || !form.employee_id) return

    const attendanceService = new AttendanceService(profile)
    const leaveService = new LeaveService(profile)
    const leaveBalanceService = new LeaveBalanceService(profile)
    const selectedDate = new Date(form.date)
    selectedDate.setHours(0, 0, 0, 0)

    setSubmitting(true)
    setError(null)

    try {
      const [hours, minutes] = form.time.split(':').map(Number)
      const actionDateTime = new Date(selectedDate)
      actionDateTime.setHours(hours, minutes, 0, 0)

      // Check if attendance already exists for this date
      const existingRecords = await attendanceService.getAttendanceRecords(
        form.employee_id,
        selectedDate,
        selectedDate
      )

      if (form.form_mode === 'attendance') {
        if (form.action_type === 'check_in') {
          if (existingRecords.length > 0) {
            // Update existing record
            await attendanceService.updateAttendance(existingRecords[0].id, {
              check_in_time: actionDateTime.toISOString(),
              remarks: form.remarks || undefined
            })
          } else {
            // Create new attendance record
            await attendanceService.markAttendance(
              form.employee_id,
              actionDateTime,
              'manual',
              {
                remarks: form.remarks || undefined
              }
            )
          }
        } else {
          // Check-out action
          if (existingRecords.length > 0) {
            await attendanceService.updateAttendance(existingRecords[0].id, {
              check_out_time: actionDateTime.toISOString(),
              remarks: form.remarks || undefined
            })
          } else {
            throw new Error('No attendance record found for this employee on the selected date. Please mark check-in first.')
          }
        }
      } else {
        // LEAVE/STATUS MODE
        if (existingRecords.length > 0) {
          // Prepare remarks: append [Short Leave] if it's short leave
          let finalRemarks = form.remarks
          if (form.status === 'short_leave') {
            const currentRemarks = existingRecords[0].remarks || ''
            const shortLeaveTag = `[Short Leave @ ${form.time}]`
            if (!currentRemarks.includes('[Short Leave]')) {
              finalRemarks = `${currentRemarks} ${shortLeaveTag} ${form.remarks}`.trim()
            } else {
              // Replace existing short leave tag or just append
              finalRemarks = `${currentRemarks} ${form.remarks}`.trim()
            }
          }

          // Update status of existing record
          await attendanceService.updateAttendanceStatus(
            existingRecords[0].id,
            form.status,
            finalRemarks || undefined
          )
        } else {
          // Create new record with specific status
          const finalRemarks = form.status === 'short_leave' 
            ? `[Short Leave @ ${form.time}] ${form.remarks}`.trim() 
            : form.remarks

          const createdRecord = await attendanceService.markAttendance(
            form.employee_id,
            new Date(selectedDate),
            'manual',
            {
              remarks: finalRemarks || undefined
            }
          )
          await attendanceService.updateAttendanceStatus(
            createdRecord.id,
            form.status,
            finalRemarks || undefined
          )
        }

        // Handle Short Leave deduction if status is short_leave
        if (form.status === 'short_leave') {
          try {
            const organizationId = profile.organization_id || profile.id
            const leaveTypes: LeaveType[] = await leaveService.getLeaveTypes(organizationId)
            
            // Look for short leave type by name variations (since types are dynamic)
            const shortLeaveType = leaveTypes.find((t: LeaveType) => 
              t.name.toLowerCase().includes('short leave') ||
              t.name.toLowerCase() === 'sl'
            )

            if (shortLeaveType) {
              const currentYear = new Date().getFullYear()
              const balanceResponse = await leaveBalanceService.calculateLeaveBalance(form.employee_id, currentYear)
              const balance = balanceResponse.data?.find((b: LeaveBalance) => b.leave_type_id === shortLeaveType.id)

              if (balance) {
                if (balance.available_days > 0) {
                  const updateRes = await leaveBalanceService.overrideLeaveBalance(
                    form.employee_id,
                    shortLeaveType.id,
                    balance.allocated_days,
                    (balance.used_days || 0) + 1,
                    balance.carried_forward_days,
                    currentYear
                  )
                  
                  if (updateRes.success) {
                    Swal.fire({
                      title: 'Balance Deducted',
                      text: `Short leave marked and balance updated. Remaining: ${balance.available_days - 1}`,
                      icon: 'success',
                      toast: true,
                      position: 'top-end',
                      timer: 3000,
                      showConfirmButton: false
                    })
                  }
                } else {
                  Swal.fire({
                    title: 'Low Balance',
                    text: 'Employee has no short leave balance left, but leave was marked.',
                    icon: 'warning'
                  })
                }
              } else {
                Swal.fire({
                  title: 'Deduction Skipped',
                  text: 'Could not find a leave type named "Short Leave" to deduct from.',
                  icon: 'info',
                  toast: true,
                  position: 'top-end',
                  timer: 5000
                })
              }
            } else {
              Swal.fire({
                title: 'Deduction Skipped',
                text: 'Leave type "Short Leave" or "SL" not found. Please ensure it exists in Leave Settings.',
                icon: 'warning',
                toast: true,
                position: 'top-end',
                timer: 5000
              })
            }
          } catch (slErr) {
            console.error('Error deducting short leave balance:', slErr)
          }
        }
      }

      // Mark attendance as completed
      setAttendanceMarked(true)

      await Swal.fire({
        title: 'Success!',
        text: 'Attendance marked successfully',
        icon: 'success',
        confirmButtonText: 'OK'
      })
    } catch (err) {
      console.error('Error marking manual attendance:', err)
      setError(err instanceof Error ? err.message : 'Failed to mark attendance')
      await Swal.fire({
        title: 'Error',
        text: err instanceof Error ? err.message : 'Failed to mark attendance',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (!profile) {
    return null
  }

  if (!hasManualAttendancePerm) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to access manual attendance.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-edit text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Manual Attendance</h1>
        </div>
        <p className="text-neutral-600 text-lg">
          Mark attendance for your assigned employees.
        </p>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-error">
          <i className="fas fa-exclamation-circle mr-2"></i>
          {error}
        </div>
      )}

      <div className="bg-background-secondary border rounded-lg shadow-lg p-6">
        {loading ? (
          <div className="py-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-lg">Loading assigned employees...</p>
          </div>
        ) : employees.length === 0 ? (
          <div className="py-12 text-center text-neutral-600">
            <p className="text-lg font-semibold text-neutral-800 mb-2">No assigned employees</p>
            <p>You don&apos;t have any employees assigned to you yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            
            <form onSubmit={handleSubmit} className="space-y-6 lg:col-span-2">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Employee <span className="text-error">*</span>
                </label>
                <div className="relative mb-2">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-neutral-400">
                    <i className="fas fa-search"></i>
                  </span>
                  <input
                    type="text"
                    placeholder="Search employee by name or email..."
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    className="w-full pl-10 pr-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                  />
                </div>
                <select
                  value={form.employee_id}
                  onChange={(e) => {
                    setForm({ ...form, employee_id: e.target.value })
                    setAttendanceMarked(false) // Reset when employee changes
                  }}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="">Select employee</option>
                  {employees
                    .filter(emp => 
                      !employeeSearch || 
                      emp.name?.toLowerCase().includes(employeeSearch.toLowerCase()) ||
                      emp.email?.toLowerCase().includes(employeeSearch.toLowerCase())
                    )
                    .map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.email})
                      </option>
                    ))}
                </select>
                {employeeSearch && employees.filter(emp => 
                  emp.name?.toLowerCase().includes(employeeSearch.toLowerCase()) || 
                  emp.email?.toLowerCase().includes(employeeSearch.toLowerCase())
                ).length === 0 && (
                  <p className="mt-1 text-sm text-error">No employees match your search.</p>
                )}
              </div>

              <div className="flex bg-neutral-100 p-1 rounded-lg mb-6">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, form_mode: 'attendance' })}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all ${
                    form.form_mode === 'attendance'
                      ? 'bg-white text-primary shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-800'
                  }`}
                >
                  <i className="fas fa-clock mr-2"></i>
                  Mark Attendance
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, form_mode: 'leave' })}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-all ${
                    form.form_mode === 'leave'
                      ? 'bg-white text-primary shadow-sm'
                      : 'text-neutral-600 hover:text-neutral-800'
                  }`}
                >
                  <i className="fas fa-calendar-minus mr-2"></i>
                  Mark Leave/Status
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Date <span className="text-error">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => {
                      setForm({ ...form, date: e.target.value })
                      setAttendanceMarked(false) // Reset when date changes
                    }}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
                <div>
                  {form.form_mode === 'attendance' ? (
                    <>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Status <span className="text-error">*</span>
                      </label>
                      <div className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-neutral-600">
                        Present
                      </div>
                    </>
                  ) : (
                    <>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Leave Status <span className="text-error">*</span>
                      </label>
                      <select
                        value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceStatus })}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                        required
                      >
                        <option value="absent">Absent</option>
                        <option value="half_day">Half Day</option>
                        <option value="on_leave">On Leave</option>
                        <option value="short_leave">Short Leave</option>
                      </select>
                    </>
                  )}
                </div>
              </div>

              {form.form_mode === 'leave' && form.status === 'short_leave' && (
                <div className="mb-6">
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Going Out Time <span className="text-error">*</span>
                  </label>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                  <p className="mt-1 text-xs text-neutral-500">
                    <i className="fas fa-info-circle mr-1"></i>
                    Enter the time the employee is leaving for short leave.
                  </p>
                </div>
              )}

              {form.form_mode === 'attendance' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Action Type <span className="text-error">*</span>
                    </label>
                    <select
                      value={form.action_type}
                      onChange={(e) => {
                        setForm({ ...form, action_type: e.target.value as 'check_in' | 'check_out' })
                        setAttendanceMarked(false)
                      }}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      required
                    >
                      <option value="check_in">Check-in</option>
                      <option value="check_out">Check-out</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-2">
                      Time <span className="text-error">*</span>
                    </label>
                    <input
                      type="time"
                      value={form.time}
                      onChange={(e) => setForm({ ...form, time: e.target.value })}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Remarks
                </label>
                {form.form_mode === 'attendance' || form.status === 'present' ? (
                  <div className="flex flex-col space-y-2">
                    <select
                      value={['Arrived Early', 'Arrived On Time', 'Arrived Late'].includes(form.remarks) ? form.remarks : (form.remarks ? 'Custom Remark' : '')}
                      onChange={(e) => {
                        if (e.target.value !== 'Custom Remark') {
                          setForm({ ...form, remarks: e.target.value })
                        } else {
                          setForm({ ...form, remarks: '' })
                        }
                      }}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="">Automatic (Based on Shift)</option>
                      <option value="Arrived Early">Arrived Early</option>
                      <option value="Arrived On Time">Arrived On Time</option>
                      <option value="Arrived Late">Arrived Late</option>
                      <option value="Custom Remark">Custom Remark</option>
                    </select>
                    {!['Arrived Early', 'Arrived On Time', 'Arrived Late'].includes(form.remarks) && (
                      <textarea
                        value={form.remarks}
                        onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                        rows={2}
                        placeholder="Custom remarks..."
                      />
                    )}
                  </div>
                ) : (
                  <textarea
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    rows={3}
                    placeholder="Optional remarks..."
                  />
                )}
              </div>

              {attendanceMarked && (
                <div className="rounded-lg border border-warning/20 bg-warning/10 px-4 py-3 text-warning">
                  <i className="fas fa-exclamation-triangle mr-2"></i>
                  {form.form_mode === 'attendance' ? (
                    form.action_type === 'check_in' 
                      ? 'Check-in has already been marked for this employee on the selected date. Submitting will update the check-in time.'
                      : 'Check-out has already been marked for this employee on the selected date. Submitting will update the check-out time.'
                  ) : (
                    'Attendance/Leave has already been marked for this employee on the selected date. Submitting will update the status.'
                  )}
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => {
                    setForm({
                      employee_id: employees[0]?.id ?? '',
                      date: new Date().toLocaleDateString('en-CA'),
                      time: new Date().toTimeString().slice(0, 5),
                      action_type: 'check_in',
                      form_mode: 'attendance',
                      status: 'present',
                      remarks: ''
                    })
                    setAttendanceMarked(false) // Reset when form is reset
                  }}
                  className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                  disabled={submitting || checkingAttendance}
                >
                  Reset
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed"
                  disabled={submitting || checkingAttendance || !form.employee_id}
                >
                  {submitting ? 'Saving...' : checkingAttendance ? 'Checking...' : form.form_mode === 'attendance' ? `Mark ${form.action_type === 'check_in' ? 'Check-in' : 'Check-out'}` : 'Update Status'}
                </button>
              </div>
            </form>

            
            <div className="lg:col-span-1">
              <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 h-full">
                <h3 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
                  <i className="fas fa-info-circle text-primary mr-2"></i>
                  Quick Guide
                </h3>
                <div className="space-y-4 text-sm text-neutral-700">
                  <div>
                    <p className="font-medium text-neutral-900 mb-1">Status Options:</p>
                    <ul className="space-y-1 ml-4 list-disc">
                      <li><span className="font-medium">Present:</span> Employee is present</li>
                      <li><span className="font-medium">Absent:</span> Employee is absent</li>
                      <li><span className="font-medium">Half Day:</span> Employee worked half day</li>
                      <li><span className="font-medium">On Leave:</span> Employee is on leave</li>
                      <li><span className="font-medium">Short Leave:</span> Employee is on short leave (deducts from balance)</li>
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-neutral-200">
                    <p className="font-medium text-neutral-900 mb-1">Tips:</p>
                    <ul className="space-y-1 ml-4 list-disc">
                      <li>Select the employee from the dropdown</li>
                      <li>Toggle between <b>Mark Attendance</b> (Check-in/out) and <b>Mark Leave/Status</b></li>
                      <li>For Attendance: Choose action type and enter time</li>
                      <li>For Leave: Select appropriate status (Absent, Short Leave, etc.)</li>
                      <li>If <b>Short Leave</b> is selected, enter the <b>Going Out Time</b></li>
                      <li>Add remarks if needed and save</li>
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-neutral-200">
                    <p className="font-medium text-neutral-900 mb-1">Note:</p>
                    <p className="text-neutral-600">
                      You must mark a check-in before you can mark a check-out for any given date.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
