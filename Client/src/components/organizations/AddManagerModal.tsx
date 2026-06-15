import React, { useState } from 'react'
import Swal from 'sweetalert2'
import type { CrmUserProfile } from '../../types/user'
import PasswordInput from '../PasswordInput'
import {
  sanitizeAlphabeticInput,
  sanitizeEmailInput,
  validateNameInput,
  validateInputLength,
  validateEmailFormat,
  validatePasswordLength,
  MAX_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH
} from '../../utils/inputSanitizers'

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

interface AddManagerModalProps {
  onClose: () => void
  onCreateManager: (data: {
    name: string
    email: string
    password: string
    phone: string
    profileImage?: string | null
    agents: Array<{ name: string; email: string; password: string; phone: string; profileImage: string | null }>
  }) => Promise<void>
}

export default function AddManagerModal({
  onClose,
  onCreateManager
}: AddManagerModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    profileImage: null as string | null,
  })
  const [agents, setAgents] = useState<Array<{ name: string; email: string; password: string; phone: string; profileImage: string | null }>>([
    { name: '', email: '', password: '', phone: '', profileImage: null }
  ])
  const [loading, setLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [managerNameError, setManagerNameError] = useState<string | null>(null)
  const [agentNameErrors, setAgentNameErrors] = useState<Record<number, string | null>>({})
  const [managerEmailError, setManagerEmailError] = useState<string | null>(null)
  const [managerPasswordError, setManagerPasswordError] = useState<string | null>(null)
  const [managerPhoneError, setManagerPhoneError] = useState<string | null>(null)
  const [agentEmailErrors, setAgentEmailErrors] = useState<Record<number, string | null>>({})
  const [agentPasswordErrors, setAgentPasswordErrors] = useState<Record<number, string | null>>({})
  const [agentPhoneErrors, setAgentPhoneErrors] = useState<Record<number, string | null>>({})

  const handleAgentChange = (index: number, field: 'name' | 'email' | 'password' | 'phone', value: string, originalValue?: string) => {
    setAgents(prevAgents =>
      prevAgents.map((agent, agentIndex) => {
        if (agentIndex !== index) {
          return agent
        }
        return { ...agent, [field]: value }
      })
    )
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setAgentNameErrors(prev => ({ ...prev, [index]: error }))
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setAgentEmailErrors(prev => ({ ...prev, [index]: lenError }))
      } else {
        const formatError = validateEmailFormat(value)
        setAgentEmailErrors(prev => ({ ...prev, [index]: formatError }))
      }
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setAgentPasswordErrors(prev => ({ ...prev, [index]: error }))
    }
  }

  const handleAddAgent = () => {
    setAgents(prevAgents => [...prevAgents, { name: '', email: '', password: '', phone: '', profileImage: null }])
  }

  const handleRemoveAgent = (index: number) => {
    setAgents(prevAgents => {
      if (prevAgents.length === 1) {
        return prevAgents
      }
      return prevAgents.filter((_, agentIndex) => agentIndex !== index)
    })
  }

  const hasChanges =
    Boolean(formData.name || formData.email || formData.password || formData.phone || formData.profileImage) ||
    agents.some(agent => agent.name || agent.email || agent.password || agent.phone || agent.profileImage)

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
      console.error('Error reading manager profile image:', error)
      setImageError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleAgentProfileImageChange = async (index: number, file?: File) => {
    if (!file) {
      setAgents(prevAgents =>
        prevAgents.map((agent, agentIndex) =>
          agentIndex === index ? { ...agent, profileImage: null } : agent
        )
      )
      setFormError(null)
      return
    }

    if (file.size > MAX_PROFILE_IMAGE_BYTES) {
      setFormError(PROFILE_IMAGE_LIMIT_ERROR)
      return
    }

    try {
      const dataUrl = await readFileAsDataUrl(file)
      setAgents(prevAgents =>
        prevAgents.map((agent, agentIndex) =>
          agentIndex === index ? { ...agent, profileImage: dataUrl } : agent
        )
      )
      setFormError(null)
    } catch (error) {
      console.error('Error reading agent profile image:', error)
      setFormError('Unable to read profile image. Please try a different file.')
    }
  }

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still creating the manager. This will only take a moment.',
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
      title: 'Discard manager?',
      text: 'Entered details will be lost if you close without saving.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: 'var(--color-error)',
      cancelButtonColor: 'var(--color-success)',
      confirmButtonText: 'Discard',
      cancelButtonText: 'Continue Editing',
      reverseButtons: true,
      focusCancel: true
    })

    if (result.isConfirmed) {
      onClose()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    const sanitizedAgents = agents
      .map(agent => ({
        name: agent.name.trim(),
        email: agent.email.trim(),
        password: agent.password.trim(),
        phone: agent.phone.trim(),
        profileImage: agent.profileImage
      }))
      .filter(agent => agent.name && agent.email && agent.phone)

    if (sanitizedAgents.length === 0) {
      setFormError('Please add at least one agent before creating a manager.')
      return
    }

    if (!formData.phone.trim()) {
      setFormError('Manager mobile number is required.')
      return
    }

    // Validate manager phone number - must have exactly 10 digits after +91
    const managerPhoneDigits = formData.phone.replace(/\D/g, '')
    if (formData.phone.startsWith('+91')) {
      if (managerPhoneDigits.length !== 12) {
        setFormError('Manager mobile number must be exactly 10 digits after +91 (e.g., +919876543210)')
        return
      }
    } else if (managerPhoneDigits.length !== 10) {
      setFormError('Manager mobile number must be exactly 10 digits')
      return
    }

    const invalidAgent = sanitizedAgents.find(agent => validatePasswordLength(agent.password) !== null)
    if (invalidAgent) {
      setFormError(validatePasswordLength(invalidAgent.password) ?? 'Agent passwords must be between 8 and 16 characters.')
      return
    }

    const invalidAgentPhone = sanitizedAgents.find(agent => !agent.phone.trim())
    if (invalidAgentPhone) {
      setFormError('All agents must have a mobile number.')
      return
    }

    // Validate agent phone numbers - must have exactly 10 digits after +91
    const invalidAgentPhoneFormat = sanitizedAgents.find(agent => {
      const phoneDigits = agent.phone.replace(/\D/g, '')
      if (agent.phone.startsWith('+91')) {
        return phoneDigits.length !== 12
      }
      return phoneDigits.length !== 10
    })
    if (invalidAgentPhoneFormat) {
      setFormError('All agent mobile numbers must be exactly 10 digits after +91 (e.g., +919876543210)')
      return
    }

    setFormError(null)
    setLoading(true)

    try {
      await onCreateManager({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
        phone: formData.phone.trim(),
        profileImage: formData.profileImage ?? undefined,
        agents: sanitizedAgents
      })
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string, originalValue?: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))

    // Clear form error when user makes changes
    setFormError(null)

    // Real-time validation
    if (field === 'name') {
      const error = validateNameInput(value, originalValue)
      setManagerNameError(error)
    }
    if (field === 'email') {
      const lenError = validateInputLength(value, 'email')
      if (lenError) {
        setManagerEmailError(lenError)
      } else {
        const formatError = validateEmailFormat(value)
        setManagerEmailError(formatError)
      }
    }
    if (field === 'password') {
      const error = validatePasswordLength(value)
      setManagerPasswordError(error)
    }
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

    // Real-time phone validation
    if (limitedDigits.length > 0 && limitedDigits.length < 10) {
      setManagerPhoneError('Phone number must be 10 digits')
    } else if (limitedDigits.length > 10) {
      setManagerPhoneError('Phone number must be at most 10 digits')
    } else {
      setManagerPhoneError(null)
    }
  }

  const handleAgentPhoneChange = (index: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''
    handleAgentChange(index, 'phone', phoneValue)

    // Real-time phone validation
    if (limitedDigits.length > 0 && limitedDigits.length < 10) {
      setAgentPhoneErrors(prev => ({ ...prev, [index]: 'Phone number must be 10 digits' }))
    } else if (limitedDigits.length > 10) {
      setAgentPhoneErrors(prev => ({ ...prev, [index]: 'Phone number must be at most 10 digits' }))
    } else {
      setAgentPhoneErrors(prev => ({ ...prev, [index]: null }))
    }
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
      <div className="relative bg-primary-50 border border-primary-100 rounded-lg shadow-xl max-w-md w-full transform transition-all">
        {/* Header */}
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Add Manager</h2>
            <button
              onClick={() => { void handleClose() }}
              className="text-white hover:text-neutral-300 transition-colors"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="flex flex-col max-h-[80vh]">
          <div className="p-6 space-y-4 overflow-y-auto">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => {
                  const originalValue = e.target.value
                  const sanitized = sanitizeAlphabeticInput(originalValue)
                  handleInputChange('name', sanitized, originalValue)
                }}
                maxLength={MAX_NAME_LENGTH}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${managerNameError
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  }`}
                required
              />
              {managerNameError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerNameError}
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
                onChange={(e) => handleInputChange('email', sanitizeEmailInput(e.target.value))}
                maxLength={MAX_EMAIL_LENGTH}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${managerEmailError
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  }`}
                required
              />
              {managerEmailError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerEmailError}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Password
              </label>
              <PasswordInput
                value={formData.password}
                onChange={(e) => handleInputChange('password', e.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={MAX_PASSWORD_LENGTH}
                className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${managerPasswordError
                  ? 'border-error focus:ring-error'
                  : 'border-neutral-300 focus:ring-success'
                  }`}
                required
              />
              {managerPasswordError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerPasswordError}
                </p>
              )}
            </div>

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
                  className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${managerPhoneError
                    ? 'border-error focus:ring-error focus:border-error'
                    : 'border-neutral-300 focus:ring-success focus:border-success'
                    }`}
                  placeholder="9876543210"
                  maxLength={10}
                  required
                />
              </div>
              {managerPhoneError && (
                <p className="mt-1 text-xs text-error" role="alert">
                  {managerPhoneError}
                </p>
              )}
              {!managerPhoneError && (
                <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                Profile Image (Optional)
              </label>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                  {formData.profileImage ? (
                    <img src={formData.profileImage} alt="Manager profile preview" className="h-full w-full object-cover" />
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

            <div className="space-y-4 pb-2">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold text-neutral-800">Agents</h3>
                <button
                  type="button"
                  onClick={handleAddAgent}
                  className="inline-flex items-center px-3 py-2 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary-dark transition-colors"
                >
                  <i className="fas fa-plus mr-2"></i>
                  Add Agent
                </button>
              </div>

              {agents.map((agent, index) => (
                <div key={`agent-${index}`} className="border border-neutral-200 rounded-lg p-4 space-y-3 bg-background-secondary">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-semibold text-neutral-700">Agent {index + 1}</h4>
                    {agents.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAgent(index)}
                        className="text-sm text-error hover:text-error-dark transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Name
                    </label>
                    <input
                      type="text"
                      value={agent.name}
                      onChange={(event) => handleAgentChange(index, 'name', sanitizeAlphabeticInput(event.target.value))}
                      maxLength={MAX_NAME_LENGTH}
                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${agentNameErrors[index]
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-success'
                        }`}
                      required
                    />
                    {agentNameErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentNameErrors[index]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      value={agent.email}
                      onChange={(event) => handleAgentChange(index, 'email', sanitizeEmailInput(event.target.value))}
                      maxLength={MAX_EMAIL_LENGTH}
                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${agentEmailErrors[index]
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-success'
                        }`}
                      required
                    />
                    {agentEmailErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentEmailErrors[index]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Password
                    </label>
                    <PasswordInput
                      value={agent.password}
                      onChange={(event) => handleAgentChange(index, 'password', event.target.value)}
                      minLength={MIN_PASSWORD_LENGTH}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-3 py-2 border rounded-md focus:outline-none focus:ring-2 ${agentPasswordErrors[index]
                        ? 'border-error focus:ring-error'
                        : 'border-neutral-300 focus:ring-success'
                        }`}
                      placeholder={`Between ${MIN_PASSWORD_LENGTH}-${MAX_PASSWORD_LENGTH} characters`}
                      required
                    />
                    {agentPasswordErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentPasswordErrors[index]}
                      </p>
                    )}
                  </div>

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
                        value={extractPhoneDigits(agent.phone)}
                        onChange={(e) => handleAgentPhoneChange(index, e)}
                        className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 ${agentPhoneErrors[index]
                          ? 'border-error focus:ring-error focus:border-error'
                          : 'border-neutral-300 focus:ring-success focus:border-success'
                          }`}
                        placeholder="9876543210"
                        maxLength={10}
                        required
                      />
                    </div>
                    {agentPhoneErrors[index] && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {agentPhoneErrors[index]}
                      </p>
                    )}
                    {!agentPhoneErrors[index] && (
                      <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">
                      Profile Image (Optional)
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-neutral-200 bg-neutral-100 overflow-hidden">
                        {agent.profileImage ? (
                          <img src={agent.profileImage} alt={`Agent ${index + 1} profile preview`} className="h-full w-full object-cover" />
                        ) : (
                          <i className="fas fa-user-circle text-neutral-300 text-lg"></i>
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
                            onChange={(event) => handleAgentProfileImageChange(index, event.target.files?.[0])}
                          />
                        </label>
                        {agent.profileImage && (
                          <button
                            type="button"
                            onClick={() => handleAgentProfileImageChange(index, undefined)}
                            className="px-3 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 transition-colors duration-200 cursor-pointer"
                          >
                            <i className="fas fa-times mr-2"></i>
                            Remove
                          </button>
                        )}
                        <p className="text-xs text-neutral-500 w-full">Supports JPG, PNG, JPEG or WEBP up to 250KB.</p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}

              {formError && (
                <p className="text-sm text-error">{formError}</p>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end space-x-3 px-6 py-4 border-t border-neutral-200">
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
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Creating..." : "Create Manager"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
