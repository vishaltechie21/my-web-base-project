import { useState, useEffect } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import Loader from '@shared/components/Loader'
import { ShiftService } from '@hrms/attendance/api/shiftService'
import { WorkingDayPlanService, DAY_LABELS, ALL_WEEK_DAYS } from '@hrms/attendance/api/workingDayPlanService'
import Swal from 'sweetalert2'
import type { WorkingShift, CreateShiftData, WorkingDayPlan, WeekDay } from '@hrms/types'
import { usePermissions } from '@core/auth/permissions-context'
import { hasPermissionSync } from '@shared/utils/permissions'

interface PlanFormState {
  plan_name: string
  working_days: WeekDay[]
}

const EMPTY_PLAN_FORM: PlanFormState = {
  plan_name: '',
  working_days: [1, 2, 3, 4, 5] // Mon-Fri default
}

interface ShiftFormState {
  shift_name: string
  start_time: string
  end_time: string
  grace_minutes: number
}

const EMPTY_FORM: ShiftFormState = {
  shift_name: '',
  start_time: '09:00',
  end_time: '17:00',
  grace_minutes: 15
}

export default function WorkingShifts() {
  const { data: profile, loading: profileLoading } = useProfile()
  const { organizationId, loading: organizationLoading } = useHRMSOrganization()

  const [shifts, setShifts] = useState<WorkingShift[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState<ShiftFormState>({ ...EMPTY_FORM })
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  // Working Day Plans state
  const [plans, setPlans] = useState<WorkingDayPlan[]>([])
  const [planEmployeeCounts, setPlanEmployeeCounts] = useState<Record<string, number>>({})
  const [planLoading, setPlanLoading] = useState(true)
  const [planSaving, setPlanSaving] = useState(false)
  const [planFormData, setPlanFormData] = useState<PlanFormState>({ ...EMPTY_PLAN_FORM })
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null)
  const [showPlanForm, setShowPlanForm] = useState(false)

  const { permissions: contextPermissions } = usePermissions()

  // Permission check
  const canManageShifts =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    profile?.system_role === 'user'|| 
    hasPermissionSync(profile, 'working_shift', contextPermissions)

  const canManageDays =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    hasPermissionSync(profile, 'working_days', contextPermissions)

  const canManage = canManageShifts || canManageDays

  useEffect(() => {
    if (!profile || !organizationId) return
    loadShifts()
    loadPlans()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, organizationId])

  const loadShifts = async () => {
    if (!profile || !organizationId) return
    setLoading(true)
    try {
      const shiftService = new ShiftService(profile)
      const data = await shiftService.getShifts(organizationId)
      setShifts(data)
    } catch (error) {
      console.error('Error loading shifts:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadPlans = async () => {
    if (!profile || !organizationId) return
    setPlanLoading(true)
    try {
      const planService = new WorkingDayPlanService(profile)
      const data = await planService.getPlans(organizationId)
      setPlans(data)

      // Load employee counts for each plan
      const counts: Record<string, number> = {}
      for (const plan of data) {
        counts[plan.id] = await planService.getEmployeeCountByPlan(plan.id)
      }
      setPlanEmployeeCounts(counts)
    } catch (error) {
      console.error('Error loading working day plans:', error)
    } finally {
      setPlanLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !organizationId || !canManageShifts) return

    // Validation
    if (!formData.shift_name.trim()) {
      await Swal.fire('Error', 'Shift name is required', 'error')
      return
    }
    if (!formData.start_time || !formData.end_time) {
      await Swal.fire('Error', 'Start time and end time are required', 'error')
      return
    }
    if (formData.grace_minutes < 0 || formData.grace_minutes > 120) {
      await Swal.fire('Error', 'Grace time must be between 0 and 120 minutes', 'error')
      return
    }

    // Ensure end time is after start time
    if (formData.start_time >= formData.end_time) {
      await Swal.fire('Error', 'Shift end time must be after the start time. Note: Overnight shifts (across 12 AM) are not supported at this time.', 'error')
      return
    }

    // Check for duplicate shift (same start AND end time)
    const duplicate = shifts.find(
      (s) =>
        s.id !== editingShiftId &&
        s.start_time.slice(0, 5) === formData.start_time &&
        s.end_time.slice(0, 5) === formData.end_time
    )
    if (duplicate) {
      await Swal.fire(
        'Duplicate Shift',
        `A shift with the same start and end time already exists: <strong>${duplicate.shift_name}</strong>`,
        'error'
      )
      return
    }

    setSaving(true)
    try {
      const shiftService = new ShiftService(profile)

      if (editingShiftId) {
        await shiftService.updateShift(editingShiftId, {
          shift_name: formData.shift_name,
          start_time: formData.start_time,
          end_time: formData.end_time,
          grace_minutes: formData.grace_minutes
        })
        await Swal.fire({
          title: 'Success!',
          text: 'Shift updated successfully',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        })
      } else {

        const createData: CreateShiftData = {
          shift_name: formData.shift_name,
          start_time: formData.start_time,
          end_time: formData.end_time,
          grace_minutes: formData.grace_minutes
        }
        await shiftService.createShift(organizationId, createData)
        await Swal.fire({
          title: 'Success!',
          text: 'Shift created successfully',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        })
      }

      setFormData({ ...EMPTY_FORM })
      setEditingShiftId(null)
      setShowForm(false)
      await loadShifts()
    } catch (error) {
      console.error('Error saving shift:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save shift',
        icon: 'error'
      })
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (shift: WorkingShift) => {
    setFormData({
      shift_name: shift.shift_name,
      start_time: shift.start_time.slice(0, 5), // HH:MM
      end_time: shift.end_time.slice(0, 5),
      grace_minutes: shift.grace_minutes
    })
    setEditingShiftId(shift.id)
    setShowForm(true)
  }

  const handleDelete = async (shift: WorkingShift) => {
    if (!profile || !canManageShifts) return

    const result = await Swal.fire({
      title: 'Delete Shift',
      html: `Are you sure you want to delete <strong>${shift.shift_name}</strong>?<br/><span class="text-sm text-neutral-500">Any employees assigned to this shift will be unassigned.</span>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel'
    })

    if (!result.isConfirmed) return

    try {
      const shiftService = new ShiftService(profile)
      await shiftService.deleteShift(shift.id)
      await Swal.fire({
        title: 'Deleted!',
        text: 'Shift deleted successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
      await loadShifts()
    } catch (error) {
      console.error('Error deleting shift:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to delete shift',
        icon: 'error'
      })
    }
  }

  const handleCancel = () => {
    setFormData({ ...EMPTY_FORM })
    setEditingShiftId(null)
    setShowForm(false)
  }

  // ── Working Day Plan handlers ──────────────────────────────

  const handlePlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !organizationId || !canManageDays) return

    if (!planFormData.plan_name.trim()) {
      await Swal.fire('Error', 'Plan name is required', 'error')
      return
    }
    if (planFormData.working_days.length === 0) {
      await Swal.fire('Error', 'Select at least one working day', 'error')
      return
    }

    // Check for duplicate name
    const duplicate = plans.find(
      (p) => p.id !== editingPlanId && p.plan_name.toLowerCase() === planFormData.plan_name.trim().toLowerCase()
    )
    if (duplicate) {
      await Swal.fire('Duplicate Plan', `A plan named <strong>${duplicate.plan_name}</strong> already exists.`, 'error')
      return
    }

    setPlanSaving(true)
    try {
      const planService = new WorkingDayPlanService(profile)

      if (editingPlanId) {
        await planService.updatePlan(editingPlanId, {
          plan_name: planFormData.plan_name,
          working_days: planFormData.working_days
        })
        await Swal.fire({ title: 'Success!', text: 'Plan updated successfully', icon: 'success', timer: 1500, showConfirmButton: false })
      } else {
        await planService.createPlan(organizationId, {
          plan_name: planFormData.plan_name,
          working_days: planFormData.working_days
        })
        await Swal.fire({ title: 'Success!', text: 'Plan created successfully', icon: 'success', timer: 1500, showConfirmButton: false })
      }

      setPlanFormData({ ...EMPTY_PLAN_FORM })
      setEditingPlanId(null)
      setShowPlanForm(false)
      await loadPlans()
    } catch (error) {
      console.error('Error saving plan:', error)
      await Swal.fire({ title: 'Error', text: error instanceof Error ? error.message : 'Failed to save plan', icon: 'error' })
    } finally {
      setPlanSaving(false)
    }
  }

  const handlePlanEdit = (plan: WorkingDayPlan) => {
    setPlanFormData({ plan_name: plan.plan_name, working_days: [...plan.working_days] })
    setEditingPlanId(plan.id)
    setShowPlanForm(true)
  }

  const handlePlanDelete = async (plan: WorkingDayPlan) => {
    if (!profile || !canManageDays) return

    const result = await Swal.fire({
      title: 'Delete Plan',
      html: `Are you sure you want to delete <strong>${plan.plan_name}</strong>?<br/><span class="text-sm text-neutral-500">Any employees assigned to this plan will be unassigned.</span>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel'
    })

    if (!result.isConfirmed) return

    try {
      const planService = new WorkingDayPlanService(profile)
      await planService.deletePlan(plan.id)
      await Swal.fire({ title: 'Deleted!', text: 'Plan deleted successfully', icon: 'success', timer: 1500, showConfirmButton: false })
      await loadPlans()
    } catch (error) {
      console.error('Error deleting plan:', error)
      await Swal.fire({ title: 'Error', text: error instanceof Error ? error.message : 'Failed to delete plan', icon: 'error' })
    }
  }

  const handlePlanCancel = () => {
    setPlanFormData({ ...EMPTY_PLAN_FORM })
    setEditingPlanId(null)
    setShowPlanForm(false)
  }

  const toggleDay = (day: WeekDay) => {
    setPlanFormData(prev => ({
      ...prev,
      working_days: prev.working_days.includes(day)
        ? prev.working_days.filter(d => d !== day)
        : [...prev.working_days, day].sort((a, b) => a - b)
    }))
  }

  const formatTime = (time: string) => {
    const [hours, minutes] = time.split(':')
    const h = parseInt(hours ?? '0', 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const displayHour = h === 0 ? 12 : h > 12 ? h - 12 : h
    return `${displayHour}:${minutes ?? '00'} ${ampm}`
  }

  const getShiftDuration = (startTime: string, endTime: string) => {
    const [sh, sm] = startTime.split(':').map(Number)
    const [eh, em] = endTime.split(':').map(Number)
    const startMinutes = (sh ?? 0) * 60 + (sm ?? 0)
    const endMinutes = (eh ?? 0) * 60 + (em ?? 0)

    // Handle shifts that might end the next day (if ever allowed) or just showing valid diff
    let diff = endMinutes - startMinutes
    if (diff < 0) diff += 24 * 60 // Optional: if we wanted to support overnight, this is how.

    const hours = Math.floor(diff / 60)
    const mins = diff % 60
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }

  if (profileLoading || organizationLoading) {
    return <Loader />
  }

  if (!canManage) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-lock text-error text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">You do not have permission to manage working shifts or day plans.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-business-time text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Working Shifts</h1>
              <p className="text-neutral-600 text-lg">Define and manage employee working shifts</p>
            </div>
          </div>
          {!showForm && canManageShifts && (
            <button
              onClick={() => setShowForm(true)}
              className="inline-flex items-center px-5 py-2.5 bg-primary text-white font-semibold rounded-lg hover:bg-primary-dark transition-all duration-200 shadow-md hover:shadow-lg"
            >
              <i className="fas fa-plus mr-2"></i>
              Create New Shift
            </button>
          )}
        </div>
      </div>

      {/* Create / Edit Shift Form */}
      {showForm && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-neutral-200 mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-neutral-900 flex items-center">
              <i className={`fas ${editingShiftId ? 'fa-edit' : 'fa-plus-circle'} mr-2 text-primary`}></i>
              {editingShiftId ? 'Edit Shift' : 'Create New Shift'}
            </h2>
            <button
              onClick={handleCancel}
              className="text-neutral-500 hover:text-neutral-700 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {/* Shift Name */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Shift Name <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={formData.shift_name}
                  onChange={(e) => setFormData({ ...formData, shift_name: e.target.value })}
                  placeholder="e.g. Morning Shift"
                  maxLength={50}
                  className="w-full px-4 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  required
                />
              </div>

              {/* Start Time */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Start Time <span className="text-error">*</span>
                </label>
                <input
                  type="time"
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  className="w-full px-4 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  required
                />
              </div>

              {/* End Time */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  End Time <span className="text-error">*</span>
                </label>
                <input
                  type="time"
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                  className="w-full px-4 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  required
                />
              </div>

              {/* Grace Time */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Grace Time (minutes) <span className="text-error">*</span>
                </label>
                <input
                  type="number"
                  value={formData.grace_minutes}
                  onChange={(e) => setFormData({ ...formData, grace_minutes: parseInt(e.target.value, 10) || 0 })}
                  min={0}
                  max={120}
                  className="w-full px-4 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary transition-colors"
                  required
                />
                <p className="text-xs text-neutral-500 mt-1">Additional time after start for on-time arrivals</p>
              </div>
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-neutral-200">
              <button
                type="button"
                onClick={handleCancel}
                className="px-4 py-2 border border-neutral-300 text-neutral-700 font-medium rounded-lg hover:bg-neutral-50 transition-colors"
                disabled={saving}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-primary text-white font-medium rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                {saving ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    {editingShiftId ? 'Updating...' : 'Creating...'}
                  </>
                ) : (
                  <>
                    <i className={`fas ${editingShiftId ? 'fa-save' : 'fa-plus'} mr-2`}></i>
                    {editingShiftId ? 'Update Shift' : 'Create Shift'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shifts List */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-list mr-2 text-neutral-600"></i>
            Existing Shifts
          </h2>
          {shifts.length > 0 && (
            <span className="text-sm text-neutral-500">
              {shifts.length} shift{shifts.length !== 1 ? 's' : ''} configured
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="flex flex-col items-center">
              <i className="fas fa-spinner fa-spin text-primary text-3xl mb-3"></i>
              <p className="text-neutral-500">Loading shifts...</p>
            </div>
          </div>
        ) : shifts.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-business-time text-neutral-400 text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-lg mb-2">No shifts configured yet</p>
            <p className="text-sm text-neutral-500 mb-4">
              Create your first working shift to start managing employee schedules
            </p>
            {!showForm && canManageShifts && (
              <button
                onClick={() => setShowForm(true)}
                className="inline-flex items-center px-4 py-2 bg-primary text-white font-semibold rounded-lg hover:bg-primary-dark transition-colors"
              >
                <i className="fas fa-plus mr-2"></i>
                Create First Shift
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {shifts.map((shift) => (
              <div
                key={shift.id}
                className="bg-white border border-neutral-200 rounded-xl p-5 hover:shadow-md transition-all duration-200 group"
              >
                {/* Shift Name Header */}
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-neutral-900 flex items-center">
                    <span className="w-3 h-3 bg-primary rounded-full mr-2 flex-shrink-0"></span>
                    {shift.shift_name}
                  </h3>
                  {canManageShifts && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleEdit(shift)}
                        className="px-2 py-1 text-blue-500 hover:text-blue-600 hover:bg-blue-100 cursor-pointer rounded-lg transition-colors"
                        title="Edit shift"
                      >
                        <i className="fas fa-edit text-sm"></i>
                      </button>
                      <button
                        onClick={() => handleDelete(shift)}
                        className="px-2 py-1 text-red-500 hover:text-red-600 hover:bg-red-100 cursor-pointer rounded-lg transition-colors"
                        title="Delete shift"
                      >
                        <i className="fas fa-trash text-sm"></i>
                      </button>
                    </div>
                  )}
                </div>

                {/* Shift Details */}
                <div className="space-y-3">
                  {/* Time Range */}
                  <div className="flex items-center justify-between p-3 bg-primary/5 rounded-lg">
                    <div className="flex items-center text-md">
                      <i className="fas fa-clock text-primary mr-2"></i>
                      <span className="font-semibold text-neutral-800">{formatTime(shift.start_time)}</span>
                    </div>
                    <i className="fas fa-arrow-right text-neutral-600 text-xs mx-2"></i>
                    <div className="flex items-center text-md">
                      <span className="font-semibold text-neutral-800">{formatTime(shift.end_time)}</span>
                    </div>
                  </div>

                  {/* Duration and Grace */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-2.5 bg-neutral-50 rounded-lg text-center">
                      <p className="text-xs font-semibold text-neutral-600 mb-0.5">Duration</p>
                      <p className="text-sm font-bold text-neutral-800">
                        {getShiftDuration(shift.start_time, shift.end_time)}
                      </p>
                    </div>
                    <div className="p-2.5 bg-yellow-500/10 rounded-lg text-center">
                      <p className="text-xs font-semibold text-neutral-600 mb-0.5">Grace Time</p>
                      <p className="text-sm font-bold text-warning">
                        {shift.grace_minutes} min
                      </p>
                    </div>
                  </div>

                  {/* Arrival Info */}
                  <div className="p-3 bg-success/5 border border-success/10 rounded-lg">
                    <p className="text-sm font-semibold text-neutral-600">
                      <i className="fas fa-info-circle text-success mr-1"></i>
                      On-time window: <span className="font-normal ">{formatTime(shift.start_time)} — {formatTime(
                        (() => {
                          const [h, m] = shift.start_time.split(':').map(Number)
                          const totalMin = (h ?? 0) * 60 + (m ?? 0) + shift.grace_minutes
                          const newH = Math.floor(totalMin / 60) % 24
                          const newM = totalMin % 60
                          return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`
                        })()
                      )}</span>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════ */}
      {/* Working Days Section                                     */}
      {/* ═══════════════════════════════════════════════════════ */}

      <div className="mt-12 mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-success rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-calendar-week text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Working Days</h1>
              <p className="text-neutral-600 text-lg">Define and manage employee working days</p>
            </div>
          </div>
          {!showPlanForm && canManageDays && (
            <button
              onClick={() => setShowPlanForm(true)}
              className="inline-flex items-center px-5 py-2.5 bg-success text-white font-semibold rounded-lg hover:bg-success/90 transition-all duration-200 shadow-md hover:shadow-lg"
            >
              <i className="fas fa-plus mr-2"></i>
              Create New Plan
            </button>
          )}
        </div>
      </div>

      {/* Create / Edit Plan Form */}
      {showPlanForm && (
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border border-neutral-200 mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-neutral-900 flex items-center">
              <i className={`fas ${editingPlanId ? 'fa-edit' : 'fa-plus-circle'} mr-2 text-success`}></i>
              {editingPlanId ? 'Edit Plan' : 'Create New Plan'}
            </h2>
            <button
              onClick={handlePlanCancel}
              className="text-neutral-500 hover:text-neutral-700 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>

          <form onSubmit={handlePlanSubmit}>
            <div className="space-y-6">
              {/* Plan Name */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Plan Name <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  value={planFormData.plan_name}
                  onChange={(e) => setPlanFormData({ ...planFormData, plan_name: e.target.value })}
                  placeholder="e.g. Standard Mon–Fri"
                  maxLength={50}
                  className="w-full max-w-md px-4 py-2.5 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-success/50 focus:border-success transition-colors"
                  required
                />
              </div>

              {/* Working Days Grid */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-3">
                  Select Working Days <span className="text-error">*</span>
                </label>
                <div className="flex flex-wrap gap-2">
                  {ALL_WEEK_DAYS.map((day) => {
                    const isSelected = planFormData.working_days.includes(day)
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`px-2 w-15 py-1 rounded-lg font-semibold text-sm transition-all duration-200 border-2 ${isSelected
                          ? 'bg-success text-white border-success shadow-md scale-105'
                          : 'bg-success-light text-success border-success hover:border-success/50 hover:text-success'
                          }`}
                      >
                        {DAY_LABELS[day]}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Holiday Preview */}
              {(() => {
                const holidays = ALL_WEEK_DAYS.filter(d => !planFormData.working_days.includes(d))
                if (holidays.length === 0) return null
                return (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-neutral-500 mr-1">
                      <i className="fas fa-umbrella-beach mr-1 text-warning"></i>
                      Holidays:
                    </span>
                    {holidays.map(day => (
                      <span
                        key={day}
                        className="px-2 text-center bg-warning-light w-15 py-1 rounded-lg text-warning font-semibold text-sm border border-warning/20"
                      >
                        {DAY_LABELS[day]}
                      </span>
                    ))}
                  </div>
                )
              })()}
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-neutral-200">
              <button
                type="button"
                onClick={handlePlanCancel}
                className="px-4 py-2 border border-neutral-300 text-neutral-700 font-medium rounded-lg hover:bg-neutral-50 transition-colors"
                disabled={planSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={planSaving}
                className="px-6 py-2 bg-success text-white font-medium rounded-lg hover:bg-success/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
              >
                {planSaving ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    {editingPlanId ? 'Updating...' : 'Creating...'}
                  </>
                ) : (
                  <>
                    <i className={`fas ${editingPlanId ? 'fa-save' : 'fa-plus'} mr-2`}></i>
                    {editingPlanId ? 'Update Plan' : 'Create Plan'}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Plans List */}
      <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-neutral-900 flex items-center">
            <i className="fas fa-list mr-2 text-neutral-600"></i>
            Existing Plans
          </h2>
          {plans.length > 0 && (
            <span className="text-sm text-neutral-500">
              {plans.length} plan{plans.length !== 1 ? 's' : ''} configured
            </span>
          )}
        </div>

        {planLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="flex flex-col items-center">
              <i className="fas fa-spinner fa-spin text-success text-3xl mb-3"></i>
              <p className="text-neutral-500">Loading plans...</p>
            </div>
          </div>
        ) : plans.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <i className="fas fa-calendar-week text-neutral-400 text-2xl"></i>
            </div>
            <p className="text-neutral-600 text-lg mb-2">No plans configured yet</p>
            <p className="text-sm text-neutral-500 mb-4">
              Create your first working day plan to manage employee schedules
            </p>
            {!showPlanForm && canManageDays && (
              <button
                onClick={() => setShowPlanForm(true)}
                className="inline-flex items-center px-4 py-2 bg-success text-white font-semibold rounded-lg hover:bg-success/90 transition-colors"
              >
                <i className="fas fa-plus mr-2"></i>
                Create First Plan
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {plans.map((plan) => {
              const holidayDays = WorkingDayPlanService.getHolidayDays(plan)
              const employeeCount = planEmployeeCounts[plan.id] ?? 0
              return (
                <div
                  key={plan.id}
                  className="bg-white border border-neutral-200 rounded-xl p-5 hover:shadow-md transition-all duration-200 group"
                >
                  {/* Plan Name Header */}
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-neutral-900 flex items-center">
                      <span className="w-3 h-3 bg-success rounded-full mr-2 flex-shrink-0"></span>
                      {plan.plan_name}
                    </h3>
                    {canManageDays && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handlePlanEdit(plan)}
                          className="px-2 py-1 text-blue-500 hover:text-blue-600 hover:bg-blue-100 cursor-pointer rounded-lg transition-colors"
                          title="Edit plan"
                        >
                          <i className="fas fa-edit text-sm"></i>
                        </button>
                        <button
                          onClick={() => handlePlanDelete(plan)}
                          className="px-2 py-1 text-red-500 hover:text-red-600 hover:bg-red-100 cursor-pointer rounded-lg transition-colors"
                          title="Delete plan"
                        >
                          <i className="fas fa-trash text-sm"></i>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Employee Count */}
                  <div className="flex items-center gap-2 mb-4 text-sm text-neutral-600">
                    <i className="fas fa-users text-neutral-400"></i>
                    <span className="font-medium text-md">{employeeCount}</span> employee{employeeCount !== 1 ? 's' : ''} assigned
                  </div>

                  {/* Working Days */}
                  <div className="space-y-3">
                    <div>
                      <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-2">Working Days</p>
                      <div className="flex flex-wrap gap-1.5">
                        {plan.working_days
                          .slice()
                          .sort((a, b) => a - b)
                          .map(day => (
                            <span
                              key={day}
                              className="px-2 py-1 rounded-lg bg-success-light text-success font-semibold text-xs border border-success"
                            >
                              {DAY_LABELS[day]}
                            </span>
                          ))}
                      </div>
                    </div>

                    {/* Holidays */}
                    {holidayDays.length > 0 && (
                      <div>
                        <p className="text-xs font-bold text-neutral-500 uppercase tracking-widest mb-2">Holidays</p>
                        <div className="flex flex-wrap gap-1.5">
                          {holidayDays
                            .sort((a, b) => a - b)
                            .map(day => (
                              <span
                                key={day}
                                className="px-2 py-1 rounded-lg bg-warning-light text-warning font-semibold text-xs border border-warning"
                              >
                                {DAY_LABELS[day]}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
