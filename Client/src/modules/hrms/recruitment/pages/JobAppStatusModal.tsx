import { useState, useEffect } from 'react'
import type { JobApplicationStatus } from '@hrms/recruitment/api/recruitmentService'
import { Button, FormField, Textarea, Modal, ModalActions } from '@shared/components/ui'

interface JobAppStatusModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (newStatus: JobApplicationStatus, description: string) => Promise<void>
  oldStatus: JobApplicationStatus
  newStatus: JobApplicationStatus
  candidateName: string
}

const MIN_DESCRIPTION_LENGTH = 20

const STATUS_META: Record<string, { label: string; icon: string; color: string; bg: string; border: string }> = {
  new:         { label: 'New',         icon: 'fa-sparkles',      color: 'text-blue-700',    bg: 'bg-blue-50',    border: 'border-blue-300' },
  telephonic:  { label: 'Telephonic',  icon: 'fa-phone',         color: 'text-indigo-700',  bg: 'bg-indigo-50',  border: 'border-indigo-300' },
  screening:   { label: 'Screening',   icon: 'fa-magnifying-glass', color: 'text-amber-700', bg: 'bg-amber-50',  border: 'border-amber-300' },
  on_hold:     { label: 'On Hold',     icon: 'fa-pause-circle',  color: 'text-neutral-700', bg: 'bg-neutral-100',border: 'border-neutral-300' },
  shortlisted: { label: 'Shortlisted', icon: 'fa-check-circle',  color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-300' },
  rejected:    { label: 'Rejected',    icon: 'fa-times-circle',  color: 'text-red-700',     bg: 'bg-red-50',     border: 'border-red-300' },
}

export default function JobAppStatusModal({
  isOpen,
  onClose,
  onSave,
  oldStatus,
  newStatus,
  candidateName,
}: JobAppStatusModalProps) {
  const [description, setDescription] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setDescription('')
    }
  }, [isOpen])

  // Prevent ESC from closing
  useEffect(() => {
    if (!isOpen) return
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen])

  if (!isOpen) return null

  const trimmed = description.trim()
  const trimmedLength = trimmed.length
  const hasActualText = /[A-Za-z]/.test(trimmed)
  const isValid = trimmedLength >= MIN_DESCRIPTION_LENGTH && hasActualText
  const remaining = Math.max(0, MIN_DESCRIPTION_LENGTH - trimmedLength)

  const fromMeta = STATUS_META[oldStatus] || STATUS_META.new
  const toMeta = STATUS_META[newStatus] || STATUS_META.new

  const handleSave = async () => {
    if (!isValid) return
    setIsSaving(true)
    try {
      await onSave(newStatus, trimmed)
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Modal
      isOpen
      onClose={() => {}}
      title="Status Change"
      subtitle={<>Update application status for <span className="font-medium">{candidateName}</span></>}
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
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={isSaving || !isValid}>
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
        {/* Status Transition */}
        <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
          <p className="text-xs font-medium text-neutral-600 uppercase tracking-wide mb-3">
            Status Transition
          </p>
          <div className="flex items-center justify-between gap-4">
            {/* From */}
            <div className="flex-1">
              <p className="text-xs font-medium text-neutral-600 mb-2">From</p>
              <div className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 ${fromMeta.bg} ${fromMeta.border} ${fromMeta.color} font-semibold`}>
                <i className={`fas ${fromMeta.icon} text-sm`}></i>
                <span className="text-sm">{fromMeta.label}</span>
              </div>
            </div>

            {/* Arrow */}
            <div className="flex-shrink-0 pt-6">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <i className="fas fa-arrow-right text-primary text-lg"></i>
              </div>
            </div>

            {/* To */}
            <div className="flex-1 text-right">
              <p className="text-xs font-medium text-neutral-600 mb-2">To</p>
              <div className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border-2 ${toMeta.bg} ${toMeta.border} ${toMeta.color} font-semibold ml-auto`}>
                <i className={`fas ${toMeta.icon} text-sm`}></i>
                <span className="text-sm">{toMeta.label}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Description */}
        <FormField
          label={<><span>{newStatus === 'rejected' ? 'Rejection Reason' : 'Status Change Description'}</span></>}
          required
        >
          <div className="relative">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={
                newStatus === 'rejected'
                  ? 'Provide the reason for rejecting this application. Explain what criteria were not met...'
                  : 'Provide a detailed explanation for this status change. Describe what happened, why the status changed, and any relevant context...'
              }
              rows={5}
              className="pr-12 resize-none"
            />
            <div className="absolute right-3 top-3">
              {isValid ? (
                <i className="fas fa-check-circle text-emerald-500 text-lg"></i>
              ) : (
                <i className="fas fa-exclamation-circle text-red-500 text-lg"></i>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {!isValid ? (
                <>
                  <i className="fas fa-info-circle text-red-500 text-xs"></i>
                  <span className="text-xs font-medium text-red-500">
                    {!hasActualText && trimmedLength >= MIN_DESCRIPTION_LENGTH
                      ? 'Description must contain actual text'
                      : `${remaining} more ${remaining === 1 ? 'character' : 'characters'} required`}
                  </span>
                </>
              ) : (
                <>
                  <i className="fas fa-check-circle text-emerald-500 text-xs"></i>
                  <span className="text-xs font-medium text-emerald-500">
                    Description meets minimum requirement
                  </span>
                </>
              )}
            </div>
            <div
              className={`text-xs font-semibold px-2 py-1 rounded ${
                isValid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
              }`}
            >
              {trimmedLength} / {MIN_DESCRIPTION_LENGTH}
            </div>
          </div>
          <div className="mt-2 h-1.5 bg-neutral-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${isValid ? 'bg-emerald-500' : 'bg-red-500'}`}
              style={{ width: `${Math.min(100, (trimmedLength / MIN_DESCRIPTION_LENGTH) * 100)}%` }}
            ></div>
          </div>
        </FormField>
      </div>
    </Modal>
  )
}
