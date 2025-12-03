import { useEffect, useState } from 'react'
import { useProfile } from '../../hooks/useProfile'
import { AttendanceService } from '../../services/attendanceService'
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
  const [form, setForm] = useState<ManualFormState>(() => ({
    employee_id: '',
    date: new Date().toISOString().split('T')[0],
    check_in_time: new Date().toTimeString().slice(0, 5),
    status: 'present',
    remarks: ''
  }))

  const isHr = profile?.role === 'hr'

  useEffect(() => {
    const loadEmployees = async () => {
      if (!profile) return
      if (!isHr) {
        setError('Only HR users can access manual attendance.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)

      try {
        const { data, error: queryError } = await supabase
          .from('users')
          .select('*')
          .eq('hr_manager_id', profile.id)
          .in('role', ['manager', 'agent'])
          .order('name', { ascending: true })

        if (queryError) {
          throw queryError
        }

        const list = (data || []) as CrmUserProfile[]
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
  }, [profile])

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
          <form onSubmit={handleSubmit} className="space-y-6 max-w-xl">
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Employee <span className="text-error">*</span>
              </label>
              <select
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                required
              >
                <option value="">Select employee</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Date <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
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

            <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
              <button
                type="button"
                onClick={() =>
                  setForm({
                    employee_id: employees[0]?.id ?? '',
                    date: new Date().toISOString().split('T')[0],
                    check_in_time: new Date().toTimeString().slice(0, 5),
                    status: 'present',
                    remarks: ''
                  })
                }
                className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50"
                disabled={submitting}
              >
                Reset
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-60"
                disabled={submitting}
              >
                {submitting ? 'Saving...' : 'Mark Attendance'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}


