import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useProfile } from '../../../hooks/useProfile'
import { HrManagementService } from '../../../services/hrManagementService'

interface FormState {
  name: string
  email: string
}

const initialState: FormState = {
  name: '',
  email: ''
}

export default function CreateHr() {
  const navigate = useNavigate()
  const { data: profile, loading: profileLoading } = useProfile()
  const [form, setForm] = useState<FormState>(initialState)
  const [errors, setErrors] = useState<Partial<FormState>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (profileLoading) {
      return
    }

    if (!profile || profile.role !== 'organization') {
      navigate('/dashboard', { replace: true })
    }
  }, [profile, profileLoading, navigate])

  const validateForm = (): boolean => {
    const nextErrors: Partial<FormState> = {}
    if (!form.name.trim()) {
      nextErrors.name = 'Name is required'
    }
    if (!form.email.trim()) {
      nextErrors.email = 'Email is required'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = 'Enter a valid email'
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!validateForm()) {
      return
    }
    setSubmitting(true)
    try {
      const response = await HrManagementService.createHrUser({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase()
      })
      setForm(initialState)
      await Swal.fire({
        icon: 'success',
        title: 'HR executive created',
        text: response.tempPassword
          ? `Temporary password: ${response.tempPassword}`
          : 'User added successfully',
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
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-8 flex items-center">
        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
          <i className="fas fa-user-plus text-white text-xl"></i>
        </div>
        <div>
          <h1 className="text-4xl font-bold text-neutral-800 mb-2">Create HR Executive</h1>
          <p className="text-neutral-600 text-lg">Generate secure access for your HR team</p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-background-secondary p-6 rounded-lg shadow-lg border space-y-6"
      >
        <div>
          <label htmlFor="name" className="block text-sm font-semibold text-neutral-700 mb-1">
            Full name
          </label>
          <input
            id="name"
            name="name"
            value={form.name}
            onChange={handleChange}
            className="w-full border border-neutral-200 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
            placeholder="Enter full name"
          />
          {errors.name && <p className="text-sm text-error mt-1">{errors.name}</p>}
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

        <div className="flex flex-col sm:flex-row gap-3 justify-end">
          <button
            type="button"
            onClick={() => navigate('/org/hr/list')}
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
    </div>
  )
}

