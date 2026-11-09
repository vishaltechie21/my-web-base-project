import { useState } from 'react'
import type { Database } from '@shared/types/db'
import Swal from 'sweetalert2'
import { updateLeadApi } from '@crm/leads/api/leadsServerApi'
import { createAutoTimelineEvent } from '@crm/activities/utils/timelineUtils'
import { notifyDealConversion } from '@shared/utils/notifications'
import { useActivityLog } from '@shared/hooks/useActivityLog'

type Lead = Database['public']['Tables']['leads']['Row']

interface DealConversionModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  lead: Lead
  currentUserId: string
}

export default function DealConversionModal({
  isOpen,
  onClose,
  onSuccess,
  lead,
}: DealConversionModalProps) {
  const [createContact, setCreateContact] = useState(true)
  const [createDeal, setCreateDeal] = useState(true)
  const [isConverting, setIsConverting] = useState(false)
  const { logActivity } = useActivityLog()

  const leadDisplayName =
    lead.full_name ||
    (lead.first_name && lead.last_name ? `${lead.first_name} ${lead.last_name}` : 'Unknown Lead')

  const handleConvert = async () => {
    if (!lead.assigned_to) {
      await Swal.fire({
        title: 'Lead Not Assigned!',
        text: 'This lead is not assigned to anyone. Please assign the lead to a team member before converting to a deal.',
        icon: 'warning',
        confirmButtonText: 'OK',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10001'
          }
        }
      })
      return
    }

    if (!createDeal) {
      await Swal.fire({
        title: 'Error!',
        text: 'Please enable "Create a new Deal for this Contact" to continue.',
        icon: 'error',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10001'
          }
        }
      })
      return
    }

    const dealOwnerId = lead.assigned_to

    setIsConverting(true)
    try {
      const updateData: Partial<Database['public']['Tables']['leads']['Update']> = {
        is_deal: true,
        status: 'Qualified',
        deal_stage: 'Qualified',
        deal_start_date: new Date().toISOString().split('T')[0],
      }

      await updateLeadApi(lead.id, updateData as Record<string, unknown>)

      try {
        await createAutoTimelineEvent({
          leadId: lead.id,
          eventType: 'status_change',
          eventSubtype: 'status_updated',
          title: 'Lead Converted to Deal',
          description: 'Lead converted to deal',
          metadata: { owner_id: dealOwnerId },
        })
      } catch (timelineError) {
        console.error('Deal conversion timeline event failed (conversion succeeded):', timelineError)
      }

      void notifyDealConversion({
        leadId: lead.id,
        leadName: leadDisplayName,
        organizationId: lead.organization_id || '',
        agentId: dealOwnerId,
      }).catch((notificationError) => {
        console.error('Deal conversion notifications failed (conversion succeeded):', notificationError)
      })

      onClose()
      onSuccess()
      logActivity('lead_converted_to_deal', 'action', {
        leadId: lead.id,
        leadName: leadDisplayName,
        dealOwner: dealOwnerId,
      })

      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Lead successfully converted to deal',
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
      console.error('Error converting lead to deal:', error)
      const message = error instanceof Error ? error.message : 'Unknown error'
      await Swal.fire({
        title: 'Error!',
        text: message.includes('Failed') ? message : `Failed to convert lead to deal: ${message}`,
        icon: 'error',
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
    } finally {
      setIsConverting(false)
    }
  }

  const handleCancel = () => {
    setCreateContact(true)
    setCreateDeal(true)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleCancel}
        aria-hidden="true"
      />

      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-lg mx-4">
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <h2 className="text-2xl font-semibold text-neutral-800">Convert Lead</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <p className="text-sm text-neutral-600 mb-1">Converting Lead</p>
            <p className="text-lg font-semibold text-neutral-900">{leadDisplayName}</p>
          </div>

          <div className="bg-neutral-50 rounded-lg p-4">
            <div className="flex items-center">
              <input
                type="checkbox"
                id="createContact"
                checked={createContact}
                onChange={(e) => setCreateContact(e.target.checked)}
                disabled
                className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary cursor-not-allowed"
              />
              <label htmlFor="createContact" className="ml-3 text-sm font-medium text-neutral-700">
                Create New Contact
              </label>
            </div>
            {createContact && (
              <div className="mt-3 ml-7">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-neutral-200 text-neutral-700 text-sm font-medium">
                    {leadDisplayName}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="flex items-center">
              <input
                type="checkbox"
                checked={createDeal}
                onChange={(e) => setCreateDeal(e.target.checked)}
                className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
              />
              <span className="ml-3 text-sm font-medium text-neutral-700">
                Create a new Deal for this Contact
              </span>
            </label>
          </div>

          {!lead.assigned_to && (
            <div className="bg-warning-light border border-warning rounded-lg p-4">
              <div className="flex items-start">
                <i className="fas fa-exclamation-triangle text-warning mt-0.5 mr-3"></i>
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-warning-dark mb-1">Lead Not Assigned</h3>
                  <p className="text-sm text-warning-dark">
                    This lead is not assigned to anyone. Please assign the lead to a team member before converting to a deal.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={handleCancel}
            disabled={isConverting}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
          >
            Cancel
          </button>
          <button
            onClick={handleConvert}
            disabled={isConverting || !createDeal || !lead.assigned_to}
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {isConverting ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Converting...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Convert
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
