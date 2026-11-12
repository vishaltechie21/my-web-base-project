import { useState, useEffect, useCallback, useRef } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import Loader from '@shared/components/Loader'
import { ShiftService } from '@hrms/attendance/api/shiftService'
import {
  WorkingDayPlanService,
  DAY_LABELS,
  ALL_WEEK_DAYS
} from '@hrms/attendance/api/workingDayPlanService'
import Swal from 'sweetalert2'
import type {
  WorkingShift,
  CreateShiftData,
  WorkingDayPlan,
  WeekDay
} from '@hrms/types'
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

/* ============================================================================
 * Helpers
 * ========================================================================== */

type Accent = 'primary' | 'success'

// text-base on mobile stops iOS from zooming into the field on focus
const inputBase =
  'w-full rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-base text-neutral-900 transition-colors focus:outline-none focus:ring-2 sm:text-sm'

const inputClassByAccent: Record<Accent, string> = {
  primary: `${inputBase} focus:border-primary focus:ring-primary/40`,
  success: `${inputBase} focus:border-success focus:ring-success/40`
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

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

  let diff = endMinutes - startMinutes
  if (diff < 0) diff += 24 * 60

  const hours = Math.floor(diff / 60)
  const mins = diff % 60
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}

/** Start time + grace minutes, returned as HH:MM. */
const getOnTimeEnd = (startTime: string, graceMinutes: number) => {
  const [h, m] = startTime.split(':').map(Number)
  const totalMin = (h ?? 0) * 60 + (m ?? 0) + graceMinutes
  const newH = Math.floor(totalMin / 60) % 24
  const newM = totalMin % 60
  return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`
}

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function SectionHeader({
  icon,
  title,
  subtitle,
  accent,
  actionLabel,
  onAction
}: {
  icon: string
  title: string
  subtitle: string
  accent: Accent
  actionLabel?: string
  onAction?: () => void
}) {
  const iconBg = accent === 'primary' ? 'bg-primary' : 'bg-success'
  const btn =
    accent === 'primary'
      ? 'bg-primary hover:bg-primary-dark'
      : 'bg-success hover:bg-success/90'

  return (
    <div className="mb-5 sm:mb-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <div
            className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl shadow-lg sm:h-12 sm:w-12 ${iconBg}`}
          >
            <i className={`fas ${icon} text-lg text-white sm:text-xl`}></i>
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
              {title}
            </h1>
            <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">{subtitle}</p>
          </div>
        </div>

        {actionLabel && onAction && (
          <button
            onClick={onAction}
            className={`inline-flex w-full flex-shrink-0 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold text-white shadow-md transition-all hover:shadow-lg cursor-pointer sm:w-auto ${btn}`}
          >
            <i className="fas fa-plus mr-2"></i>
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  )
}

