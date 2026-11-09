import React, { useState, useEffect, useMemo, useRef } from 'react'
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
import { UserService } from '@shared/api/userService'
import { useProfile } from '@shared/hooks/useProfile'
import { useNavigate } from 'react-router-dom'

interface EditAgentModalProps {
  agent: CrmUserProfile
  onClose: () => void
  onUpdate: (data: {
    name: string
    email: string
    status: CrmUserProfile['status']
    phone?: string
    is_available_for_calls?: boolean
    preferences?: Record<string, unknown>
    callerdesk_member_id?: string | number | null
    callerdesk_extension?: string | null
    reporting_manager_id?: string | null
  }) => void
}

export default function EditAgentModal({
  agent,
  onClose,
  onUpdate
}: EditAgentModalProps) {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const canManageVisibilityGrants =
    profile?.role === 'organization' || profile?.role === 'administrator'
  const isAiAgent = agent.agent_type === 'ai' || agent.profile_type === 'ai_agent'
  const existingPrefs = (agent.preferences as Record<string, unknown> | null) || null
  const existingAiProviderRaw = String(existingPrefs?.ai_calling_provider || '').trim().toLowerCase()
  const existingAiProvider: 'vobiz' | 'callerdesk' =
    existingAiProviderRaw === 'callerdesk' ? 'callerdesk' : 'vobiz'

  const [formData, setFormData] = useState({
    name: agent.name,
    email: agent.email,
    status: agent.status,
    phone: agent.phone || '',
    is_available_for_calls: agent.is_available_for_calls || false,
    is_available_for_callerdesk: Boolean((agent.preferences as Record<string, unknown> | null)?.is_available_for_callerdesk) || false,
    ai_calling_provider: existingAiProvider,
    callerdesk_member_id: agent.callerdesk_member_id || '',
    callerdesk_extension: (agent as CrmUserProfile).callerdesk_extension || '',
    reporting_manager_id: agent.reporting_manager_id || ''
  })
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [managers, setManagers] = useState<CrmUserProfile[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [showDropdown, setShowDropdown] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Helper to extract digits for display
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

  // Handle phone change
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '')
    // Limit to 10 digits maximum
    const limitedDigits = digitsOnly.substring(0, 10)
    // Always prepend +91 to the digits before updating state, or keep empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : ''

    setFormData(prev => ({ ...prev, phone: phoneValue }))

    // Clear error
    if (errors.phone) {
      setErrors(prev => {
        const newErrors = { ...prev }
        delete newErrors.phone
        return newErrors
      })
    }
  }

  // Load active managers for supervisor list
  useEffect(() => {
    const fetchManagers = async () => {
      try {
        const data = await UserService.listUsers({ role: 'manager', status: 'active' })
        setManagers(data)
      } catch (e) {
        console.error('Failed to fetch managers for supervisor selection:', e)
      }
    }
    void fetchManagers()
  }, [])

  // Sync searchQuery when managers load or reporting_manager_id changes
  useEffect(() => {
    if (formData.reporting_manager_id && managers.length > 0) {
      const currentSupervisor = managers.find(m => m.id === formData.reporting_manager_id)
      if (currentSupervisor) {
        setSearchQuery(currentSupervisor.name)
      } else {
        setSearchQuery('Unknown Supervisor')
      }
    } else if (!formData.reporting_manager_id) {
      setSearchQuery('None (Reports to Organization)')
    }
  }, [formData.reporting_manager_id, managers])

  // Handle click outside dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Filter managers based on typing
  const filteredManagers = useMemo(() => {
    const query = searchQuery.toLowerCase().trim()
    
    // If query matches current manager's name exactly or is the "None" placeholder, return all managers except self
    const currentManager = managers.find(m => m.id === formData.reporting_manager_id)
    const currentName = currentManager ? currentManager.name.toLowerCase().trim() : ''
    
    if (query === '' || query === 'none (reports to organization)' || query === currentName) {
      return managers.filter(m => m.id !== agent.id)
    }
    
    return managers.filter(m => 
      m.id !== agent.id && 
      (m.name.toLowerCase().includes(query) || m.email.toLowerCase().includes(query))
    )
  }, [managers, searchQuery, agent.id, formData.reporting_manager_id])

  const hasChanges =
    formData.name.trim() !== (agent.name || '').trim() ||
    formData.email.trim() !== (agent.email || '').trim() ||
    formData.status !== agent.status ||
    (formData.phone || '').trim() !== (agent.phone || '').trim() ||
    Boolean(formData.is_available_for_calls) !== Boolean(agent.is_available_for_calls) ||
    Boolean(formData.is_available_for_callerdesk) !== Boolean((agent.preferences as Record<string, unknown> | null)?.is_available_for_callerdesk) ||
    formData.callerdesk_member_id !== (agent.callerdesk_member_id || '') ||
    formData.callerdesk_extension !== ((agent as CrmUserProfile).callerdesk_extension || '') ||
    formData.reporting_manager_id !== (agent.reporting_manager_id || '')

  const handleClose = async () => {
    if (loading) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still updating the user. This will only take a moment.',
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
      const updatePayload = {
        name: formData.name,
        email: formData.email,
        status: formData.status,
        phone: formData.phone,
        is_available_for_calls: formData.is_available_for_calls,
        preferences: {
          ...agent.preferences,
          is_available_for_callerdesk: formData.is_available_for_callerdesk,
          ...(isAiAgent ? { ai_calling_provider: formData.ai_calling_provider } : {})
        },
        callerdesk_member_id: formData.callerdesk_member_id,
        callerdesk_extension: formData.callerdesk_extension,
        reporting_manager_id: formData.reporting_manager_id || null
      }
      await onUpdate(updatePayload)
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
  }

  const roleTitle = agent.role === 'manager' ? 'Manager' : agent.role === 'hr' ? 'HR' : agent.role === 'other' ? 'User' : 'Agent'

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
        <div className="bg-gradient-success px-6 py-4 text-white">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Edit {roleTitle}</h2>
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
          {isAiAgent && (
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                AI Calling Provider
              </label>
              <select
                value={formData.ai_calling_provider}
                onChange={(e) => setFormData(prev => ({ ...prev, ai_calling_provider: e.target.value as 'vobiz' | 'callerdesk' }))}
                className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
              >
                <option value="vobiz">VOBIZ</option>
                <option value="callerdesk">CallerDesk (SIP)</option>
              </select>
              <p className="mt-1 text-xs text-neutral-500">
                This decides which provider will be used when this AI Agent makes calls.
              </p>
            </div>
          )}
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
                : 'border-neutral-300 focus:ring-success'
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
                : 'border-neutral-300 focus:ring-success'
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
              Status
            </label>
            <select
              value={formData.status}
              onChange={(e) => handleInputChange("status", e.target.value)}
              className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success"
            >
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          {/* Supervisor Assignment */}
          {!agent.reporting_manager_id && (
            <div ref={dropdownRef} className="relative">
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                <i className="fas fa-user-tie text-success mr-2"></i>
                Reporting Supervisor / Manager
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setShowDropdown(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setShowDropdown(true)
                  }}
                  placeholder="Search to assign supervisor..."
                  className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-success pr-8 text-neutral-800 font-medium"
                />
                <span className="absolute inset-y-0 right-0 flex items-center pr-2 pointer-events-none">
                  <i className="fas fa-chevron-down text-neutral-400 text-xs"></i>
                </span>
                
                {showDropdown && (
                  <div className="absolute z-20 w-full mt-1 bg-white border border-neutral-200 rounded-md shadow-lg max-h-48 overflow-y-auto divide-y divide-neutral-100">
                    <div
                      onClick={() => {
                        setFormData(prev => ({ ...prev, reporting_manager_id: '' }))
                        setSearchQuery('None (Reports to Organization)')
                        setShowDropdown(false)
                      }}
                      className="px-4 py-2 hover:bg-success/10 cursor-pointer text-sm font-medium text-neutral-500 transition-colors text-left"
                    >
                      None (Reports to Organization)
                    </div>
                    {filteredManagers.map(m => (
                      <div
                        key={m.id}
                        onClick={() => {
                          setFormData(prev => ({ ...prev, reporting_manager_id: m.id }))
                          setSearchQuery(m.name)
                          setShowDropdown(false)
                        }}
                        className="px-4 py-2 hover:bg-success/10 cursor-pointer text-left transition-colors"
                      >
                        <div className="text-sm font-semibold text-neutral-700">{m.name}</div>
                        <div className="text-xs text-neutral-500">{m.email}</div>
                      </div>
                    ))}
                    {filteredManagers.length === 0 && searchQuery !== '' && (
                      <div className="px-4 py-2 text-sm text-neutral-500 text-center">
                        No matching supervisors found
                      </div>
                    )}
                  </div>
                )}
              </div>
              <p className="text-[11px] text-neutral-400 mt-1">
                Select who this user reports to.
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-neutral-600 mb-1">
              <i className="fas fa-phone text-primary mr-2"></i>
              Phone Number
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

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                CallerDesk Member ID
              </label>
              <input
                type="text"
                value={formData.callerdesk_member_id}
                onChange={(e) => handleInputChange("callerdesk_member_id", e.target.value)}
                placeholder="e.g. 12345"
                className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <p className="text-[10px] text-neutral-500 mt-0.5">Numeric ID from CallerDesk</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-600 mb-1">
                CallerDesk Extension
              </label>
              <input
                type="text"
                value={formData.callerdesk_extension}
                onChange={(e) => handleInputChange("callerdesk_extension", e.target.value)}
                placeholder="e.g. *101"
                className="w-full px-3 py-2 border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <p className="text-[10px] text-neutral-500 mt-0.5">Short extension (optional)</p>
            </div>
          </div>



          <div>
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={!!formData.is_available_for_callerdesk}
                onChange={(e) => setFormData(prev => ({ ...prev, is_available_for_callerdesk: e.target.checked }))}
                className="rounded border-neutral-300 text-success focus:ring-success"
              />
              <span className="text-sm font-medium text-neutral-600">
                <i className="fas fa-headset text-primary mr-2"></i>
                Available for CallerDesk
              </span>
            </label>
            <p className="text-xs text-neutral-500 mt-1">
              Enable this agent to receive calls via CallerDesk
            </p>
          </div>

          <OrganizationPasswordReset organization={agent} />

          {canManageVisibilityGrants &&
            agent.role !== 'organization' &&
            agent.role !== 'administrator' && (
            <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-neutral-700">
              <p className="font-medium text-neutral-900 mb-1">
                <i className="fas fa-eye mr-2 text-primary" aria-hidden />
                Delegated team visibility
              </p>
              <p className="text-xs text-neutral-600 mb-2">
                Grant this user view access to another team&apos;s data without making them a supervisor.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  navigate(`/organization/team/create?userId=${agent.id}`)
                }}
                className="text-xs font-semibold text-primary hover:text-primary-dark underline"
              >
                Manage in full Edit User screen →
              </button>
            </div>
          )}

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
              className="px-4 py-2 bg-success text-white text-sm font-medium rounded-md hover:bg-success-dark transition-colors disabled:opacity-50"
            >
              {loading ? "Updating..." : `Update ${roleTitle}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
