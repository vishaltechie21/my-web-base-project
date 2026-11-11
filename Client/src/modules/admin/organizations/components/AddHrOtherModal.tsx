import React, { useState } from 'react'
import Swal from 'sweetalert2'
import PasswordInput from '@shared/components/PasswordInput'
import {
  sanitizeAlphabeticInput,
  validateNameInput,
  validateInputLength,
  validateEmailFormat,
  validatePasswordLength,
  MAX_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH
} from '@shared/utils/inputSanitizers'

interface AddHrOtherModalProps {
  role: 'hr' | 'other'
  onClose: () => void
  onCreateUser: (data: {
    name: string
    email: string
    password: string
    phone?: string
    designation?: string
  }) => void
}

export default function AddHrOtherModal({
  role,
  onClose,
  onCreateUser
}: AddHrOtherModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    designation: ''
  })
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const hasChanges = Boolean(formData.name || formData.email || formData.password || formData.phone || formData.designation)

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still creating the profile. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (!hasChanges) {
      onClose()
      return
    }

    const result = await Swal.fire({
      title: `Discard ${role.toUpperCase()}?`,
      text: 'Entered details will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-primary)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      onClose()
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    const nameError = validateNameInput(formData.name)
    if (nameError) newErrors.name = nameError

    const emailLenError = validateInputLength(formData.email, 'email')
    if (emailLenError) {
      newErrors.email = emailLenError
    } else {
      const emailFormatError = validateEmailFormat(formData.email)
      if (emailFormatError) newErrors.email = emailFormatError
    }

    const passError = validatePasswordLength(formData.password)
    if (passError) newErrors.password = passError

    if (formData.phone.trim()) {
      const phoneDigits = formData.phone.replace(/\D/g, '')
      if (formData.phone.startsWith('+91')) {
        if (phoneDigits.length !== 12) {
          newErrors.phone = 'Mobile number must be exactly 10 digits after +91'
        }
      } else if (phoneDigits.length !== 10) {
        newErrors.phone = 'Mobile number must be exactly 10 digits'
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    setLoading(true)
    try {
      await onCreateUser(formData)
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }

    if (field === 'name') {
      const error = validateNameInput(value)
      if (error) setErrors(prev => ({ ...prev, name: error }))
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setErrors(prev => ({ ...prev, email: lenError }))
      } else {
        const formatError = validateEmailFormat(value)
        if (formatError) setErrors(prev => ({ ...prev, email: formatError }))
      }
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      if (error) setErrors(prev => ({ ...prev, password: error }))
    }
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    const digitsOnly = value.replace(/\D/g, '')
    const limitedDigits = digitsOnly.substring(0, 10)
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''
    handleInputChange('phone', phoneValue)
  }

  const extractPhoneDigits = (phone: string): string => {
    if (!phone) return ''
    const digitsOnly = phone.replace(/\D/g, '')
    if (digitsOnly.startsWith('91')) {
      return digitsOnly.slice(2, 12)
    }
    return digitsOnly.slice(0, 10)
  }

  const roleTitle = role === 'hr' ? 'HR' : 'Other User'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={() => { void handleClose() }}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] flex flex-col transform transition-all">
        {/* Header */}
        <div className="bg-gradient-primary px-6 py-4 text-white sticky top-0 z-10">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Add {roleTitle}</h2>
              <p className="text-primary-light">Create a new {role} profile</p>
            </div>
            <button
              onClick={() => { void handleClose() }}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => handleInputChange("name", sanitizeAlphabeticInput(e.target.value))}
              maxLength={MAX_NAME_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.name
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.name && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.name}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Email
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => handleInputChange("email", e.target.value)}
              maxLength={MAX_EMAIL_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.email
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.email && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.email}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Password
            </label>
            <PasswordInput
              value={formData.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              minLength={MIN_PASSWORD_LENGTH}
              maxLength={MAX_PASSWORD_LENGTH}
              className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${errors.password
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              required
            />
            {errors.password && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.password}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Mobile Number (Optional)
            </label>
            <div className="flex rounded-lg shadow-sm">
              <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                +91
              </span>
              <input
                type="tel"
                value={extractPhoneDigits(formData.phone)}
                onChange={handlePhoneChange}
                className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${errors.phone
                  ? 'border-error focus:ring-error focus:border-error'
                  : 'border-neutral-300 focus:ring-primary focus:border-primary'
                  }`}
                placeholder="9876543210"
                maxLength={10}
              />
            </div>
            <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
            {errors.phone && (
              <p className="mt-1 text-xs text-error" role="alert">
                {errors.phone}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Designation (Optional)
            </label>
            <input
              type="text"
              value={formData.designation}
              onChange={(e) => handleInputChange("designation", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              placeholder="e.g. HR Executive"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={() => { void handleClose() }}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-600 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : `Create ${roleTitle}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
