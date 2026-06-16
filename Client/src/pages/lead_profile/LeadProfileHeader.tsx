import React from 'react'
import Swal from 'sweetalert2'
import Tooltip from '../../components/Tooltip'
import { PretextContent } from '../../components/PretextContent'
import { timelineService } from '../../services/timelineService'
import { createWhatsAppTimelineEvent, createEmailTimelineEvent } from '../../utils/timelineUtils'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import { getStatusColor, getStatusIcon } from './leadProfileFormatting'
import type { Database } from '../../types/db'
import type { CrmUserProfile } from '../../types/user'
import type { ReopenRequest } from '../../components/ReopenDealModal'
import LeadProfileClickToCall from '../../components/LeadProfileClickToCall'
import { hasPermissionSync } from '../../utils/permissions'
import { usePermissions } from '../../components/layout/permissions-context'
import { useAuthorizationAccess } from '../../components/layout/authorization-context'
import { useFeatures } from '../../hooks/useFeatures'
import { canUserClickToCallOnLead } from '../../utils/crmAccess'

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
    onToggleConvertModal,
    onToggleReassignModal,
    onBack,
    onNavigateToWhatsapp,
    onInitiateStatusChange,
    onToggleStatusChangeModal,
    onDelete,
    canAssignLead,
    canEditLead
}: LeadProfileHeaderProps) {
    const { hasPermission } = usePermissions()
    const { hasFeature } = useFeatures()
    const { can } = useAuthorizationAccess()
    const canClickToCall = canUserClickToCallOnLead(
        profile ?? null,
        lead.assigned_to,
        hasPermission,
        hasFeature,
        can
    )

    const getStatusChangeTooltip = () => {
        if (canEditLeadStatus) return undefined
        if (!profile) return 'You are not logged in'
        if (!hasPermissionSync(profile, 'edit_lead_status')) {
            return 'You do not have permission to update lead status'
        }
        if (!canEditLead) {
            return 'You do not have permission to edit leads'
        }
        const isOwnerOrAdmin = profile.role === 'administrator' || profile.role === 'organization' || lead.assigned_to === profile.id
        if (!isOwnerOrAdmin) {
            return 'You can only update status for leads assigned to you'
        }
        return 'You do not have permission to update lead status'
    }

    const handleBackClick = () => {
        if (shouldBlockTopAction()) {
            return
        }
        onBack()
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

        const allowed = (profile?.lead_statuses && profile.lead_statuses.length > 0)
            ? statusList.filter(statusName => profile.lead_statuses!.includes(statusName) || statusName === lead.status)
            : statusList

        return allowed.map((statusName) => (
            <option key={statusName} value={statusName}>
                {statusName}
            </option>
        ))
    })()

    const isDealClosed = lead.is_deal === true && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')
    const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost'

    const fullName = lead.full_name || `${lead.salutation ? `${lead.salutation} ` : ''}${lead.first_name ? `${lead.first_name} ` : ''}${lead.last_name ?? ''}`
    const displayName = fullName.trim() || (lead.is_deal ? 'Deal Profile' : 'Lead Profile')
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

                    <div>
                        <div className="flex items-center mb-2">
                            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                                <i className={`fas ${lead.is_deal ? 'fa-handshake' : 'fa-user-circle'} text-white text-xl`}></i>
                            </div>
                            <h1 className="text-4xl font-bold text-neutral-800">
                                {shouldShowNameTooltip ? (
                                    <Tooltip content={displayName} maxLength={15}>
                                        <div className="cursor-help inline-block">
                                            <PretextContent 
                                                text={displayName} 
                                                font='bold 36px "Inter", ui-sans-serif, system-ui, sans-serif'
                                                lineHeight={48}
                                            />
                                        </div>
                                    </Tooltip>
                                ) : (
                                    <PretextContent 
                                        text={displayName} 
                                        font='bold 36px "Inter", ui-sans-serif, system-ui, sans-serif'
                                        lineHeight={48}
                                    />
                                )}
                            </h1>
                        </div>
                        <p className="text-neutral-600 text-lg">
                            {lead.is_deal ? 'Deal Details & Information' : 'Lead Details & Information'}
                        </p>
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

                    {hasPermissionSync(profile, 'available_for_calls') && (
                        <>
                            <LeadProfileClickToCall
                                leadId={lead.id}
                                phoneNumber={lead.phone || lead.mobile || ''}
                                leadName={displayName}
                                assignedAgentId={assignedUser?.id}
                                currentStatus={lead.status}
                                onStatusChangeInitiated={canEditLead ? (oldS: string, newS: string) => {
                                    onInitiateStatusChange({ oldStatus: oldS, newStatus: newS })
                                    onToggleStatusChangeModal(true)
                                } : undefined}
                                disabled={areTopActionsTemporarilyDisabled}
                            />
                        </>
                    )}

                    <button
                        data-top-action-button="whatsapp"
                        onClick={handleWhatsappClick}
                        disabled={areTopActionsTemporarilyDisabled}
                        aria-disabled={areTopActionsTemporarilyDisabled}
                        className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 shadow-lg ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed bg-neutral-300 text-neutral-500 shadow-none' : 'bg-success text-white hover:bg-success-dark cursor-pointer hover:shadow-xl hover:scale-105'}`}
                        title="WhatsApp"
                    >
                        <i className="fab fa-whatsapp text-lg"></i>
                    </button>

                    <button
                        data-top-action-button="email"
                        onClick={handleEmailClick}
                        disabled={areTopActionsTemporarilyDisabled}
                        aria-disabled={areTopActionsTemporarilyDisabled}
                        className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 shadow-lg ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed bg-neutral-300 text-neutral-500 shadow-none' : 'bg-info text-white hover:bg-info-dark cursor-pointer hover:shadow-xl hover:scale-105'}`}
                        title="Send Email"
                    >
                        <i className="fas fa-envelope text-lg"></i>
                    </button>

                    {canEditLead && profile?.role === 'agent' && lead.assigned_to === profile.id && !lead.is_deal && lead.status === 'Contacted' && (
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

                    {canAssignLead && !assignedUser && profile?.role !== 'administrator' && (profile?.role === 'organization' || profile?.role === 'manager') && !isDealClosed && (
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
                        <div 
                            className={`relative inline-block ${(areTopActionsTemporarilyDisabled || !canEditLeadStatus) ? 'cursor-not-allowed opacity-60' : ''}`}
                            title={getStatusChangeTooltip()}
                        >
                            <select
                                value={lead.status || 'Not Contacted'}
                                onChange={handleStatusChange}
                                className={`appearance-none pl-10 pr-10 py-2 rounded-lg text-sm font-semibold border-2 focus:outline-none focus:ring-2 focus:ring-primary hover:shadow-md transition-all duration-200 ${getStatusColor(lead.status)} ${(areTopActionsTemporarilyDisabled || !canEditLeadStatus) ? 'pointer-events-none' : 'cursor-pointer'}`}
                                style={{
                                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                    backgroundPosition: 'right 0.5rem center',
                                    backgroundRepeat: 'no-repeat',
                                    backgroundSize: '1.2em 1.2em'
                                }}
                                disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                                aria-disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                            >
                                {statusOptions}
                            </select>
                            <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                                <i className={`fas ${getStatusIcon(lead.status)} text-sm`}></i>
                            </div>
                        </div>
                    )}

                    {(profile?.role === 'administrator' || profile?.role === 'organization') && (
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
    onToggleConvertModal: (open: boolean) => void
    onToggleReassignModal: (open: boolean) => void
    onBack: () => void
    onNavigateToWhatsapp: (phoneNumber: string) => void
    onInitiateStatusChange: (change: { oldStatus: string; newStatus: string }) => void
    onToggleStatusChangeModal: (open: boolean) => void
    onDelete: () => void
    canAssignLead: boolean
    canEditLead: boolean
}

type LeadRow = Database['public']['Tables']['leads']['Row']
