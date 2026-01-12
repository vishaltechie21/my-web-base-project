import { useState } from 'react'
import { createPortal } from 'react-dom'
import Swal from 'sweetalert2'
import type { LeadUnitSummary } from '../types/unitRelease'
import type { CrmUserProfile } from '../types/user'
import type { Database } from '../../supabase/types/database.types'
import { unitReleaseRequestService } from '../services/unitReleaseRequestService'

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
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-neutral-900/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      ></div>
      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-neutral-200 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b border-neutral-200 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center text-white text-xl shadow-lg">
              <i className="fas fa-unlock"></i>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-neutral-900">Request Unit Release</h2>
              <p className="text-sm text-neutral-500">Unit {unit.plotNumber}</p>
            </div>
          </div>
          <button
            type="button"
            className="text-neutral-400 hover:text-neutral-600 transition-colors p-1 rounded-lg hover:bg-neutral-100"
            onClick={onClose}
            aria-label="Close"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="p-6 space-y-5">
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-1">Reason <span className="text-error">*</span></label>
                <textarea
                  className="w-full border border-neutral-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary"
                  rows={4}
                  value={reason}
                  onChange={event => setReason(event.target.value)}
                  placeholder="Explain why this unit needs to be released..."
                />
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm text-neutral-600 bg-neutral-50 rounded-lg p-3">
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
                      } catch (e) {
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

        <div className="border-t border-neutral-200 bg-neutral-50 p-6 flex justify-end space-x-3 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100 transition-colors"
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || !reason.trim()}
            className={`px-5 py-2 rounded-lg text-white font-semibold transition-colors ${submitting || !reason.trim()
              ? 'bg-primary/70 cursor-not-allowed opacity-50'
              : 'bg-primary hover:bg-primary-dark'
              }`}
          >
            {submitting ? (
              <span className="flex items-center">
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Submitting
              </span>
            ) : (
              'Submit Request'
            )}
          </button>
        </div>
      </div>
    </div>,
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

