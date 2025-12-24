import { useState, useEffect } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { createLeadUpdateTimelineEvent } from '../utils/timelineUtils'
import type { Database } from '../../supabase/types/database.types'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface StatusChangeModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  oldStatus: string
  newStatus: string
  leadId: string
  lead: LeadRow
  onAddTask?: () => void
  callDetails?: {
    call_status: string
    duration: string | number
    recording_url: string
    [key: string]: any
  }
}

const MIN_DESCRIPTION_LENGTH = 20

// Helper functions for status styling
const getStatusColor = (status: string | null) => {
  switch (status) {
    case 'Qualified':
      return 'bg-success-light text-success-dark border-success-light'
    case 'Contacted':
      return 'bg-primary-100 text-primary-dark border-primary-100'
    case 'Attempted to Contact':
      return 'bg-warning-light text-warning-dark border-warning-light'
    case 'Not Contacted':
      return 'bg-neutral-50 text-neutral-700 border-neutral-200'
    case 'Unqualified':
      return 'bg-error-light text-error-dark border-error-light'
    case 'Junk Lead':
      return 'bg-error-light text-error-dark border-error-light'
    default:
      return 'bg-neutral-50 text-neutral-700 border-neutral-200'
  }
}

const getStatusIcon = (status: string | null) => {
  switch (status) {
    case 'Qualified':
      return 'fa-check-circle'
    case 'Contacted':
      return 'fa-phone'
    case 'Attempted to Contact':
      return 'fa-clock'
    case 'Not Contacted':
      return 'fa-user-clock'
    case 'Unqualified':
      return 'fa-times-circle'
    case 'Junk Lead':
      return 'fa-ban'
    default:
      return 'fa-exclamation-triangle'
  }
}

