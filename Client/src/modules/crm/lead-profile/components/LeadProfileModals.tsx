import React, { useCallback } from 'react'
import Swal from 'sweetalert2'
import { useActivityLog } from '@shared/hooks/useActivityLog'
import TaskListModal from '@crm/activities/components/TaskListModal'
import DealConversionModal from '@crm/deals/components/DealConversionModal'
import DealClosedWonModal from '@crm/deals/components/DealClosedWonModal'
import DealClosedLostModal from '@crm/deals/components/DealClosedLostModal'
import DealSiteVisitModal from '@crm/deals/components/DealSiteVisitModal'
import DealNegotiationPlotModal from '@crm/deals/components/DealNegotiationPlotModal'
import DealQualifiedModal from '@crm/deals/components/DealQualifiedModal'
import DealQuotationModal from '@crm/deals/components/DealQuotationModal'
import StatusChangeModal from '@crm/activities/components/StatusChangeModal'
import CallDescriptionModal from '@crm/calls/components/CallDescriptionModal'
import ReopenDealModal, { type ReopenRequest } from '@crm/deals/components/ReopenDealModal'
import { timelineService } from '@shared/api/timelineService'
import type { Database } from '@shared/types/db'
import type { CrmUserProfile } from '@shared/types/user'
import { createCallTimelineEvent } from '@crm/activities/utils/timelineUtils'
import type { TaskWithDetails } from '@shared/types/activities'
import { Button, FormField, Modal, ModalActions, Select } from '@shared/components/ui'
import { useDealStages } from '@shared/hooks/useDealStages'
import { stageLabel, stageOf } from '@shared/utils/dealStages'

/**
 * Handles rendering of every modal used in the lead profile view to keep the container lean.
 */
