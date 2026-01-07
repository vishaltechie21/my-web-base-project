import React, { useCallback } from 'react'
import Swal from 'sweetalert2'
import TaskListModal from '../../components/TaskListModal'
import DealConversionModal from '../../components/DealConversionModal'
import DealClosedWonModal from '../../components/DealClosedWonModal'
import DealClosedLostModal from '../../components/DealClosedLostModal'
import DealSiteVisitModal from '../../components/DealSiteVisitModal'
import DealNegotiationPlotModal from '../../components/DealNegotiationPlotModal'
import DealQualifiedModal from '../../components/DealQualifiedModal'
import DealQuotationModal from '../../components/DealQuotationModal'
import StatusChangeModal from '../../components/StatusChangeModal'
import CallDescriptionModal from '../../components/CallDescriptionModal'
import ReopenDealModal, { type ReopenRequest } from '../../components/ReopenDealModal'
import { timelineService } from '../../services/timelineService'
import type { Database } from '../../../supabase/types/database.types'
import type { CrmUserProfile } from '../../types/user'
import { createCallTimelineEvent } from '../../utils/timelineUtils'
import type { TaskWithDetails } from '../../types/timeline'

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
        hasInventoryFeature,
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

    const handleCallInit = useCallback(async () => {
        if (!profile?.organization_token || (!lead.phone && !lead.mobile)) {
            alert('No phone number available for this lead')
            return
        }

        try {
            const { tataTeleAPI } = await import('../../lib/tata-tele-api')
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
                
                console.log('[Call Init] Current status:', currentStatus, 'Target status:', newStatus)
                
                // Close call modal first
                setShowCallModal(false)

                await createCallTimelineEvent(
                    lead.id,
                    lead.phone || lead.mobile || '',
                    'outbound',
                    'initiated',
                    0
                )

                // Only show status change modal if lead is "Not Contacted"
                // If already "Attempted to Contact" or "Contacted", just show success message
                const shouldShowStatusChange = currentStatus === 'Not Contacted'
                
                if (shouldShowStatusChange) {
                    // Set pending status change first (before showing Swal)
                    setPendingStatusChange({
                        oldStatus: currentStatus,
                        newStatus: newStatus
                    })
                    
                    console.log('[Call Init] Setting status change modal. Current:', currentStatus, 'New:', newStatus)
                    console.log('[Call Init] pendingStatusChange set')

                    // Show brief success message and then open status change modal after it closes
                    await Swal.fire({
                        title: 'Call Initiated',
                        text: `Call initiated successfully! Call ID: ${result.callId}`,
                        icon: 'success',
                        timer: 1500,
                        showConfirmButton: false,
                        didClose: () => {
                            // Open status change modal after Swal is fully closed
                            setTimeout(() => {
                                setShowStatusChangeModal(true)
                                console.log('[Call Init] showStatusChangeModal set to true after Swal closed')
                            }, 100)
                        }
                    })
                } else {
                    // Just show success message without status change modal
                    console.log('[Call Init] Lead already contacted, skipping status change modal')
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
    }, [lead.id, lead.mobile, lead.phone, lead.status, profile?.organization_token, setShowCallModal, setPendingStatusChange, setShowStatusChangeModal])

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
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md mx-4">
                        <div className="flex items-center justify-between p-6 border-b border-neutral-200 bg-gradient-to-r from-primary-50 to-primary-100 rounded-t-xl">
                            <div className="flex items-center">
                                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3">
                                    <i className="fas fa-phone text-white"></i>
                                </div>
                                <h2 className="text-xl font-semibold text-neutral-900">Make a Call</h2>
                            </div>
                            <button
                                onClick={() => setShowCallModal(false)}
                                className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-2 hover:bg-neutral-100 rounded-lg cursor-pointer"
                            >
                                <i className="fas fa-times text-xl"></i>
                            </button>
                        </div>

                        <div className="p-6">
                            <div className="mb-6">
                                <h3 className="text-lg font-semibold text-neutral-800 mb-2">
                                    Call {lead.full_name || lead.first_name || 'Lead'}
                                </h3>
                                <p className="text-neutral-600 text-sm mb-4">
                                    Phone: {lead.phone || lead.mobile || 'Not available'}
                                </p>
                            </div>

                            <div className="flex justify-end space-x-3 pt-4 border-t border-neutral-200">
                                <button
                                    type="button"
                                    onClick={() => setShowCallModal(false)}
                                    className="px-6 py-2 text-sm font-medium text-neutral-700 bg-neutral-100 border border-neutral-300 rounded-lg hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200 cursor-pointer"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCallInit}
                                    className="px-6 py-2 text-sm font-medium text-white bg-success border border-transparent rounded-lg hover:bg-success-dark focus:outline-none focus:ring-2 focus:ring-success transition-colors duration-200 flex items-center cursor-pointer"
                                >
                                    <i className="fas fa-phone mr-2"></i>
                                    Call Now
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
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
                    currentSiteVisitData={{
                        date: lead.date,
                        time: lead.time,
                        project_interested: lead.project_interested,
                        number_of_visitor: lead.number_of_visitor
                    }}
                />
            )}

            {hasInventoryFeature && showQuotationModal && lead && (
                <DealQuotationModal
                    isOpen={showQuotationModal}
                    onClose={() => setShowQuotationModal(false)}
                    onSuccess={async () => {
                        await onRefreshLead()
                        setShowQuotationModal(false)
                    }}
                    leadId={lead.id}
                    currentProjectName={lead.project_interested}
                    currentPlotId={lead.plot_id}
                />
            )}

            {hasInventoryFeature && showNegotiationModal && lead && (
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
                    userRole={profile?.role}
                    latestReopenRequest={latestReopenRequest}
                    onLatestRequestChange={setLatestReopenRequest}
                />
            )}

            {showReassignModal && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 backdrop-blur-sm transition-opacity"
                        style={{
                            backgroundColor: 'var(--color-background-overlay)',
                            backdropFilter: 'blur(4px)'
                        }}
                        onClick={() => {
                            setShowReassignModal(false)
                            setSelectedNewAgent(null)
                        }}
                        aria-hidden="true"
                    />

                    <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-md mx-4 border border-neutral-200">
                        <div className="flex items-center justify-between p-6 border-b border-neutral-200 bg-gradient-to-r from-primary/5 to-primary/10">
                            <div className="flex items-center">
                                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-sm">
                                    <i className={`fas ${lead.assigned_to ? 'fa-user-edit' : 'fa-user-plus'} text-white`}></i>
                                </div>
                                <div>
                                    <h2 className="text-xl font-semibold text-neutral-900">
                                        {lead.assigned_to ? `Reassign ${lead.is_deal ? 'Deal' : 'Lead'}` : `Assign Agent to ${lead.is_deal ? 'Deal' : 'Lead'}`}
                                    </h2>
                                    <p className="text-sm text-neutral-600 mt-0.5">
                                        {lead.assigned_to ? 'Select a new agent to reassign' : 'Select an agent to assign'}
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => {
                                    setShowReassignModal(false)
                                    setSelectedNewAgent(null)
                                }}
                                className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-2 hover:bg-neutral-100 rounded-lg cursor-pointer"
                            >
                                <i className="fas fa-times text-xl"></i>
                            </button>
                        </div>

                        <div className="p-6">
                            {lead.assigned_to && assignedUser && (
                                <div className="mb-6 p-4 bg-neutral-50 rounded-lg border border-neutral-200">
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

                            <div className="mb-6">
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    <i className="fas fa-user mr-2 text-primary"></i>
                                    {lead.assigned_to ? 'Select New Agent *' : 'Select Agent *'}
                                </label>

                                {loadingAssignableUsers ? (
                                    <div className="flex items-center justify-center p-6 border-2 border-dashed border-neutral-300 rounded-lg bg-neutral-50">
                                        <i className="fas fa-spinner fa-spin text-primary mr-3 text-xl"></i>
                                        <span className="text-neutral-600 font-medium">Loading agents...</span>
                                    </div>
                                ) : assignableUsers.length === 0 ? (
                                    <div className="p-6 border-2 border-dashed border-neutral-300 rounded-lg bg-neutral-50 text-center">
                                        <i className="fas fa-users text-neutral-400 text-3xl mb-3"></i>
                                        <p className="text-neutral-600 font-medium">No agents available</p>
                                        <p className="text-neutral-500 text-sm mt-1">
                                            {profile?.role === 'manager'
                                                ? 'No agents are assigned under your management'
                                                : 'No active agents found in your organization'}
                                        </p>
                                    </div>
                                ) : (
                                    <select
                                        id="reassign-agent-select"
                                        className="w-full px-4 py-3 border-2 border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary transition-all duration-200 bg-white text-neutral-900 font-medium"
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
                                        <option value="" disabled>Choose an agent...</option>
                                        {assignableUsers
                                            .filter(user => user.id !== lead.assigned_to && user.role === 'agent')
                                            .map((user) => (
                                                <option key={user.id} value={user.id}>
                                                    {user.name} {user.email ? `(${user.email})` : ''} - Agent
                                                </option>
                                            ))}
                                    </select>
                                )}

                                {assignableUsers.length > 0 && (
                                    <p className="mt-2 mb-4 text-xs text-neutral-600">
                                        <i className="fas fa-info-circle mr-1 text-primary"></i>
                                        {profile?.role === 'organization'
                                            ? 'You can reassign to any agent in your organization'
                                            : 'You can reassign to any agent under your management'}
                                    </p>
                                )}

                                {selectedNewAgent && (
                                    <div className="mt-4 p-4 bg-success/5 rounded-lg border border-success/20">
                                        <p className="text-sm font-medium text-success-dark mb-2">
                                            <i className="fas fa-check-circle mr-2 text-success"></i>
                                            New Agent Selected:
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
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg">
                            <button
                                onClick={() => {
                                    setShowReassignModal(false)
                                    setSelectedNewAgent(null)
                                }}
                                className="px-4 py-2.5 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200 flex items-center gap-2 cursor-pointer"
                            >
                                <i className="fas fa-times"></i>
                                Cancel
                            </button>
                            <button
                                onClick={() => {
                                    if (!selectedNewAgent) {
                                        void Swal.fire({
                                            title: 'No Selection',
                                            text: 'Please select an agent to reassign to.',
                                            icon: 'warning',
                                            timer: 2000,
                                            showConfirmButton: false
                                        })
                                        return
                                    }
                                    void handleReassign(selectedNewAgent.id, selectedNewAgent.name)
                                }}
                                disabled={assignableUsers.length === 0 || loadingAssignableUsers || !selectedNewAgent}
                                className="px-4 py-2.5 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2 shadow-sm"
                            >
                                <i className="fas fa-check"></i>
                                {lead.assigned_to ? 'Confirm Reassignment' : 'Assign'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Call Description Modal (for when lead is already "Contacted") */}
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
                    lead={lead}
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
    hasInventoryFeature: boolean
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

type AssignableUser = {
    id: string
    name: string
    email: string
    role: string
    phone?: string
}