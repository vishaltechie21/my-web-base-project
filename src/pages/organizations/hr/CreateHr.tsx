import { useEffect, useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../../hooks/useProfile'
import { HrManagementService } from '../../../services/hrManagementService'
import PasswordInput from '../../../components/PasswordInput'
import { validatePasswordLength, MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../../utils/inputSanitizers'
import { useUnsavedChangesPrompt } from '../../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../../hooks/useNavigationGuard'

interface FormState {
  name: string
  email: string
  password: string
}

const initialState: FormState = {
  name: '',
  email: '',
  password: ''
}

export default function CreateHr() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [form, setForm] = useState<FormState>(initialState)
  const [errors, setErrors] = useState<Partial<FormState>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (profileLoading) return
    if (!profile || profile.role !== 'organization') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  // Track if form has any data
  const hasFormData = useMemo(() => {
    return form.name.trim().length > 0 ||
      form.email.trim().length > 0 ||
      form.password.trim().length > 0
  }, [form])

  const { attemptNavigation } = useNavigationGuard('Please save or cancel the HR user before navigating away.')

  useUnsavedChangesPrompt({
    active: hasFormData && !submitting,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Changes',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      // Trigger form submission
      const formElement = document.querySelector('form') as HTMLFormElement | null
      if (formElement) {
        formElement.requestSubmit()
      }
      return false // Prevent navigation until form is submitted
    },
    onDeny: async (to, options) => {
      // Reset form and navigate
      setForm(initialState)
      setErrors({})
      const targetPath = typeof to === 'string' ? to : '/org/hr/list'
      navigate(targetPath, options)
      return false
    },
    beforeUnload: true
  })

  const validateForm = (): boolean => {
    const nextErrors: Partial<FormState> = {}
    if (!form.name.trim()) {
      nextErrors.name = 'Name is required'
    } else if (/\d/.test(form.name.trim())) {
      nextErrors.name = 'Name cannot contain numbers'
    }
    if (!form.email.trim()) {
      nextErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email'
    }
    const passwordError = validatePasswordLength(form.password)
    if (passwordError) {
      nextErrors.password = passwordError
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validateForm()) return

    setSubmitting(true)
    try {
      const response = await HrManagementService.createHrUser({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password.trim()
      })

      setForm(initialState)
      await Swal.fire({
        icon: 'success',
        title: 'HR executive created',
        text: response.tempPassword
          ? `Temporary password: ${response.tempPassword}`
          : 'User can sign in immediately using the selected password.',
        confirmButtonColor: '#2d65bc'
      })
      navigate('/org/hr/list')
    } catch (error) {
      console.error('Failed to create HR user:', error)
      await Swal.fire({
        icon: 'error',
        title: 'Creation failed',
        text: error instanceof Error ? error.message : 'Unable to create HR user',
        confirmButtonColor: '#d3322f'
      })
    } finally {
      setSubmitting(false)
    }
  }

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  const handleNameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    // Allow alphabetic characters, spaces, hyphens, apostrophes, and periods (for titles like Dr., Mr.)
    // Block all numeric values and other special characters
    const sanitizedValue = event.target.value.replace(/[^A-Za-z\s\-'.]/g, '')
    setForm((prev) => ({ ...prev, name: sanitizedValue }))
    setErrors((prev) => ({ ...prev, name: undefined }))
  }

  if (profileLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="bg-background-secondary p-8 rounded-lg shadow-lg border text-center">
          <p className="text-neutral-600">Loading...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-user-plus text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Create HR Executive</h1>
            <p className="text-neutral-600 text-lg">Issue a secure login for your HR team</p>
          </div>
        </div>
        <div className="bg-background-secondary border rounded-xl p-4 shadow flex items-center gap-3 max-w-md">
          <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center text-primary">
            <i className="fas fa-info"></i>
          </div>
          <p className="text-sm text-neutral-600">
            HR access stays limited to employees mapped via HR Directory. Password is required for immediate login.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr,1fr]">
        <form
          onSubmit={handleSubmit}
          className="bg-background-secondary p-6 rounded-lg shadow-lg border space-y-6"
        >
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="name" className="block text-sm font-semibold text-neutral-700 mb-1">
                Full name
              </label>
              <input
                id="name"
                name="name"
                value={form.name}
                onChange={handleNameChange}
                className="w-full border border-neutral-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="Enter full name"
              />
              {errors.name && <p className="text-sm text-error mt-1">{errors.name}</p>}
              <p className="text-xs text-neutral-500 mt-1">Only letters, spaces, hyphens, apostrophes, and periods allowed (no numbers)</p>
            </div>
            <div>
              <label htmlFor="email" className="block text-sm font-semibold text-neutral-700 mb-1">
                Email address
              </label>
              <input
                id="email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                className="w-full border border-neutral-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                placeholder="hr@example.com"
              />
              {errors.email && <p className="text-sm text-error mt-1">{errors.email}</p>}
            </div>
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold text-neutral-700 mb-1">
              Password
            </label>
            <PasswordInput
              id="password"
              name="password"
              value={form.password}
              onChange={handleChange}
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              className="w-full border border-neutral-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder={`Between ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`}
              autoComplete="new-password"
            />
            {errors.password && <p className="text-sm text-error mt-1">{errors.password}</p>}
            <p className="text-xs text-neutral-500 mt-2">
              Password must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH} characters.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-end">
            <button
              type="button"
              onClick={() => void attemptNavigation('/org/hr/list')}
              className="px-5 py-3 border border-neutral-200 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 bg-primary text-white rounded-lg font-semibold shadow hover:bg-primary-dark transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? 'Creating...' : 'Create HR Executive'}
            </button>
          </div>
        </form>

        <aside className="bg-background-secondary border rounded-lg p-5 shadow space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900 flex items-center gap-2">
              <i className="fas fa-list-check text-primary"></i>
              HR role checklist
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-neutral-600 list-disc list-inside">
              <li>Manage attendance, leaves, documents, onboarding/offboarding.</li>
              <li>Cannot create other HRs or access organization settings.</li>
              <li>Only sees employees assigned to them via HR Directory.</li>
              <li>Password must follow organization security policy.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}

