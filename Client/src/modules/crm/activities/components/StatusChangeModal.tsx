import { useState, useEffect } from 'react'
import Swal from 'sweetalert2'
import { createLeadUpdateTimelineEvent } from '@crm/activities/utils/timelineUtils'
import { updateLeadApi } from '@shared/api/leadsServerApi'
import type { Database } from '@shared/types/db'
import { useProfile } from '@shared/hooks/useProfile'
import { notifyLeadStatusChange } from '@shared/utils/notifications'
import { Button, FormField, Textarea, Modal, ModalActions } from '@shared/components/ui'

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
    [key: string]: unknown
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
    case 'Low Budget':
      return 'bg-neutral-100 text-neutral-600 border-neutral-200'
    case 'Dealer':
      return 'bg-purple-100 text-purple-700 border-purple-200'
    case 'Associate Disposition':
      return 'bg-primary-100 text-primary-dark border-primary-100'
    case 'Follow Up':
      return 'bg-info-light text-info-dark border-info-light'
    case 'Location Issue':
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
    case 'Low Budget':
      return 'fa-wallet'
    case 'Dealer':
      return 'fa-handshake'
    case 'Associate Disposition':
      return 'fa-user-tag'
    case 'Follow Up':
      return 'fa-history'
    case 'Location Issue':
      return 'fa-map-marker-alt'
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
  const { data: profile } = useProfile()
  const [description, setDescription] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [createTask, setCreateTask] = useState(false)
  const [activeNewStatus, setActiveNewStatus] = useState(newStatus)

  useEffect(() => {
    if (callDetails) {
      const status = callDetails.call_status?.toLowerCase()

      // If lead is currently "Not Contacted", DO NOT jump to "Contacted" even if answered.
      // We want to force the flow: Not Contacted -> Attempted to Contact
      if (oldStatus === 'Not Contacted') {
        setActiveNewStatus('Attempted to Contact')

        return
      }

      if (status === 'answered' || status === 'completed') {
        setActiveNewStatus('Contacted')
      } else if (status === 'missed' || status === 'noanswer' || status === 'no_answer') {
        setActiveNewStatus('Contacted')
      } else if (status === 'busy') {
        setActiveNewStatus('Contacted')
      }
    }
  }, [callDetails, oldStatus])

  useEffect(() => {
    if (isOpen) {
      setDescription('')
      if (!callDetails) {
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

    // Call status validation removed - no longer needed

    setIsSaving(true)
    try {
      const oldDescription = lead.description || ''
      const newDescription = description.trim()

      // Update lead with new status and description via server API (permission-checked)
      await updateLeadApi(leadId, {
        status: activeNewStatus,
        description: newDescription
      })

      // Send status change notification to team/stakeholders
      if (profile) {
        notifyLeadStatusChange({
          leadId,
          leadName: lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Unknown',
          oldStatus: oldStatus || 'Not Contacted',
          newStatus: activeNewStatus,
          agentId: lead.assigned_to || '',
          organizationId: lead.organization_id || profile.organization_id || '',
          updatedById: profile.id,
          updatedByName: profile.name || profile.full_name || 'Team Member'
        }).catch(err => console.error('Error triggering status change notification:', err))
      }

      // Store old data for timeline event
      const oldData = { ...lead }

      // Update local state
      const updatedLead = {
        ...lead,
        status: activeNewStatus,
        description: newDescription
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
      const message = error instanceof Error ? error.message : 'Unknown error'
      await Swal.fire({
        title: 'Error!',
        text: message.includes('Failed') ? message : `Failed to update status: ${message}`,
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
    <Modal
      isOpen
      onClose={() => {}}
      title="Status Change"
      subtitle="Update lead status with description"
      hideCloseButton
      disableDismiss
      icon="fas fa-exchange-alt"
      size="md"
      footer={
        <ModalActions>
          <Button
            variant="secondary"
            size="sm"
            icon="fas fa-times"
            onClick={handleCancel}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving || !isDescriptionValid}>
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
          </Button>
        </ModalActions>
      }
    >
      <div className="space-y-6">
          
        <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
          <p className="text-xs font-medium text-neutral-600 uppercase tracking-wide mb-3">Status Transition</p>
          <div className="flex items-center justify-between gap-4">
              
            <div className="flex-1">
              <p className="text-xs font-medium text-neutral-600 mb-2">From</p>
              <div className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 ${getStatusColor(oldStatus)} font-semibold`}>
                <i className={`fas ${getStatusIcon(oldStatus)} text-sm`}></i>
                <span className="text-sm">{oldStatus || 'Not Contacted'}</span>
              </div>
            </div>

              
            <div className="flex-shrink-0 pt-6">
              <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center">
                <i className="fas fa-arrow-right text-primary text-lg"></i>
              </div>
            </div>

              
            <div className="flex-1 text-right">
              <p className="text-xs font-medium text-neutral-600 mb-2">To</p>
              <div className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 ${getStatusColor(activeNewStatus)} font-semibold ml-auto`}>
                <i className={`fas ${getStatusIcon(activeNewStatus)} text-sm`}></i>
                <span className="text-sm">{activeNewStatus}</span>
              </div>
            </div>
          </div>
        </div>

          

          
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

          
        <FormField label="Status Change Description" required>
          <div className="relative">
            <Textarea
              value={description}
              onChange={handleDescriptionChange}
              placeholder="Provide a detailed explanation for this status change. Describe what happened, why the status changed, and any relevant context..."
              rows={6}
              className="pr-12 resize-none"
            />
            <div className="absolute right-3 top-3">
              {isDescriptionValid ? (
                <i className="fas fa-check-circle text-success text-lg"></i>
              ) : (
                <i className="fas fa-exclamation-circle text-error text-lg"></i>
              )}
            </div>
          </div>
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
          <div className="mt-2 h-1.5 bg-neutral-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${isDescriptionValid ? 'bg-success' : 'bg-error'
                }`}
              style={{ width: `${Math.min(100, (trimmedLength / MIN_DESCRIPTION_LENGTH) * 100)}%` }}
            ></div>
          </div>
        </FormField>
      </div>
    </Modal>
  )
}
