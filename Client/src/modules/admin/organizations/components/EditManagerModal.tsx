import React, { useState } from 'react'
import Swal from 'sweetalert2'
import type { CrmUserProfile } from '@shared/types/user'
import {
  sanitizeAlphabeticInput,
  validateNameInput,
  validateInputLength,
  validateEmailFormat,
  MAX_NAME_LENGTH,
  MAX_EMAIL_LENGTH
} from '@shared/utils/inputSanitizers'
import OrganizationPasswordReset from './OrganizationPasswordReset'

interface EditManagerModalProps {
  manager: CrmUserProfile
  onClose: () => void
  onUpdate: (data: { name: string; email: string; status: CrmUserProfile['status']; phone?: string }) => void
}

export default function EditManagerModal({
  manager,
  onClose,
  onUpdate
}: EditManagerModalProps) {
  const [formData, setFormData] = useState({
    name: manager.name,
    email: manager.email,
    status: manager.status,
    phone: manager.phone || ''
  })
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const hasChanges =
    formData.name.trim() !== (manager.name || '').trim() ||
    formData.email.trim() !== (manager.email || '').trim() ||
    formData.status !== manager.status ||
    (formData.phone?.trim() || '') !== (manager.phone?.trim() || '')

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still saving manager details. This will only take a moment.',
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
      title: 'Discard changes?',
      text: 'Your updates will be lost if you close without saving.',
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

    // Name validation
    const nameError = validateNameInput(formData.name)
    if (nameError) newErrors.name = nameError

    // Email validation
    const emailLenError = validateInputLength(formData.email, 'email')
    if (emailLenError) {
      newErrors.email = emailLenError
    } else {
      const emailFormatError = validateEmailFormat(formData.email)
      if (emailFormatError) newErrors.email = emailFormatError
    }

    // Phone validation (optional, but basic check)
    if (formData.phone && !/^\+?\d{7,15}$/.test(formData.phone.trim())) {
      newErrors.phone = 'Enter a valid phone number'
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
      await onUpdate({
        name: formData.name,
        email: formData.email,
        status: formData.status,
        phone: formData.phone
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    // Clear error for this field
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors[field]
        return newErrors
      })
    }

    // Real-time validation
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
    if (field === 'phone') {
      if (value && !/^\+?\d{7,15}$/.test(value.trim())) {
        setErrors(prev => ({ ...prev, phone: 'Enter a valid phone number' }))
      }
    }
  }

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
        <div className="bg-gradient-primary px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit Manager</h2>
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
              Phone Number
            </label>
            <input
              type="tel"
              value={formData.phone}
              disabled
              readOnly
              maxLength={15}
              className={`w-full px-3 py-2 border rounded-md bg-neutral-100 text-neutral-500 cursor-not-allowed focus:outline-none ${errors.phone
                ? 'border-error focus:ring-error'
                : 'border-neutral-300 focus:ring-primary'
                }`}
              placeholder="Manager's phone number"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <OrganizationPasswordReset organization={manager} />

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 pt-4">
            <button
              type="button"
              onClick={() => { void handleClose() }}
              className="px-4 py-2 bg-neutral-500 text-white text-sm font-medium rounded-md hover:bg-neutral-500 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : "Update Manager"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
