import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization'
import { EmployeeService } from '@shared/api/employeeService'
import { OnboardingService } from '@hrms/onboarding/api/onboardingService'
import { OffboardingService, type CreateOffboardingRequest } from '@hrms/offboarding/api/offboardingService'
import { HrManagementService, type HrUser } from '@shared/api/hrManagementService'
import type { CrmUserProfile } from '@shared/types/user'
import type { OffboardingChecklist } from '@hrms/types'
import Loader from '@shared/components/Loader'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'

type SelectableEmployee = CrmUserProfile & {
  department?: string | null
  designation?: string | null
}

export default function CreateOffboarding() {
  const { data: profile } = useProfile()
  const { organizationId } = useHRMSOrganization()
  const navigate = useNavigate()
  const [employees, setEmployees] = useState<SelectableEmployee[]>([])
  const [checklists, setChecklists] = useState<OffboardingChecklist[]>([])
  const [hrManagers, setHrManagers] = useState<HrUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const EXIT_REASON_MAX_LENGTH = 100
  const [formData, setFormData] = useState<CreateOffboardingRequest>({
    userId: '',
    checklistTemplateId: '',
    exitDate: '',
    exitReason: '',
    assignedHrId: ''
  })

  const canAccess = profile ? ['administrator', 'organization', 'hr'].includes(profile.role) : false

  useEffect(() => {
    if (!profile || !canAccess) {
      return
    }

    const loadFormData = async () => {
      setLoading(true)
      setError(null)
      try {
        // For administrators, use selected organizationId; for others, use profile's organization_id
        const effectiveOrgId = profile.role === 'administrator' 
          ? (organizationId || null)
          : (profile.organization_id || profile.id)

        if (!effectiveOrgId && profile.role === 'administrator') {
          setError('Please select an organization first')
          setLoading(false)
          return
        }

        if (!effectiveOrgId) {
          setError('Organization ID is required')
          setLoading(false)
          return
        }

        const employeeService = new EmployeeService(profile)
        const onboardingService = new OnboardingService(profile)

        let employeeList = await employeeService.getEmployeesByOrganization(effectiveOrgId)
        employeeList = employeeList.filter((emp) => emp.status === 'active')
        if (profile.role === 'hr') {
          employeeList = employeeList.filter((emp) => emp.hr_manager_id === profile.id)
        }
        setEmployees(employeeList)

        const checklistTemplates = await onboardingService.getOffboardingChecklists(effectiveOrgId)
        setChecklists(checklistTemplates)

        if (profile.role === 'organization' || profile.role === 'administrator') {
          const hrList = await HrManagementService.getHrUsers()
          setHrManagers(hrList)
        } else {
          setHrManagers([
            {
              id: profile.id,
              name: profile.name ?? 'HR Executive',
              email: profile.email ?? '',
              role: 'hr',
              status: 'active',
              organization_id: effectiveOrgId,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }
          ])

          setFormData((prev) => ({
            ...prev,
            assignedHrId: profile.id
          }))
        }
      } catch (err) {
        console.error('Error loading offboarding form:', err)
        setError(err instanceof Error ? err.message : 'Failed to load form data')
      } finally {
        setLoading(false)
      }
    }

    loadFormData()
  }, [profile, canAccess, organizationId])

  const selectedEmployee = useMemo(
    () => employees.find((emp) => emp.id === formData.userId),
    [employees, formData.userId]
  )

  const showNoEmployees = employees.length === 0
  const showNoChecklists = checklists.length === 0

  // Track if form has any data
  const hasFormData = useMemo(() => {
    return formData.userId.trim().length > 0 ||
      formData.checklistTemplateId.trim().length > 0 ||
      formData.exitDate.trim().length > 0 ||
      formData.exitReason.trim().length > 0 ||
      (formData.assignedHrId?.trim().length ?? 0) > 0
  }, [formData])

  const { attemptNavigation } = useNavigationGuard('Please save or cancel the offboarding before navigating away.')

  useUnsavedChangesPrompt({
    active: hasFormData && !submitting && canAccess,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Changes',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async () => {
      // Trigger form submission
      const formElement = document.querySelector('form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      return false // Prevent navigation until form is submitted
    },
    onDeny: async (to, options) => {
      // Reset form and navigate
      setFormData({
        userId: '',
        checklistTemplateId: '',
        exitDate: '',
        exitReason: '',
        assignedHrId: ''
      })
      setError(null)
      const targetPath = typeof to === 'string' ? to : '/hrms/offboarding'
      navigate(targetPath, options)
      return false
    },
    beforeUnload: true
  })

  // Early returns AFTER all hooks
  if (!profile || !canAccess) {
    return (
      <div className="mx-auto w-full max-w-7xl py-12 text-center">
        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
          <i className="fas fa-ban text-error text-2xl" aria-hidden="true"></i>
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
        <p className="text-sm sm:text-base text-neutral-600">Only Administrator, Organization, and HR roles can create offboarding.</p>
      </div>
    )
  }

  if (loading) {
    return <Loader />
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)

    if (showNoEmployees || showNoChecklists) {
      setError('Employees and checklists are required to create offboarding')
      return
    }

    if (!formData.userId || !formData.checklistTemplateId || !formData.exitDate || !formData.exitReason) {
      setError('Please fill all required fields')
      return
    }

    if (profile.role === 'organization' && !formData.assignedHrId) {
      setError('Please assign an HR manager')
      return
    }

    setSubmitting(true)
    try {
      const result = await OffboardingService.createOffboarding(formData)
      navigate(`/hrms/offboarding/${result.id}`, {
        state: { message: 'Offboarding created successfully' }
      })
    } catch (err) {
      console.error('Error creating offboarding:', err)
      setError(err instanceof Error ? err.message : 'Failed to create offboarding')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl pb-6 pt-2 sm:pt-4">
      <div className="mb-5 sm:mb-8 flex items-center gap-3">
        <button
          type="button"
          onClick={() => void attemptNavigation('/hrms/offboarding')}
          aria-label="Back to Offboarding"
          className="h-10 w-10 rounded-lg border border-neutral-200 bg-white flex items-center justify-center text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 shrink-0 cursor-pointer"
        >
          <i className="fas fa-arrow-left text-base" aria-hidden="true"></i>
        </button>
        <div className="hidden sm:flex w-11 h-11 bg-primary rounded-xl items-center justify-center shadow-sm shrink-0">
          <i className="fas fa-user-minus text-white text-lg" aria-hidden="true"></i>
        </div>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-3xl lg:text-4xl font-bold text-neutral-800 truncate">Create Offboarding</h1>
          <p className="text-neutral-600 text-sm sm:text-base mt-0.5">Plan exit workflow and assign ownership</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 sm:mb-6 rounded-lg border border-error/20 bg-error/10 px-4 py-3 text-sm text-error">
          <i className="fas fa-exclamation-circle mr-2" aria-hidden="true"></i>
          {error}
        </div>
      )}

      {(showNoEmployees || showNoChecklists) && (
        <div className="mb-4 sm:mb-6 rounded-lg border border-warning/20 bg-warning/10 px-4 py-3 text-sm text-warning">
          <i className="fas fa-info-circle mr-2" aria-hidden="true"></i>
          {showNoEmployees
            ? 'No eligible employees found for offboarding.'
            : 'No offboarding checklists available. Please create one first.'}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-background-secondary border border-neutral-200 rounded-xl shadow-sm p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-neutral-700 mb-1.5 sm:mb-2">
              Employee <span className="text-error">*</span>
            </label>
            <select
              value={formData.userId}
              onChange={(event) => setFormData((prev) => ({ ...prev, userId: event.target.value }))}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 sm:px-4 sm:py-3 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900 bg-white"
              required
              disabled={showNoEmployees}
            >
              <option value="">Select employee</option>
              {employees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {employee.name} • {employee.designation || 'Role N/A'} ({employee.department || 'Department N/A'})
                </option>
              ))}
            </select>
            {selectedEmployee && (
              <div className="mt-3 rounded-lg border border-neutral-200 bg-neutral-50 p-3 sm:p-4 text-sm text-neutral-700 min-w-0">
                <p className="font-medium text-neutral-900 break-words">{selectedEmployee.name}</p>
                <p className="text-neutral-600 text-xs sm:text-sm break-all">{selectedEmployee.email}</p>
                <p className="text-neutral-600 text-xs sm:text-sm mt-0.5 break-words">
                  {selectedEmployee.designation || 'Role N/A'} • {selectedEmployee.department || 'Department N/A'}
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1.5 sm:mb-2">
              Exit Date <span className="text-error">*</span>
            </label>
            <input
              type="date"
              value={formData.exitDate}
              onChange={(event) => setFormData((prev) => ({ ...prev, exitDate: event.target.value }))}
              className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 sm:px-4 sm:py-3 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-1.5 sm:mb-2">
              Offboarding Checklist <span className="text-error">*</span>
            </label>
            <select
              value={formData.checklistTemplateId}
              onChange={(event) => setFormData((prev) => ({ ...prev, checklistTemplateId: event.target.value }))}
              className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 sm:px-4 sm:py-3 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900 bg-white"
              required
              disabled={showNoChecklists}
            >
              <option value="">Select checklist</option>
              {checklists.map((checklist) => (
                <option key={checklist.id} value={checklist.id}>
                  {checklist.name} ({checklist.items.length} items){checklist.is_default ? ' • Default' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-neutral-700 mb-1.5 sm:mb-2">
              Exit Reason <span className="text-error">*</span>
            </label>
            <textarea
              value={formData.exitReason}
              onChange={(event) => {
                // Allow alphanumeric, spaces, commas, periods, hyphens, and newlines
                // Split by newlines, sanitize each line, then rejoin
                const lines = event.target.value.split('\n')
                const sanitizedLines = lines.map(line => line.replace(/[^A-Za-z0-9\s,.-]/g, ''))
                const value = sanitizedLines.join('\n').slice(0, EXIT_REASON_MAX_LENGTH)
                setFormData((prev) => ({ ...prev, exitReason: value }))
              }}
              rows={4}
              className="resize-none w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 sm:px-4 sm:py-3 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900"
              placeholder="Describe the reason for exit..."
              required
            />
            <p className="text-xs text-neutral-500 mt-1">
              Letters, numbers, spaces, commas, periods, hyphens, and slashes only — max {EXIT_REASON_MAX_LENGTH} characters.
              ({formData.exitReason.length}/{EXIT_REASON_MAX_LENGTH})
            </p>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-neutral-700 mb-1.5 sm:mb-2">
              Assigned HR <span className="text-error">*</span>
            </label>
            {profile.role === 'hr' ? (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 sm:p-4 text-neutral-800 min-w-0">
                <p className="font-semibold text-sm sm:text-base break-words">{profile.name}</p>
                <p className="text-xs sm:text-sm text-neutral-600 break-all">{profile.email}</p>
                <p className="text-xs sm:text-sm text-neutral-500 mt-1.5">
                  HR assignments are locked because you are creating this offboarding as the assigned HR.
                </p>
              </div>
            ) : (
              <select
                value={formData.assignedHrId}
                onChange={(event) => setFormData((prev) => ({ ...prev, assignedHrId: event.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2.5 sm:px-4 sm:py-3 text-base sm:text-sm focus:ring-2 focus:ring-primary outline-none text-neutral-900 bg-white"
                required
              >
                <option value="">Select HR manager</option>
                {hrManagers.map((hr) => (
                  <option key={hr.id} value={hr.id}>
                    {hr.name} ({hr.email})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="mt-6 sm:mt-8 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/offboarding')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-neutral-300 px-6 py-2.5 sm:py-3 text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || showNoEmployees || showNoChecklists}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2.5 sm:py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <i className="fas fa-spinner fa-spin" aria-hidden="true"></i>
                Creating...
              </>
            ) : (
              <>
                <i className="fas fa-check" aria-hidden="true"></i>
                Create Offboarding
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

