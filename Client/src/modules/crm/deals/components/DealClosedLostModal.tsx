import { useState, useEffect, useMemo } from 'react'
import Swal from 'sweetalert2'
import { fetchLeadByIdApi, updateLeadApi, fetchUserForAssignment } from '@crm/leads/api/leadsServerApi'
import { fetchPlotsByIdsForDeal, fetchProjectNameForDeal, fetchBlockNameForDeal } from '@crm/deals/api/dealInventoryReadApi'
import { timelineService } from '@crm/activities/api/timelineService'
import { ProjectService } from '@crm/projects/api/projectService'
import { unitReleaseRequestService } from '@crm/deals/api/unitReleaseRequestService'
import { NumberInput } from '@shared/components/NumberInput'
import { useFeatures } from '@shared/hooks/useFeatures'
import { usePermissions } from '@core/auth/permissions-context'
import { useAuthorizationAccess } from '@core/auth/authorization-context'
import { canSelectProjectInDealStage } from '@shared/utils/unitsAccess'
import { hasPermissionSync } from '@shared/utils/permissions'
import { useProfile } from '@shared/hooks/useProfile'
import { useActivityLog } from '@shared/hooks/useActivityLog'
import { DEAL_VALUE_DIGIT_LIMIT, formatDealValueInput, isDealValueWithinLimit } from '@crm/deals/utils/dealValue'

const bringSwalToFront = () => {
  const container = document.querySelector('.swal2-container') as HTMLElement | null
  if (container) {
    container.style.zIndex = '10001'
    // demo 
  }

  const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement | null
  if (backdrop) {
    backdrop.style.zIndex = '10000'
  }
}

interface DealClosedLostModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  leadId: string
}

const normalizeLeadPlotIds = (lead?: {
  plot_ids?: string[] | null
  primary_plot_id?: string | null
  plot_id?: string | null
}): string[] => {
  if (lead?.plot_ids && lead.plot_ids.length > 0) {
    return lead.plot_ids.filter(Boolean) as string[]
  }
  if (lead?.primary_plot_id) {
    return [lead.primary_plot_id]
  }
  if (lead?.plot_id) {
    return [lead.plot_id]
  }
  return []
}

const LOSS_REASONS = [
  'Competitor won',
  'Budget constraints',
  'Not interested',
  'Timing not right',
  'Found another solution',
  'Project cancelled',
  'Decision maker changed',
  'Price too high',
  'Feature requirements not met',
  'Other'
]