export default function LeadProfileModals(props: LeadProfileModalsProps) {
    const {
        lead,
        profile,
        onRefreshLead,
        showCallModal,
        setShowCallModal,
        showTaskListModal,
        setShowTaskListModal,
        taskListStatus,
        handleTaskClick,
        showConvertModal,
        setShowConvertModal,
        showClosedWonModal,
        setShowClosedWonModal,
        showClosedLostModal,
        setShowClosedLostModal,
        showSiteVisitModal,
        setShowSiteVisitModal,
        showNegotiationModal,
        setShowNegotiationModal,
        showQualifiedModal,
        setShowQualifiedModal,
        showQuotationModal,
        setShowQuotationModal,
        showStatusChangeModal,
        setShowStatusChangeModal,
        pendingStatusChange,
        setPendingStatusChange,
        showReopenDealModal,
        setShowReopenDealModal,
        latestReopenRequest,
        setLatestReopenRequest,
        showReassignModal,
        setShowReassignModal,
        assignableUsers,
        loadingAssignableUsers,
        selectedNewAgent,
        setSelectedNewAgent,
        handleReassign,
        assignedUser,
        showCallDescriptionModal,
        setShowCallDescriptionModal,
        callDescriptionDetails,
        setCallDescriptionDetails
    } = props

    const { logActivity } = useActivityLog()
    const { stages } = useDealStages(lead.organization_id)

    const handleCallInit = useCallback(async () => {
        if (!profile?.organization_token || (!lead.phone && !lead.mobile)) {
            alert('No phone number available for this lead')
            return
        }

        try {
            const { tataTeleAPI } = await import('@crm/calls/api/tata-tele-api')
            const availableAgents = await tataTeleAPI.getAvailableAgents(profile.organization_token)

            if (availableAgents.length === 0) {
                alert('No available agents to make the call')
                return
            }

            const agent = availableAgents[0]
            const result = await tataTeleAPI.initiateCall({
                organizationToken: profile.organization_token,
                leadId: lead.id,
                phoneNumber: lead.phone || lead.mobile || '',
                agentId: agent.agent_id
            })

            if (result.success) {
                // Capture current status before any async operations
                const currentStatus = lead.status || 'Not Contacted'
                const newStatus = 'Attempted to Contact'

                // Close call modal first
                setShowCallModal(false)

                await createCallTimelineEvent(
                    lead.id,
                    lead.phone || lead.mobile || '',
                    'outbound',
                    'initiated',
                    0
                )
                logActivity('call_initiated', 'action', {
                    leadId: lead.id,
                    leadName: lead.full_name || lead.first_name || 'Unknown',
                    phoneNumber: lead.phone || lead.mobile || '',
                    callId: result.callId
                })

                // Only show status change modal if lead is "Not Contacted"
                // If already "Attempted to Contact" or "Contacted", just show success message
                const shouldShowStatusChange = currentStatus === 'Not Contacted'

                if (shouldShowStatusChange) {
                    // Set pending status change first (before showing Swal)
                    setPendingStatusChange({
                        oldStatus: currentStatus,
                        newStatus: newStatus
                    })

                    // Show status change modal after 5 seconds without showing the success Swal popup
                    setTimeout(() => {
                        setShowStatusChangeModal(true)
                    }, 2000)
                } else {
                    // Just show success message without status change modal
                    await Swal.fire({
                        title: 'Call Initiated',
                        text: `Call initiated successfully! Call ID: ${result.callId}`,
                        icon: 'success',
                        timer: 2000,
                        showConfirmButton: false
                    })
                }
            } else {
                alert(result.message || 'Failed to initiate call')
            }
        } catch (error) {
            console.error('Error initiating call:', error)
            alert('Failed to initiate call')
        }
    }, [lead.id, lead.mobile, lead.phone, lead.status, lead.first_name, lead.full_name, profile?.organization_token, setShowCallModal, setPendingStatusChange, setShowStatusChangeModal, logActivity])

    const handleReopenFetch = useCallback(async () => {
        if (!lead.id) {
            return
        }

        try {
            const events = await timelineService.getLeadTimelineEvents(lead.id)
            const pendingRequest = events.find((event) =>
                event.lead_id === lead.id &&
                event.title === 'Deal Reopen Request' &&
                event.metadata &&
                typeof event.metadata === 'object' &&
                'request_type' in event.metadata &&
                event.metadata.request_type === 'reopen_deal' &&
                'status' in event.metadata &&
                event.metadata.status === 'pending'
            )

            if (pendingRequest && pendingRequest.metadata && typeof pendingRequest.metadata === 'object') {
                const metadata = pendingRequest.metadata as Record<string, unknown>
                setLatestReopenRequest({
                    reason: (metadata.reason as string) || '',
                    requested_stage: (metadata.requested_stage as string) || 'Qualified',
                    requested_by: (metadata.requested_by as string) || 'Unknown',
                    requested_by_id: (metadata.requested_by_id as string) || '',
                    requested_by_role: (metadata.requested_by_role as string) || 'agent',
                    event_id: pendingRequest.id,
                    metadata
                })
            } else {
                setLatestReopenRequest(null)
            }
        } catch (error) {
            console.error('Error fetching pending reopen request:', error)
            setLatestReopenRequest(null)
        }
    }, [lead.id, setLatestReopenRequest])

    return (
        <>
          {showCallModal && (
              <Modal
                isOpen
                onClose={() => setShowCallModal(false)}
                title="Make a Call"
                icon="fas fa-phone"
                size="sm"
                closeOnBackdrop={false}
              >
                <div>
                  <div className="mb-2">
                    <h3 className="text-sm font-semibold text-neutral-800 mb-2">
                        Call {lead.full_name || lead.first_name || 'Lead'}
                    </h3>
                    <p className="text-neutral-600 text-sm mb-4">
                        Phone: {lead.phone || lead.mobile || 'Not available'}
                    </p>
                  </div>

                  <div className="flex justify-end space-x-3 pt-2 border-t border-neutral-200">
                    <Button
                        type="button"
                        onClick={() => setShowCallModal(false)}
                        variant="secondary" size="sm"
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        onClick={handleCallInit}
                        size="sm"
                    >
                      <i className="fas fa-phone mr-2"></i>
                        Call Now
                    </Button>
                  </div>
                </div>
              </Modal>
          )}

          {showTaskListModal && (
              <TaskListModal
                  isOpen={showTaskListModal}
                  onClose={() => setShowTaskListModal(false)}
                  onTaskClick={handleTaskClick}
                  leadId={lead.id}
                  status={taskListStatus}
                  title={taskListStatus === 'open' ? 'Open Tasks' : 'Closed Tasks'}
              />
          )}

          {showConvertModal && lead && profile && (
              <DealConversionModal
                  isOpen={showConvertModal}
                  onClose={() => setShowConvertModal(false)}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowConvertModal(false)
                  }}
                  lead={lead}
                  currentUserId={profile.id}
              />
          )}

          {showClosedWonModal && lead && (
              <DealClosedWonModal
                  isOpen={showClosedWonModal}
                  onClose={() => setShowClosedWonModal(false)}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowClosedWonModal(false)
                  }}
                  leadId={lead.id}
                  stageName={stageLabel('Closed Won', stages)}
                  asksForUnit={stageOf('Closed Won', stages)?.form !== 'won_amount'}
                  currentDealValue={lead.deal_value}
              />
          )}

          {showClosedLostModal && lead && (
              <DealClosedLostModal
                  isOpen={showClosedLostModal}
                  onClose={() => {
                      setShowClosedLostModal(false)
                      // Clear any stale reopen request state when closing the modal
                      setLatestReopenRequest(null)
                  }}
                  onSuccess={async () => {
                      // Clear reopen request state to prevent any automatic triggering
                      setLatestReopenRequest(null)
                      await onRefreshLead()
                      setShowClosedLostModal(false)
                  }}
                  leadId={lead.id}
                  stageName={stageLabel('Closed Lost', stages)}
              />
          )}

          {showStatusChangeModal && lead && pendingStatusChange && (
              <StatusChangeModal
                  isOpen={showStatusChangeModal}
                  onClose={() => {
                      setShowStatusChangeModal(false)
                      setPendingStatusChange(null)
                  }}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowStatusChangeModal(false)
                      setPendingStatusChange(null)
                  }}
                  oldStatus={pendingStatusChange.oldStatus}
                  newStatus={pendingStatusChange.newStatus}
                  leadId={lead.id}
                  lead={lead}
                  callDetails={pendingStatusChange.callDetails}
              />
          )}

          {showQualifiedModal && lead && (
              <DealQualifiedModal
                  isOpen={showQualifiedModal}
                  onClose={() => setShowQualifiedModal(false)}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowQualifiedModal(false)
                  }}
                  leadId={lead.id}
                  stageName={stageLabel('Qualified', stages)}
                  currentProjectName={lead.project_interested}
              />
          )}

          {showSiteVisitModal && lead && (
              <DealSiteVisitModal
                  isOpen={showSiteVisitModal}
                  onClose={() => setShowSiteVisitModal(false)}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowSiteVisitModal(false)
                  }}
                  leadId={lead.id}
                  stageName={stageLabel('Site Visit', stages)}
                  currentSiteVisitData={{
                      date: lead.date,
                      time: lead.time,
                      project_interested: lead.project_interested,
                      number_of_visitor: lead.number_of_visitor
                  }}
              />
          )}

          {showQuotationModal && lead && (
              <DealQuotationModal
                  isOpen={showQuotationModal}
                  onClose={() => setShowQuotationModal(false)}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowQuotationModal(false)
                  }}
                  leadId={lead.id}
                  stageName={stageLabel('Quotation', stages)}
                  currentProjectName={lead.project_interested}
                  currentPlotId={lead.plot_id}
              />
          )}

          {showNegotiationModal && lead && (
              <DealNegotiationPlotModal
                  isOpen={showNegotiationModal}
                  onClose={() => setShowNegotiationModal(false)}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowNegotiationModal(false)
                  }}
                  leadId={lead.id}
                  leadName={lead.full_name}
                  assignedUserName={assignedUser?.name || undefined}
                  currentPlotId={lead.plot_id}
              />
          )}

          {showReopenDealModal && lead && (
              <ReopenDealModal
                  isOpen={showReopenDealModal}
                  onClose={async () => {
                      setShowReopenDealModal(false)
                      const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost'
                      if (isDealClosedLost) {
                          await handleReopenFetch()
                      } else {
                          setLatestReopenRequest(null)
                      }
                  }}
                  onSuccess={async () => {
                      await onRefreshLead()
                      const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost'
                      if (isDealClosedLost) {
                          await handleReopenFetch()
                      } else {
                          setLatestReopenRequest(null)
                      }
                  }}
                  lead={lead}
                  stages={stages}
                  userRole={profile?.role}
                  latestReopenRequest={latestReopenRequest}
                  onLatestRequestChange={setLatestReopenRequest}
              />
          )}

          {showReassignModal && (
              <Modal
                isOpen
                onClose={() => {
                    setShowReassignModal(false)
                    setSelectedNewAgent(null)
                }}
                title={lead.assigned_to ? `Reassign ${lead.is_deal ? 'Deal' : 'Lead'}` : `Assign Assignee to ${lead.is_deal ? 'Deal' : 'Lead'}`}
                subtitle={lead.assigned_to ? 'Select a new assignee to reassign' : 'Select an assignee to assign'}
                size="sm"
                footer={
                  <ModalActions>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="fas fa-times"
                      onClick={() => {
                          setShowReassignModal(false)
                          setSelectedNewAgent(null)
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      icon="fas fa-check"
                      onClick={() => {
                          if (!selectedNewAgent) {
                              void Swal.fire({
                                  title: 'No Selection',
                                  text: 'Please select an assignee to reassign to.',
                                  icon: 'warning',
                                  timer: 2000,
                                  showConfirmButton: false
                              })
                              return
                          }
                          void handleReassign(selectedNewAgent.id, selectedNewAgent.name)
                      }}
                      disabled={assignableUsers.length === 0 || loadingAssignableUsers || !selectedNewAgent}
                    >
                      {lead.assigned_to ? 'Confirm Reassignment' : 'Assign'}
                    </Button>
                  </ModalActions>
                }
              >
                <div className="space-y-3">
                  {lead.assigned_to && assignedUser && (
                      <div className="mb-2 p-3 bg-neutral-50 rounded-lg border border-neutral-200">
                        <p className="text-sm font-medium text-neutral-700 mb-2">
                          <i className="fas fa-user-circle mr-2 text-primary"></i>
                            Currently Assigned To:
                        </p>
                        <p className="text-base font-semibold text-neutral-900">{assignedUser.name}</p>
                        {assignedUser.email && (
                            <p className="text-sm text-neutral-600 mt-1">
                              <i className="fas fa-envelope mr-1 text-info"></i>
                              {assignedUser.email}
                            </p>
                        )}
                        {assignedUser.phone && (
                            <p className="text-sm text-neutral-600 mt-1">
                              <i className="fas fa-phone mr-1 text-success"></i>
                              {assignedUser.phone}
                            </p>
                        )}
                      </div>
                  )}

                  <FormField
                    label={lead.assigned_to ? 'Select New Assignee *' : 'Select Assignee *'}
                  >
                    {loadingAssignableUsers ? (
                        <div className="flex items-center justify-center p-3 border-2 border-dashed border-neutral-300 rounded-lg bg-neutral-50">
                          <i className="fas fa-spinner fa-spin text-primary mr-3 text-xl"></i>
                          <span className="text-neutral-600 font-medium">Loading assignees...</span>
                        </div>
                    ) : assignableUsers.length === 0 ? (
                        <div className="p-3 border-2 border-dashed border-neutral-300 rounded-lg bg-neutral-50 text-center">
                          <i className="fas fa-users text-neutral-400 text-3xl mb-3"></i>
                          <p className="text-neutral-600 font-medium">No assignees available</p>
                          <p className="text-neutral-500 text-sm mt-1">
                              No users with Assign Lead permission are available in your reporting hierarchy
                          </p>
                        </div>
                    ) : (
                        <Select
                          id="reassign-agent-select"
                          defaultValue=""
                          onChange={(e) => {
                              const selectedId = e.target.value
                              if (selectedId) {
                                  const user = assignableUsers.find(u => u.id === selectedId) || null
                                  setSelectedNewAgent(user)
                              } else {
                                  setSelectedNewAgent(null)
                              }
                          }}
                        >
                          <option value="" disabled>Choose an assignee...</option>
                          {assignableUsers
                              .filter((user) => user.id !== lead.assigned_to)
                              .map((user) => (
                                  <option key={user.id} value={user.id}>
                                    {user.name} {user.email ? `(${user.email})` : ''} - {user.role}
                                  </option>
                              ))}
                        </Select>
                    )}
                    {assignableUsers.length > 0 && (
                        <p className="mt-2 mb-4 text-xs text-neutral-600">
                          <i className="fas fa-info-circle mr-1 text-primary"></i>
                          {profile?.role === 'organization'
                              ? 'You can assign to any user with Assign Lead permission in your organization'
                              : 'You can assign to users in your reporting hierarchy who have Assign Lead permission'}
                        </p>
                    )}
                    {selectedNewAgent && (
                        <div className="mt-2 p-3 bg-success/5 rounded-lg border border-success/20">
                          <p className="text-sm font-medium text-success-dark mb-2">
                              <i className="fas fa-check-circle mr-2 text-success"></i>
                              New Assignee Selected:
                          </p>
                            <p className="text-base font-semibold text-neutral-900">{selectedNewAgent.name}</p>
                            {selectedNewAgent.email && (
                                <p className="text-sm text-neutral-700 mt-1">
                                    <i className="fas fa-envelope mr-1 text-info"></i>
                                    {selectedNewAgent.email}
                                </p>
                            )}
                            {selectedNewAgent.phone && (
                                <p className="text-sm text-neutral-700 mt-1">
                                    <i className="fas fa-phone mr-1 text-success"></i>
                                    {selectedNewAgent.phone}
                                </p>
                            )}
                            {!selectedNewAgent.phone && !selectedNewAgent.email && (
                                <p className="text-xs text-neutral-500 mt-1 italic">Contact information not available</p>
                            )}
                        </div>
                    )}
                  </FormField>
                </div>
              </Modal>
          )}

            
          {showCallDescriptionModal && lead && callDescriptionDetails && (
              <CallDescriptionModal
                  isOpen={showCallDescriptionModal}
                  onClose={() => {
                      setShowCallDescriptionModal(false)
                      setCallDescriptionDetails(null)
                  }}
                  onSuccess={async () => {
                      await onRefreshLead()
                      setShowCallDescriptionModal(false)
                      setCallDescriptionDetails(null)
                  }}
                  leadId={lead.id}
                  callDetails={callDescriptionDetails}
              />
          )}
        </>
    )
}

