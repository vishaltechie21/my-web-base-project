import { useState } from 'react'
import { createPortal } from 'react-dom'
import Swal from 'sweetalert2'
import type { LeadUnitSummary } from '@shared/types/unitRelease'
import type { CrmUserProfile } from '@shared/types/user'
import type { Database } from '@shared/types/db'
import { unitReleaseRequestService } from '@shared/api/unitReleaseRequestService'
import { Button, FormField, Modal, ModalActions, Textarea } from '@shared/components/ui'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface UnitReleaseRequestModalProps {
  isOpen: boolean
  onClose: () => void
  unit: LeadUnitSummary | null
  lead: LeadRow | null
  profile: CrmUserProfile | null
  onSuccess: () => void
}

export default function UnitReleaseRequestModal({
  isOpen,
  onClose,
  unit,
  lead,
  profile,
  onSuccess
}: UnitReleaseRequestModalProps) {
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!isOpen || !unit || !lead) {
    return null
  }

  const handleSubmit = async () => {
    if (!profile?.id) {
      void Swal.fire({
        title: 'Not Authorized',
        text: 'Please sign in again to create a release request.',
        icon: 'error'
      })
      return
    }

    if (!reason.trim()) {
      void Swal.fire({
        title: 'Reason Required',
        text: 'Please provide a short reason for releasing this unit.',
        icon: 'info'
      })
      return
    }

    try {
      setSubmitting(true)
      await unitReleaseRequestService.createReleaseRequest({
        leadId: lead.id,
        plotId: unit.id,
        reason: reason.trim(),
        organizationId: lead.organization_id ?? profile.organization_id ?? profile.id,
        requestedBy: profile.id,
        holdSnapshot: {
          holdBy: unit.holdBy,
          holdValidTill: unit.holdValidTill,
          status: unit.status
        }
      })
      setReason('')
      onSuccess()
      onClose()
      void Swal.fire({
        title: 'Request Submitted',
        text: 'Your manager has been notified about this release request.',
        icon: 'success'
      })
    } catch (error) {
      console.error(error)
      void Swal.fire({
        title: 'Failed to Submit',
        text: error instanceof Error ? error.message : 'Unable to create release request',
        icon: 'error'
      })
    } finally {
      setSubmitting(false)
    }
  }

  return createPortal(
    <Modal
      isOpen
      onClose={onClose}
      title="Request Unit Release"
      subtitle={<>Unit {unit.plotNumber}</>}
      icon="fas fa-unlock"
      size="lg"
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || !reason.trim()}
            size="sm"
          >
            {submitting ? (
              <span className="flex items-center">
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Submitting
              </span>
            ) : (
              'Submit Request'
            )}
          </Button>
        </ModalActions>
      }
    >
      <div>
        <div className="p-3 space-y-3">
          <div className="space-y-3">
            <FormField label="Reason" required>
              <Textarea
                rows={4}
                value={reason}
                onChange={event => setReason(event.target.value)}
                placeholder="Explain why this unit needs to be released..."
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3 text-sm text-neutral-600 bg-neutral-50 rounded-lg p-3">
              <div>
                <p className="text-neutral-500">Currently Held By</p>
                <p className="font-semibold text-neutral-800">
                  {(() => {
                    if (!unit.holdBy) return 'Not Assigned'
                    try {
                      const holdByStr = typeof unit.holdBy === 'string' ? unit.holdBy : JSON.stringify(unit.holdBy)
                      if (holdByStr.trim().startsWith('[')) {
                        const holds = JSON.parse(holdByStr) as Array<{ name: string; till: string | null }>
                        return holds.map(h => h.name).join(', ')
                      }
                      return unit.holdBy // Legacy string
                    } catch {
                      return unit.holdBy // Fallback
                    }
                  })()}
                </p>
              </div>
              <div>
                <p className="text-neutral-500">Hold Status</p>
                <p className="font-semibold text-neutral-800 capitalize">{STATUS_LABELS[unit.status]}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modal>,
    document.body
  )
}

const STATUS_LABELS: Record<LeadUnitSummary['status'], string> = {
  available: 'Available',
  sold: 'Sold',
  hold: 'Hold',
  strong_hold: 'Strong Hold',
  registry: 'Registry',
  resell: 'Resell'
}

