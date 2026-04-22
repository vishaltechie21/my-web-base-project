import { useState, useEffect, useCallback } from 'react'
import { useProfile } from '../../../hooks/useProfile'
import { LeaveRequestService } from '../../../services/leaveRequestService'
import { LeavePolicyService } from '../../../services/leavePolicyService'
import { WorkingDayPlanService, DAY_LABELS } from '../../../services/workingDayPlanService'
import { RoleGuard } from '../../../components/layout/RoleGuard'
import type { LeaveType, WorkingDayPlan } from '../../../types/hrms'
import Swal from 'sweetalert2'
import { useNavigate } from 'react-router-dom'

export default function LeaveApply() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [formData, setFormData] = useState({
    leave_type_id: '',
    start_date: '',
    end_date: '',
    reason: ''
  })
  const [availableDays, setAvailableDays] = useState<number | null>(null)
  const [employeePlan, setEmployeePlan] = useState<WorkingDayPlan | null>(null)

  const loadLeaveTypes = useCallback(async () => {
    if (!profile) return

    setLoading(true)
    try {
      const organizationId = profile.organization_id || profile.id
      const policyService = new LeavePolicyService(profile)
      const response = await policyService.getLeaveTypesByOrg(organizationId, false)

      if (response.success && response.data) {
        setLeaveTypes(response.data)
      }
    } catch (error) {
      console.error('Error loading leave types:', error)
    } finally {
      setLoading(false)
    }
  }, [profile])

  useEffect(() => {
    void loadLeaveTypes()
  }, [profile, loadLeaveTypes])

  // Load the employee's working day plan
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

  // Calculate available days when leave type is selected
  useEffect(() => {
    const calculateDays = async () => {
      if (!profile || !formData.leave_type_id) {
        setAvailableDays(null)
        return
      }

      try {
        // Import leave balance service to check balance
        const { LeaveBalanceService } = await import('../../../services/leaveBalanceService')
        const balanceService = new LeaveBalanceService(profile)
        const currentYear = new Date().getFullYear()
        const response = await balanceService.calculateLeaveBalance(profile.id, currentYear)

        if (response.success && response.data) {
          const balance = response.data.find((b) => b.leave_type_id === formData.leave_type_id)
          setAvailableDays(balance?.available_days || 0)
        } else {
          setAvailableDays(0)
        }
      } catch (error) {
        console.error('Error calculating available days:', error)
        setAvailableDays(null)
      }
    }

    void calculateDays()
  }, [formData.leave_type_id, profile])

  // Check if the selected leave type is Sick Leave
  const isSickLeave = () => {
    if (!formData.leave_type_id) return false
    const selectedType = leaveTypes.find(type => type.id === formData.leave_type_id)
    return selectedType?.name?.toLowerCase() === 'sick leave'
  }

  // Get max date for date inputs (today for sick leave, no limit for others)
  const getMaxDate = () => {
    return isSickLeave() ? new Date().toISOString().split('T')[0] : ''
  }

  // Calculate total days (only working days if plan assigned)
  const calculateTotalDays = () => {
    if (!formData.start_date || !formData.end_date) return 0

    const startDate = new Date(formData.start_date)
    const endDate = new Date(formData.end_date)

    if (employeePlan) {
      return WorkingDayPlanService.getWorkingDaysInRange(employeePlan, startDate, endDate)
    }

    const timeDiff = endDate.getTime() - startDate.getTime()
    return Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1
  }

  // Calculate raw calendar days for computing non-working days
  const calculateCalendarDays = () => {
    if (!formData.start_date || !formData.end_date) return 0
    const startDate = new Date(formData.start_date)
    const endDate = new Date(formData.end_date)
    const timeDiff = endDate.getTime() - startDate.getTime()
    return Math.ceil(timeDiff / (1000 * 60 * 60 * 24)) + 1
  }

  const totalDays = calculateTotalDays()
  const hasInsufficientBalance = availableDays !== null && totalDays > availableDays

  // Check if form is valid for submission
  const isFormValid = () => {
    return (
      formData.leave_type_id &&
      formData.start_date &&
      formData.end_date &&
      formData.reason.trim() !== '' &&
      !hasInsufficientBalance
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile) return

    // Validate reason
    if (!formData.reason.trim()) {
      await Swal.fire({
        title: 'Error',
        text: 'Please provide a reason for leave',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    // Validation
    if (!formData.leave_type_id) {
      await Swal.fire({
        title: 'Error',
        text: 'Please select a leave type',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    // Check if future dates are selected for Sick Leave
    if (isSickLeave()) {
      const today = new Date()
      today.setHours(0, 0, 0, 0) // Reset time part to compare dates only

      const startDate = new Date(formData.start_date)
      const endDate = new Date(formData.end_date)

      if (startDate > today || endDate > today) {
        await Swal.fire({
          title: 'Invalid Date',
          text: 'Sick Leave cannot be requested for future dates',
          icon: 'error',
          confirmButtonText: 'OK'
        })
        return
      }
    }

    if (!formData.start_date || !formData.end_date) {
      await Swal.fire({
        title: 'Error',
        text: 'Please select start and end dates',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!formData.reason.trim()) {
      await Swal.fire({
        title: 'Error',
        text: 'Please provide a reason for leave',
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    if (hasInsufficientBalance) {
      await Swal.fire({
        title: 'Insufficient Balance',
        text: `You don't have enough leave balance. Available: ${availableDays} days, Required: ${totalDays} days`,
        icon: 'error',
        confirmButtonText: 'OK'
      })
      return
    }

    setSubmitting(true)
    try {
      const requestService = new LeaveRequestService(profile)
      const response = await requestService.applyLeave(profile.id, formData)

      if (response.success) {
        await Swal.fire({
          title: 'Success',
          text: response.message,
          icon: 'success',
          confirmButtonText: 'OK'
        })
        // Reset form
        setFormData({
          leave_type_id: '',
          start_date: '',
          end_date: '',
          reason: ''
        })
        setAvailableDays(null)
        // Navigate to balance page or requests page
        navigate('/hrms/leaves/balance')
      } else {
        await Swal.fire({
          title: 'Error',
          text: response.message,
          icon: 'error',
          confirmButtonText: 'OK'
        })
      }
    } catch (error) {
      console.error('Error applying for leave:', error)
      await Swal.fire({
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to apply for leave',
        icon: 'error',
        confirmButtonText: 'OK'
      })
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading leave application...</p>
        </div>
      </div>
    )
  }

  // Filter leave types based on probation status
  const visibleLeaveTypes = leaveTypes.filter(type => {
    // Check if user is on probation
    const isProbation = profile?.preferences && (profile.preferences as Record<string, unknown>).is_probation;

    if (isProbation) {
      // If on probation, only show Emergency Leave
      return type.name.toLowerCase().includes('emergency');
    }

    // Otherwise show all leaves
    return true;
  });

  return (
    <RoleGuard allowedRoles={['agent', 'manager', 'hr', 'organization', 'administrator']}>
      <div className="mx-auto w-full max-w-7xl p-6">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-calendar-plus text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Apply for Leave</h1>
              <p className="text-neutral-600 text-lg">Submit a new leave request</p>
            </div>
          </div>
          <button
            onClick={() => navigate('/hrms/leaves/balance')}
            className="px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors cursor-pointer flex items-center"
          >
            <i className="fas fa-chart-pie mr-2"></i>
            View Balance
          </button>
        </div>

        {/* Application Form */}
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border max-w-2xl">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Leave Type */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Leave Type <span className="text-error">*</span>
              </label>
              <select
                value={formData.leave_type_id}
                onChange={(e) => setFormData({ ...formData, leave_type_id: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                required
              >
                <option value="">Select leave type</option>
                {visibleLeaveTypes.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name} (Max: {type.max_days_per_year} days/year)
                  </option>
                ))}
              </select>
              {leaveTypes.length === 0 && (
                <p className="text-xs text-neutral-500 mt-1">
                  No leave types available. Please contact your HR administrator.
                </p>
              )}
            </div>

            {/* Available Balance Display */}
            {formData.leave_type_id && availableDays !== null && (
              <div className={`p-4 rounded-lg border ${hasInsufficientBalance ? 'bg-error/10 border-error/20' : 'bg-info/10 border-info/20'
                }`}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-neutral-700">Available Balance:</span>
                  <span className={`text-lg font-bold ${hasInsufficientBalance ? 'text-error' : 'text-info'
                    }`}>
                    {availableDays} {availableDays === 1 ? 'day' : 'days'}
                  </span>
                </div>
                {totalDays > 0 && (
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-neutral-600">Requested:</span>
                    <span className="font-medium">{totalDays} {totalDays === 1 ? 'day' : 'days'}</span>
                  </div>
                )}
                {hasInsufficientBalance && (
                  <p className="text-xs text-error mt-2">
                    <i className="fas fa-exclamation-triangle mr-1"></i>
                    You don't have enough leave balance for this request
                  </p>
                )}
              </div>
            )}

            {/* Date Range */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Start Date <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={formData.start_date}
                  onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                  min={new Date().toISOString().split('T')[0]}
                  max={getMaxDate()}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  End Date <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={formData.end_date}
                  onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                  min={formData.start_date || new Date().toISOString().split('T')[0]}
                  max={getMaxDate()}
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  required
                />
              </div>
            </div>

            {/* Total Days Display */}
            {totalDays > 0 && (
              <div className="p-3 bg-primary/10 rounded-lg">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-neutral-700">Total Days:</span>
                  <span className="text-lg font-bold text-primary">{totalDays} {totalDays === 1 ? 'day' : 'days'}</span>
                </div>
              </div>
            )}

            {/* Working Days Notification */}
            {employeePlan && totalDays > 0 && (() => {
              const calendarDays = calculateCalendarDays()
              const nonWorkingDays = calendarDays - totalDays
              if (nonWorkingDays <= 0) return null
              const workingDayNames = employeePlan.working_days
                .slice()
                .sort((a, b) => a - b)
                .map(d => DAY_LABELS[d])
                .join(', ')

              return (
                <div className="p-4 rounded-lg border bg-info/5 border-info/20">
                  <div className="flex items-start gap-2">
                    <i className="fas fa-info-circle text-info mt-0.5 flex-shrink-0"></i>
                    <div className="text-sm text-neutral-700">
                      <p className="font-medium text-info mb-1">Working Days Notice</p>
                      <p>Your working days are <strong>{workingDayNames}</strong>. Leaves are applicable only on working days.</p>
                      <p className="mt-1 text-neutral-500">
                        {nonWorkingDays} non-working day{nonWorkingDays !== 1 ? 's' : ''} in this range will not be deducted.
                      </p>
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* Reason */}
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Reason <span className="text-error">*</span>
              </label>
              <textarea
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                placeholder="Enter reason for leave..."
                rows={4}
                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                required
              />
            </div>

            {/* Submit Button */}
            <div className="flex justify-end gap-3 pt-4 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => navigate('/hrms/leaves/balance')}
                className="px-4 py-2 border border-neutral-300 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!isFormValid() || submitting}
                className={`px-4 py-2 rounded-lg transition-colors ${!isFormValid() || submitting
                  ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed'
                  : 'bg-primary text-white hover:bg-primary/90 cursor-pointer'
                  }`}
                title={!formData.reason.trim() ? 'Please provide a reason for leave' : ''}
              >
                {submitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin mr-2"></i>
                    Submitting...
                  </>
                ) : (
                  <>
                    <i className="fas fa-paper-plane mr-2"></i>
                    Submit Request
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </RoleGuard>
  )
}

