import { useEffect, useState } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { AttendanceService } from '../../services/attendanceService'
import { EmployeeService } from '../../services/employeeService'
import type { AttendanceStatus } from '../../types/hrms'
import type { CrmUserProfile } from '../../types/user'
import Swal from 'sweetalert2'
import { supabase } from '../../../supabase/lib/supabase'

interface ManualFormState {
  employee_id: string
  date: string
  check_in_time: string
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
    check_in_time: new Date().toTimeString().slice(0, 5),
    status: 'present',
    remarks: ''
  }))

  const isHr = profile?.role === 'hr' || (profile?.role === 'other' && profile?.profile_type?.toLowerCase().includes('hr'))
  const [employeeSearch, setEmployeeSearch] = useState('')

  useEffect(() => {
    const loadEmployees = async () => {
      if (!profile) return
      const canAccess = isHr || profile?.role === 'organization' || profile?.role === 'administrator'
      if (!canAccess) {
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
  }, [profile, isHr]) // Removed form.employee_id to prevent loop if it resets

  // Check if attendance already exists for the selected employee and date
  useEffect(() => {
    const checkExistingAttendance = async () => {
      if (!profile || !isHr || !form.employee_id || !form.date) {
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

        setAttendanceMarked(existingRecords.length > 0)
      } catch (err) {
        console.error('Error checking existing attendance:', err)
        setAttendanceMarked(false)
      } finally {
        setCheckingAttendance(false)
      }
    }

    void checkExistingAttendance()
  }, [profile, isHr, form.employee_id, form.date])

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!profile || !isHr || !form.employee_id) return

    setSubmitting(true)
    setError(null)

    try {
      const attendanceService = new AttendanceService(profile)
      const selectedDate = new Date(form.date)
      selectedDate.setHours(0, 0, 0, 0)
      const [hours, minutes] = form.check_in_time.split(':').map(Number)
      const checkInDateTime = new Date(selectedDate)
      checkInDateTime.setHours(hours, minutes, 0, 0)

      // Check if attendance already exists for this date
      const existingRecords = await attendanceService.getAttendanceRecords(
        form.employee_id,
        selectedDate,
        selectedDate
      )

      if (existingRecords.length > 0) {
        // Update existing record
        await attendanceService.updateAttendanceStatus(
          existingRecords[0].id,
          form.status,
          form.remarks || undefined
        )

        // Update check-in time if different
        if (existingRecords[0].check_in_time !== checkInDateTime.toISOString()) {
          await supabase
            .from('attendance')
            .update({ check_in_time: checkInDateTime.toISOString() })
            .eq('id', existingRecords[0].id)
        }
      } else {
        // Create new attendance record
        const createdRecord = await attendanceService.markAttendance(
          form.employee_id,
          checkInDateTime,
          'manual',
          {
            remarks: form.remarks || undefined
          }
        )

        // Update status if not 'present'
        if (form.status !== 'present') {
          await attendanceService.updateAttendanceStatus(
            createdRecord.id,
            form.status,
            form.remarks || undefined
          )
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

  if (!isHr) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">Only HR users can access manual attendance.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-edit text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Manual Attendance</h1>
          <p className="text-neutral-600 text-lg">
            Mark attendance for your assigned employees.
          </p>
        </div>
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
            {/* Form Section - Takes 2 columns */}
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

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Check-in Time <span className="text-error">*</span>
                  </label>
                  <input
                    type="time"
                    value={form.check_in_time}
                    onChange={(e) => setForm({ ...form, check_in_time: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Status <span className="text-error">*</span>
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as AttendanceStatus })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  required
                >
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="half_day">Half Day</option>
                  <option value="on_leave">On Leave</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Remarks
                </label>
                <textarea
                  value={form.remarks}
                  onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={3}
                  placeholder="Optional remarks..."
                />
              </div>

              {attendanceMarked && (
                <div className="rounded-lg border border-success/20 bg-success/10 px-4 py-3 text-success">
                  <i className="fas fa-check-circle mr-2"></i>
                  Attendance has already been marked for this employee on the selected date.
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => {
                    setForm({
                      employee_id: employees[0]?.id ?? '',
                      date: new Date().toLocaleDateString('en-CA'),
                      check_in_time: new Date().toTimeString().slice(0, 5),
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
                  disabled={submitting || attendanceMarked || checkingAttendance || !form.employee_id}
                >
                  {submitting ? 'Saving...' : checkingAttendance ? 'Checking...' : attendanceMarked ? 'Already Marked' : 'Mark Attendance'}
                </button>
              </div>
            </form>

            {/* Information Panel - Takes 1 column */}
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
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-neutral-200">
                    <p className="font-medium text-neutral-900 mb-1">Tips:</p>
                    <ul className="space-y-1 ml-4 list-disc">
                      <li>Select the employee from the dropdown</li>
                      <li>Choose the date and check-in time</li>
                      <li>Select appropriate status</li>
                      <li>Add remarks if needed (optional)</li>
                    </ul>
                  </div>
                  <div className="pt-4 border-t border-neutral-200">
                    <p className="font-medium text-neutral-900 mb-1">Note:</p>
                    <p className="text-neutral-600">
                      If attendance already exists for the selected date, it will be updated instead of creating a new record.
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