function Field({
  label,
  required,
  hint,
  children
}: {
  label: string
  required?: boolean
  hint?: string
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

/** Card shell with title + close button + sticky-friendly action row. Used by both forms. */
const FormCard = ({
  title,
  icon,
  accent,
  saving,
  submitLabel,
  savingLabel,
  submitIcon,
  onClose,
  onSubmit,
  children,
  formRef
}: {
  title: string
  icon: string
  accent: Accent
  saving: boolean
  submitLabel: string
  savingLabel: string
  submitIcon: string
  onClose: () => void
  onSubmit: (e: React.FormEvent) => void
  children: React.ReactNode
  formRef?: React.RefObject<HTMLDivElement | null>
}) => {
  const iconColor = accent === 'primary' ? 'text-primary' : 'text-success'
  const submitBtn =
    accent === 'primary'
      ? 'bg-primary hover:bg-primary-dark'
      : 'bg-success hover:bg-success/90'

  return (
    <div
      ref={formRef}
      className="mb-6 scroll-mt-4 rounded-xl border border-neutral-200 bg-background-secondary p-4 shadow-lg sm:mb-8 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-3 sm:mb-6">
        <h2 className="flex min-w-0 items-center text-lg font-semibold text-neutral-900 sm:text-xl">
          <i className={`fas ${icon} mr-2 flex-shrink-0 ${iconColor}`}></i>
          <span className="truncate">{title}</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
          aria-label="Close form"
        >
          <i className="fas fa-times text-lg"></i>
        </button>
      </div>

      <form onSubmit={onSubmit}>
        {children}

        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-neutral-200 pt-4 sm:flex-row sm:items-center sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`flex items-center justify-center rounded-lg px-6 py-2.5 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${submitBtn}`}
          >
            {saving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                {savingLabel}
              </>
            ) : (
              <>
                <i className={`fas ${submitIcon} mr-2`}></i>
                {submitLabel}
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

function ListSection({
  title,
  countLabel,
  children
}: {
  title: string
  countLabel?: string
  children: React.ReactNode
}) {
  return (
    <div className="rounded-xl border bg-background-secondary p-4 shadow-lg sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
        <h2 className="flex items-center text-lg font-semibold text-neutral-900">
          <i className="fas fa-list mr-2 text-neutral-600"></i>
          {title}
        </h2>
        {countLabel && <span className="text-sm text-neutral-500">{countLabel}</span>}
      </div>
      {children}
    </div>
  )
}

function LoadingState({ label, accent }: { label: string; accent: Accent }) {
  return (
    <div className="flex flex-col items-center justify-center py-12">
      <i
        className={`fas fa-spinner fa-spin mb-3 text-3xl ${
          accent === 'primary' ? 'text-primary' : 'text-success'
        }`}
      ></i>
      <p className="text-neutral-500">{label}</p>
    </div>
  )
}

function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  accent
}: {
  icon: string
  title: string
  description: string
  actionLabel?: string
  onAction?: () => void
  accent: Accent
}) {
  const btn =
    accent === 'primary'
      ? 'bg-primary hover:bg-primary-dark'
      : 'bg-success hover:bg-success/90'

  return (
    <div className="px-2 py-10 text-center sm:py-12">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
        <i className={`fas ${icon} text-2xl text-neutral-400`}></i>
      </div>
      <p className="mb-2 text-base text-neutral-600 sm:text-lg">{title}</p>
      <p className="mb-4 text-sm text-neutral-500">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className={`inline-flex items-center rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer ${btn}`}
        >
          <i className="fas fa-plus mr-2"></i>
          {actionLabel}
        </button>
      )}
    </div>
  )
}

/** Card title row with optional edit/delete icon buttons (44px touch targets on mobile). */
function ItemCardHeader({
  title,
  dot,
  canManage,
  onEdit,
  onDelete,
  editTitle,
  deleteTitle
}: {
  title: string
  dot: string
  canManage: boolean
  onEdit: () => void
  onDelete: () => void
  editTitle: string
  deleteTitle: string
}) {
  return (
    <div className="mb-4 flex items-center justify-between gap-2">
      <h3 className="flex min-w-0 items-center text-lg font-bold text-neutral-900">
        <span className={`mr-2 h-3 w-3 flex-shrink-0 rounded-full ${dot}`}></span>
        <span className="truncate" title={title}>
          {title}
        </span>
      </h3>
      {canManage && (
        <div className="flex flex-shrink-0 items-center gap-1">
          <button
            onClick={onEdit}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-blue-500 transition-colors hover:bg-blue-100 hover:text-blue-600 cursor-pointer sm:h-9 sm:w-9"
            title={editTitle}
            aria-label={editTitle}
          >
            <i className="fas fa-edit text-sm"></i>
          </button>
          <button
            onClick={onDelete}
            className="flex h-10 w-10 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-100 hover:text-red-600 cursor-pointer sm:h-9 sm:w-9"
            title={deleteTitle}
            aria-label={deleteTitle}
          >
            <i className="fas fa-trash text-sm"></i>
          </button>
        </div>
      )}
    </div>
  )
}

