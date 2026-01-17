import React, { useState } from 'react'
import Swal from 'sweetalert2'
import Tooltip from '../../components/Tooltip'
import { timelineService } from '../../services/timelineService'
import { createWhatsAppTimelineEvent, createEmailTimelineEvent, createCallTimelineEvent } from '../../utils/timelineUtils'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import { getStatusColor, getStatusIcon } from './leadProfileFormatting'
import type { Database } from '../../../supabase/types/database.types'
import type { CrmUserProfile } from '../../types/user'
import type { ReopenRequest } from '../../components/ReopenDealModal'
import { useProfile } from '../../hooks/useProfile'
import { tataTeleAPI } from '../../lib/tata-tele-api'

/**
 * Lead profile header that encapsulates navigation, primary actions, and status management.
 * Extracted from the monolithic lead_profile.tsx to improve readability and maintainability.
 */
export default function LeadProfileHeader({
    lead,
    profile,
    assignedUser,
    canEditLeadStatus,
    organizationStatuses,
    areTopActionsTemporarilyDisabled,
    shouldBlockTopAction,
    latestReopenRequest,
    onLatestReopenRequestChange,
    onToggleReopenDealModal,
    onToggleCallModal,
    onToggleConvertModal,
    onToggleReassignModal,
    onBack,
    onNavigateToWhatsapp,
    onInitiateStatusChange,
    onToggleStatusChangeModal,
    onDelete
}: LeadProfileHeaderProps) {
    const { data: user } = useProfile()
    const [isCalling, setIsCalling] = useState(false)

    const showCallErrorAlert = (message: string) => {
        void Swal.fire({
            title: 'Call Unavailable',
            text: message,
            icon: 'error',
            confirmButtonText: 'OK'
        })
    }
    const handleBackClick = () => {
        if (shouldBlockTopAction()) {
            return
        }
        onBack()
    }

    const handleAICallClick = async () => {
        if (shouldBlockTopAction()) {
            return
        }

        const phoneNumber = lead.phone || lead.mobile
        if (!phoneNumber) {
            showCallErrorAlert('No phone number available for this lead')
            return
        }

        if (!user || user.role !== 'agent') {
            showCallErrorAlert('Only agents can initiate AI calls')
            return
        }

        const orgToken = user.organization_token || user.organization_token_inherited
        if (!orgToken) {
            showCallErrorAlert('Organization token not found')
            return
        }

        try {
            setIsCalling(true)

            // AI calling always uses Deeksha - no agent dependency
            const { aiCallingAPI } = await import('../../lib/ai-calling-api');
            const result = await aiCallingAPI.initiateCall({
                organizationToken: orgToken,
                leadId: lead.id,
                phoneNumber,
                agentId: 'deeksha-ai-agent', // Always use Deeksha
                leadName: lead.full_name || undefined,
                leadData: {
                    full_name: lead.full_name || undefined,
                    email: lead.email || undefined,
                    phone: lead.phone || lead.mobile || undefined,
                    status: lead.status || undefined,
                    description: lead.description || undefined
                }
            });

            if (result.success) {
                await createCallTimelineEvent(
                    lead.id,
                    phoneNumber,
                    'outbound',
                    undefined,
                    0
                )

                await Swal.fire({
                    title: 'AI Call Initiated',
                    text: `AI call started successfully. Deeksha will handle the call.${result.callSid ? ` Call ID: ${result.callSid}` : ''}`,
                    icon: 'success',
                    confirmButtonText: 'OK'
                })
            } else {
                showCallErrorAlert(result.message || result.error || 'Failed to initiate AI call')
            }
        } catch (error) {
            console.error('Error initiating AI call from header:', error)
            showCallErrorAlert('Failed to initiate AI call')
        } finally {
            setIsCalling(false)
        }
    }

    const handleCallClick = async () => {
        if (shouldBlockTopAction()) {
            return
        }

        const phoneNumber = lead.phone || lead.mobile
        if (!phoneNumber) {
            showCallErrorAlert('No phone number available for this lead')
            return
        }

        if (!user || user.role !== 'agent') {
            showCallErrorAlert('Only agents can initiate calls')
            return
        }

        const orgToken = user.organization_token || user.organization_token_inherited
        if (!orgToken) {
            showCallErrorAlert('Organization token not found')
            return
        }

        const assignedAgentId = assignedUser?.id || null
        if (!assignedAgentId) {
            showCallErrorAlert('No agent assigned to this lead. Please assign an agent first.')
            return
        }

        try {
            setIsCalling(true)

            const availableAgents = await tataTeleAPI.getAvailableAgents(orgToken)
            const assignedAgent = availableAgents.find((a) => a.agent_id === assignedAgentId)

            if (!assignedAgent) {
                showCallErrorAlert('The assigned agent is not available. Please try again later or assign a different agent.')
                return
            }

            // Use Tata Tele
            const result = await tataTeleAPI.initiateCall({
                organizationToken: orgToken,
                leadId: lead.id,
                phoneNumber,
                agentId: assignedAgent.agent_id
            });

            if (result.success) {
                await createCallTimelineEvent(
                    lead.id,
                    phoneNumber,
                    'outbound',
                    undefined,
                    0
                )

                await Swal.fire({
                    title: 'Call Initiated',
                    text: result.callId
                        ? `Call started successfully. Call ID: ${result.callId}`
                        : 'Call started successfully.',
                    icon: 'success',
                    confirmButtonText: 'OK'
                })
            } else {
                showCallErrorAlert(result.message || 'Failed to initiate call')
            }
        } catch (error) {
            console.error('Error initiating call from header:', error)
            showCallErrorAlert('Failed to initiate call')
        } finally {
            setIsCalling(false)
        }
    }

    const handleWhatsappClick = async () => {
        if (shouldBlockTopAction()) {
            return
        }
        const phoneNumber = lead.phone || lead.mobile
        if (!phoneNumber) {
            alert('No phone number available for this lead')
            return
        }
        await createWhatsAppTimelineEvent(lead.id, phoneNumber, 'message_sent')
        onNavigateToWhatsapp(phoneNumber)
    }

    const handleEmailClick = async () => {
        if (shouldBlockTopAction()) {
            return
        }
        if (!lead.email) {
            alert('No email address available for this lead')
            return
        }
        await createEmailTimelineEvent(lead.id, lead.email, 'email_sent')
        window.open(`mailto:${lead.email}`, '_blank')
    }

    const handleConvertClick = () => {
        if (shouldBlockTopAction()) {
            return
        }
        onToggleConvertModal(true)
    }

    const handleAssignClick = () => {
        if (shouldBlockTopAction()) {
            return
        }
        onToggleReassignModal(true)
    }

    const handleDeleteClick = () => {
        if (shouldBlockTopAction()) {
            return
        }
        onDelete()
    }

    const handleOrganizationReopenClick = async () => {
        if (shouldBlockTopAction()) {
            return
        }
        onLatestReopenRequestChange(null)
        try {
            const events = await timelineService.getLeadTimelineEvents(lead.id)
            const reopenRequest = events.find(
                (event) =>
                    event.lead_id === lead.id &&
                    event.title === 'Deal Reopen Request' &&
                    event.metadata &&
                    typeof event.metadata === 'object' &&
                    'request_type' in event.metadata &&
                    event.metadata.request_type === 'reopen_deal' &&
                    'status' in event.metadata &&
                    event.metadata.status === 'pending'
            )

            if (reopenRequest && reopenRequest.metadata && typeof reopenRequest.metadata === 'object') {
                const metadata = reopenRequest.metadata as Record<string, unknown>
                onLatestReopenRequestChange({
                    reason: (metadata.reason as string) || '',
                    requested_stage: (metadata.requested_stage as string) || 'Qualified',
                    requested_by: (metadata.requested_by as string) || 'Unknown',
                    requested_by_id: (metadata.requested_by_id as string) || '',
                    requested_by_role: (metadata.requested_by_role as string) || 'agent',
                    event_id: reopenRequest.id,
                    metadata
                })
            } else {
                onLatestReopenRequestChange(null)
            }
        } catch (error) {
            console.error('Error fetching reopen request:', error)
            onLatestReopenRequestChange(null)
        }
        onToggleReopenDealModal(true)
    }

    const handleAgentManagerReopenClick = async () => {
        if (shouldBlockTopAction()) {
            return
        }
        onLatestReopenRequestChange(null)
        try {
            const events = await timelineService.getLeadTimelineEvents(lead.id)
            const pendingRequest = events.find(
                (event) =>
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
                onLatestReopenRequestChange({
                    reason: (metadata.reason as string) || '',
                    requested_stage: (metadata.requested_stage as string) || 'Qualified',
                    requested_by: (metadata.requested_by as string) || 'Unknown',
                    requested_by_id: (metadata.requested_by_id as string) || '',
                    requested_by_role: (metadata.requested_by_role as string) || 'agent',
                    event_id: pendingRequest.id,
                    metadata
                })
            } else {
                onLatestReopenRequestChange(null)
            }
        } catch (error) {
            console.error('Error fetching pending reopen request:', error)
            onLatestReopenRequestChange(null)
        }
        onToggleReopenDealModal(true)
    }

    const handleStatusChange = async (event: React.ChangeEvent<HTMLSelectElement>) => {
        if (!canEditLeadStatus) {
            event.preventDefault()
            event.target.value = lead.status || 'Not Contacted'
            return
        }

        if (shouldBlockTopAction()) {
            event.target.value = lead.status || 'Not Contacted'
            return
        }

        const newStatus = event.target.value
        const oldStatus = lead.status

        if (oldStatus === newStatus) {
            return
        }

        const isAllowed = organizationStatuses.length > 0 ? organizationStatuses.includes(newStatus) : true
        if (!isAllowed) {
            await Swal.fire({
                title: 'Status Not Allowed',
                text: `The status "${newStatus}" is not configured for this organization.`,
                icon: 'error',
                confirmButtonText: 'OK'
            })
            event.target.value = oldStatus || 'Not Contacted'
            return
        }

        const statusList = organizationStatuses.length > 0
            ? organizationStatuses
            : OrganizationLeadStatusService.LEGACY_STATUSES

        const statusOrder: Record<string, number> = {}
        statusList.forEach((statusName, index) => {
            statusOrder[statusName] = index
        })

        const currentStatusOrder = statusOrder[oldStatus || 'Not Contacted'] ?? 0
        const newStatusOrder = statusOrder[newStatus] ?? statusList.length

        if (newStatusOrder < currentStatusOrder) {
            await Swal.fire({
                title: 'Cannot Change Status',
                html: `
                    <div class="text-left">
                        <p class="mb-4 text-sm text-neutral-600">
                            Status cannot be changed backward. Once a lead moves forward in the status progression, it cannot return to a previous status.
                        </p>
                        <p class="text-sm text-neutral-700">
                            Current status: <strong class="text-neutral-900">${oldStatus || 'Not Contacted'}</strong>
                        </p>
                        <p class="text-sm text-neutral-700">
                            Attempted status: <strong class="text-neutral-900">${newStatus}</strong>
                        </p>
                    </div>
                `,
                icon: 'warning',
                confirmButtonText: 'OK',
                confirmButtonColor: 'var(--color-primary)',
                customClass: {
                    popup: 'rounded-lg shadow-2xl border-0',
                    title: 'text-2xl font-semibold text-neutral-800 px-6 pt-6 pb-4',
                    htmlContainer: 'px-6 pb-4',
                    confirmButton: 'px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200',
                    actions: 'px-6 py-4 border-t border-neutral-200 bg-neutral-50 rounded-b-lg flex gap-3 justify-end'
                }
            })
            event.target.value = oldStatus || 'Not Contacted'
            return
        }

        event.target.value = oldStatus || 'Not Contacted'
        onInitiateStatusChange({
            oldStatus: oldStatus || 'Not Contacted',
            newStatus
        })
        onToggleStatusChangeModal(true)
    }

    const statusOptions = (() => {
        const statusList = organizationStatuses.length > 0
            ? organizationStatuses
            : OrganizationLeadStatusService.LEGACY_STATUSES
        const statusOrder: Record<string, number> = {}
        statusList.forEach((statusName, index) => {
            statusOrder[statusName] = index
        })
        const currentStatusOrder = statusOrder[lead.status || 'Not Contacted'] ?? 0

        return statusList.map((statusName) => {
            const statusOrderValue = statusOrder[statusName] ?? statusList.length
            const isDisabled = statusOrderValue < currentStatusOrder
            return (
                <option key={statusName} value={statusName} disabled={isDisabled}>
                    {statusName}
                </option>
            )
        })
    })()

    const isDealClosed = lead.is_deal === true && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')
    const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost'

    const fullName = lead.full_name || `${lead.salutation ? `${lead.salutation} ` : ''}${lead.first_name ? `${lead.first_name} ` : ''}${lead.last_name ?? ''}`
    const displayName = fullName.trim() || (lead.is_deal ? 'Deal Profile' : 'Lead Profile')
    const truncatedName = displayName.length > 15 ? `${displayName.substring(0, 15)}...` : displayName
    const shouldShowNameTooltip = displayName.length > 15

    return (
        <div className="mb-8">
            <div className="flex items-start justify-between">
                <div className="flex items-start">
                    <button
                        onClick={handleBackClick}
                        className={`mr-4 mt-1 p-2 rounded-lg transition-colors duration-200 ${areTopActionsTemporarilyDisabled ? 'text-neutral-400 cursor-not-allowed' : 'text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 cursor-pointer'}`}
                        aria-disabled={areTopActionsTemporarilyDisabled}
                    >
                        <i className="fas fa-arrow-left text-xl"></i>
                    </button>

                    <div className="flex items-start">
                        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                            <i className={`fas ${lead.is_deal ? 'fa-handshake' : 'fa-user-circle'} text-white text-xl`}></i>
                        </div>
                        <div>
                            <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                                {shouldShowNameTooltip ? (
                                    <Tooltip content={displayName} maxLength={15}>
                                        <span className="cursor-help">{truncatedName}</span>
                                    </Tooltip>
                                ) : (
                                    <span>{displayName}</span>
                                )}
                            </h1>
                            <p className="text-neutral-600 text-lg">
                                {lead.is_deal ? 'Deal Details & Information' : 'Lead Details & Information'}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {isDealClosedLost && (
                        <>
                            {profile?.role === 'organization' ? (
                                <button
                                    onClick={handleOrganizationReopenClick}
                                    className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                                    aria-disabled={areTopActionsTemporarilyDisabled}
                                >
                                    <i className="fas fa-redo"></i>
                                    Reopen Deal
                                </button>
                            ) : profile?.role === 'agent' ? (
                                latestReopenRequest ? (
                                    <button
                                        onClick={handleAgentManagerReopenClick}
                                        className="whitespace-nowrap px-4 py-2 bg-warning text-white rounded-lg hover:bg-warning-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer"
                                        title="View your pending reopen request"
                                    >
                                        <i className="fas fa-clock"></i>
                                        Requested
                                    </button>
                                ) : (
                                    <button
                                        onClick={handleAgentManagerReopenClick}
                                        className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                                        aria-disabled={areTopActionsTemporarilyDisabled}
                                    >
                                        <i className="fas fa-paper-plane"></i>
                                        Request to Reopen
                                    </button>
                                )
                            ) : null}
                        </>
                    )}

                    {profile?.role === 'agent' && (
                        <>
                            <button
                                data-top-action-button="ai-call"
                                onClick={handleAICallClick}
                                disabled={areTopActionsTemporarilyDisabled || isCalling}
                                aria-disabled={areTopActionsTemporarilyDisabled || isCalling}
                                className={`whitespace-nowrap px-4 py-2 bg-info text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled || isCalling
                                    ? 'opacity-60 cursor-not-allowed'
                                    : 'hover:bg-info-dark cursor-pointer'
                                    }`}
                                title="AI Call with Deeksha"
                            >
                                <i className="fas fa-robot"></i>
                                {isCalling ? 'Calling...' : 'AI Call'}
                            </button>
                            <button
                                data-top-action-button="call"
                                onClick={handleCallClick}
                                disabled={areTopActionsTemporarilyDisabled || isCalling}
                                aria-disabled={areTopActionsTemporarilyDisabled || isCalling}
                                className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled || isCalling
                                    ? 'opacity-60 cursor-not-allowed'
                                    : 'hover:bg-primary-dark cursor-pointer'
                                    }`}
                            >
                                <i className="fas fa-phone"></i>
                                {isCalling ? 'Calling...' : 'Call'}
                            </button>
                        </>
                    )}

                    <button
                        data-top-action-button="whatsapp"
                        onClick={handleWhatsappClick}
                        disabled={areTopActionsTemporarilyDisabled}
                        aria-disabled={areTopActionsTemporarilyDisabled}
                        className={`whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success-dark cursor-pointer'}`}
                    >
                        <i className="fab fa-whatsapp"></i>
                        WhatsApp
                    </button>

                    <button
                        data-top-action-button="email"
                        onClick={handleEmailClick}
                        disabled={areTopActionsTemporarilyDisabled}
                        aria-disabled={areTopActionsTemporarilyDisabled}
                        className={`whitespace-nowrap px-4 py-2 bg-info text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-info-dark cursor-pointer'}`}
                    >
                        <i className="fas fa-envelope"></i>
                        Send Email
                    </button>

                    {profile?.role === 'agent' && lead.assigned_to === profile.id && !lead.is_deal && lead.status === 'Contacted' && (
                        <button
                            data-top-action-button="convert"
                            onClick={handleConvertClick}
                            disabled={areTopActionsTemporarilyDisabled}
                            aria-disabled={areTopActionsTemporarilyDisabled}
                            className={`whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success-dark cursor-pointer'}`}
                        >
                            <i className="fas fa-exchange-alt"></i>
                            Convert to Deal
                        </button>
                    )}

                    {!assignedUser && profile?.role !== 'administrator' && (profile?.role === 'organization' || profile?.role === 'manager') && !isDealClosed && (
                        <button
                            data-top-action-button="assign"
                            onClick={handleAssignClick}
                            className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                            aria-disabled={areTopActionsTemporarilyDisabled}
                        >
                            <i className="fas fa-user-plus"></i>
                            Assign Agent
                        </button>
                    )}

                    {!lead.is_deal && (
                        <div className="relative inline-block">
                            <select
                                value={lead.status || 'Not Contacted'}
                                onChange={handleStatusChange}
                                className={`appearance-none pl-10 pr-10 py-2 rounded-lg text-sm font-semibold border-2 focus:outline-none focus:ring-2 focus:ring-primary hover:shadow-md transition-all duration-200 ${getStatusColor(lead.status)} ${(areTopActionsTemporarilyDisabled || !canEditLeadStatus) ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                                style={{
                                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                    backgroundPosition: 'right 0.5rem center',
                                    backgroundRepeat: 'no-repeat',
                                    backgroundSize: '1.2em 1.2em'
                                }}
                                disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                                aria-disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                                title={!canEditLeadStatus ? 'Only agents can update lead status' : undefined}
                            >
                                {statusOptions}
                            </select>
                            <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                                <i className={`fas ${getStatusIcon(lead.status)} text-sm`}></i>
                            </div>
                        </div>
                    )}

                    {profile?.role === 'administrator' && (
                        <button
                            data-top-action-button="delete"
                            onClick={handleDeleteClick}
                            disabled={areTopActionsTemporarilyDisabled}
                            aria-disabled={areTopActionsTemporarilyDisabled}
                            className={`whitespace-nowrap px-4 py-2 bg-error text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-error-dark cursor-pointer'}`}
                            title="Delete Lead"
                        >
                            <i className="fas fa-trash-alt"></i>
                            Delete
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

type LeadProfileHeaderProps = {
    lead: LeadRow
    profile: CrmUserProfile | null
    assignedUser: Database['public']['Tables']['users']['Row'] | null
    canEditLeadStatus: boolean
    organizationStatuses: string[]
    areTopActionsTemporarilyDisabled: boolean
    shouldBlockTopAction: () => boolean
    latestReopenRequest: ReopenRequest | null
    onLatestReopenRequestChange: (request: ReopenRequest | null) => void
    onToggleReopenDealModal: (open: boolean) => void
    onToggleCallModal: (open: boolean) => void
    onToggleConvertModal: (open: boolean) => void
    onToggleReassignModal: (open: boolean) => void
    onBack: () => void
    onNavigateToWhatsapp: (phoneNumber: string) => void
    onInitiateStatusChange: (change: { oldStatus: string; newStatus: string }) => void
    onToggleStatusChangeModal: (open: boolean) => void
    onDelete: () => void
}

type LeadRow = Database['public']['Tables']['leads']['Row']