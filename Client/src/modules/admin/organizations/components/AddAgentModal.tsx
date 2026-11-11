import React, { useState } from 'react'
import Swal from 'sweetalert2'
import type { CrmUserProfile } from '@shared/types/user'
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

const MAX_PROFILE_IMAGE_BYTES = 250 * 1024 // 250KB
const PROFILE_IMAGE_LIMIT_ERROR = 'Profile image must be 250KB or smaller.'

const readFileAsDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Invalid file result'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read file'))
    reader.readAsDataURL(file)
  })
}

interface AddAgentModalProps {
  manager: CrmUserProfile
  onClose: () => void
  onCreateAgent: (data: {
    name: string
    email: string
    password: string
    phone?: string
    profileImage?: string | null
    can_call?: boolean
    callerdesk_member_id?: string | number | null
    callerdesk_extension?: string | null
    agent_type?: 'human' | 'ai'
  }) => void
}

export default function AddAgentModal({
  manager,
  onClose,
  onCreateAgent
}: AddAgentModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    profileImage: null as string | null,
    can_call: false,
    callerdesk_member_id: '',
    callerdesk_extension: '',
    agent_type: 'human' as 'human' | 'ai'
  })
  const [loading, setLoading] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const hasChanges = Boolean(formData.name || formData.email || formData.password || formData.phone || formData.profileImage)

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still creating the agent. This will only take a moment.',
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
      title: 'Discard agent?',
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

    // Password validation
    const passError = validatePasswordLength(formData.password)
    if (passError) newErrors.password = passError

    // Phone validation for human agents
    if (formData.agent_type === 'human' && !formData.phone.trim()) {
      newErrors.phone = 'Mobile number is required.'
    } else if (formData.agent_type === 'human') {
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
      await onCreateAgent(formData)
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
    if (field === 'password') {
      const error = validatePasswordLength(value)
      if (error) setErrors(prev => ({ ...prev, password: error }))
    }
  }

  const handleCheckboxChange = (field: string, checked: boolean) => {
    setFormData(prev => ({ ...prev, [field]: checked }))
  }

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''
    handleInputChange('phone', phoneValue)
  }

  // Extract digits from phone number for display (removes +91 prefix)
  const extractPhoneDigits = (phone: string): string => {
    if (!phone) return ''
    const digitsOnly = phone.replace(/\D/g, '')
    // If it starts with '91', remove it and return the remaining digits (up to 10)
    if (digitsOnly.startsWith('91')) {
      return digitsOnly.slice(2, 12)
    }
    // Otherwise, return up to 10 digits from the start
    return digitsOnly.slice(0, 10)
  }

  const handleProfileImageChange = async (file?: File) => {
    if (!file) {
      setFormData(prev => ({ ...prev, profileImage: null }))
      setImageError(null)
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setImageError(PROFILE_IMAGE_LIMIT_ERROR)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setFormData(prev => ({ ...prev, profileImage: dataUrl }))
      setImageError(null)
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setImageError('Unable to read profile image. Please try a different file.')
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
        <div className="bg-gradient-primary px-6 py-4 text-white sticky top-0 z-10">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">Add Agent</h2>
              <p className="text-primary-light">Adding agent under {manager.name}</p>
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
            <label className="block text-sm font-medium text-neutral-600 mb-2">
              Agent Type
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, agent_type: 'human' }))}
                className={`rounded-lg border px-4 py-3 text-left transition-colors ${formData.agent_type === 'human'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                  }`}
              >
                <div className="font-semibold">Human Agent</div>
                <div className="text-xs mt-1">Normal login and manual outbound calling.</div>
              </button>
              <button
                type="button"
                onClick={() => setFormData(prev => ({ ...prev, agent_type: 'ai', phone: '', can_call: false, callerdesk_member_id: '', callerdesk_extension: '' }))}
                className={`rounded-lg border px-4 py-3 text-left transition-colors ${formData.agent_type === 'ai'
                  ? 'border-primary bg-primary/5 text-primary'
                  : 'border-neutral-300 text-neutral-600 hover:border-primary/40'
                  }`}
              >
                <div className="font-semibold">AI Agent</div>
                <div className="text-xs mt-1">Outbound calls will run through AI using this agent name.</div>
              </button>
            </div>
          </div>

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

          {formData.agent_type === 'human' && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Mobile Number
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
                  required
                />
              </div>
              <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
              {errors.phone && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {errors.phone}
                </p>
              )}
            </div>
          )}

          {formData.agent_type === 'human' && (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Member ID (CallerDesk)
                </label>
                <input
                  type="text"
                  value={formData.callerdesk_member_id}
                  onChange={(e) => setFormData(prev => ({ ...prev, callerdesk_member_id: e.target.value }))}
                  placeholder="e.g. 12345"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">
                  Extension (CallerDesk)
                </label>
                <input
                  type="text"
                  value={formData.callerdesk_extension}
                  onChange={(e) => setFormData(prev => ({ ...prev, callerdesk_extension: e.target.value }))}
                  placeholder="e.g. *101"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
            </div>
          )}

          {formData.agent_type === 'human' && (
            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="can_call"
                checked={formData.can_call}
                onChange={(e) => handleCheckboxChange('can_call', e.target.checked)}
                className="h-4 w-4 bg-white border-neutral-300 rounded text-primary focus:ring-primary"
              />
              <label htmlFor="can_call" className="text-sm text-neutral-700 select-none cursor-pointer">
                Available for Calls
              </label>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              Profile Image (Optional)
            </label>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                {formData.profileImage ? (
                  <img src={formData.profileImage} alt="Agent profile preview" className="h-full w-full object-cover" />
                ) : (
                  <i className="fas fa-user-circle text-neutral-300 text-xl"></i>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center justify-center px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold shadow hover:bg-primary-dark transition-colors duration-200 cursor-pointer">
                  <i className="fas fa-upload mr-2"></i>
                  Upload
                  <input
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="hidden"
                    onChange={(event) => handleProfileImageChange(event.target.files?.[0])}
                  />
                </label>
                {formData.profileImage && (
                  <button
                    type="button"
                    onClick={() => handleProfileImageChange(undefined)}
                    className="px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                  >
                    <i className="fas fa-times mr-2"></i>
                    Remove
                  </button>
                )}
                <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                {imageError && <p className="text-xs text-error w-full">{imageError}</p>}
              </div>
            </div>
          </div>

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
              {loading ? "Creating..." : "Create Agent"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