type LeadProfileModalsProps = {
    lead: LeadRow
    profile: CrmUserProfile | null
    onRefreshLead: () => Promise<void>
    showCallModal: boolean
    setShowCallModal: React.Dispatch<React.SetStateAction<boolean>>
    showTaskListModal: boolean
    setShowTaskListModal: React.Dispatch<React.SetStateAction<boolean>>
    taskListStatus: 'open' | 'closed'
    handleTaskClick: (task: TaskWithDetails) => void
    showConvertModal: boolean
    setShowConvertModal: React.Dispatch<React.SetStateAction<boolean>>
    showClosedWonModal: boolean
    setShowClosedWonModal: React.Dispatch<React.SetStateAction<boolean>>
    showClosedLostModal: boolean
    setShowClosedLostModal: React.Dispatch<React.SetStateAction<boolean>>
    showSiteVisitModal: boolean
    setShowSiteVisitModal: React.Dispatch<React.SetStateAction<boolean>>
    showNegotiationModal: boolean
    setShowNegotiationModal: React.Dispatch<React.SetStateAction<boolean>>
    showQualifiedModal: boolean
    setShowQualifiedModal: React.Dispatch<React.SetStateAction<boolean>>
    showQuotationModal: boolean
    setShowQuotationModal: React.Dispatch<React.SetStateAction<boolean>>
    showStatusChangeModal: boolean
    setShowStatusChangeModal: React.Dispatch<React.SetStateAction<boolean>>
    pendingStatusChange: {
        oldStatus: string;
        newStatus: string;
        callDetails?: {
            call_status: string;
            duration: number;
            recording_url: string;
            call_id?: string;
        }
    } | null
    setPendingStatusChange: React.Dispatch<React.SetStateAction<{
        oldStatus: string;
        newStatus: string;
        callDetails?: {
            call_status: string;
            duration: number;
            recording_url: string;
            call_id?: string;
        }
    } | null>>
    showReopenDealModal: boolean
    setShowReopenDealModal: React.Dispatch<React.SetStateAction<boolean>>
    latestReopenRequest: ReopenRequest | null
    setLatestReopenRequest: React.Dispatch<React.SetStateAction<ReopenRequest | null>>
    showReassignModal: boolean
    setShowReassignModal: React.Dispatch<React.SetStateAction<boolean>>
    showCallDescriptionModal: boolean
    setShowCallDescriptionModal: React.Dispatch<React.SetStateAction<boolean>>
    callDescriptionDetails: {
        call_status: string;
        duration: number;
        recording_url: string;
        call_id?: string;
    } | null
    setCallDescriptionDetails: React.Dispatch<React.SetStateAction<{
        call_status: string;
        duration: number;
        recording_url: string;
        call_id?: string;
    } | null>>
    assignableUsers: AssignableUser[]
    loadingAssignableUsers: boolean
    selectedNewAgent: AssignableUser | null
    setSelectedNewAgent: React.Dispatch<React.SetStateAction<AssignableUser | null>>
    handleReassign: (id: string, name: string) => Promise<void>
    assignedUser: Database['public']['Tables']['users']['Row'] | null
}

type LeadRow = Database['public']['Tables']['leads']['Row']

export type AssignableUser = {
    id: string
    name: string
    email: string
    role: string
    organization_id: string | null
    phone?: string | null | undefined
}