export default function StatusChangeModal({
  isOpen,
  onClose,
  onSuccess,
  oldStatus,
  newStatus,
  leadId,
  lead,
  onAddTask,
  callDetails
}: StatusChangeModalProps) {
  const [description, setDescription] = useState('')
  const [callStatus, setCallStatus] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [createTask, setCreateTask] = useState(false)
  const [activeNewStatus, setActiveNewStatus] = useState(newStatus)

  useEffect(() => {
    if (callDetails) {
      console.log('📞 StatusChangeModal received callDetails:', callDetails)
      const status = callDetails.call_status?.toLowerCase()

      if (status === 'answered' || status === 'completed') {
        setActiveNewStatus('Contacted')
        setCallStatus('Connected')
      } else if (status === 'missed' || status === 'noanswer' || status === 'no_answer') {
        setActiveNewStatus('Contacted')
        setCallStatus('Missed')
      } else if (status === 'busy') {
        setActiveNewStatus('Contacted')
        setCallStatus('Non Connected')
      }
    }
  }, [callDetails])

  useEffect(() => {
    if (isOpen) {
      setDescription('')
      if (!callDetails) {
        setCallStatus('')
        setActiveNewStatus(newStatus)
      }
    }
  }, [isOpen, newStatus, callDetails])

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    setDescription(value)
  }

  // Validate description: must have trimmed length >= MIN_DESCRIPTION_LENGTH and contain actual text
  const validateDescription = (value: string): { isValid: boolean; error?: string } => {
    const trimmed = value.trim()

    // Check if trimmed length is sufficient
    if (trimmed.length < MIN_DESCRIPTION_LENGTH) {
      return {
        isValid: false,
        error: `Please provide at least ${MIN_DESCRIPTION_LENGTH} characters for the status change description.`
      }
    }

    // Check if contains actual alphabetic characters (not just spaces, numbers, or special chars)
    if (!/[A-Za-z]/.test(trimmed)) {
      return {
        isValid: false,
        error: 'Description must contain at least one letter. Spaces, numbers, and special characters alone are not sufficient.'
      }
    }

    return { isValid: true }
  }

  /* End of validateDescription */

  /* End of validateDescription */

  const handleSave = async () => {
    const validation = validateDescription(description)

    if (!validation.isValid) {
      await Swal.fire({
        title: 'Invalid Description!',
        text: validation.error,
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    if (activeNewStatus === 'Contacted' && !callStatus) {
      await Swal.fire({
        title: 'Call Status Required!',
        text: 'Please select a call outcome status (Connected, Missed, etc.)',
        icon: 'warning',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
      return
    }

    setIsSaving(true)
    try {
      const oldDescription = lead.description || ''
      const newDescription = description.trim()

      // Update lead with new status and description
      const { error } = await supabase
        .from('leads')
        .update({
          status: activeNewStatus,
          description: newDescription,
          ...(activeNewStatus === 'Contacted' && callStatus ? { subsource: callStatus } : {})
        })
        .eq('id', leadId)

      if (error) throw error

      // Store old data for timeline event
      const oldData = { ...lead }

      // Update local state
      const updatedLead = {
        ...lead,
        status: activeNewStatus,
        description: newDescription,
        ...(activeNewStatus === 'Contacted' && callStatus ? { subsource: callStatus } : {})
      }

      // Create timeline event for status change with description
      const oldDataForTimeline = { ...oldData, description: oldDescription }
      const newDataForTimeline = { ...updatedLead, description: newDescription }

      await createLeadUpdateTimelineEvent(
        leadId,
        oldDataForTimeline,
        newDataForTimeline
      )


      // Close modal first
      onClose()
      onSuccess()

      // Handle Task Creation if checked
      if (createTask && onAddTask) {
        // Small delay to allow modal to close smoothly
        setTimeout(() => {
          onAddTask()
        }, 100)
      }


      onSuccess()

      // Use setTimeout to ensure modal is fully closed before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Status and description updated successfully',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          didOpen: () => {
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
            }
            const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement
            if (backdrop) {
              backdrop.style.zIndex = '10000'
            }
          }
        })
      }, 300)
    } catch (error) {
      console.error('Error updating status:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update status. Please try again.',
        icon: 'error',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10000'
          }
        }
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setDescription('')
    onClose()
  }

  // Prevent closing modal via ESC or backdrop click
  useEffect(() => {
    if (isOpen) {
      const handleEscape = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
        }
      }

      document.addEventListener('keydown', handleEscape)
      return () => {
        document.removeEventListener('keydown', handleEscape)
      }
    }
  }, [isOpen])

  if (!isOpen) return null

  // Calculate trimmed length and validation status
  const trimmedDescription = description.trim()
  const trimmedLength = trimmedDescription.length
  const hasActualText = /[A-Za-z]/.test(trimmedDescription)
  const isDescriptionValid = trimmedLength >= MIN_DESCRIPTION_LENGTH && hasActualText
  const remainingChars = Math.max(0, MIN_DESCRIPTION_LENGTH - trimmedLength)

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      {/* Backdrop - non-clickable to prevent closing */}
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'var(--color-background-overlay)',
          backdropFilter: 'blur(4px)'
        }}
        aria-hidden="true"
      />

      {/* Modal */}
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-lg mx-4 border border-neutral-200">
        {/* Header with Icon */}
        <div className="flex items-center gap-4 p-6 border-b border-neutral-200 bg-gradient-to-r from-primary-50 to-white">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center shadow-lg">
            <i className="fas fa-exchange-alt text-white text-xl"></i>
          </div>
          <div className="flex-1">
            <h2 className="text-2xl font-semibold text-neutral-800">Status Change</h2>
            <p className="text-sm text-neutral-600 mt-0.5">Update lead status with description</p>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          {/* Visual Status Change Display */}
          <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
            <p className="text-xs font-medium text-neutral-600 uppercase tracking-wide mb-3">Status Transition</p>
            <div className="flex items-center justify-between gap-4">
              {/* Old Status Badge */}
              <div className="flex-1">
                <p className="text-xs font-medium text-neutral-600 mb-2">From</p>
                <div className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 ${getStatusColor(oldStatus)} font-semibold`}>
                  <i className={`fas ${getStatusIcon(oldStatus)} text-sm`}></i>
                  <span className="text-sm">{oldStatus || 'Not Contacted'}</span>
                </div>
              </div>

              {/* Arrow Icon */}
              <div className="flex-shrink-0 pt-6">
                <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center">
                  <i className="fas fa-arrow-right text-primary text-lg"></i>
                </div>
              </div>

              {/* New Status Badge */}
              <div className="flex-1 text-right">
                <p className="text-xs font-medium text-neutral-600 mb-2">To</p>
                <div className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 ${getStatusColor(activeNewStatus)} font-semibold ml-auto`}>
                  <i className={`fas ${getStatusIcon(activeNewStatus)} text-sm`}></i>
                  <span className="text-sm">{activeNewStatus}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Call Status Dropdown for Contacted Status */}
          {activeNewStatus === 'Contacted' && (
            <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200 space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-3 flex items-center gap-2">
                  <i className="fas fa-phone-alt text-primary"></i>
                  <span>Call Status</span>
                </label>
                <select
                  value={callStatus}
                  onChange={(e) => setCallStatus(e.target.value)}
                  className="w-full px-4 py-3 border-2 border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 text-sm text-neutral-900 bg-white"
                >
                  <option value="">Select call outcome...</option>
                  <option value="Connected">Connected</option>
                  <option value="Non Connected">Non Connected</option>
                  <option value="Missed">Missed</option>
                  <option value="Answered">Answered</option>
                </select>
              </div>

            </div>
          )}

          {/* Create Task Checkbox */}
          {activeNewStatus === 'Contacted' && onAddTask && (
            <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
              <label className="flex items-center space-x-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={createTask}
                  onChange={(e) => setCreateTask(e.target.checked)}
                  className="form-checkbox h-5 w-5 text-primary rounded border-neutral-300 focus:ring-primary transition duration-150 ease-in-out"
                />
                <div>
                  <span className="text-sm font-medium text-neutral-800">Create Follow-up Task</span>
                  <p className="text-xs text-neutral-500">Schedule a follow-up activity for this lead</p>
                </div>
              </label>
            </div>
          )}

          {/* Description Field */}
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-3 flex items-center gap-2">
              <i className="fas fa-file-alt text-primary"></i>
              <span>Status Change Description</span>
              <span className="text-error font-bold">*</span>
            </label>
            <div className="relative">
              <textarea
                value={description}
                onChange={handleDescriptionChange}
                placeholder="Provide a detailed explanation for this status change. Describe what happened, why the status changed, and any relevant context..."
                rows={6}
                className={`w-full px-4 py-3 pr-12 border-2 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary resize-none text-sm text-neutral-900 placeholder-neutral-400 transition-all duration-200 ${!isDescriptionValid
                  ? 'border-neutral-300'
                  : 'border-success-light'
                  }`}
              />
              <div className="absolute right-3 top-3">
                {isDescriptionValid ? (
                  <i className="fas fa-check-circle text-success text-lg"></i>
                ) : (
                  <i className="fas fa-exclamation-circle text-error text-lg"></i>
                )}
              </div>
            </div>

            {/* Character Counter and Validation */}
            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {!isDescriptionValid ? (
                  <>
                    <i className="fas fa-info-circle text-error text-xs"></i>
                    <span className="text-xs font-medium text-error">
                      {!hasActualText && trimmedLength >= MIN_DESCRIPTION_LENGTH
                        ? 'Description must contain actual text, not just spaces or special characters'
                        : `${remainingChars} more ${remainingChars === 1 ? 'character' : 'characters'} required`
                      }
                    </span>
                  </>
                ) : (
                  <>
                    <i className="fas fa-check-circle text-success text-xs"></i>
                    <span className="text-xs font-medium text-success">Description meets minimum requirement</span>
                  </>
                )}
              </div>
              <div className={`text-xs font-semibold px-2 py-1 rounded ${isDescriptionValid
                ? 'bg-success-light text-success-dark'
                : 'bg-error-light text-error-dark'
                }`}>
                {trimmedLength} / {MIN_DESCRIPTION_LENGTH}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="mt-2 h-1.5 bg-neutral-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${isDescriptionValid ? 'bg-success' : 'bg-error'
                  }`}
                style={{ width: `${Math.min(100, (trimmedLength / MIN_DESCRIPTION_LENGTH) * 100)}%` }}
              ></div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={handleCancel}
            disabled={isSaving}
            className="px-5 py-2.5 text-sm font-medium text-neutral-700 bg-white border-2 border-neutral-300 rounded-lg hover:bg-neutral-50 hover:border-neutral-400 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-all duration-200 flex items-center gap-2"
          >
            <i className="fas fa-times"></i>
            Cancel
          </button>

          <button
            onClick={handleSave}
            disabled={isSaving || !isDescriptionValid || (activeNewStatus === 'Contacted' && !callStatus)}
            className="px-5 py-2.5 text-sm font-medium text-white bg-primary border-2 border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-md hover:shadow-lg"
          >
            {isSaving ? (
              <>
                <i className="fas fa-spinner fa-spin"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check"></i>
                Save Changes
              </>
            )}
          </button>
        </div>
      </div>
    </div >
  )
}