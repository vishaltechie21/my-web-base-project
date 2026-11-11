import { useState, useEffect, useCallback, useMemo } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { LeaveService } from '@hrms/leaves/api/leaveService'
import { LeavePolicyService } from '@hrms/leaves/api/leavePolicyService'
import { LeaveBalanceService } from '@hrms/leaves/api/leaveBalanceService'
import { WorkingDayPlanService, DAY_LABELS } from '@hrms/attendance/api/workingDayPlanService'
import type { LeaveBalance, LeaveRequestFormData, LeaveType, WorkingDayPlan } from '@hrms/types'
import { getLeaveBalanceMetrics } from '@hrms/leaves/utils/leaveBalanceMetrics'
import { isHrmsTeamOnly } from '@shared/utils/hrmsTeamOnly'
import { PageBanner } from '@shared/components/ui/PageBanner'
import { LeaveTypeChip } from '@hrms/leaves/components/LeaveTypeChip'

function getDefaultQuota(type: LeaveType): number {
  if (type.is_short_leave) {
    return (type.max_leaves_per_month ?? 0) * 12
  }
  return type.max_days_per_year ?? 0
}

export default function LeaveApply() {
  const { data: profile } = useProfile()
  const { organizationId: effectiveOrgId } = useHRMSOrganization()
  const navigate = useNavigate()
  const isTeamOnlyHrms = isHrmsTeamOnly(profile)

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [balances, setBalances] = useState<LeaveBalance[]>([])
  const [employeePlan, setEmployeePlan] = useState<WorkingDayPlan | null>(null)
  const [formData, setFormData] = useState<LeaveRequestFormData>({
    leave_type_id: '',
    start_date: '',
    end_date: '',
    reason: '',
    sl_date: '',
    sl_start_time: '',
  })

  const loadLeaveData = useCallback(async () => {
    if (!profile) return

    const orgId =
      profile.role === 'administrator'
        ? effectiveOrgId
        : profile.organization_id || effectiveOrgId || profile.id

    if (!orgId) {
      setLoading(false)
      return
    }

    setLoading(true)
    try {
      const policyService = new LeavePolicyService(profile)
      const balanceService = new LeaveBalanceService(profile)
      const currentYear = new Date().getFullYear()

      const [typesRes, balanceRes] = await Promise.all([
        policyService.getLeaveTypesByOrg(orgId, false),
        balanceService.calculateLeaveBalance(profile.id, currentYear),
      ])

      if (typesRes.success && typesRes.data) {
        setLeaveTypes(typesRes.data)
      }
      if (balanceRes.success && balanceRes.data) {
        setBalances(balanceRes.data)
      }
    } catch (error) {
      console.error('Error loading leave application data:', error)
    } finally {
      setLoading(false)
    }
  }, [profile, effectiveOrgId])

  useEffect(() => {
    void loadLeaveData()
  }, [loadLeaveData])

  useEffect(() => {
    const loadPlan = async () => {
      if (!profile || !profile.working_day_plan_id) {
        setEmployeePlan(null)
        return
      }
      try {
        const planService = new WorkingDayPlanService(profile)
        const plan = await planService.getPlanById(profile.working_day_plan_id)
        setEmployeePlan(plan)
      } catch (error) {
        console.error('Error loading working day plan:', error)
        setEmployeePlan(null)
      }
    }
    void loadPlan()
  }, [profile])

  // Filter leave types based on probation status
  const visibleLeaveTypes = useMemo(() => {
    const isProbation = Boolean(
      profile?.preferences && (profile.preferences as Record<string, unknown>).is_probation
    )
    return leaveTypes.filter((type) => {
      if (!type.name || type.name.toLowerCase() === 'select leave type') return false
      if (isProbation) {
        return type.probation_eligible !== false || type.name.toLowerCase().includes('emergency')
      }
      return true
    })
  }, [leaveTypes, profile?.preferences])

  const selectedType = useMemo(
    () => leaveTypes.find((type) => type.id === formData.leave_type_id) || null,
    [leaveTypes, formData.leave_type_id]
  )

  const selectedBalanceSummary = useMemo(() => {
    if (!selectedType) return null
    const existing = balances.find((b) => b.leave_type_id === selectedType.id)
    if (existing) {
      return getLeaveBalanceMetrics({
        ...existing,
        leave_type: existing.leave_type || selectedType,
      })
    }
    const quota = getDefaultQuota(selectedType)
    return {
      allocated: quota,
      used: 0,
      carriedForward: 0,
      available: quota,
      utilizationPercent: 0,
    }
  }, [selectedType, balances])

  const isSickLeave = useMemo(() => {
    if (!selectedType) return false
    return selectedType.name.trim().toLowerCase() === 'sick leave'
  }, [selectedType])

  const isShortLeave = Boolean(selectedType?.is_short_leave)
  const todayStr = new Date().toISOString().split('T')[0]

  const calculateCalendarDays = useCallback(() => {
    if (isShortLeave) {
      return formData.sl_date ? 1 : 0
    }
    if (!formData.start_date || !formData.end_date) return 0
    const startDate = new Date(formData.start_date)
    const endDate = new Date(formData.end_date)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) {
      return 0
    }
    const timeDiff = endDate.getTime() - startDate.getTime()
    return Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1
  }, [formData.start_date, formData.end_date, formData.sl_date, isShortLeave])

  const totalDays = useMemo(() => {
    if (isShortLeave) {
      return formData.sl_date ? 1 : 0
    }
    if (!formData.start_date || !formData.end_date) return 0
    const startDate = new Date(formData.start_date)
    const endDate = new Date(formData.end_date)
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate < startDate) {
      return 0
    }
    if (employeePlan) {
      return WorkingDayPlanService.getWorkingDaysInRange(employeePlan, startDate, endDate)
    }
    return calculateCalendarDays()
  }, [isShortLeave, formData.sl_date, formData.start_date, formData.end_date, employeePlan, calculateCalendarDays])

  const availableDays = selectedBalanceSummary?.available ?? null
  const hasInsufficientBalance =
    !isShortLeave &&
    availableDays !== null &&
    totalDays > 0 &&
    availableDays > 0 &&
    totalDays > availableDays

  const isDateRangeInvalid = useMemo(() => {
    if (!selectedType) return false
    if (isShortLeave) {
      return !formData.sl_date || !formData.sl_start_time
    }
    if (!formData.start_date || !formData.end_date) return true
    if (formData.end_date < formData.start_date) return true
    if (isSickLeave) {
      return formData.start_date > todayStr || formData.end_date > todayStr
    }
    return formData.start_date < todayStr || formData.end_date < todayStr
  }, [selectedType, isShortLeave, isSickLeave, formData.sl_date, formData.sl_start_time, formData.start_date, formData.end_date, todayStr])

  const isFormValid =
    Boolean(formData.leave_type_id) &&
    !isDateRangeInvalid &&
    formData.reason.trim().length > 0 &&
    !hasInsufficientBalance

  const handleLeaveTypeChange = (nextTypeId: string) => {
    const nextType = leaveTypes.find((t) => t.id === nextTypeId)
    if (nextType?.is_short_leave) {
      setFormData((prev) => ({
        ...prev,
        leave_type_id: nextTypeId,
        start_date: prev.sl_date || '',
        end_date: prev.sl_date || '',
      }))
      return
    }
    setFormData((prev) => ({
      ...prev,
      leave_type_id: nextTypeId,
      sl_date: '',
      sl_start_time: '',
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    if (!formData.leave_type_id) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please select a leave type',
        icon: 'error',
      })
      return
    }

    if (isShortLeave) {
      if (!formData.sl_date) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Leave date is required for Short Leave',
          icon: 'error',
        })
        return
      }
      if (!formData.sl_start_time) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Start time is required for Short Leave',
          icon: 'error',
        })
        return
      }
      if (!formData.reason.trim()) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Reason is required for Short Leave',
          icon: 'error',
        })
        return
      }
    } else {
      if (!formData.start_date || !formData.end_date) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'Please select start and end dates',
          icon: 'error',
        })
        return
      }
      if (formData.end_date < formData.start_date) {
        await Swal.fire({
          title: 'Validation Error',
          text: 'End date must be the same as or after the start date',
          icon: 'error',
        })
        return
      }
      if (isSickLeave) {
        if (formData.start_date > todayStr || formData.end_date > todayStr) {
          await Swal.fire({
            title: 'Invalid Date',
            text: 'Future dates are not allowed for Sick Leave',
            icon: 'error',
          })
          return
        }
      } else if (formData.start_date < todayStr || formData.end_date < todayStr) {
        await Swal.fire({
          title: 'Invalid Date',
          text: 'Past dates are not allowed for this leave type',
          icon: 'error',
        })
        return
      }
    }

    if (!formData.reason.trim()) {
      await Swal.fire({
        title: 'Validation Error',
        text: 'Please provide a reason for leave',
        icon: 'error',
      })
      return
    }

    if (hasInsufficientBalance && availableDays !== null) {
      await Swal.fire({
        title: 'Insufficient Balance',
        text: `You don't have enough leave balance. Available: ${availableDays} days, Required: ${totalDays} days`,
        icon: 'error',
      })
      return
    }

    setSubmitting(true)
    try {
      const leaveService = new LeaveService(profile)
      const payload: LeaveRequestFormData = isShortLeave
        ? {
            leave_type_id: formData.leave_type_id,
            start_date: formData.sl_date || formData.start_date,
            end_date: formData.sl_date || formData.end_date,
            sl_date: formData.sl_date,
            sl_start_time: formData.sl_start_time,
            reason: formData.reason.trim(),
          }
        : {
            leave_type_id: formData.leave_type_id,
            start_date: formData.start_date,
            end_date: formData.end_date,
            reason: formData.reason.trim(),
          }

      await leaveService.requestLeave(profile.id, payload)
      window.dispatchEvent(new Event('hrms-leaves-updated'))

      await Swal.fire({
        title: 'Leave Request Submitted',
        text: 'Your leave request has been submitted for approval.',
        icon: 'success',
        timer: 1600,
        showConfirmButton: false,
      })

      navigate('/hrms/leaves')
    } catch (error) {
      console.error('Error applying for leave:', error)
      await Swal.fire({
        title: 'Leave Request Failed',
        text: error instanceof Error ? error.message : 'Failed to submit leave request',
        icon: 'error',
        confirmButtonText: 'OK',
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (isTeamOnlyHrms && profile) {
    return <Navigate to="/hrms/leaves/team" replace />
  }

  const calendarDays = calculateCalendarDays()
  const nonWorkingDays = !isShortLeave ? Math.max(0, calendarDays - totalDays) : 0

  return (
    <div className="mx-auto w-full max-w-7xl pb-6">
      <PageBanner
        title="Apply for Leave"
        titleSize="lg"
        subtitle="Submit a new leave or short-leave request with live balance check"
        icon={<i className="fas fa-paper-plane" aria-hidden="true" />}
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/hrms/leaves/balance')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <i className="fas fa-chart-pie text-[11px]" aria-hidden="true" />
              <span>Leave Balance</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/hrms/leaves')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              <i className="fas fa-list text-[11px]" aria-hidden="true" />
              <span>My Leaves</span>
            </button>
          </div>
        }
      />

      {loading ? (
        <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-primary/10 rounded-full mb-3">
            <i className="fas fa-spinner fa-spin text-primary text-lg" aria-hidden="true" />
          </div>
          <p className="text-sm text-neutral-600">Loading leave types and balances...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Form Column */}
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-xl p-5 sm:p-6 shadow-2xs">
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Leave Type */}
              <div>
                <label
                  htmlFor="apply-leave-type"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  Leave Type <span className="text-rose-600">*</span>
                </label>
                <select
                  id="apply-leave-type"
                  value={formData.leave_type_id}
                  onChange={(e) => handleLeaveTypeChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary cursor-pointer bg-white"
                  required
                >
                  <option value="">Select leave type</option>
                  {visibleLeaveTypes.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.is_short_leave
                        ? `${type.name} (Short Leave · ${type.max_hours_per_leave ?? 2}h max)`
                        : `${type.name} (Max: ${type.max_days_per_year} days/year)`}
                    </option>
                  ))}
                </select>
                {visibleLeaveTypes.length === 0 && (
                  <p className="text-xs text-neutral-500 mt-1.5">
                    No active leave types are currently available for your account. Please contact HR.
                  </p>
                )}

                {selectedType?.is_short_leave && (
                  <div className="mt-2.5 flex items-start gap-2 p-2.5 bg-sky-50 border border-sky-200 rounded-lg text-xs text-sky-900">
                    <i className="fas fa-clock mt-0.5 text-sky-600 shrink-0" aria-hidden="true" />
                    <span>
                      <strong>Short Leave</strong>: Up to{' '}
                      <strong>{selectedType.max_hours_per_leave ?? 2} hour(s)</strong> will be
                      deducted from your shift. Max{' '}
                      <strong>{selectedType.max_leaves_per_month ?? 0}</strong> per month.
                    </span>
                  </div>
                )}

                {!selectedType?.is_short_leave &&
                  selectedType?.max_days_per_month &&
                  selectedType.max_days_per_month > 0 && (
                    <div className="mt-2.5 flex items-start gap-2 p-2.5 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">
                      <i className="fas fa-info-circle mt-0.5 text-teal-700 shrink-0" aria-hidden="true" />
                      <span>
                        This leave type allows a maximum of{' '}
                        <strong>{selectedType.max_days_per_month} day(s)</strong> per month.
                      </span>
                    </div>
                  )}
              </div>

              {/* Dates / Time */}
              {isShortLeave ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="apply-sl-date"
                      className="block text-sm font-medium text-neutral-800 mb-1.5"
                    >
                      Leave Date <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="apply-sl-date"
                      type="date"
                      value={formData.sl_date || ''}
                      min={todayStr}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          sl_date: e.target.value,
                          start_date: e.target.value,
                          end_date: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary cursor-pointer"
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="apply-sl-time"
                      className="block text-sm font-medium text-neutral-800 mb-1.5"
                    >
                      Start Time <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="apply-sl-time"
                      type="time"
                      value={formData.sl_start_time || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, sl_start_time: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary cursor-pointer"
                      required
                    />
                    <p className="mt-1 text-xs text-neutral-500">
                      Select the time within your shift when the Short Leave should start.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="apply-start-date"
                      className="block text-sm font-medium text-neutral-800 mb-1.5"
                    >
                      Start Date <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="apply-start-date"
                      type="date"
                      value={formData.start_date}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, start_date: e.target.value }))
                      }
                      min={isSickLeave ? undefined : todayStr}
                      max={isSickLeave ? todayStr : undefined}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary cursor-pointer"
                      required
                    />
                    {isSickLeave && (
                      <p className="mt-1 text-xs text-neutral-500">
                        Sick Leave can only be applied for today or past dates.
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="apply-end-date"
                      className="block text-sm font-medium text-neutral-800 mb-1.5"
                    >
                      End Date <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="apply-end-date"
                      type="date"
                      value={formData.end_date}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, end_date: e.target.value }))
                      }
                      min={formData.start_date || (isSickLeave ? undefined : todayStr)}
                      max={isSickLeave ? todayStr : undefined}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary cursor-pointer"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Duration & Working Day Plan Info */}
              {!isShortLeave && totalDays > 0 && (
                <div className="rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-neutral-700">Requested Working Days</span>
                  <span className="text-base font-bold text-[#0D9488] tabular-nums">
                    {totalDays} {totalDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
              )}

              {employeePlan && nonWorkingDays > 0 && (
                <div className="p-3.5 rounded-lg border border-sky-200 bg-sky-50/70 text-xs text-neutral-700 flex items-start gap-2">
                  <i className="fas fa-info-circle text-sky-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-sky-900 mb-0.5">Working Days Notice</p>
                    <p>
                      Your working days are{' '}
                      <strong>
                        {employeePlan.working_days
                          .slice()
                          .sort((a, b) => a - b)
                          .map((d) => DAY_LABELS[d])
                          .join(', ')}
                      </strong>
                      . {nonWorkingDays} non-working day{nonWorkingDays === 1 ? '' : 's'} in this
                      range will not be deducted.
                    </p>
                  </div>
                </div>
              )}

              {/* Reason */}
              <div>
                <label
                  htmlFor="apply-reason"
                  className="block text-sm font-medium text-neutral-800 mb-1.5"
                >
                  Reason <span className="text-rose-600">*</span>
                </label>
                <textarea
                  id="apply-reason"
                  value={formData.reason}
                  onChange={(e) => setFormData((prev) => ({ ...prev, reason: e.target.value }))}
                  placeholder="Provide a brief reason for your leave request..."
                  rows={4}
                  maxLength={500}
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  required
                />
                <p className="mt-1 text-xs text-neutral-500 text-right">
                  {formData.reason.length}/500
                </p>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-neutral-200">
                <button
                  type="button"
                  onClick={() => navigate('/hrms/leaves')}
                  className="px-4 py-2 text-sm font-medium text-neutral-700 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!isFormValid || submitting}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                    !isFormValid || submitting
                      ? 'bg-neutral-200 text-neutral-500 cursor-not-allowed'
                      : 'bg-[#0D9488] text-white hover:bg-[#0B7F74] cursor-pointer shadow-xs'
                  }`}
                >
                  <i
                    className={`fas ${submitting ? 'fa-spinner fa-spin' : 'fa-paper-plane'} text-xs`}
                    aria-hidden="true"
                  />
                  <span>{submitting ? 'Submitting...' : 'Submit Request'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Live Balance Sidebar Card */}
          <div className="bg-white border border-neutral-200 rounded-xl p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-neutral-900">Live Leave Balance</h2>
              <span className="text-xs text-neutral-500">{new Date().getFullYear()}</span>
            </div>

            {selectedType && selectedBalanceSummary ? (
              <div
                className={`rounded-xl border p-4 ${
                  hasInsufficientBalance
                    ? 'bg-rose-50 border-rose-200'
                    : 'bg-[#F4FBF9] border-[#E2F2EE]'
                }`}
              >
                <div className="mb-3">
                  <LeaveTypeChip
                    name={selectedType.name}
                    isShortLeave={selectedType.is_short_leave}
                    size="md"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center bg-white rounded-lg p-2.5 border border-neutral-200/80">
                  <div>
                    <p className="text-[11px] text-neutral-500">Total</p>
                    <p className="text-base font-bold text-neutral-900 tabular-nums">
                      {selectedBalanceSummary.allocated}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-neutral-500">Used</p>
                    <p className="text-base font-bold text-neutral-700 tabular-nums">
                      {selectedBalanceSummary.used}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-neutral-500">Available</p>
                    <p
                      className={`text-base font-bold tabular-nums ${
                        hasInsufficientBalance ? 'text-rose-700' : 'text-[#0D9488]'
                      }`}
                    >
                      {selectedBalanceSummary.available}
                    </p>
                  </div>
                </div>
                {hasInsufficientBalance && (
                  <p className="text-xs text-rose-700 mt-2.5 flex items-center gap-1.5">
                    <i className="fas fa-exclamation-triangle shrink-0" aria-hidden="true" />
                    <span>Requested days ({totalDays}) exceed available balance.</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-neutral-600">
                Select a leave type to inspect its live balance and policy limits.
              </p>
            )}

            {visibleLeaveTypes.length > 0 && (
              <div className="pt-2 border-t border-neutral-100">
                <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500 mb-2.5">
                  All Your Leave Quotas
                </p>
                <div className="space-y-2">
                  {visibleLeaveTypes.map((lt) => {
                    const row = balances.find((b) => b.leave_type_id === lt.id)
                    const m = row
                      ? getLeaveBalanceMetrics({ ...row, leave_type: row.leave_type || lt })
                      : {
                          allocated: getDefaultQuota(lt),
                          used: 0,
                          available: getDefaultQuota(lt),
                        }
                    const isSelected = lt.id === formData.leave_type_id
                    return (
                      <button
                        key={lt.id}
                        type="button"
                        onClick={() => handleLeaveTypeChange(lt.id)}
                        className={`w-full flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#0D9488] bg-[#F4FBF9]'
                            : 'border-neutral-200 hover:bg-neutral-50'
                        }`}
                      >
                        <span className="font-medium text-neutral-800 truncate pr-2">{lt.name}</span>
                        <span className="font-semibold text-neutral-900 tabular-nums shrink-0">
                          {m.available} / {m.allocated}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
