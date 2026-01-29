import { useState, useEffect } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { createAutoTimelineEvent } from '../utils/timelineUtils'
import type { Database } from '../../supabase/types/database.types'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface CallDescriptionModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
  lead: LeadRow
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
  lead: _lead,
  callDetails
}: CallDescriptionModalProps) {
  // Use lead.id instead of passing prop if needed, or just suppress usage warning if intended for future use.
  // Actually the error was specifically "lead" is unused. leadId IS used.
  // Let's just prefix it with _ to satisfy the linter if we want to keep the prop for API compatibility or future use, 
  // OR just remove it from destructuring if not needed.
  // The user rule says "Allowed unused args must match /^_/u".
  // So we can destructure it as _lead.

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
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-primary p-6 rounded-t-2xl shadow-md z-10">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-sm">
              <i className="fas fa-comment-dots text-2xl text-white"></i>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">Add Call Description</h2>
              <p className="text-white text-sm mt-1 opacity-90">Provide details about the call</p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
          {/* Call Details Info */}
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

          {/* Description Input */}
          <div>
            <label className="block text-sm font-semibold text-neutral-800 mb-3 flex items-center gap-2">
              <i className="fas fa-file-alt text-primary"></i>
              <span>Call Description</span>
              <span className="text-error">*</span>
            </label>
            <textarea
              value={description}
              onChange={handleDescriptionChange}
              placeholder="Provide a detailed explanation about the call. Describe what happened, what was discussed, and any relevant context..."
              rows={6}
              className={`w-full px-4 py-3 border-2 rounded-lg focus:ring-2 focus:ring-primary transition-all duration-200 text-sm resize-none ${trimmedLength > 0 && !isDescriptionValid
                ? 'border-error focus:border-error'
                : 'border-neutral-300 focus:border-primary'
                }`}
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
          </div>
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-neutral-50 px-6 py-4 rounded-b-2xl border-t border-neutral-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-6 py-2.5 border-2 border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-100 transition-colors duration-200 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <i className="fas fa-times"></i>
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !isDescriptionValid}
            className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-md"
          >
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
          </button>
        </div>
      </div>
    </div>
  )
}

