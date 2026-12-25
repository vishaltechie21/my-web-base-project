import { useState, useEffect } from 'react'
import { supabase } from '@core/supabase/client'
import Swal from 'sweetalert2'
import { createAutoTimelineEvent } from '@crm/activities/utils/timelineUtils'
import { Button, FormField, Textarea, Modal, ModalActions } from '@shared/components/ui'

interface CallDescriptionModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string

  callDetails?: {
    call_status: string
    duration: string | number
    recording_url: string

    [key: string]: string | number | undefined | null
  }
}

const MIN_DESCRIPTION_LENGTH = 20

export default function CallDescriptionModal({
  isOpen,
  onClose,
  onSuccess,
  leadId,
  callDetails
}: CallDescriptionModalProps) {

  const [description, setDescription] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setDescription('')
    }
  }, [isOpen])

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
        error: `Please provide at least ${MIN_DESCRIPTION_LENGTH} characters for the call description.`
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

    setIsSaving(true)
    try {
      const newDescription = description.trim()

      // Update lead with new description (no status change)
      const { error } = await supabase
        .from('leads')
        .update({
          description: newDescription
        })
        .eq('id', leadId)

      if (error) throw error

      // Create timeline event for call description
      await createAutoTimelineEvent({
        leadId,
        eventType: 'call',
        eventSubtype: 'outbound_call',
        title: 'Call Description Added',
        description: newDescription,
        metadata: {
          call_details: callDetails,
          description_added: true
        }
      })

      // Close modal first
      onClose()
      onSuccess()

      // Use setTimeout to ensure modal is fully closed before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Call description saved successfully',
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
      }, 100)
    } catch (error) {
      console.error('Error saving call description:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to save call description. Please try again.',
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

  if (!isOpen) return null

  const trimmedLength = description.trim().length
  const remainingChars = MIN_DESCRIPTION_LENGTH - trimmedLength
  const isDescriptionValid = validateDescription(description).isValid

  return (
    <Modal
      isOpen
      onClose={() => {}}
      title="Add Call Description"
      subtitle="Provide details about the call"
      hideCloseButton
      disableDismiss
      icon="fas fa-comment-dots"
      size="lg"
      footer={
        <ModalActions>
          <Button
            variant="secondary"
            size="sm"
            icon="fas fa-times"
            onClick={onClose}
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
                Save Description
              </>
            )}
          </Button>
        </ModalActions>
      }
    >
      <div className="space-y-6">
          
        {callDetails && (
          <div className="bg-primary-50 border border-primary-200 rounded-lg p-4">
            <div className="flex items-center gap-2 text-primary-dark mb-2">
              <i className="fas fa-info-circle"></i>
              <span className="font-semibold">Call Information</span>
            </div>
            <div className="text-sm text-neutral-700 space-y-1">
              <p>Duration: {callDetails.duration} seconds</p>
              {callDetails.call_status && (
                <p>Status: {callDetails.call_status}</p>
              )}
            </div>
          </div>
        )}

          
        <FormField label="Call Description" required>
          <Textarea
            value={description}
            onChange={handleDescriptionChange}
            placeholder="Provide a detailed explanation about the call. Describe what happened, what was discussed, and any relevant context..."
            rows={6}
            invalid={trimmedLength > 0 && !isDescriptionValid}
            className="resize-none"
          />
          <div className="flex justify-between items-center mt-2">
            {remainingChars > 0 ? (
              <p className="text-sm text-error flex items-center gap-1">
                <i className="fas fa-exclamation-circle"></i>
                {remainingChars} more characters required
              </p>
            ) : (
              <p className="text-sm text-success flex items-center gap-1">
                <i className="fas fa-check-circle"></i>
                Description is valid
              </p>
            )}
            <p className="text-sm text-neutral-500">
              {trimmedLength} / {MIN_DESCRIPTION_LENGTH}
            </p>
          </div>
        </FormField>
      </div>
    </Modal>
  )
}

