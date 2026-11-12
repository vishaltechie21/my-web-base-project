import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { OnboardingManagementService } from '@hrms/onboarding/api/onboardingManagementService'
import { HrManagementService } from '@shared/api/hrManagementService'
import { DepartmentService } from '@hrms/departments/api/departmentService'
import { supabase } from '@core/supabase/client'
import type { HrUser } from '@shared/api/hrManagementService'
import type { CreateOnboardingData, EmploymentType, OnboardingSource } from '@hrms/types'
import {
  sanitizeAlphabeticInput,
  validateInputLength,
  MAX_NAME_LENGTH,
  MAX_ADDRESS_LENGTH
} from '@shared/utils/inputSanitizers'
import Loader from '@shared/components/Loader'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'

const PHONE_LENGTH = 10
const AADHAAR_LENGTH = 12
const PAN_LENGTH = 10
const BANK_ACCOUNT_MAX_LENGTH = 30
const CONTACT_NAME_MAX_LENGTH = 30

type ManagerOption = {
  id: string
  name: string
  email: string
}

interface Department {
  id: string
  name: string
  is_active: boolean
}

type OnboardingForm = CreateOnboardingData & { resume?: File }

const EMPTY_FORM: OnboardingForm = {
  employee_id: '',
  name: '',
  email: '',
  phone: '',
  department: '',
  employment_type: 'full_time',
  salary: undefined,
  hr_manager_id: '',
  reporting_manager_id: '',
  date_of_joining: '',
  date_of_birth: '',
  address: '',
  aadhaar: '',
  pan: '',
  bank_account: '',
  bank_ifsc: '',
  emergency_contact_name: '',
  emergency_contact_phone: '',
  emergency_contact_relation: '',
  source: 'portal',
  role: 'agent',
  profile_type: undefined,
  is_probation: false
}

/* ============================================================================
 * Styles & helpers
 * ========================================================================== */

// text-base on mobile stops iOS from zooming into the field on focus
const inputClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-800 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:px-4 sm:text-sm'

const hintClass = 'mt-1 text-xs text-neutral-500'

/** Today in the user's local timezone as YYYY-MM-DD (toISOString is UTC and can be off by a day in IST). */
const getLocalIsoDate = () => {
  const now = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
}

/* ============================================================================
 * Reusable UI pieces
 * ========================================================================== */

function Field({
  label,
  required,
  hint,
  fullWidth,
  children
}: {
  label: string
  required?: boolean
  hint?: React.ReactNode
  fullWidth?: boolean
  children: React.ReactNode
}) {
  return (
    <div className={`min-w-0 ${fullWidth ? 'md:col-span-2' : ''}`}>
      <label className="mb-1.5 block text-sm font-medium text-neutral-700">
        {label} {required && <span className="text-error">*</span>}
      </label>
      {children}
      {hint}
    </div>
  )
}

function Section({
  title,
  icon,
  children
}: {
  title: string
  icon: string
  children: React.ReactNode
}) {
  return (
    <section className="border-b border-neutral-200 pb-6 last:border-b-0 last:pb-0">
      <h2 className="mb-4 flex items-center text-base font-semibold text-neutral-900 sm:text-lg">
        <i className={`fas ${icon} mr-2 w-5 text-neutral-600`}></i>
        {title}
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">{children}</div>
    </section>
  )
}

/* ============================================================================
 * Page
 * ========================================================================== */

