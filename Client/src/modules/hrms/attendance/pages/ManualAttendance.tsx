import { useEffect, useState } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { AttendanceService } from '@hrms/attendance/api/attendanceService'
import { EmployeeService } from '@shared/api/employeeService'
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

/* ============================================================================
 * Constants & helpers
 * ========================================================================== */

const PRESET_REMARKS = ['Arrived Early', 'Arrived On Time', 'Arrived Late']

// text-base on mobile stops iOS from zooming into the field on focus
const inputClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 sm:text-sm'

const getInitialForm = (employeeId = ''): ManualFormState => ({
  employee_id: employeeId,
  date: new Date().toLocaleDateString('en-CA'),
  time: new Date().toTimeString().slice(0, 5),
  action_type: 'check_in',
  form_mode: 'attendance',
  status: 'present',
  remarks: ''
})

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function Field({
  label,
  required,
  hint,
  children
}: {
  label: string
  required?: boolean
  hint?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-neutral-700">
        {label} {required && <span className="text-error">*</span>}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-neutral-500">{hint}</p>}
    </div>
  )
}

function Alert({
  tone,
  icon,
  children
}: {
  tone: 'error' | 'warning'
  icon: string
  children: React.ReactNode
}) {
  const cls =
    tone === 'error'
      ? 'border-error/20 bg-error/10 text-error'
      : 'border-warning/20 bg-warning/10 text-warning'
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${cls}`}>
      <i className={`fas ${icon} mt-0.5`}></i>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function PageHeader() {
  return (
    <div className="mb-5 sm:mb-8">
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
          <i className="fas fa-edit text-lg text-white sm:text-xl"></i>
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
            Manual Attendance
          </h1>
          <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">
            Mark attendance for your assigned employees.
          </p>
        </div>
      </div>
    </div>
  )
}

function QuickGuide() {
  // Collapsed on mobile (so the form stays on top), always open on desktop
  const [open, setOpen] = useState(false)

  return (
    <div className="rounded-lg border border-neutral-200 bg-neutral-50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 p-4 text-left lg:pointer-events-none lg:p-6 lg:pb-0 cursor-pointer"
        aria-expanded={open}
      >
        <h3 className="flex items-center text-base font-semibold text-neutral-900 sm:text-lg">
          <i className="fas fa-info-circle mr-2 text-primary"></i>
          Quick Guide
        </h3>
        <i className={`fas fa-chevron-down text-xs text-neutral-500 transition-transform lg:hidden ${open ? 'rotate-180' : ''}`}></i>
      </button>

      <div className={`space-y-4 p-4 pt-3 text-sm text-neutral-700 lg:p-6 lg:pt-4 ${open ? 'block' : 'hidden lg:block'}`}>
        <div>
          <p className="mb-1 font-medium text-neutral-900">Status Options:</p>
          <ul className="ml-4 list-disc space-y-1">
            <li><span className="font-medium">Present:</span> Employee is present</li>
            <li><span className="font-medium">Absent:</span> Employee is absent</li>
            <li><span className="font-medium">Half Day:</span> Employee worked half day</li>
            <li><span className="font-medium">On Leave:</span> Employee is on leave</li>
            <li><span className="font-medium">Short Leave:</span> Employee is on short leave (deducts from balance)</li>
          </ul>
        </div>
        <div className="border-t border-neutral-200 pt-4">
          <p className="mb-1 font-medium text-neutral-900">Tips:</p>
          <ul className="ml-4 list-disc space-y-1">
            <li>Select the employee from the dropdown</li>
            <li>Toggle between <b>Mark Attendance</b> (Check-in/out) and <b>Mark Leave/Status</b></li>
            <li>For Attendance: Choose action type and enter time</li>
            <li>For Leave: Select appropriate status (Absent, Short Leave, etc.)</li>
            <li>If <b>Short Leave</b> is selected, enter the <b>Going Out Time</b></li>
            <li>Add remarks if needed and save</li>
          </ul>
        </div>
        <div className="border-t border-neutral-200 pt-4">
          <p className="mb-1 font-medium text-neutral-900">Note:</p>
          <p className="text-neutral-600">
            You must mark a check-in before you can mark a check-out for any given date.
          </p>
        </div>
      </div>
    </div>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function ManualAttendance() {
  const { data: profile } = useProfile()
  const [employees, setEmployees] = useState<CrmUserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attendanceMarked, setAttendanceMarked] = useState(false)
  const [checkingAttendance, setCheckingAttendance] = useState(false)
  const [form, setForm] = useState<ManualFormState>(() => getInitialForm())
  const [employeeSearch, setEmployeeSearch] = useState('')

  const hasManualAttendancePerm =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    hasPermissionSync(profile, 'manage_manual_attendance')

  /* ----------------------------- Load employees ----------------------------- */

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

        if (profile && !list.find((e) => e.id === profile.id)) {
          list.unshift(profile)
        }
        setEmployees(list)

        // Only pick a default employee if none is selected yet
        if (list.length > 0) {
          setForm((prev) => (prev.employee_id ? prev : { ...prev, employee_id: list[0].id }))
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
  }, [profile, hasManualAttendancePerm])

  /* ----------------------------- Existing attendance check ----------------------------- */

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

  /* ----------------------------- Submit ----------------------------- */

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

      const existingRecords = await attendanceService.getAttendanceRecords(
        form.employee_id,
        selectedDate,
        selectedDate
      )

      if (form.form_mode === 'attendance') {
        if (form.action_type === 'check_in') {
          if (existingRecords.length > 0) {
            await attendanceService.updateAttendance(existingRecords[0].id, {
              check_in_time: actionDateTime.toISOString(),
              remarks: form.remarks || undefined
            })
          } else {
            await attendanceService.markAttendance(form.employee_id, actionDateTime, 'manual', {
              remarks: form.remarks || undefined
            })
          }
        } else {
          if (existingRecords.length > 0) {
            await attendanceService.updateAttendance(existingRecords[0].id, {
              check_out_time: actionDateTime.toISOString(),
              remarks: form.remarks || undefined
            })
          } else {
            throw new Error(
              'No attendance record found for this employee on the selected date. Please mark check-in first.'
            )
          }
        }
      } else {
        // LEAVE / STATUS MODE
        if (existingRecords.length > 0) {
          let finalRemarks = form.remarks
          if (form.status === 'short_leave') {
            const currentRemarks = existingRecords[0].remarks || ''
            const shortLeaveTag = `[Short Leave @ ${form.time}]`
            if (!currentRemarks.includes('[Short Leave]')) {
              finalRemarks = `${currentRemarks} ${shortLeaveTag} ${form.remarks}`.trim()
            } else {
              finalRemarks = `${currentRemarks} ${form.remarks}`.trim()
            }
          }

          await attendanceService.updateAttendanceStatus(
            existingRecords[0].id,
            form.status,
            finalRemarks || undefined
          )
        } else {
          const finalRemarks =
            form.status === 'short_leave'
              ? `[Short Leave @ ${form.time}] ${form.remarks}`.trim()
              : form.remarks

          const createdRecord = await attendanceService.markAttendance(
            form.employee_id,
            new Date(selectedDate),
            'manual',
            { remarks: finalRemarks || undefined }
          )
          await attendanceService.updateAttendanceStatus(
            createdRecord.id,
            form.status,
            finalRemarks || undefined
          )
        }

        // Short leave balance deduction
        if (form.status === 'short_leave') {
          try {
            const organizationId = profile.organization_id || profile.id
            const leaveTypes: LeaveType[] = await leaveService.getLeaveTypes(organizationId)

            const shortLeaveType = leaveTypes.find(
              (t: LeaveType) =>
                t.name.toLowerCase().includes('short leave') || t.name.toLowerCase() === 'sl'
            )

            if (shortLeaveType) {
              const currentYear = new Date().getFullYear()
              const balanceResponse = await leaveBalanceService.calculateLeaveBalance(
                form.employee_id,
                currentYear
              )
              const balance = balanceResponse.data?.find(
                (b: LeaveBalance) => b.leave_type_id === shortLeaveType.id
              )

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

  /* ----------------------------- Derived ----------------------------- */

  const searchLower = employeeSearch.trim().toLowerCase()
  const matchesSearch = (emp: CrmUserProfile) =>
    !searchLower ||
    emp.name?.toLowerCase().includes(searchLower) ||
    emp.email?.toLowerCase().includes(searchLower)

  const filteredEmployees = employees.filter(matchesSearch)
  // Keep the selected employee in the list even if the search hides them
  const selectedEmployee = employees.find((e) => e.id === form.employee_id)
  const dropdownEmployees =
    selectedEmployee && !filteredEmployees.some((e) => e.id === selectedEmployee.id)
      ? [selectedEmployee, ...filteredEmployees]
      : filteredEmployees

  const isLeaveMode = form.form_mode === 'leave'
  const showPresetRemarks = form.form_mode === 'attendance' || form.status === 'present'
  const isPresetRemark = PRESET_REMARKS.includes(form.remarks)

  const switchMode = (mode: 'attendance' | 'leave') => {
    setForm((prev) => ({
      ...prev,
      form_mode: mode,
      // The leave dropdown has no "present" option, so move off it to avoid a hidden invalid value
      status: mode === 'leave' && prev.status === 'present' ? 'absent' : prev.status
    }))
  }

  const submitLabel = submitting
    ? 'Saving...'
    : checkingAttendance
      ? 'Checking...'
      : form.form_mode === 'attendance'
        ? `Mark ${form.action_type === 'check_in' ? 'Check-in' : 'Check-out'}`
        : 'Update Status'

  const warningText =
    form.form_mode === 'attendance'
      ? form.action_type === 'check_in'
        ? 'Check-in has already been marked for this employee on the selected date. Submitting will update the check-in time.'
        : 'Check-out has already been marked for this employee on the selected date. Submitting will update the check-out time.'
      : 'Attendance/Leave has already been marked for this employee on the selected date. Submitting will update the status.'

  /* ----------------------------- Render ----------------------------- */

  if (!profile) return null

  if (!hasManualAttendancePerm) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:p-6">
        <div className="py-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error/10">
            <i className="fas fa-ban text-2xl text-error"></i>
          </div>
          <h2 className="mb-2 text-xl font-bold text-neutral-900 sm:text-2xl">Access Denied</h2>
          <p className="text-neutral-600">You do not have permission to access manual attendance.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:p-6">
      <PageHeader />

      {error && (
        <div className="mb-4 sm:mb-6">
          <Alert tone="error" icon="fa-exclamation-circle">
            {error}
          </Alert>
        </div>
      )}

      <div className="rounded-xl border bg-background-secondary p-4 shadow-lg sm:p-6">
        {loading ? (
          <div className="py-12 text-center">
            <div className="mb-4 inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
              <i className="fas fa-spinner fa-spin text-2xl text-primary"></i>
            </div>
            <p className="text-base text-neutral-600 sm:text-lg">Loading assigned employees...</p>
          </div>
        ) : employees.length === 0 ? (
          <div className="py-12 text-center text-neutral-600">
            <p className="mb-2 text-lg font-semibold text-neutral-800">No assigned employees</p>
            <p>You don&apos;t have any employees assigned to you yet.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* ------------------------- Form ------------------------- */}
            <form onSubmit={handleSubmit} className="min-w-0 space-y-5 sm:space-y-6 lg:col-span-2">
              <Field label="Employee" required>
                <div className="relative mb-2">
                  <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-neutral-400">
                    <i className="fas fa-search"></i>
                  </span>
                  <input
                    type="text"
                    placeholder="Search employee by name or email..."
                    value={employeeSearch}
                    onChange={(e) => setEmployeeSearch(e.target.value)}
                    className={`${inputClass} pl-10`}
                  />
                </div>
                <select
                  value={form.employee_id}
                  onChange={(e) => {
                    setForm({ ...form, employee_id: e.target.value })
                    setAttendanceMarked(false)
                  }}
                  className={inputClass}
                  required
                >
                  <option value="">Select employee</option>
                  {dropdownEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({emp.email})
                    </option>
                  ))}
                </select>
                {searchLower && filteredEmployees.length === 0 && (
                  <p className="mt-1.5 text-sm text-error">No employees match your search.</p>
                )}
              </Field>

              {/* Mode toggle */}
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1">
                {(
                  [
                    { key: 'attendance', icon: 'fa-clock', full: 'Mark Attendance', short: 'Attendance' },
                    { key: 'leave', icon: 'fa-calendar-minus', full: 'Mark Leave/Status', short: 'Leave / Status' }
                  ] as const
                ).map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => switchMode(m.key)}
                    className={`flex items-center justify-center rounded-md px-2 py-2.5 text-sm font-medium transition-all cursor-pointer sm:px-4 ${
                      form.form_mode === m.key
                        ? 'bg-white text-primary shadow-sm'
                        : 'text-neutral-600 hover:text-neutral-800'
                    }`}
                  >
                    <i className={`fas ${m.icon} mr-2`}></i>
                    <span className="sm:hidden">{m.short}</span>
                    <span className="hidden sm:inline">{m.full}</span>
                  </button>
                ))}
              </div>

              {/* Date + Status */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
                <Field label="Date" required>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => {
                      setForm({ ...form, date: e.target.value })
                      setAttendanceMarked(false)
                    }}
                    className={inputClass}
                    required
                  />
                </Field>

                {isLeaveMode ? (
                  <Field label="Leave Status" required>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceStatus })}
                      className={inputClass}
                      required
                    >
                      <option value="absent">Absent</option>
                      <option value="half_day">Half Day</option>
                      <option value="on_leave">On Leave</option>
                      <option value="short_leave">Short Leave</option>
                    </select>
                  </Field>
                ) : (
                  <Field label="Status" required>
                    <div className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5 text-base text-neutral-600 sm:text-sm">
                      Present
                    </div>
                  </Field>
                )}
              </div>

              {/* Short leave time */}
              {isLeaveMode && form.status === 'short_leave' && (
                <Field
                  label="Going Out Time"
                  required
                  hint={
                    <>
                      <i className="fas fa-info-circle mr-1"></i>
                      Enter the time the employee is leaving for short leave.
                    </>
                  }
                >
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className={inputClass}
                    required
                  />
                </Field>
              )}

              {/* Action type + time */}
              {form.form_mode === 'attendance' && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6">
                  <Field label="Action Type" required>
                    <select
                      value={form.action_type}
                      onChange={(e) => {
                        setForm({ ...form, action_type: e.target.value as 'check_in' | 'check_out' })
                        setAttendanceMarked(false)
                      }}
                      className={inputClass}
                      required
                    >
                      <option value="check_in">Check-in</option>
                      <option value="check_out">Check-out</option>
                    </select>
                  </Field>
                  <Field label="Time" required>
                    <input
                      type="time"
                      value={form.time}
                      onChange={(e) => setForm({ ...form, time: e.target.value })}
                      className={inputClass}
                      required
                    />
                  </Field>
                </div>
              )}

              {/* Remarks */}
              <Field label="Remarks">
                {showPresetRemarks ? (
                  <div className="space-y-2">
                    <select
                      value={isPresetRemark ? form.remarks : form.remarks ? 'Custom Remark' : ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          remarks: e.target.value !== 'Custom Remark' ? e.target.value : ''
                        })
                      }
                      className={inputClass}
                    >
                      <option value="">Automatic (Based on Shift)</option>
                      <option value="Arrived Early">Arrived Early</option>
                      <option value="Arrived On Time">Arrived On Time</option>
                      <option value="Arrived Late">Arrived Late</option>
                      <option value="Custom Remark">Custom Remark</option>
                    </select>
                    {!isPresetRemark && (
                      <textarea
                        value={form.remarks}
                        onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                        className={inputClass}
                        rows={2}
                        placeholder="Custom remarks..."
                      />
                    )}
                  </div>
                ) : (
                  <textarea
                    value={form.remarks}
                    onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                    className={inputClass}
                    rows={3}
                    placeholder="Optional remarks..."
                  />
                )}
              </Field>

              {attendanceMarked && (
                <Alert tone="warning" icon="fa-exclamation-triangle">
                  {warningText}
                </Alert>
              )}

              {/* Actions: stacked full-width on mobile, right-aligned on desktop */}
              <div className="flex flex-col-reverse gap-2 border-t border-neutral-200 pt-4 sm:flex-row sm:justify-end sm:gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setForm(getInitialForm(employees[0]?.id ?? ''))
                    setAttendanceMarked(false)
                  }}
                  className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
                  disabled={submitting || checkingAttendance}
                >
                  Reset
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  disabled={submitting || checkingAttendance || !form.employee_id}
                >
                  {submitLabel}
                </button>
              </div>
            </form>

            {/* ------------------------- Guide ------------------------- */}
            <div className="min-w-0 lg:col-span-1">
              <QuickGuide />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}