function DayBadges({
  days,
  tone
}: {
  days: WeekDay[]
  tone: 'success' | 'warning'
}) {
  const cls =
    tone === 'success'
      ? 'bg-success-light text-success border-success'
      : 'bg-warning-light text-warning border-warning'
  return (
    <div className="flex flex-wrap gap-1.5">
      {days
        .slice()
        .sort((a, b) => a - b)
        .map((day) => (
          <span
            key={day}
            className={`min-w-[2.75rem] rounded-lg border px-2 py-1 text-center text-xs font-semibold ${cls}`}
          >
            {DAY_LABELS[day]}
          </span>
        ))}
    </div>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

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

  const shiftFormRef = useRef<HTMLDivElement>(null)
  const planFormRef = useRef<HTMLDivElement>(null)

  const { permissions: contextPermissions } = usePermissions()

  // Permission check (unchanged)
  const canManageShifts =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    profile?.system_role === 'user' ||
    hasPermissionSync(profile, 'working_shift', contextPermissions)

  const canManageDays =
    profile?.role === 'administrator' ||
    profile?.role === 'organization' ||
    profile?.role === 'hr' ||
    hasPermissionSync(profile, 'working_days', contextPermissions)

  const canManage = canManageShifts || canManageDays

  /* ----------------------------- Data ----------------------------- */

  const loadShifts = useCallback(async () => {
    if (!profile || !organizationId) return
    setLoading(true)
    try {
      const shiftService = new ShiftService(profile)
      setShifts(await shiftService.getShifts(organizationId))
    } catch (error) {
      console.error('Error loading shifts:', error)
    } finally {
      setLoading(false)
    }
  }, [profile, organizationId])

  const loadPlans = useCallback(async () => {
    if (!profile || !organizationId) return
    setPlanLoading(true)
    try {
      const planService = new WorkingDayPlanService(profile)
      const data = await planService.getPlans(organizationId)
      setPlans(data)

      // Employee counts fetched in parallel instead of one by one
      const entries = await Promise.all(
        data.map(
          async (plan) => [plan.id, await planService.getEmployeeCountByPlan(plan.id)] as const
        )
      )
      setPlanEmployeeCounts(Object.fromEntries(entries))
    } catch (error) {
      console.error('Error loading working day plans:', error)
    } finally {
      setPlanLoading(false)
    }
  }, [profile, organizationId])

  useEffect(() => {
    if (!profile || !organizationId) return
    void loadShifts()
    void loadPlans()
  }, [profile, organizationId, loadShifts, loadPlans])

  // On phones the form opens far from the button, so bring it into view
  useEffect(() => {
    if (showForm) shiftFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [showForm, editingShiftId])

  useEffect(() => {
    if (showPlanForm) planFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [showPlanForm, editingPlanId])

  /* ----------------------------- Shift handlers ----------------------------- */

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !organizationId || !canManageShifts) return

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
    if (formData.start_time >= formData.end_time) {
      await Swal.fire(
        'Error',
        'Shift end time must be after the start time. Note: Overnight shifts (across 12 AM) are not supported at this time.',
        'error'
      )
      return
    }

    const duplicate = shifts.find(
      (s) =>
        s.id !== editingShiftId &&
        s.start_time.slice(0, 5) === formData.start_time &&
        s.end_time.slice(0, 5) === formData.end_time
    )
    if (duplicate) {
      await Swal.fire(
        'Duplicate Shift',
        `A shift with the same start and end time already exists: <strong>${escapeHtml(duplicate.shift_name)}</strong>`,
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
      start_time: shift.start_time.slice(0, 5),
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
      html: `Are you sure you want to delete <strong>${escapeHtml(shift.shift_name)}</strong>?<br/><span class="text-sm text-neutral-500">Any employees assigned to this shift will be unassigned.</span>`,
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

  /* ----------------------------- Plan handlers ----------------------------- */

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

    const duplicate = plans.find(
      (p) =>
        p.id !== editingPlanId &&
        p.plan_name.toLowerCase() === planFormData.plan_name.trim().toLowerCase()
    )
    if (duplicate) {
      await Swal.fire(
        'Duplicate Plan',
        `A plan named <strong>${escapeHtml(duplicate.plan_name)}</strong> already exists.`,
        'error'
      )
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
        await Swal.fire({
          title: 'Success!',
          text: 'Plan updated successfully',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        })
      } else {
        await planService.createPlan(organizationId, {
          plan_name: planFormData.plan_name,
          working_days: planFormData.working_days
        })
        await Swal.fire({
          title: 'Success!',
          text: 'Plan created successfully',
          icon: 'success',
          timer: 1500,
          showConfirmButton: false
        })
      }

      setPlanFormData({ ...EMPTY_PLAN_FORM })
      setEditingPlanId(null)
      setShowPlanForm(false)
      await loadPlans()
    } catch (error) {
      console.error('Error saving plan:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to save plan',
        icon: 'error'
      })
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
      html: `Are you sure you want to delete <strong>${escapeHtml(plan.plan_name)}</strong>?<br/><span class="text-sm text-neutral-500">Any employees assigned to this plan will be unassigned.</span>`,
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
      await Swal.fire({
        title: 'Deleted!',
        text: 'Plan deleted successfully',
        icon: 'success',
        timer: 1500,
        showConfirmButton: false
      })
      await loadPlans()
    } catch (error) {
      console.error('Error deleting plan:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to delete plan',
        icon: 'error'
      })
    }
  }

  const handlePlanCancel = () => {
    setPlanFormData({ ...EMPTY_PLAN_FORM })
    setEditingPlanId(null)
    setShowPlanForm(false)
  }

  const toggleDay = (day: WeekDay) => {
    setPlanFormData((prev) => ({
      ...prev,
      working_days: prev.working_days.includes(day)
        ? prev.working_days.filter((d) => d !== day)
        : [...prev.working_days, day].sort((a, b) => a - b)
    }))
  }

  /* ----------------------------- Render ----------------------------- */

  if (profileLoading || organizationLoading) {
    return <Loader />
  }

  if (!canManage) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:p-6">
        <div className="py-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error/10">
            <i className="fas fa-lock text-2xl text-error"></i>
          </div>
          <p className="text-base text-neutral-600 sm:text-lg">
            You do not have permission to manage working shifts or day plans.
          </p>
        </div>
      </div>
    )
  }

  const holidayPreview = ALL_WEEK_DAYS.filter((d) => !planFormData.working_days.includes(d))

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-4 sm:p-6">
      {/* ======================= SHIFTS ======================= */}
      <SectionHeader
        icon="fa-business-time"
        title="Working Shifts"
        subtitle="Define and manage employee working shifts"
        accent="primary"
        actionLabel={!showForm && canManageShifts ? 'Create New Shift' : undefined}
        onAction={() => setShowForm(true)}
      />

      {showForm && (
        <FormCard
          formRef={shiftFormRef}
          title={editingShiftId ? 'Edit Shift' : 'Create New Shift'}
          icon={editingShiftId ? 'fa-edit' : 'fa-plus-circle'}
          accent="primary"
          saving={saving}
          submitLabel={editingShiftId ? 'Update Shift' : 'Create Shift'}
          savingLabel={editingShiftId ? 'Updating...' : 'Creating...'}
          submitIcon={editingShiftId ? 'fa-save' : 'fa-plus'}
          onClose={handleCancel}
          onSubmit={handleSubmit}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            <Field label="Shift Name" required>
              <input
                type="text"
                value={formData.shift_name}
                onChange={(e) => setFormData({ ...formData, shift_name: e.target.value })}
                placeholder="e.g. Morning Shift"
                maxLength={50}
                className={inputClassByAccent.primary}
                required
              />
            </Field>

            <div className="grid grid-cols-2 gap-4 sm:contents">
              <Field label="Start Time" required>
                <input
                  type="time"
                  value={formData.start_time}
                  onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                  className={inputClassByAccent.primary}
                  required
                />
              </Field>

              <Field label="End Time" required>
                <input
                  type="time"
                  value={formData.end_time}
                  onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                  className={inputClassByAccent.primary}
                  required
                />
              </Field>
            </div>

            <Field
              label="Grace Time (minutes)"
              required
              hint="Additional time after start for on-time arrivals"
            >
              <input
                type="number"
                inputMode="numeric"
                value={formData.grace_minutes}
                onChange={(e) =>
                  setFormData({ ...formData, grace_minutes: parseInt(e.target.value, 10) || 0 })
                }
                min={0}
                max={120}
                className={inputClassByAccent.primary}
                required
              />
            </Field>
          </div>
        </FormCard>
      )}

      <ListSection
        title="Existing Shifts"
        countLabel={
          shifts.length > 0
            ? `${shifts.length} shift${shifts.length !== 1 ? 's' : ''} configured`
            : undefined
        }
      >
        {loading ? (
          <LoadingState label="Loading shifts..." accent="primary" />
        ) : shifts.length === 0 ? (
          <EmptyState
            icon="fa-business-time"
            title="No shifts configured yet"
            description="Create your first working shift to start managing employee schedules"
            accent="primary"
            actionLabel={!showForm && canManageShifts ? 'Create First Shift' : undefined}
            onAction={() => setShowForm(true)}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
            {shifts.map((shift) => (
              <div
                key={shift.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 transition-all duration-200 hover:shadow-md sm:p-5"
              >
                <ItemCardHeader
                  title={shift.shift_name}
                  dot="bg-primary"
                  canManage={canManageShifts}
                  onEdit={() => handleEdit(shift)}
                  onDelete={() => handleDelete(shift)}
                  editTitle="Edit shift"
                  deleteTitle="Delete shift"
                />

                <div className="space-y-3">
                  {/* Time range */}
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-primary/5 p-3">
                    <div className="flex items-center">
                      <i className="fas fa-clock mr-2 text-primary"></i>
                      <span className="font-semibold text-neutral-800">
                        {formatTime(shift.start_time)}
                      </span>
                    </div>
                    <i className="fas fa-arrow-right text-xs text-neutral-600"></i>
                    <span className="font-semibold text-neutral-800">
                      {formatTime(shift.end_time)}
                    </span>
                  </div>

                  {/* Duration + grace */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg bg-neutral-50 p-2.5 text-center">
                      <p className="mb-0.5 text-xs font-semibold text-neutral-600">Duration</p>
                      <p className="text-sm font-bold text-neutral-800">
                        {getShiftDuration(shift.start_time, shift.end_time)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-yellow-500/10 p-2.5 text-center">
                      <p className="mb-0.5 text-xs font-semibold text-neutral-600">Grace Time</p>
                      <p className="text-sm font-bold text-warning">{shift.grace_minutes} min</p>
                    </div>
                  </div>

                  {/* On-time window */}
                  <div className="rounded-lg border border-success/10 bg-success/5 p-3">
                    <p className="text-sm font-semibold text-neutral-600">
                      <i className="fas fa-info-circle mr-1 text-success"></i>
                      On-time window:{' '}
                      <span className="whitespace-nowrap font-normal">
                        {formatTime(shift.start_time)} —{' '}
                        {formatTime(getOnTimeEnd(shift.start_time, shift.grace_minutes))}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ListSection>

      {/* ======================= WORKING DAYS ======================= */}
      <div className="mt-10 sm:mt-12">
        <SectionHeader
          icon="fa-calendar-week"
          title="Working Days"
          subtitle="Define and manage employee working days"
          accent="success"
          actionLabel={!showPlanForm && canManageDays ? 'Create New Plan' : undefined}
          onAction={() => setShowPlanForm(true)}
        />
      </div>

      {showPlanForm && (
        <FormCard
          formRef={planFormRef}
          title={editingPlanId ? 'Edit Plan' : 'Create New Plan'}
          icon={editingPlanId ? 'fa-edit' : 'fa-plus-circle'}
          accent="success"
          saving={planSaving}
          submitLabel={editingPlanId ? 'Update Plan' : 'Create Plan'}
          savingLabel={editingPlanId ? 'Updating...' : 'Creating...'}
          submitIcon={editingPlanId ? 'fa-save' : 'fa-plus'}
          onClose={handlePlanCancel}
          onSubmit={handlePlanSubmit}
        >
          <div className="space-y-5 sm:space-y-6">
            <div className="max-w-md">
              <Field label="Plan Name" required>
                <input
                  type="text"
                  value={planFormData.plan_name}
                  onChange={(e) => setPlanFormData({ ...planFormData, plan_name: e.target.value })}
                  placeholder="e.g. Standard Mon–Fri"
                  maxLength={50}
                  className={inputClassByAccent.success}
                  required
                />
              </Field>
            </div>

            <div>
              <label className="mb-3 block text-sm font-medium text-neutral-700">
                Select Working Days <span className="text-error">*</span>
              </label>
              {/* 4 per row on phones so each day is an easy tap target */}
              <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
                {ALL_WEEK_DAYS.map((day) => {
                  const isSelected = planFormData.working_days.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      aria-pressed={isSelected}
                      className={`rounded-lg border-2 px-2 py-2 text-sm font-semibold transition-all duration-200 cursor-pointer sm:min-w-[3.5rem] sm:py-1 ${
                        isSelected
                          ? 'scale-105 border-success bg-success text-white shadow-md'
                          : 'border-success bg-success-light text-success hover:border-success/50'
                      }`}
                    >
                      {DAY_LABELS[day]}
                    </button>
                  )
                })}
              </div>
            </div>

            {holidayPreview.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-sm font-medium text-neutral-500">
                  <i className="fas fa-umbrella-beach mr-1 text-warning"></i>
                  Holidays:
                </span>
                {holidayPreview.map((day) => (
                  <span
                    key={day}
                    className="min-w-[3rem] rounded-lg border border-warning/20 bg-warning-light px-2 py-1 text-center text-sm font-semibold text-warning"
                  >
                    {DAY_LABELS[day]}
                  </span>
                ))}
              </div>
            )}
          </div>
        </FormCard>
      )}

      <div className="pb-6">
        <ListSection
          title="Existing Plans"
          countLabel={
            plans.length > 0
              ? `${plans.length} plan${plans.length !== 1 ? 's' : ''} configured`
              : undefined
          }
        >
          {planLoading ? (
            <LoadingState label="Loading plans..." accent="success" />
          ) : plans.length === 0 ? (
            <EmptyState
              icon="fa-calendar-week"
              title="No plans configured yet"
              description="Create your first working day plan to manage employee schedules"
              accent="success"
              actionLabel={!showPlanForm && canManageDays ? 'Create First Plan' : undefined}
              onAction={() => setShowPlanForm(true)}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
              {plans.map((plan) => {
                const holidayDays = WorkingDayPlanService.getHolidayDays(plan)
                const employeeCount = planEmployeeCounts[plan.id] ?? 0
                return (
                  <div
                    key={plan.id}
                    className="rounded-xl border border-neutral-200 bg-white p-4 transition-all duration-200 hover:shadow-md sm:p-5"
                  >
                    <ItemCardHeader
                      title={plan.plan_name}
                      dot="bg-success"
                      canManage={canManageDays}
                      onEdit={() => handlePlanEdit(plan)}
                      onDelete={() => handlePlanDelete(plan)}
                      editTitle="Edit plan"
                      deleteTitle="Delete plan"
                    />

                    <div className="mb-4 flex items-center gap-2 text-sm text-neutral-600">
                      <i className="fas fa-users text-neutral-400"></i>
                      <span>
                        <span className="font-medium">{employeeCount}</span> employee
                        {employeeCount !== 1 ? 's' : ''} assigned
                      </span>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-neutral-500">
                          Working Days
                        </p>
                        <DayBadges days={plan.working_days} tone="success" />
                      </div>

                      {holidayDays.length > 0 && (
                        <div>
                          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-neutral-500">
                            Holidays
                          </p>
                          <DayBadges days={holidayDays} tone="warning" />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </ListSection>
      </div>
    </div>
  )
}