export default function CreateOnboarding() {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hrManagers, setHrManagers] = useState<HrUser[]>([])
  const [managers, setManagers] = useState<ManagerOption[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  // Values filled in automatically on load; they must not count as "unsaved changes"
  const [autoDefaults, setAutoDefaults] = useState<{ employee_id: string; hr_manager_id: string }>({
    employee_id: '',
    hr_manager_id: ''
  })
  const addressLimitMessage = `Address cannot exceed ${MAX_ADDRESS_LENGTH} characters`

  // Today in YYYY-MM-DD format (local time) for date validation and max attribute
  const todayIsoDate = getLocalIsoDate()

  const [formData, setFormData] = useState<OnboardingForm>({ ...EMPTY_FORM })

  /* ----------------------------- Data loading ----------------------------- */

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const organizationId = profile.organization_id || profile.id

        const service = new OnboardingManagementService(profile)

        const hrPromise =
          profile.role === 'organization'
            ? HrManagementService.getHrUsers()
            : Promise.resolve(
                profile.role === 'hr'
                  ? [
                      {
                        id: profile.id,
                        name: profile.name ?? 'HR Executive',
                        email: profile.email ?? '',
                        role: 'hr' as const,
                        status: 'active' as const,
                        organization_id: organizationId,
                        created_at: new Date().toISOString(),
                        updated_at: new Date().toISOString()
                      }
                    ]
                  : []
              )

        const managersPromise = supabase
          .from('users')
          .select('id, name, email')
          .eq('organization_id', organizationId)
          .order('name')

        const deptsPromise = DepartmentService.listDepartments()
        const nextIdPromise = service.getNextEmployeeId(organizationId)

        const [hrList, managersRes, deptsRes, nextId] = await Promise.all([
          hrPromise,
          managersPromise,
          deptsPromise,
          nextIdPromise
        ])

        setHrManagers(hrList)

        if (managersRes.data) {
          const managerOptions: ManagerOption[] = managersRes.data.map((manager) => ({
            id: String(manager.id),
            name: String(manager.name ?? ''),
            email: String(manager.email ?? '')
          }))
          setManagers(managerOptions)
        } else {
          setManagers([])
        }

        const normalizedDepartments: Department[] = (deptsRes || []).map((dept: Department) => ({
          id: String(dept.id),
          name: String(dept.name ?? ''),
          is_active: dept.is_active ?? false
        }))
        setDepartments(normalizedDepartments)

        const autoHrId = profile.role === 'hr' && hrList.length > 0 ? hrList[0].id : ''
        setAutoDefaults({ employee_id: nextId, hr_manager_id: autoHrId })

        setFormData((prev) => ({
          ...prev,
          employee_id: nextId,
          hr_manager_id: autoHrId || prev.hr_manager_id
        }))
      } catch (err) {
        console.error('Error loading form data:', err)
        setError('Failed to load form data')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [profile])

  // Pre-fill form data from recruitment query params ("Promote to Onboarding" flow)
  useEffect(() => {
    const fromRecruitment = searchParams.get('from_recruitment')
    if (!fromRecruitment) return

    setFormData((prev) => ({
      ...prev,
      name: searchParams.get('name') || prev.name,
      email: searchParams.get('email') || prev.email,
      phone: searchParams.get('phone')?.replace(/\D/g, '').slice(0, PHONE_LENGTH) || prev.phone,
      date_of_joining: searchParams.get('date_of_joining') || prev.date_of_joining,
      hr_manager_id: searchParams.get('hr_manager_id') || prev.hr_manager_id,
      source: 'portal' as OnboardingSource
    }))
  }, [searchParams])

  /* ----------------------------- Unsaved changes ----------------------------- */

  // Track if the user has entered anything (ignoring defaults and auto-filled values)
  const hasFormData = useMemo(() => {
    return Object.entries(formData).some(([key, value]) => {
      if (key === 'employment_type' && value === 'full_time') return false
      if (key === 'source' && value === 'portal') return false
      if (key === 'role' && value === 'agent') return false
      if (key === 'employee_id' && value === autoDefaults.employee_id) return false
      if (key === 'hr_manager_id' && value === autoDefaults.hr_manager_id) return false

      if (value === null || value === undefined) return false
      if (typeof value === 'string' && value.trim().length > 0) return true
      if (typeof value === 'number' && value > 0) return true
      if (value instanceof File) return true
      return false
    })
  }, [formData, autoDefaults])

  const { attemptNavigation } = useNavigationGuard(
    'Please save or cancel the onboarding before navigating away.'
  )

  useUnsavedChangesPrompt({
    active: hasFormData && !submitting,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Changes',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async () => {
      const formElement = document.querySelector('form') as HTMLFormElement | null
      if (formElement) formElement.requestSubmit()
      return false // Prevent navigation until form is submitted
    },
    onDeny: async () => {
      setFormData({ ...EMPTY_FORM })
      setError(null)
      navigate('/hrms/onboarding')
      return false
    },
    beforeUnload: true
  })

  /* ----------------------------- Submit ----------------------------- */

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      if (!profile) throw new Error('User not authenticated')

      const isReportingManagerRequired =
        formData.role !== 'manager' &&
        ['administrator', 'organization', 'hr'].includes(profile?.role || '')
      if (
        !formData.name ||
        !formData.email ||
        !formData.department ||
        !formData.hr_manager_id ||
        !formData.date_of_joining ||
        (isReportingManagerRequired && !formData.reporting_manager_id)
      ) {
        throw new Error('Please fill all required fields')
      }

      // Date of Joining validation removed to allow past dates
      const today = new Date(todayIsoDate)
      today.setHours(0, 0, 0, 0)

      if (formData.date_of_birth) {
        const dob = new Date(formData.date_of_birth)
        dob.setHours(0, 0, 0, 0)
        if (dob >= today) throw new Error('Date of Birth must be in the past')
      }

      if (formData.phone && formData.phone.length !== PHONE_LENGTH) {
        throw new Error('Phone number must be exactly 10 digits')
      }

      if (formData.aadhaar && formData.aadhaar.length !== AADHAAR_LENGTH) {
        throw new Error('Aadhaar number must be exactly 12 digits')
      }

      if (formData.pan && formData.pan.length !== PAN_LENGTH) {
        throw new Error('PAN must be exactly 10 characters (letters and digits only)')
      }
      if (formData.pan && !/^[A-Z0-9]{10}$/.test(formData.pan)) {
        throw new Error('PAN must contain only uppercase letters and digits')
      }

      if (formData.bank_account && !/^\d+$/.test(formData.bank_account)) {
        throw new Error('Bank account number must contain only digits')
      }
      if (formData.bank_account && formData.bank_account.length > BANK_ACCOUNT_MAX_LENGTH) {
        throw new Error(`Bank account number must be at most ${BANK_ACCOUNT_MAX_LENGTH} digits`)
      }

      if (formData.emergency_contact_name && !/^[A-Za-z\s]+$/.test(formData.emergency_contact_name)) {
        throw new Error('Contact name must contain only letters')
      }
      if (
        formData.emergency_contact_name &&
        formData.emergency_contact_name.length > CONTACT_NAME_MAX_LENGTH
      ) {
        throw new Error(`Contact name must be at most ${CONTACT_NAME_MAX_LENGTH} characters`)
      }

      if (
        formData.emergency_contact_relation &&
        !/^[A-Za-z\s]+$/.test(formData.emergency_contact_relation)
      ) {
        throw new Error('Relation must contain only letters')
      }

      if (formData.role === 'other' && !formData.profile_type?.trim()) {
        throw new Error('Designation is required when role is "Other"')
      }

      const service = new OnboardingManagementService(profile)
      const result = await service.createOnboarding(formData)

      // If promoted from recruitment, mark the recruitment as onboarded
      const fromRecruitmentId = searchParams.get('from_recruitment')
      if (fromRecruitmentId) {
        try {
          await supabase
            .from('recruitment_applications')
            .update({ status: 'onboarded', updated_at: new Date().toISOString() })
            .eq('id', fromRecruitmentId)
        } catch (err) {
          console.error('Failed to update recruitment status to onboarded:', err)
        }
      }

      navigate(`/hrms/onboarding/${result.onboarding.id}`, {
        state: { message: 'Onboarding created successfully' }
      })
    } catch (err) {
      console.error('Error creating onboarding:', err)
      setError(err instanceof Error ? err.message : 'Failed to create onboarding')
      // Bring the error into view (it sits at the top of a long form on mobile)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setSubmitting(false)
    }
  }

  /* ----------------------------- Render ----------------------------- */

  if (profile && !['organization', 'hr', 'administrator'].includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:p-6">
        <div className="py-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error/10">
            <i className="fas fa-ban text-2xl text-error"></i>
          </div>
          <h2 className="mb-2 text-xl font-bold text-neutral-900 sm:text-2xl">Access Denied</h2>
          <p className="text-neutral-600">Only Organization, HR, and Administrators can create onboarding.</p>
        </div>
      </div>
    )
  }

  if (loading) return <Loader />

  const canEditReportingManager = ['administrator', 'organization', 'hr'].includes(profile?.role || '')

  return (
    <div className="mx-auto w-full max-w-7xl pb-6 pt-2 sm:pt-4">
      {/* Header */}
      <div className="mb-5 flex items-center gap-3 sm:mb-8 sm:gap-4">
        <button
          type="button"
          onClick={() => void attemptNavigation('/hrms/onboarding')}
          className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
          aria-label="Back to onboarding list"
        >
          <i className="fas fa-arrow-left text-lg"></i>
        </button>
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-primary shadow-lg sm:h-12 sm:w-12">
          <i className="fas fa-user-plus text-lg text-white sm:text-xl"></i>
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-neutral-800 sm:text-3xl lg:text-4xl">
            Create New Onboarding
          </h1>
          <p className="mt-0.5 text-sm text-neutral-600 sm:text-base lg:text-lg">
            Fill employee profile and start onboarding process
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error sm:mb-6 sm:p-4 sm:text-base">
          <i className="fas fa-exclamation-circle mt-0.5"></i>
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {searchParams.get('from_recruitment') && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 sm:mb-6 sm:items-center sm:p-4">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100">
            <i className="fas fa-user-check text-emerald-600"></i>
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-emerald-800">
              <i className="fas fa-arrow-circle-up mr-1.5"></i>
              Promoted from Recruitment
            </p>
            <p className="mt-0.5 text-xs text-emerald-600">
              Candidate details have been pre-filled from the recruitment phase. Please review and complete the
              remaining fields.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-xl border bg-background-secondary p-4 shadow-lg sm:p-6"
      >
        {/* ---------------- Basic information ---------------- */}
        <Section title="Basic Information" icon="fa-user">
          <Field label="Employee ID" hint={<p className={hintClass}>Leave blank to auto-generate</p>}>
            <input
              type="text"
              value={formData.employee_id || ''}
              onChange={(e) => {
                const value = e.target.value.trim().toUpperCase()
                setFormData({ ...formData, employee_id: value })
              }}
              className={`${inputClass} uppercase`}
              placeholder="EMP-YYYYMMDD-XXX"
            />
          </Field>

          <Field
            label="Name"
            required
            hint={
              <p className={hintClass}>
                Only letters and spaces allowed, up to {MAX_NAME_LENGTH} characters
              </p>
            }
          >
            <input
              type="text"
              value={formData.name}
              onChange={(e) => {
                const value = sanitizeAlphabeticInput(e.target.value)
                setFormData({ ...formData, name: value })
              }}
              maxLength={MAX_NAME_LENGTH}
              className={inputClass}
              autoComplete="off"
              required
            />
          </Field>

          <Field label="Email" required hint={<p className={hintClass}>Enter a valid email address</p>}>
            <input
              type="email"
              inputMode="email"
              value={formData.email}
              onChange={(e) => {
                const value = e.target.value.trim()
                setFormData({ ...formData, email: value })
              }}
              onBlur={(e) => {
                const value = e.target.value.trim()
                if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
                  setError('Please enter a valid email address')
                } else {
                  setError(null)
                }
              }}
              className={inputClass}
              required
            />
          </Field>

          <Field label="Phone" hint={<p className={hintClass}>Indian mobile format, 10 digits only</p>}>
            <div className="flex rounded-lg border border-neutral-300 bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
              <span className="inline-flex items-center border-r border-neutral-300 bg-neutral-50 px-3 text-sm text-neutral-600">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={PHONE_LENGTH}
                value={formData.phone}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, PHONE_LENGTH)
                  setFormData({ ...formData, phone: digits })
                }}
                className="min-w-0 flex-1 rounded-r-lg bg-white px-3 py-2.5 text-base focus:outline-none sm:px-4 sm:text-sm"
                placeholder="9876543210"
              />
            </div>
          </Field>

          <Field label="Date of Birth" hint={<p className={hintClass}>Optional; must be a past date</p>}>
            <input
              type="date"
              value={formData.date_of_birth || ''}
              max={todayIsoDate}
              onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
              className={inputClass}
            />
          </Field>

          <Field label="Source">
            <select
              value={formData.source}
              onChange={(e) => setFormData({ ...formData, source: e.target.value as OnboardingSource })}
              className={inputClass}
            >
              <option value="portal">Portal</option>
              <option value="walk-in">Walk-in</option>
              <option value="referral">Referral</option>
            </select>
          </Field>
        </Section>

        {/* ---------------- Employment details ---------------- */}
        <Section title="Employment Details" icon="fa-briefcase">
          <Field label="Department" required>
            <select
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              className={inputClass}
              required
            >
              <option value="">Select Department</option>
              {departments.map((dept) => (
                <option key={dept.name} value={dept.name}>
                  {dept.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Employment Type" required>
            <select
              value={formData.employment_type}
              onChange={(e) =>
                setFormData({ ...formData, employment_type: e.target.value as EmploymentType })
              }
              className={inputClass}
              required
            >
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
              <option value="intern">Intern</option>
            </select>
          </Field>

          <Field
            label="Probation Status"
            hint={<p className={hintClass}>Probation employees typically have restricted leave access</p>}
          >
            <select
              value={formData.is_probation ? 'probation' : 'regular'}
              onChange={(e) => setFormData({ ...formData, is_probation: e.target.value === 'probation' })}
              className={`${inputClass} cursor-pointer`}
            >
              <option value="regular">Regular Employee</option>
              <option value="probation">Probation Period</option>
            </select>
          </Field>

          <Field label="Role" required>
            <select
              value={formData.role}
              onChange={(e) => {
                const newRole = e.target.value as 'agent' | 'manager' | 'other'
                setFormData({
                  ...formData,
                  role: newRole,
                  profile_type: newRole === 'other' ? formData.profile_type : undefined,
                  reporting_manager_id: newRole === 'manager' ? '' : formData.reporting_manager_id
                })
              }}
              className={inputClass}
              required
            >
              <option value="agent">Agent</option>
              <option value="manager">Manager</option>
              <option value="other">Other</option>
            </select>
          </Field>

          {formData.role === 'other' && (
            <Field
              label="Designation"
              required
              hint={<p className={hintClass}>Only letters allowed (e.g. Site Manager, Engineer)</p>}
            >
              <input
                type="text"
                value={formData.profile_type || ''}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^A-Za-z\s]/g, '')
                  setFormData({ ...formData, profile_type: value })
                  setError(null)
                }}
                className={inputClass}
                placeholder="Enter Designation"
                required
              />
            </Field>
          )}

          <Field label="Salary" hint={<p className={hintClass}>Enter a positive number (no negative values)</p>}>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={formData.salary || ''}
              onChange={(e) => {
                const value = e.target.value
                if (value === '') {
                  setFormData({ ...formData, salary: undefined })
                } else {
                  const numValue = parseFloat(value)
                  if (numValue >= 0) setFormData({ ...formData, salary: numValue })
                }
              }}
              className={inputClass}
            />
          </Field>

          <Field label="Date of Joining" required>
            <input
              type="date"
              value={formData.date_of_joining}
              onChange={(e) => setFormData({ ...formData, date_of_joining: e.target.value })}
              className={inputClass}
              required
            />
          </Field>
        </Section>

        {/* ---------------- Assignments ---------------- */}
        <Section title="Assignments" icon="fa-users">
          <Field label="HR Manager" required>
            <select
              value={formData.hr_manager_id}
              onChange={(e) => setFormData({ ...formData, hr_manager_id: e.target.value })}
              className={inputClass}
              required
            >
              <option value="">Select HR Manager</option>
              {hrManagers.map((hr) => (
                <option key={hr.id} value={hr.id}>
                  {hr.name} ({hr.email})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Reporting Manager" required={formData.role !== 'manager'}>
            <select
              value={formData.reporting_manager_id || ''}
              onChange={(e) =>
                setFormData({ ...formData, reporting_manager_id: e.target.value || undefined })
              }
              disabled={formData.role === 'manager' || !canEditReportingManager}
              required={formData.role !== 'manager' && canEditReportingManager}
              className={`${inputClass} disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:opacity-50`}
            >
              <option value="">{formData.role === 'manager' ? 'N/A' : 'Select Reporting Manager'}</option>
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>
                  {manager.name} ({manager.email})
                </option>
              ))}
            </select>
          </Field>
        </Section>

        {/* ---------------- Personal information ---------------- */}
        <Section title="Personal Information" icon="fa-id-card">
          <Field
            label="Address"
            fullWidth
            hint={
              <>
                <p className={hintClass}>Letters, numbers, spaces, commas, periods and hyphens only</p>
                <p className="mt-1 text-xs text-error">
                  Max {MAX_ADDRESS_LENGTH} characters ({(formData.address || '').length}/{MAX_ADDRESS_LENGTH})
                </p>
              </>
            }
          >
            <textarea
              value={formData.address}
              onChange={(e) => {
                // Allow alphanumeric, spaces, commas, periods, hyphens, and newlines
                const lines = e.target.value.split('\n')
                const sanitizedValue = lines.map((line) => line.replace(/[^A-Za-z0-9\s,.-]/g, '')).join('\n')
                const limitedValue = sanitizedValue.slice(0, MAX_ADDRESS_LENGTH)
                const limitError = validateInputLength(limitedValue, 'address', MAX_ADDRESS_LENGTH)
                if (sanitizedValue.length > MAX_ADDRESS_LENGTH && error !== addressLimitMessage) {
                  setError(addressLimitMessage)
                } else if (!limitError && error === addressLimitMessage) {
                  setError(null)
                }
                setFormData({ ...formData, address: limitedValue })
              }}
              rows={3}
              className={inputClass}
            />
          </Field>

          <Field label="Aadhaar Number">
            <input
              type="text"
              inputMode="numeric"
              maxLength={AADHAAR_LENGTH}
              value={formData.aadhaar}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, AADHAAR_LENGTH)
                setFormData({ ...formData, aadhaar: digits })
              }}
              className={inputClass}
              placeholder="12 digit Aadhaar"
            />
          </Field>

          <Field label="PAN Number">
            <input
              type="text"
              maxLength={PAN_LENGTH}
              value={formData.pan}
              onChange={(e) => {
                const value = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, PAN_LENGTH)
                setFormData({ ...formData, pan: value })
              }}
              className={`${inputClass} tracking-widest`}
              placeholder="ABCDE1234F"
              autoCapitalize="characters"
            />
          </Field>
        </Section>

        {/* ---------------- Bank details ---------------- */}
        <Section title="Bank Details" icon="fa-university">
          <Field label="Bank Account Number">
            <input
              type="text"
              inputMode="numeric"
              maxLength={BANK_ACCOUNT_MAX_LENGTH}
              value={formData.bank_account}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '').slice(0, BANK_ACCOUNT_MAX_LENGTH)
                setFormData((prev) => ({ ...prev, bank_account: value }))
              }}
              className={inputClass}
              placeholder="Numbers only (max 30 digits)"
            />
          </Field>

          <Field
            label="IFSC Code"
            hint={<p className={hintClass}>Format: 4 letters + 0 + 6 alphanumeric (e.g., ABCD0123456)</p>}
          >
            <input
              type="text"
              maxLength={11}
              value={formData.bank_ifsc}
              onChange={(e) => {
                // IFSC format: 4 letters + 0 + 6 alphanumeric (e.g., ABCD0123456)
                const value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                let formatted = value
                if (value.length > 0) {
                  const firstFour = value.slice(0, 4).replace(/[^A-Z]/g, '')
                  if (value.length > 4) {
                    const fifth = value[4] === '0' ? '0' : ''
                    const rest = value.slice(5).replace(/[^A-Z0-9]/g, '').slice(0, 6)
                    formatted = firstFour + (fifth ? fifth + rest : '')
                  } else {
                    formatted = firstFour
                  }
                }
                setFormData({ ...formData, bank_ifsc: formatted })
              }}
              className={`${inputClass} tracking-widest`}
              placeholder="ABCD0123456"
              autoCapitalize="characters"
            />
          </Field>
        </Section>

        {/* ---------------- Emergency contact ---------------- */}
        <Section title="Emergency Contact" icon="fa-phone">
          <Field label="Contact Name">
            <input
              type="text"
              maxLength={CONTACT_NAME_MAX_LENGTH}
              value={formData.emergency_contact_name}
              onChange={(e) => {
                const value = e.target.value.replace(/[^A-Za-z\s]/g, '').slice(0, CONTACT_NAME_MAX_LENGTH)
                setFormData({ ...formData, emergency_contact_name: value })
              }}
              className={inputClass}
              placeholder="Letters only (max 30)"
            />
          </Field>

          <Field label="Contact Phone">
            <div className="flex rounded-lg border border-neutral-300 bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30">
              <span className="inline-flex items-center border-r border-neutral-300 bg-neutral-50 px-3 text-sm text-neutral-600">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={PHONE_LENGTH}
                value={formData.emergency_contact_phone}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '').slice(0, PHONE_LENGTH)
                  setFormData({ ...formData, emergency_contact_phone: value })
                }}
                className="min-w-0 flex-1 rounded-r-lg bg-white px-3 py-2.5 text-base focus:outline-none sm:px-4 sm:text-sm"
                placeholder="10-digit number"
              />
            </div>
          </Field>

          <Field label="Relation">
            <input
              type="text"
              value={formData.emergency_contact_relation}
              onChange={(e) => {
                const value = e.target.value.replace(/[^A-Za-z\s]/g, '')
                setFormData({ ...formData, emergency_contact_relation: value })
              }}
              placeholder="e.g., Spouse, Parent, Sibling"
              className={inputClass}
            />
          </Field>
        </Section>

        {/* ---------------- Resume ---------------- */}
        <Section title="Resume Upload" icon="fa-file-pdf">
          <Field
            label="Resume (PDF/DOC)"
            fullWidth
            hint={
              formData.resume ? (
                <p className="mt-2 break-all text-sm text-neutral-600">
                  <i className="fas fa-file mr-2"></i>
                  Selected: {formData.resume.name} ({(formData.resume.size / 1024).toFixed(1)} KB)
                </p>
              ) : (
                <p className={hintClass}>Max file size 10MB</p>
              )
            }
          >
            <input
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) {
                  if (file.size > 10 * 1024 * 1024) {
                    setError('File size must be less than 10MB')
                    return
                  }
                  setFormData({ ...formData, resume: file })
                }
              }}
              className={`${inputClass} file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary`}
            />
          </Field>
        </Section>

        {/* ---------------- Actions ---------------- */}
        <div className="flex flex-col-reverse gap-3 border-t border-neutral-200 pt-6 sm:flex-row sm:justify-end sm:gap-4">
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/onboarding')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-6 py-3 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg bg-primary px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Creating...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Create Onboarding
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}