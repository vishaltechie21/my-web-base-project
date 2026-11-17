import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '@shared/hooks/useProfile'
import { OnboardingManagementService } from '@hrms/onboarding/api/onboardingManagementService'
import { HrManagementService } from '@shared/api/hrManagementService'
import { DepartmentService } from '@hrms/departments/api/departmentService'
import { UserService } from '@shared/api/userService'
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
import { PageHeader } from '@shared/components/ui/PageHeader'
import { FormField } from '@shared/components/ui/FormField'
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

const inputClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-800 placeholder-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 shadow-2xs transition-all duration-150'

const selectClass =
  'w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-800 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30 shadow-2xs cursor-pointer transition-all duration-150'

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
    <div className={`min-w-0 ${fullWidth ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
      <FormField
        label={label}
        required={required}
        hint={typeof hint === 'string' ? hint : undefined}
      >
        {children}
        {typeof hint !== 'string' ? hint : null}
      </FormField>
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
    <section className="border-b border-neutral-100 pb-3.5 last:border-b-0 last:pb-0">
      <div className="mb-2 flex items-center gap-1.5">
        <div className="flex h-5 w-5 items-center justify-center rounded-md bg-primary-50 text-primary text-[10px]">
          <i className={`fas ${icon}`}></i>
        </div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-700">
          {title}
        </h3>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">{children}</div>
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

    let isMounted = true

    const loadData = async () => {
      setLoading(true)
      try {
        const organizationId = profile.organization_id || profile.id
        const service = new OnboardingManagementService(profile)

        // 1. Departments loader: try API first, fallback to Supabase, fallback to standard list
        const loadDepartments = async (): Promise<Department[]> => {
          try {
            const depts = await DepartmentService.listDepartments()
            if (depts && depts.length > 0) {
              return depts.map((dept: Department) => ({
                id: String(dept.id),
                name: String(dept.name ?? ''),
                is_active: dept.is_active ?? true
              }))
            }
          } catch (e) {
            console.warn('API listDepartments failed, trying Supabase direct:', e)
          }

          try {
            const { data, error } = await supabase
              .from('departments')
              .select('id, name, is_active')
              .order('name')
            if (!error && data && data.length > 0) {
              return data.map((dept) => ({
                id: String(dept.id),
                name: String(dept.name ?? ''),
                is_active: dept.is_active ?? true
              }))
            }
          } catch (e) {
            console.warn('Supabase departments fetch failed:', e)
          }

          return [
            { id: 'it', name: 'IT', is_active: true },
            { id: 'sales', name: 'Sales', is_active: true },
            { id: 'marketing', name: 'Marketing', is_active: true },
            { id: 'hr', name: 'Human Resources', is_active: true },
            { id: 'operations', name: 'Operations', is_active: true },
            { id: 'finance', name: 'Finance', is_active: true }
          ]
        }

        // 2. HR Managers loader: try API first, fallback to Supabase, fallback to profile/defaults
        const loadHrManagers = async (): Promise<HrUser[]> => {
          const list: HrUser[] = []

          if (profile.role === 'hr') {
            list.push({
              id: profile.id,
              name: profile.name ?? 'HR Executive',
              email: profile.email ?? '',
              role: 'hr' as const,
              status: 'active' as const,
              organization_id: organizationId,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            })
          }

          try {
            const apiHrs = await HrManagementService.getHrUsers()
            if (apiHrs && apiHrs.length > 0) {
              apiHrs.forEach((h) => {
                if (!list.some((existing) => existing.id === h.id)) list.push(h)
              })
              return list
            }
          } catch (e) {
            console.warn('HrManagementService.getHrUsers failed, trying Supabase direct:', e)
          }

          try {
            const { data, error } = await supabase
              .from('users')
              .select('id, name, email, role, status, organization_id, created_at, updated_at, permissions')
              .or(`organization_id.eq.${organizationId},id.eq.${organizationId}`)
              .eq('role', 'hr')
              .order('name')
            if (!error && data && data.length > 0) {
              data.forEach((h) => {
                if (!list.some((existing) => existing.id === h.id)) {
                  list.push(h as HrUser)
                }
              })
            }
          } catch (e) {
            console.warn('Supabase HR users fetch failed:', e)
          }

          // If still empty and user is organization or administrator, add organization admin as fallback HR option
          if (list.length === 0 && (profile.role === 'organization' || profile.role === 'administrator')) {
            list.push({
              id: profile.id,
              name: profile.name ? `${profile.name} (Organization)` : 'Organization HR',
              email: profile.email ?? '',
              role: 'hr' as const,
              status: 'active' as const,
              organization_id: organizationId,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            })
          }

          return list
        }

        // 3. Reporting Managers loader
        const loadManagers = async (): Promise<ManagerOption[]> => {
          try {
            const { data, error } = await supabase
              .from('users')
              .select('id, name, email, role')
              .or(`organization_id.eq.${organizationId},id.eq.${organizationId}`)
              .in('role', ['manager', 'hr', 'organization', 'administrator'])
              .order('name')

            if (!error && data && data.length > 0) {
              return data.map((m) => ({
                id: String(m.id),
                name: String(m.name ?? ''),
                email: String(m.email ?? '')
              }))
            }
          } catch (e) {
            console.warn('Supabase managers query failed:', e)
          }

          try {
            const allUsers = await UserService.listUsers({ organization_id: organizationId })
            if (allUsers && allUsers.length > 0) {
              return allUsers.map((m) => ({
                id: String(m.id),
                name: String(m.name ?? ''),
                email: String(m.email ?? '')
              }))
            }
          } catch (e) {
            console.warn('UserService.listUsers failed:', e)
          }

          return []
        }

        // 4. Next Employee ID
        const loadNextId = async (): Promise<string> => {
          try {
            return await service.getNextEmployeeId(organizationId)
          } catch {
            return `EMP${Date.now().toString().slice(-6)}`
          }
        }

        const [deptsResult, hrsResult, managersResult, nextIdResult] = await Promise.allSettled([
          loadDepartments(),
          loadHrManagers(),
          loadManagers(),
          loadNextId()
        ])

        if (!isMounted) return

        const loadedDepts = deptsResult.status === 'fulfilled' ? deptsResult.value : []
        const loadedHrs = hrsResult.status === 'fulfilled' ? hrsResult.value : []
        const loadedManagers = managersResult.status === 'fulfilled' ? managersResult.value : []
        const loadedNextId =
          nextIdResult.status === 'fulfilled' ? nextIdResult.value : `EMP${Date.now().toString().slice(-6)}`

        setDepartments(loadedDepts)
        setHrManagers(loadedHrs)
        setManagers(loadedManagers)

        const autoHrId = loadedHrs.length > 0 ? loadedHrs[0].id : ''
        setAutoDefaults({ employee_id: loadedNextId, hr_manager_id: autoHrId })

        setFormData((prev) => ({
          ...prev,
          employee_id: prev.employee_id || loadedNextId,
          hr_manager_id: prev.hr_manager_id || autoHrId,
          department: prev.department || (loadedDepts.length > 0 ? loadedDepts[0].name : '')
        }))
      } catch (err) {
        console.error('Error in onboarding form init:', err)
      } finally {
        if (isMounted) setLoading(false)
      }
    }

    void loadData()

    return () => {
      isMounted = false
    }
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
    <div className="mx-auto w-full max-w-7xl pb-6 pt-2">
      {/* Header */}
      <PageHeader
        title="Create New Onboarding"
        subtitle="Fill employee profile and start onboarding process"
        icon="fa-solid fa-user-plus"
        breadcrumbs={[
          { label: 'Workforce', href: '/hrms' },
          { label: 'Onboarding', href: '/hrms/onboarding' },
          { label: 'Create' }
        ]}
        actions={
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/onboarding')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 bg-white hover:bg-neutral-50 border border-neutral-200 rounded-lg shadow-2xs transition-colors cursor-pointer"
          >
            <i className="fas fa-arrow-left text-xs"></i>
            <span>Back to Onboarding</span>
          </button>
        }
      />

      {error && (
        <div className="mb-3.5 flex items-start gap-2 rounded-lg border border-error/20 bg-error/10 p-3 text-xs text-error">
          <i className="fas fa-exclamation-circle mt-0.5"></i>
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      {searchParams.get('from_recruitment') && (
        <div className="mb-3.5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50/80 p-3 text-xs sm:items-center">
          <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <i className="fas fa-user-check text-xs"></i>
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-emerald-800">
              <i className="fas fa-arrow-circle-up mr-1.5"></i>
              Promoted from Recruitment
            </p>
            <p className="mt-0.5 text-emerald-700">
              Candidate details have been pre-filled from the recruitment phase. Please review and complete the
              remaining fields.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-neutral-200/80 bg-white p-4 sm:p-5 shadow-2xs"
      >
        {/* ---------------- Basic information ---------------- */}
        <Section title="Basic Information" icon="fa-user">
          <Field label="Employee ID" hint="Leave blank to auto-generate">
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
            hint={`Only letters and spaces allowed, up to ${MAX_NAME_LENGTH} characters`}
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

          <Field label="Email" required hint="Enter a valid email address">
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

          <Field label="Phone" hint="Indian mobile format, 10 digits only">
            <div className="flex rounded-lg border border-neutral-300 bg-white focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 shadow-2xs">
              <span className="inline-flex items-center border-r border-neutral-200 bg-neutral-50 px-2.5 text-xs text-neutral-600 font-medium">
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
                className="min-w-0 flex-1 rounded-r-lg bg-white px-2.5 py-1.5 text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none"
                placeholder="9876543210"
              />
            </div>
          </Field>

          <Field label="Date of Birth" hint="Optional; must be a past date">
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
              className={selectClass}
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
              className={selectClass}
              required
            >
              <option value="">Select Department</option>
              {departments.map((dept) => (
                <option key={dept.id || dept.name} value={dept.name}>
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
              className={selectClass}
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
            hint="Probation employees typically have restricted leave access"
          >
            <select
              value={formData.is_probation ? 'probation' : 'regular'}
              onChange={(e) => setFormData({ ...formData, is_probation: e.target.value === 'probation' })}
              className={selectClass}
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
              className={selectClass}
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
              hint="Only letters allowed (e.g. Site Manager, Engineer)"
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

          <Field label="Salary" hint="Enter a positive number (no negative values)">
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
              placeholder="e.g. 50000"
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
              className={selectClass}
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
              className={`${selectClass} disabled:cursor-not-allowed disabled:bg-neutral-100 disabled:opacity-50`}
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
            hint={`Letters, numbers, spaces, commas, periods and hyphens only (max ${MAX_ADDRESS_LENGTH} characters)`}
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
              rows={2}
              className={`${inputClass} resize-none`}
              placeholder="Enter residential or permanent address"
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
              className={`${inputClass} tracking-wider`}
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
            hint="Format: 4 letters + 0 + 6 alphanumeric (e.g., ABCD0123456)"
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
              className={`${inputClass} tracking-wider`}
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
            <div className="flex rounded-lg border border-neutral-300 bg-white focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/30 shadow-2xs">
              <span className="inline-flex items-center border-r border-neutral-200 bg-neutral-50 px-2.5 text-xs text-neutral-600 font-medium">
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
                className="min-w-0 flex-1 rounded-r-lg bg-white px-2.5 py-1.5 text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none"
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
                `Selected: ${formData.resume.name} (${(formData.resume.size / 1024).toFixed(1)} KB)`
              ) : (
                'Max file size 10MB'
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
              className={`${inputClass} file:mr-2.5 file:rounded-md file:border-0 file:bg-primary/10 file:px-2.5 file:py-1 file:text-xs file:font-medium file:text-primary cursor-pointer`}
            />
          </Field>
        </Section>

        {/* ---------------- Actions ---------------- */}
        <div className="flex flex-col-reverse gap-2.5 border-t border-neutral-200/80 pt-4 sm:flex-row sm:justify-end sm:gap-3">
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/onboarding')}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 shadow-2xs transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2 text-xs font-medium text-white hover:bg-primary-dark shadow-2xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {submitting ? (
              <>
                <i className="fas fa-spinner fa-spin mr-1.5"></i>
                Creating...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-1.5"></i>
                Create Onboarding
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  )
}