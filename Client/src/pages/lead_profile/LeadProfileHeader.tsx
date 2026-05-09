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

        return statusList.map((statusName) => (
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
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-500 p-8 mb-8 shadow-2xl border border-emerald-400/20">
            {/* Decorative Elements */}
            <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
            <div className="absolute top-0 right-0 w-80 h-80 bg-white/5 rounded-full -translate-y-40 translate-x-40 blur-3xl"></div>
            <div className="absolute bottom-0 left-1/4 w-64 h-64 bg-teal-400/10 rounded-full translate-y-32 blur-3xl"></div>

            <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
                    {/* Back Button & Profile Image */}
                    <div className="flex items-center gap-4">
                        <button
                            onClick={handleBackClick}
                            className={`p-3 rounded-2xl transition-all duration-300 ${areTopActionsTemporarilyDisabled ? 'bg-white/10 text-white/40 cursor-not-allowed' : 'bg-white/20 hover:bg-white/30 text-white shadow-lg border border-white/20 cursor-pointer hover:-translate-x-1'}`}
                            aria-disabled={areTopActionsTemporarilyDisabled}
                        >
                            <i className="fas fa-arrow-left text-lg"></i>
                        </button>
                        
                        <div className="relative group">
                            <div className="w-24 h-24 bg-white/20 backdrop-blur-md rounded-3xl flex items-center justify-center shadow-2xl border border-white/30 transition-transform duration-500 group-hover:scale-105">
                                <span className="text-white text-4xl font-black tracking-tighter">
                                    {(displayName || '?')[0].toUpperCase()}
                                </span>
                            </div>
                            <div className="absolute -bottom-1 -right-1 w-8 h-8 bg-white rounded-xl flex items-center justify-center shadow-lg border-2 border-emerald-500">
                                <i className={`fas ${lead.is_deal ? 'fa-handshake text-emerald-600' : 'fa-user text-emerald-600'} text-xs`}></i>
                            </div>
                        </div>
                    </div>

                    {/* Lead Info */}
                    <div className="flex-1">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-2">
                            <h1 className="text-4xl font-extrabold text-white tracking-tight leading-tight">
                                {shouldShowNameTooltip ? (
                                    <Tooltip content={displayName} maxLength={25}>
                                        <span className="cursor-help line-clamp-1">{displayName}</span>
                                    </Tooltip>
                                ) : displayName}
                            </h1>
                            <div className="flex items-center gap-2">
                                {!lead.is_deal && (
                                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border-2 backdrop-blur-md shadow-sm ${getStatusColor(lead.status).replace('bg-', 'bg-white/').replace('text-', 'text-').replace('border-', 'border-white/')}`}>
                                        <i className={`fas ${getStatusIcon(lead.status)} mr-2 text-[10px]`}></i>
                                        {lead.status || 'Not Contacted'}
                                    </span>
                                )}
                                {lead.is_deal && lead.deal_stage && (
                                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white border-2 border-white/30 backdrop-blur-md">
                                        <i className="fas fa-chart-line mr-2 text-[10px]"></i>
                                        {lead.deal_stage}
                                    </span>
                                )}
                            </div>
                        </div>
                        
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 text-emerald-50 font-medium">
                            {lead.email && (
                                <div className="flex items-center gap-2 text-sm bg-white/10 px-3 py-1 rounded-lg border border-white/10">
                                    <i className="fas fa-envelope text-emerald-200"></i>
                                    {lead.email}
                                </div>
                            )}
                            {(lead.phone || lead.mobile) && (
                                <div className="flex items-center gap-2 text-sm bg-white/10 px-3 py-1 rounded-lg border border-white/10">
                                    <i className="fas fa-phone text-emerald-200"></i>
                                    {lead.phone || lead.mobile}
                                </div>
                            )}
                            {lead.lead_source && (
                                <div className="flex items-center gap-2 text-sm bg-white/10 px-3 py-1 rounded-lg border border-white/10">
                                    <i className="fas fa-bullhorn text-emerald-200"></i>
                                    {lead.lead_source}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Primary Actions Group */}
                <div className="flex flex-wrap items-center justify-center gap-3">
                    {/* Communication Actions */}
                    <div className="flex items-center gap-2 bg-white/10 p-1.5 rounded-2xl border border-white/20 backdrop-blur-sm shadow-inner">
                        {profile?.role === 'agent' && (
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
                        )}

                        <button
                            onClick={handleWhatsappClick}
                            disabled={areTopActionsTemporarilyDisabled}
                            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 shadow-lg ${areTopActionsTemporarilyDisabled ? 'bg-white/10 text-white/20 cursor-not-allowed' : 'bg-success text-white hover:bg-success-dark hover:-translate-y-1 hover:shadow-success/40'}`}
                            title="WhatsApp"
                        >
                            <i className="fab fa-whatsapp text-xl"></i>
                        </button>

                        <button
                            onClick={handleEmailClick}
                            disabled={areTopActionsTemporarilyDisabled}
                            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 shadow-lg ${areTopActionsTemporarilyDisabled ? 'bg-white/10 text-white/20 cursor-not-allowed' : 'bg-info text-white hover:bg-info-dark hover:-translate-y-1 hover:shadow-info/40'}`}
                            title="Send Email"
                        >
                            <i className="fas fa-envelope text-xl"></i>
                        </button>
                    </div>

                    {/* Management Actions */}
                    <div className="flex items-center gap-3">
                        {isDealClosedLost && (
                            <button
                                onClick={profile?.role === 'organization' ? handleOrganizationReopenClick : handleAgentManagerReopenClick}
                                className="h-11 px-6 bg-white text-emerald-600 rounded-2xl font-bold shadow-xl hover:bg-emerald-50 transition-all duration-300 flex items-center gap-2 border border-white"
                            >
                                <i className="fas fa-undo-alt"></i>
                                {latestReopenRequest ? 'Reopen Requested' : 'Reopen Deal'}
                            </button>
                        )}

                        {canEditLead && profile?.role === 'agent' && lead.assigned_to === profile.id && !lead.is_deal && lead.status === 'Contacted' && (
                            <button
                                onClick={handleConvertClick}
                                disabled={areTopActionsTemporarilyDisabled}
                                className="h-11 px-6 bg-white text-emerald-600 rounded-2xl font-bold shadow-xl hover:bg-emerald-50 transition-all duration-300 flex items-center gap-2 border border-white"
                            >
                                <i className="fas fa-rocket"></i>
                                Convert to Deal
                            </button>
                        )}

                        {!lead.is_deal && (
                            <div className="relative">
                                <select
                                    value={lead.status || 'Not Contacted'}
                                    onChange={handleStatusChange}
                                    className={`appearance-none h-11 pl-10 pr-10 rounded-2xl text-sm font-bold border-2 transition-all duration-300 shadow-lg ${getStatusColor(lead.status).replace('bg-', 'bg-white/').replace('text-', 'text-').replace('border-', 'border-white/')} ${(areTopActionsTemporarilyDisabled || !canEditLeadStatus) ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:scale-105'}`}
                                    disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                                >
                                    {statusOptions}
                                </select>
                                <div className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-white">
                                    <i className={`fas ${getStatusIcon(lead.status)} text-sm`}></i>
                                </div>
                            </div>
                        )}

                        {(profile?.role === 'administrator' || profile?.role === 'organization') && (
                            <button
                                onClick={handleDeleteClick}
                                disabled={areTopActionsTemporarilyDisabled}
                                className="w-11 h-11 bg-white/10 hover:bg-red-500 text-white rounded-xl flex items-center justify-center transition-all duration-300 border border-white/20"
                                title="Delete Lead"
                            >
                                <i className="fas fa-trash-alt"></i>
                            </button>
                        )}
                    </div>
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