export default function DealClosedLostModal({
  isOpen,
  onClose,
  onSuccess,
  leadId
}: DealClosedLostModalProps) {
  const { hasFeature } = useFeatures()
  const { data: profile } = useProfile()
  const { hasPermission } = usePermissions()
  const { can } = useAuthorizationAccess()
  const { logActivity } = useActivityLog()
  const hasInventoryFeature = canSelectProjectInDealStage(profile ?? null, hasPermission, hasFeature, can)
  const [budget, setBudget] = useState('')
  const [lossReason, setLossReason] = useState('')
  const [customReason, setCustomReason] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [initialValues, setInitialValues] = useState<{
    budget: string
    lossReason: string
    customReason: string
  } | null>(null)

  // Load initial values when modal opens
  useEffect(() => {
    if (isOpen) {
      const loadInitials = async () => {
        try {
          const { lead: currentLead } = await fetchLeadByIdApi(leadId)

          if (currentLead?.deal_stage === 'Closed Lost') {
            setInitialValues({
              budget: currentLead.deal_value ? String(currentLead.deal_value) : '',
              lossReason: (currentLead.deal_loss_reason as string) || '',
              customReason: ''
            })
            // Pre-fill form with existing values
            setBudget(currentLead.deal_value ? String(currentLead.deal_value) : '')
            setLossReason((currentLead.deal_loss_reason as string) || '')
            setCustomReason('')
          } else {
            setInitialValues({
              budget: '',
              lossReason: '',
              customReason: ''
            })
            setBudget('')
            setLossReason('')
            setCustomReason('')
          }
        } catch (error) {
          console.error('Error loading initial values:', error)
          setInitialValues(null)
          setBudget('')
          setLossReason('')
          setCustomReason('')
        }
      }
      void loadInitials()
    } else {
      setInitialValues(null)
    }
  }, [isOpen, leadId])

  // Check if values have changed from initial values
  const hasValuesChanged = useMemo(() => {
    if (!initialValues) return true // If no initial values, allow save

    const budgetChanged = budget !== initialValues.budget
    const reasonChanged = lossReason !== initialValues.lossReason
    const customChanged = customReason.trim() !== initialValues.customReason.trim()

    return budgetChanged || reasonChanged || customChanged
  }, [initialValues, budget, lossReason, customReason])

  const handleSave = async () => {
    if (!budget || isNaN(Number(budget)) || Number(budget) <= 0) {
      await Swal.fire({
        title: 'Invalid Budget!',
        text: 'Please enter a valid budget greater than 0.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (!isDealValueWithinLimit(budget)) {
      await Swal.fire({
        title: 'Budget Too Large',
        text: `Please keep the budget within ${DEAL_VALUE_DIGIT_LIMIT} digits before the decimal point.`,
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    if (!lossReason) {
      await Swal.fire({
        title: 'Reason Required!',
        text: 'Please select a reason for losing this deal.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    // If "Other" is selected, require custom reason text
    if (lossReason === 'Other' && !customReason.trim()) {
      await Swal.fire({
        title: 'Custom Reason Required!',
        text: 'Please provide details for "Other" reason.',
        icon: 'warning',
        didOpen: bringSwalToFront
      })
      return
    }

    setIsSaving(true)
    try {
      const { lead: currentLead } = await fetchLeadByIdApi(leadId)

      let agentName = profile?.name
      const assignedTo = currentLead?.assigned_to as string | null | undefined
      if (assignedTo) {
        try {
          const assignee = await fetchUserForAssignment(assignedTo)
          if (assignee?.name) agentName = assignee.name
        } catch (error) {
          console.error('Error fetching assignee details:', error)
        }
      }

      const oldStage = (currentLead?.deal_stage as string) || 'Not Set'
      const linkedPlotIds = normalizeLeadPlotIds(
        currentLead as {
          plot_ids?: string[] | null
          primary_plot_id?: string | null
          plot_id?: string | null
        }
      )

      if (hasInventoryFeature && linkedPlotIds.length > 0 && !hasPermissionSync(profile, 'change_unit_status_via_deal_stages')) {
        await Swal.fire({
          title: 'Permission Denied',
          text: 'You do not have permission to change unit status via deal stages.',
          icon: 'error',
          didOpen: bringSwalToFront
        })
        setIsSaving(false)
        return
      }

      // Determine the final reason text
      const finalReason = lossReason === 'Other' ? customReason.trim() : lossReason

      // Update deal stage to Closed Lost and save loss reason to database
      const leadUpdatePayload: {
        deal_stage: string
        deal_value: number
        deal_end_date: string
        deal_loss_reason: string
        plot_id: string | null
        primary_plot_id: string | null
        plot_ids: string[]
      } = {
        deal_stage: 'Closed Lost',
        deal_value: Number(budget),
        deal_end_date: new Date().toISOString().split('T')[0],
        deal_loss_reason: finalReason,
        plot_id: null,
        primary_plot_id: null,
        plot_ids: []
      }

      await updateLeadApi(leadId, leadUpdatePayload as Record<string, unknown>)

      const releasedUnitDescriptions: string[] = []
      if (hasInventoryFeature && linkedPlotIds.length > 0) {
        if (!profile) {
          throw new Error('User profile not found')
        }

        for (const plotId of linkedPlotIds) {
          try {
            const plotRows = await fetchPlotsByIdsForDeal([plotId])
            const plotRecord = plotRows[0]

            await ProjectService.releaseUnitFromHold(
              plotId,
              profile,
              agentName,
              leadId  // ✅ Pass leadId to only remove this lead's hold entry
            )

            if (plotRecord?.plot_number) {
              let projectName = 'Unknown Project'
              if (plotRecord.project_id) {
                try {
                  const name = await fetchProjectNameForDeal(plotRecord.project_id)
                  if (name) projectName = name
                } catch (e) {
                  console.error('Error fetching project name:', e)
                }
              }

              let blockName: string | null = null
              if (plotRecord.block_id) {
                try {
                  blockName = await fetchBlockNameForDeal(plotRecord.block_id)
                } catch (e) {
                  console.error('Error fetching block name:', e)
                }
              }

              let unitDesc = plotRecord.plot_number
              if (blockName) {
                unitDesc = `${plotRecord.plot_number} (${projectName}, ${blockName})`
              } else {
                unitDesc = `${plotRecord.plot_number} (${projectName})`
              }
              releasedUnitDescriptions.push(unitDesc)
            }
          } catch (plotResetError) {
            console.error(`Error releasing unit ${plotId}:`, plotResetError)
          }
        }
      }

      const userName = profile?.name?.trim() || 'Unknown User'

      // Create timeline event for closing deal as Lost using timelineService directly to get eventId
      try {
        const eventId = await timelineService.createTimelineEvent({
          lead_id: leadId,
          event_type: 'status_change',
          event_subtype: 'status_updated',
          title: 'Deal Closed Lost',
          description: `Deal stage changed from "${oldStage}" to "Closed Lost" by ${userName}. Budget: ₹${Number(budget).toLocaleString('en-IN')}${releasedUnitDescriptions.length > 0 ? `. Units ${releasedUnitDescriptions.join(', ')} released back to availability.` : ''}`,
          metadata: {
            old_stage: oldStage,
            new_stage: 'Closed Lost',
            field: 'deal_stage',
            changed_by: userName,
            budget: Number(budget),
            loss_reason: finalReason,
            deal_end_date: new Date().toISOString().split('T')[0],
            released_units: releasedUnitDescriptions.length > 0 ? releasedUnitDescriptions : undefined
          },
          priority: 'normal',
          is_private: false
        })

        // Dispatch custom event to notify timeline components to refresh
        window.dispatchEvent(new CustomEvent('timelineEventCreated', {
          detail: { leadId: leadId, eventId }
        }))

        // Add note with budget and loss reason details
        if (eventId) {
          try {
            let noteContent = `Deal closed as lost. Budget: ₹${Number(budget).toLocaleString('en-IN')}.`
            noteContent += `\n\nReason for loss: ${finalReason}`
            if (releasedUnitDescriptions.length > 0) {
              noteContent += `\nUnits ${releasedUnitDescriptions.join(', ')} have been released and marked as available.`
            }
            await timelineService.addTimelineNote({
              event_id: eventId,
              content: noteContent,
              is_private: false
            })
          } catch (noteError) {
            console.error('Error adding timeline note:', noteError)
          }
        }
      } catch (timelineError) {
        console.error('Error creating timeline event:', timelineError)
        // Don't throw - allow the deal update to succeed even if timeline event fails
      }

      try {
        await timelineService.expirePendingReopenRequestsForLead(leadId, 'Deal closed as lost')
      } catch (expireError) {
        console.error('Error expiring pending reopen requests:', expireError)
      }

      // Cancel any pending unit release requests for this lead
      if (profile) {
        try {
          await unitReleaseRequestService.cancelPendingRequestsForLead(
            leadId,
            `Deal closed as lost. Reason: ${finalReason}`,
            profile
          )
        } catch (cancelError) {
          console.error('Error cancelling pending release requests:', cancelError)
          // Don't throw - allow the deal update to succeed even if cancellation fails
        }
      }

      // Close modal first, then show success message
      onClose()
      onSuccess()
      logActivity('deal_lost', 'action', { leadId, budget: Number(budget), lossReason: lossReason === 'Other' ? customReason.trim() : lossReason })

      // Use setTimeout to ensure modal is fully closed and removed from DOM before showing SweetAlert
      setTimeout(async () => {
        await Swal.fire({
          title: 'Success!',
          text: 'Deal marked as Closed Lost.',
          icon: 'success',
          timer: 2000,
          showConfirmButton: false,
          didOpen: () => {
            bringSwalToFront()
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
      console.error('Error updating deal:', error)
      await Swal.fire({
        title: 'Error!',
        text: 'Failed to update deal. Please try again.',
        icon: 'error',
        didOpen: bringSwalToFront
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setBudget('')
    setLossReason('')
    setCustomReason('')
    onClose()
  }

  const showCustomReason = lossReason === 'Other'

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-9999 flex items-center justify-center p-4">
      
      <div
        className="absolute inset-0 backdrop-blur-sm transition-opacity"
        style={{
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          backdropFilter: 'blur(4px)'
        }}
        onClick={handleCancel}
        aria-hidden="true"
      />

      
      <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-md mx-4">
        
        <div className="flex items-center justify-between p-6 border-b border-neutral-200">
          <h2 className="text-2xl font-semibold text-neutral-800">Verify Details</h2>
          <button
            onClick={handleCancel}
            className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded"
          >
            <i className="fas fa-times text-xl"></i>
          </button>
        </div>

        
        <div className="p-6 space-y-6">
          
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Budget *
            </label>
            <div className="relative">
              <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                <i className="fas fa-indian-rupee-sign text-neutral-500"></i>
              </div>
              <NumberInput
                value={budget}
                onChange={(e) => setBudget(formatDealValueInput(e.target.value))}
                placeholder="Enter budget"
                min="0"
                step="0.01"
                className="w-full pl-8 pr-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              Enter the budget for this deal (max {DEAL_VALUE_DIGIT_LIMIT} digits before the decimal)
            </p>
          </div>

          
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Reason for Loss *
            </label>
            <div className="relative">
              <select
                value={lossReason}
                onChange={(e) => {
                  setLossReason(e.target.value)
                  if (e.target.value !== 'Other') {
                    setCustomReason('')
                  }
                }}
                className="w-full pl-4 pr-10 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                style={{
                  backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                  backgroundPosition: 'right 0.5rem center',
                  backgroundRepeat: 'no-repeat',
                  backgroundSize: '1.2em 1.2em'
                }}
              >
                <option value="">Select a reason...</option>
                {LOSS_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1 text-xs text-neutral-500">Reason will be saved to the database</p>
          </div>

          
          {showCustomReason && (
            <div>
              <label className="block text-sm font-medium text-neutral-700 mb-2">
                Please specify the reason *
              </label>
              <textarea
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Enter the reason for losing this deal..."
                rows={4}
                className="w-full pl-4 pr-4 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary resize-none"
              />
              <p className="mt-1 text-xs text-neutral-500">Provide details about why this deal was lost</p>
            </div>
          )}

          
          <div>
            <label className="block text-sm font-medium text-neutral-700 mb-2">
              Stage
            </label>
            <div className="relative">
              <div className="absolute left-0 top-0 bottom-0 w-1 bg-error rounded-l-lg"></div>
              <input
                type="text"
                value="Closed Lost"
                readOnly
                className="w-full pl-4 py-2 border border-neutral-300 rounded-lg bg-neutral-50 text-neutral-700 cursor-not-allowed"
              />
            </div>
          </div>
        </div>

        
        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
          <button
            onClick={handleCancel}
            disabled={isSaving}
            className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !budget || !lossReason || (showCustomReason && !customReason.trim()) || !hasValuesChanged}
            className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
          >
            {isSaving ? (
              <>
                <i className="fas fa-spinner fa-spin mr-2"></i>
                Saving...
              </>
            ) : (
              <>
                <i className="fas fa-check mr-2"></i>
                Save
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
