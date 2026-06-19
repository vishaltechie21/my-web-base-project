import { useState, useEffect, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../../hooks/useProfile'
import { OnboardingManagementService } from '../../../services/onboardingManagementService'
import { HrManagementService } from '../../../services/hrManagementService'
import { DepartmentService } from '../../../services/departmentService'
import { UserService } from '../../../services/userService'
import { supabase } from '../../../lib/supabase'
import type { HrUser } from '../../../services/hrManagementService'
import type { CreateOnboardingData, EmploymentType, OnboardingSource } from '../../../types/hrms'
import {
  sanitizeAlphabeticInput,
  validateInputLength,
  MAX_NAME_LENGTH,
  MAX_ADDRESS_LENGTH
} from '../../../utils/inputSanitizers'
import Loader from '../../../components/Loader'
import { useUnsavedChangesPrompt } from '../../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../../hooks/useNavigationGuard'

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
  id: string;
  name: string;
  is_active: boolean;
}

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
  const addressLimitMessage = `Address cannot exceed ${MAX_ADDRESS_LENGTH} characters`

  // Today in YYYY-MM-DD format for date validation and min attribute
  const todayIsoDate = new Date().toISOString().split('T')[0]

  const [formData, setFormData] = useState<CreateOnboardingData & { resume?: File }>({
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
  })

  useEffect(() => {
    if (!profile) return

    const loadData = async () => {
      setLoading(true)
      try {
        const organizationId = profile.organization_id || profile.id

        const service = new OnboardingManagementService(profile)

        // Prepare all promises for concurrent execution
        const hrPromise = profile.role === 'organization'
          ? HrManagementService.getHrUsers()
          : Promise.resolve(profile.role === 'hr' ? [{
            id: profile.id,
            name: profile.name ?? 'HR Executive',
            email: profile.email ?? '',
            role: 'hr' as const,
            status: 'active' as const,
            organization_id: organizationId,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }] : [])

        const managersPromise = supabase
          .from('users')
          .select('id, name, email')
          .eq('organization_id', organizationId)
          .order('name')

        const deptsPromise = DepartmentService.listDepartments()

        const nextIdPromise = service.getNextEmployeeId(organizationId)

        // Execute all promises concurrently
        const [hrList, managersRes, deptsRes, nextId] = await Promise.all([
          hrPromise,
          managersPromise,
          deptsPromise,
          nextIdPromise
        ])

        setHrManagers(hrList)

        // Process managers
        if (Array.isArray(managersRes)) {
          const managerOptions: ManagerOption[] = managersRes.map((manager) => ({
            id: String(manager.id),
            name: String(manager.name ?? ''),
            email: String(manager.email ?? '')
          }))
          setManagers(managerOptions)
        } else {
          setManagers([])
        }

        // Process departments
        const normalizedDepartments: Department[] = (deptsRes || []).map((dept: Department) => ({
          id: String(dept.id),
          name: String(dept.name ?? ''),
          is_active: dept.is_active ?? false
        }))
        setDepartments(normalizedDepartments)

        // Update form data (HR manager and next employee ID)
        setFormData(prev => ({
          ...prev,
          employee_id: nextId,
          hr_manager_id: (profile.role === 'hr' && hrList.length > 0) ? hrList[0].id : prev.hr_manager_id
        }))

      } catch (error) {
        console.error('Error loading form data:', error)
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

    setFormData(prev => ({
      ...prev,
      name: searchParams.get('name') || prev.name,
      email: searchParams.get('email') || prev.email,
      phone: searchParams.get('phone')?.replace(/\D/g, '').slice(0, PHONE_LENGTH) || prev.phone,
      date_of_joining: searchParams.get('date_of_joining') || prev.date_of_joining,
      hr_manager_id: searchParams.get('hr_manager_id') || prev.hr_manager_id,
      source: 'portal' as OnboardingSource,
    }))
  }, [searchParams])

  // Track if form has any data (excluding default values)
  const hasFormData = useMemo(() => {
    // Default values that shouldn't trigger form active state
    const defaultValues = {
      employment_type: 'full_time',
      source: 'portal',
      role: 'agent'
    }

    return Object.entries(formData).some(([key, value]) => {
      // Skip default dropdown values
      if (key === 'employment_type' && value === defaultValues.employment_type) return false
      if (key === 'source' && value === defaultValues.source) return false
      if (key === 'role' && value === defaultValues.role) return false

      // Check if value is non-empty
      if (value === null || value === undefined) return false
      if (typeof value === 'string' && value.trim().length > 0) return true
      if (typeof value === 'number' && value > 0) return true
      if (value instanceof File) return true
      return false
    })
  }, [formData])

  const { attemptNavigation } = useNavigationGuard('Please save or cancel the onboarding before navigating away.')

  useUnsavedChangesPrompt({
    active: hasFormData && !submitting,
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
    onDeny: async () => {
      // Reset form and navigate
      setFormData({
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
        profile_type: undefined
      })
      setError(null)
      // Navigate back to onboarding list
      navigate('/hrms/onboarding')
      return false
    },
    beforeUnload: true
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      if (!profile) {
        throw new Error('User not authenticated')
      }

      // Validate required fields
      const isReportingManagerRequired = formData.role !== 'manager' && ['administrator', 'organization', 'hr'].includes(profile?.role || '')
      if (!formData.name || !formData.email || !formData.department || !formData.hr_manager_id || !formData.date_of_joining || (isReportingManagerRequired && !formData.reporting_manager_id)) {
        throw new Error('Please fill all required fields')
      }

      // Date of Joining validation removed to allow past dates
      const today = new Date(todayIsoDate)
      today.setHours(0, 0, 0, 0)

      // Validate Date of Birth if provided (must be in the past)
      if (formData.date_of_birth) {
        const dob = new Date(formData.date_of_birth)
        dob.setHours(0, 0, 0, 0)
        if (dob >= today) {
          throw new Error('Date of Birth must be in the past')
        }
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
      if (formData.emergency_contact_name && formData.emergency_contact_name.length > CONTACT_NAME_MAX_LENGTH) {
        throw new Error(`Contact name must be at most ${CONTACT_NAME_MAX_LENGTH} characters`)
      }

      if (formData.emergency_contact_relation && !/^[A-Za-z\s]+$/.test(formData.emergency_contact_relation)) {
        throw new Error('Relation must contain only letters')
      }

      if (formData.role === 'other' && !formData.profile_type?.trim()) {
        throw new Error('Designation is required when role is "Other"')
      }

      const service = new OnboardingManagementService(profile)
      const result = await service.createOnboarding(formData)

      // If this onboarding was promoted from recruitment, mark the recruitment as onboarded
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

      // Navigate to detail page
      navigate(`/hrms/onboarding/${result.onboarding.id}`, {
        state: { message: 'Onboarding created successfully' }
      })
    } catch (error) {
      console.error('Error creating onboarding:', error)
      setError(error instanceof Error ? error.message : 'Failed to create onboarding')
    } finally {
      setSubmitting(false)
    }
  }

  if (profile && !['organization', 'hr', 'administrator'].includes(profile.role)) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="text-center py-12">
          <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4">
            <i className="fas fa-ban text-error text-2xl"></i>
          </div>
          <h2 className="text-2xl font-bold text-neutral-900 mb-2">Access Denied</h2>
          <p className="text-neutral-600">Only Organization, HR, and Administrators can create onboarding.</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return <Loader />
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">

      <div className="mb-8 flex items-center">
        <button
          onClick={() => void attemptNavigation('/hrms/onboarding')}
          className="mr-4 text-neutral-600 hover:text-neutral-900"
        >
          <i className="fas fa-arrow-left text-xl"></i>
        </button>
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user-plus text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Create New Onboarding</h1>
          <p className="text-neutral-600 text-lg">Fill employee profile and start onboarding process</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-error/10 border border-error/20 rounded-lg text-error">
          <i className="fas fa-exclamation-circle mr-2"></i>
          {error}
        </div>
      )}

      {searchParams.get('from_recruitment') && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0">
            <i className="fas fa-user-check text-emerald-600"></i>
          </div>
          <div>
            <p className="text-sm font-semibold text-emerald-800">
              <i className="fas fa-arrow-circle-up mr-1.5"></i>
              Promoted from Recruitment
            </p>
            <p className="text-xs text-emerald-600 mt-0.5">
              Candidate details have been pre-filled from the recruitment phase. Please review and complete the remaining fields.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-background-secondary p-6 rounded-lg shadow-lg border">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          <div className="lg:col-span-2">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-user w-5 h-5 mr-2 text-neutral-600"></i>
              Basic Information
            </h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Employee ID
            </label>
            <input
              type="text"
              value={formData.employee_id || ''}
              onChange={(e) => {
                const value = e.target.value.trim().toUpperCase()
                setFormData({ ...formData, employee_id: value })
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary uppercase"
              placeholder="EMP-YYYYMMDD-XXX"
            />
            <p className="text-xs text-neutral-500 mt-1">
              Leave blank to auto-generate
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Name <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => {
                const value = sanitizeAlphabeticInput(e.target.value)
                setFormData({ ...formData, name: value })
              }}
              maxLength={MAX_NAME_LENGTH}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
            <p className="text-xs text-neutral-500 mt-1">
              Only letters and spaces allowed, up to {MAX_NAME_LENGTH} characters
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Email <span className="text-error">*</span>
            </label>
            <input
              type="email"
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
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
            <p className="text-xs text-neutral-500 mt-1">Enter a valid email address</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Phone</label>
            <div className="flex rounded-lg border border-neutral-300 focus-within:ring-2 focus-within:ring-primary">
              <span className="inline-flex items-center px-3 text-sm text-neutral-600 border-r border-neutral-300">+91</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={PHONE_LENGTH}
                value={formData.phone}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, PHONE_LENGTH)
                  setFormData({ ...formData, phone: digits })
                }}
                className="w-full px-4 py-2 rounded-r-lg focus:outline-none"
                placeholder="9876543210"
              />
            </div>
            <p className="text-xs text-neutral-500 mt-1">Indian mobile format, 10 digits only</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Date of Birth</label>
            <input
              type="date"
              value={formData.date_of_birth || ''}
              max={todayIsoDate}
              onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-xs text-neutral-500 mt-1">Optional; must be a past date</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Source
            </label>
            <select
              value={formData.source}
              onChange={(e) => setFormData({ ...formData, source: e.target.value as OnboardingSource })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="portal">Portal</option>
              <option value="walk-in">Walk-in</option>
              <option value="referral">Referral</option>
            </select>
          </div>


          <div className="lg:col-span-2 mt-4">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-briefcase w-5 h-5 mr-2 text-neutral-600"></i>
              Employment Details
            </h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Department <span className="text-error">*</span>
            </label>
            <select
              value={formData.department}
              onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            >
              <option value="">Select Department</option>
              {departments.map(dept => (
                <option key={dept.name} value={dept.name}>{dept.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Employment Type <span className="text-error">*</span>
            </label>
            <select
              value={formData.employment_type}
              onChange={(e) => setFormData({ ...formData, employment_type: e.target.value as EmploymentType })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            >
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="contract">Contract</option>
              <option value="intern">Intern</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Probation Status
            </label>
            <select
              value={formData.is_probation ? 'probation' : 'regular'}
              onChange={(e) => setFormData({ ...formData, is_probation: e.target.value === 'probation' })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="regular">Regular Employee</option>
              <option value="probation">Probation Period</option>
            </select>
            <p className="text-xs text-neutral-500 mt-1">
              Probation employees typically have restricted leave access
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Role <span className="text-error">*</span>
            </label>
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
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            >
              <option value="agent">Agent</option>
              <option value="manager">Manager</option>
              <option value="other">Other</option>
            </select>
          </div>

          {formData.role === 'other' && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Designation <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={formData.profile_type || ''}
                onChange={(e) => {
                  // Allow only letters and spaces
                  const value = e.target.value.replace(/[^A-Za-z\s]/g, '')
                  setFormData({ ...formData, profile_type: value })
                  setError(null)
                }}
                className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Enter Designation"
                required
              />
              <p className="text-xs text-neutral-500 mt-1">
                Only letters allowed (e.g. Site Manager, Engineer)
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Salary</label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.salary || ''}
              onChange={(e) => {
                const value = e.target.value
                if (value === '') {
                  setFormData({ ...formData, salary: undefined })
                } else {
                  const numValue = parseFloat(value)
                  // Prevent negative values
                  if (numValue >= 0) {
                    setFormData({ ...formData, salary: numValue })
                  }
                }
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-xs text-neutral-500 mt-1">Enter a positive number (no negative values)</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Date of Joining <span className="text-error">*</span>
            </label>
            <input
              type="date"
              value={formData.date_of_joining}
              onChange={(e) => setFormData({ ...formData, date_of_joining: e.target.value })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
          </div>


          <div className="lg:col-span-2 mt-4">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-users w-5 h-5 mr-2 text-neutral-600"></i>
              Assignments
            </h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              HR Manager <span className="text-error">*</span>
            </label>
            <select
              value={formData.hr_manager_id}
              onChange={(e) => setFormData({ ...formData, hr_manager_id: e.target.value })}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              required
            >
              <option value="">Select HR Manager</option>
              {hrManagers.map(hr => (
                <option key={hr.id} value={hr.id}>{hr.name} ({hr.email})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Reporting Manager {formData.role !== 'manager' && <span className="text-error">*</span>}
            </label>
            <select
              value={formData.reporting_manager_id || ''}
              onChange={(e) => setFormData({ ...formData, reporting_manager_id: e.target.value || undefined })}
              disabled={formData.role === 'manager' || !['administrator', 'organization', 'hr'].includes(profile?.role || '')}
              required={formData.role !== 'manager' && ['administrator', 'organization', 'hr'].includes(profile?.role || '')}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-neutral-100"
            >
              <option value="">{formData.role === 'manager' ? 'N/A' : 'Select Reporting Manager'}</option>
              {managers.map(manager => (
                <option key={manager.id} value={manager.id}>{manager.name} ({manager.email})</option>
              ))}
            </select>
          </div>


          <div className="lg:col-span-2 mt-4">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-id-card w-5 h-5 mr-2 text-neutral-600"></i>
              Personal Information
            </h2>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-neutral-700 mb-2">Address</label>
            <textarea
              value={formData.address}
              onChange={(e) => {
                // Allow alphanumeric, spaces, commas, periods, hyphens, and newlines
                // Split by newlines, sanitize each line, then rejoin
                const lines = e.target.value.split('\n')
                const sanitizedLines = lines.map(line => line.replace(/[^A-Za-z0-9\s,.-]/g, ''))
                const sanitizedValue = sanitizedLines.join('\n')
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
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-xs text-neutral-500 mt-1">Letters, numbers, spaces, commas, periods, hyphens, and slashes only</p>
            <p className="text-xs text-error mt-1">Max {MAX_ADDRESS_LENGTH} characters</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Aadhaar Number</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={AADHAAR_LENGTH}
              value={formData.aadhaar}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, AADHAAR_LENGTH)
                setFormData({ ...formData, aadhaar: digits })
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="12 digit Aadhaar"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">PAN Number</label>
            <input
              type="text"
              maxLength={PAN_LENGTH}
              value={formData.pan}
              onChange={(e) => {
                // Allow only alphanumeric, convert to uppercase, remove spaces
                const value = e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, PAN_LENGTH)
                setFormData({ ...formData, pan: value })
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary tracking-widest"
              placeholder="ABCDE1234F (10 chars, uppercase)"
            />
          </div>


          <div className="lg:col-span-2 mt-4">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-university w-5 h-5 mr-2 text-neutral-600"></i>
              Bank Details
            </h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Bank Account Number</label>
            <input
              type="text"
              maxLength={BANK_ACCOUNT_MAX_LENGTH}
              value={formData.bank_account}
              onChange={(e) => {
                // Allow only digits
                const value = e.target.value.replace(/\D/g, '').slice(0, BANK_ACCOUNT_MAX_LENGTH)
                setFormData((prev) => ({ ...prev, bank_account: value }))
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Numbers only (max 30 digits)"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">IFSC Code</label>
            <input
              type="text"
              maxLength={11}
              value={formData.bank_ifsc}
              onChange={(e) => {
                // IFSC format: 4 letters + 0 + 6 alphanumeric (e.g., ABCD0123456)
                const value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                // Enforce format: first 4 must be letters, 5th must be 0, rest alphanumeric
                let formatted = value
                if (value.length > 0) {
                  // First 4 characters must be letters
                  const firstFour = value.slice(0, 4).replace(/[^A-Z]/g, '')
                  if (value.length > 4) {
                    // 5th character must be 0
                    const fifth = value[4] === '0' ? '0' : ''
                    const rest = value.slice(5).replace(/[^A-Z0-9]/g, '').slice(0, 6)
                    formatted = firstFour + (fifth ? fifth + rest : '')
                  } else {
                    formatted = firstFour
                  }
                }
                setFormData({ ...formData, bank_ifsc: formatted })
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary tracking-widest"
              placeholder="ABCD0123456"
            />
            <p className="text-xs text-neutral-500 mt-1">Format: 4 letters + 0 + 6 alphanumeric (e.g., ABCD0123456)</p>
          </div>


          <div className="lg:col-span-2 mt-4">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-phone w-5 h-5 mr-2 text-neutral-600"></i>
              Emergency Contact
            </h2>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Contact Name</label>
            <input
              type="text"
              maxLength={CONTACT_NAME_MAX_LENGTH}
              value={formData.emergency_contact_name}
              onChange={(e) => {
                // Allow only letters and spaces
                const value = e.target.value.replace(/[^A-Za-z\s]/g, '').slice(0, CONTACT_NAME_MAX_LENGTH)
                setFormData({ ...formData, emergency_contact_name: value })
              }}
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="Letters only (max 30)"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Contact Phone</label>
            <div className="flex">
              <span className="inline-flex items-center px-3 text-sm text-neutral-600 border border-r-0 border-neutral-300 rounded-l-lg bg-neutral-50">
                +91
              </span>
              <input
                type="tel"
                maxLength={PHONE_LENGTH}
                value={formData.emergency_contact_phone}
                onChange={(e) => {
                  // Allow only digits
                  const value = e.target.value.replace(/\D/g, '').slice(0, PHONE_LENGTH)
                  setFormData({ ...formData, emergency_contact_phone: value })
                }}
                className="flex-1 px-4 py-2 border border-neutral-300 rounded-r-lg focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="10-digit number"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">Relation</label>
            <input
              type="text"
              value={formData.emergency_contact_relation}
              onChange={(e) => {
                // Allow only letters and spaces
                const value = e.target.value.replace(/[^A-Za-z\s]/g, '')
                setFormData({ ...formData, emergency_contact_relation: value })
              }}
              placeholder="e.g., Spouse, Parent, Sibling"
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>


          <div className="lg:col-span-2 mt-4">
            <h2 className="text-lg font-semibold text-neutral-900 mb-4 flex items-center">
              <i className="fas fa-file-pdf w-5 h-5 mr-2 text-neutral-600"></i>
              Resume Upload
            </h2>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-neutral-700 mb-2">Resume (PDF/DOC)</label>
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
              className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
            />
            {formData.resume && (
              <p className="mt-2 text-sm text-neutral-600">
                <i className="fas fa-file mr-2"></i>
                Selected: {formData.resume.name} ({(formData.resume.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>
        </div>


        <div className="mt-8 flex justify-end gap-4">
          <button
            type="button"
            onClick={() => void attemptNavigation('/hrms/onboarding')}
            className="px-6 py-3 border border-neutral-300 rounded-lg text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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


