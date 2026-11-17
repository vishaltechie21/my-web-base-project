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
import { PageHeader } from '@shared/components/ui/PageHeader'
import { FormField } from '@shared/components/ui/FormField'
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
    <div className="mx-auto w-full max-w-7xl pb-6 pt-2">
      <PageHeader
        title="Create Offboarding"
        subtitle="Plan exit workflow and assign ownership"
        icon="fa-solid fa-user-minus"
        breadcrumbs={[
          { label: 'Workforce', href: '/hrms' },
          { label: 'Offboarding', href: '/hrms/offboarding' },
          { label: 'Create' }
        ]}
        actions={
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/offboarding')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 bg-white hover:bg-neutral-50 border border-neutral-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <i className="fas fa-arrow-left text-xs"></i>
            <span>Back to Offboarding</span>
          </button>
        }
      />

      {error && (
        <div className="mb-3.5 rounded-lg border border-error/20 bg-error/10 px-3 py-2 text-xs text-error">
          <i className="fas fa-exclamation-circle mr-1.5" aria-hidden="true"></i>
          {error}
        </div>
      )}

      {(showNoEmployees || showNoChecklists) && (
        <div className="mb-3.5 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2 text-xs text-warning">
          <i className="fas fa-info-circle mr-1.5" aria-hidden="true"></i>
          {showNoEmployees
            ? 'No eligible employees found for offboarding.'
            : 'No offboarding checklists available. Please create one first.'}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-neutral-200/80 rounded-xl shadow-2xs p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="sm:col-span-2 lg:col-span-3">
            <FormField label="Employee" required>
              <select
                value={formData.userId}
                onChange={(event) => setFormData((prev) => ({ ...prev, userId: event.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 text-neutral-900 bg-white shadow-2xs cursor-pointer"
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
            </FormField>
            {selectedEmployee && (
              <div className="mt-2 rounded-lg border border-neutral-200 bg-neutral-50 p-2.5 text-xs text-neutral-700 min-w-0">
                <p className="font-semibold text-neutral-900 break-words">{selectedEmployee.name}</p>
                <p className="text-neutral-600 text-xs break-all">{selectedEmployee.email}</p>
                <p className="text-neutral-500 text-[11px] mt-0.5 break-words">
                  {selectedEmployee.designation || 'Role N/A'} • {selectedEmployee.department || 'Department N/A'}
                </p>
              </div>
            )}
          </div>

          <div>
            <FormField label="Exit Date" required>
              <input
                type="date"
                value={formData.exitDate}
                onChange={(event) => setFormData((prev) => ({ ...prev, exitDate: event.target.value }))}
                className="w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 text-neutral-900 shadow-2xs"
                required
              />
            </FormField>
          </div>

          <div>
            <FormField label="Offboarding Checklist" required>
              <select
                value={formData.checklistTemplateId}
                onChange={(event) => setFormData((prev) => ({ ...prev, checklistTemplateId: event.target.value }))}
                className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 text-neutral-900 bg-white shadow-2xs cursor-pointer"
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
            </FormField>
          </div>

          <div>
            <FormField label="Assigned HR" required>
              {profile.role === 'hr' ? (
                <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-xs text-neutral-800 min-w-0">
                  <p className="font-medium text-neutral-900 truncate">{profile.name} (HR)</p>
                </div>
              ) : (
                <select
                  value={formData.assignedHrId}
                  onChange={(event) => setFormData((prev) => ({ ...prev, assignedHrId: event.target.value }))}
                  className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 text-neutral-900 bg-white shadow-2xs cursor-pointer"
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
            </FormField>
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <FormField
              label="Exit Reason"
              required
              hint={`Letters, numbers, spaces, commas, periods, hyphens, and slashes only — max ${EXIT_REASON_MAX_LENGTH} characters (${formData.exitReason.length}/${EXIT_REASON_MAX_LENGTH})`}
            >
              <textarea
                value={formData.exitReason}
                onChange={(event) => {
                  const lines = event.target.value.split('\n')
                  const sanitizedLines = lines.map(line => line.replace(/[^A-Za-z0-9\s,.-]/g, ''))
                  const value = sanitizedLines.join('\n').slice(0, EXIT_REASON_MAX_LENGTH)
                  setFormData((prev) => ({ ...prev, exitReason: value }))
                }}
                rows={2}
                className="resize-none w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 text-neutral-900 shadow-2xs"
                placeholder="Describe the reason for exit..."
                required
              />
            </FormField>
          </div>
        </div>

        <div className="border-t border-neutral-200/80 pt-3.5 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/offboarding')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 shadow-2xs transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting || showNoEmployees || showNoChecklists}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-5 py-2 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <i className="fas fa-spinner fa-spin mr-1" aria-hidden="true"></i>
                Creating...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-1" aria-hidden="true"></i>
                Create Offboarding
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

