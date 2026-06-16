import { useState, useEffect, useCallback } from 'react'
import type { Database } from '../types/db'
import Swal from 'sweetalert2'
import { fetchAssignableUsersForLeads, updateLeadApi } from '../services/leadsServerApi'
import { createAutoTimelineEvent } from '../utils/timelineUtils'
import { notifyDealConversion } from '../utils/notifications'
import { useActivityLog } from '../hooks/useActivityLog'


type Lead = Database['public']['Tables']['leads']['Row']

interface DealConversionModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  lead: Lead
  currentUserId: string
}

interface UserOption {
  id: string
  name: string
  email: string
}

export default function DealConversionModal({
  isOpen,
  onClose,
  onSuccess,
  lead,
  currentUserId
}: DealConversionModalProps) {
  const [createContact, setCreateContact] = useState(true)
  const [createDeal, setCreateDeal] = useState(true)
  const [dealOwner, setDealOwner] = useState('')
  // Notify checkbox removed due to unused functionality
  const [assignableUsers, setAssignableUsers] = useState<UserOption[]>([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [isConverting, setIsConverting] = useState(false)
  const [hasWarning, setHasWarning] = useState(false)
  const { logActivity } = useActivityLog()

  const fetchAssignableUsers = useCallback(async () => {
    setLoadingUsers(true)
    try {
      const orgId = lead.organization_id || undefined
      const data = await fetchAssignableUsersForLeads(orgId)
      setAssignableUsers(
        data.filter((u) =>
          ['administrator', 'organization', 'manager', 'agent', 'independent_agent', 'channel_partner'].includes(
            u.role
          )
        )
      )
    } catch (error) {
      console.error('Error fetching assignable users:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to load users. Please try again.',
        icon: 'error',
        didOpen: () => {
          // Ensure SweetAlert appears above the modal
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10001'
          }
        }
      })
    } finally {
      setLoadingUsers(false)
    }
  }, [lead.organization_id])

  useEffect(() => {
    if (isOpen) {
      fetchAssignableUsers()
      // Set the default owner to the assigned person if available, otherwise current user
      const defaultOwner = lead.assigned_to || currentUserId
      setDealOwner(defaultOwner)

      // Show warning if lead is not assigned
      if (!lead.assigned_to) {
        setHasWarning(true)
        // Clear dealOwner when lead is unassigned to prevent conversion
        setDealOwner('')
      } else {
        setHasWarning(false)
      }
    }
  }, [isOpen, lead.assigned_to, currentUserId, fetchAssignableUsers])

  const handleConvert = async () => {
    // First check if lead is assigned
    if (!lead.assigned_to) {
      await Swal.fire({
        title: 'Lead Not Assigned!',
        text: 'This lead is not assigned to anyone. Please assign the lead to a team member before converting to a deal.',
        icon: 'warning',
        confirmButtonText: 'OK',
        didOpen: () => {
          // Ensure SweetAlert appears above the modal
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
          // Ensure SweetAlert appears above the modal
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10001'
          }
        }
      })
      return
    }

    if (!dealOwner) {
      await Swal.fire({
        title: 'Owner Required!',
        text: 'Please select an owner for the new records.',
        icon: 'warning',
        didOpen: () => {
          // Ensure SweetAlert appears above the modal
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10001'
          }
        }
      })
      return
    }

    setIsConverting(true)
    try {
      const updateData: Partial<Database['public']['Tables']['leads']['Update']> = {
        is_deal: true,
        status: 'Qualified',
        deal_stage: 'Qualified',
        deal_start_date: new Date().toISOString().split('T')[0],
      }

      if (dealOwner && dealOwner !== lead.assigned_to) {
        updateData.assigned_to = dealOwner
      }

      await updateLeadApi(lead.id, updateData as Record<string, unknown>)

      const selectedOwner = assignableUsers.find(u => u.id === dealOwner)
      const ownerName = selectedOwner?.name || 'Unknown'

      try {
        await createAutoTimelineEvent({
          leadId: lead.id,
          eventType: 'status_change',
          eventSubtype: 'status_updated',
          title: 'Lead Converted to Deal',
          description: `Lead converted to deal and assigned to ${ownerName}`,
          metadata: { owner_id: dealOwner, owner_name: ownerName },
        })
      } catch (timelineError) {
        console.error('Deal conversion timeline event failed (conversion succeeded):', timelineError)
      }

      void notifyDealConversion({
        leadId: lead.id,
        leadName: leadDisplayName,
        organizationId: lead.organization_id || '',
        agentId: dealOwner
      }).catch((notificationError) => {
        console.error('Deal conversion notifications failed (conversion succeeded):', notificationError)
      })


      // Close modal first, then show success message
      onClose()
      onSuccess()
      logActivity('lead_converted_to_deal', 'action', { leadId: lead.id, leadName: leadDisplayName, dealOwner })

      // Use setTimeout to ensure modal is fully closed and removed from DOM before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Lead successfully converted to deal',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          didOpen: () => {
            // Ensure SweetAlert appears above everything
            const container = document.querySelector('.swal2-container') as HTMLElement
            if (container) {
              container.style.zIndex = '10001'
            }
            // Also set backdrop z-index higher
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
          // Ensure SweetAlert appears above the modal
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10001'
          }
          // Also set backdrop z-index higher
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
    setDealOwner(lead.assigned_to || currentUserId)
    setHasWarning(false)
    onClose()
  }

  if (!isOpen) return null

  const leadDisplayName = lead.full_name ||
    (lead.first_name && lead.last_name ? `${lead.first_name} ${lead.last_name}` : 'Unknown Lead')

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

          
          {hasWarning && !lead.assigned_to && (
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

          
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Owner of the New Records *
            </label>
            {dealOwner && assignableUsers.find(u => u.id === dealOwner) ? (
              // Show owner name as read-only text when owner is selected
              <div className="relative">
                <div className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg bg-neutral-50">
                  <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                    <i className="fas fa-user text-neutral-400"></i>
                  </div>
                  <span className="text-neutral-900">
                    {assignableUsers.find(u => u.id === dealOwner)?.name || 'Unknown'}
                  </span>
                </div>
              </div>
            ) : (
              // Show dropdown when no owner is selected
              <div className="relative">
                <select
                  value={dealOwner}
                  onChange={(e) => {
                    setDealOwner(e.target.value)
                    if (e.target.value) {
                      setHasWarning(false)
                    }
                  }}
                  disabled={loadingUsers}
                  className={`w-full pl-10 pr-10 py-2 border rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer ${!dealOwner ? 'border-error' : 'border-neutral-300'
                    }`}
                  style={{
                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                    backgroundPosition: 'right 0.5rem center',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '1.2em 1.2em'
                  }}
                >
                  <option value="">Select an owner...</option>
                  {assignableUsers.map((user) => (
                    <option key={user.id} value={user.id}>
                      {user.name}
                    </option>
                  ))}
                </select>
                <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                  <i className="fas fa-user text-neutral-400"></i>
                </div>
              </div>
            )}
            {!dealOwner && (
              <p className="mt-1 text-xs text-error">Please select an owner for the deal</p>
            )}

          </div>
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
            disabled={isConverting || !createDeal || !dealOwner || !lead.assigned_to}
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
