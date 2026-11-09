import React from 'react'
import Swal from 'sweetalert2'
import Tooltip from '../../../components/Tooltip'
import { PretextContent } from '../../../components/PretextContent'
import { timelineService } from '../../../services/timelineService'
import { createWhatsAppTimelineEvent, createEmailTimelineEvent } from '../../../utils/timelineUtils'
import { OrganizationLeadStatusService } from '../../../services/organizationLeadStatusService'
import { getStatusColor, getStatusIcon } from './leadProfileFormatting'
import type { Database } from '../../../types/db'
import type { CrmUserProfile } from '../../../types/user'
import type { ReopenRequest } from '../../../components/ReopenDealModal'
import LeadProfileClickToCall from '../../../components/LeadProfileClickToCall'
import { usePermissions } from '../../../components/layout/permissions-context'
import { isAssignedLeadOwner } from '../../../utils/crmAccess'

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
    canEditLead,
    onEditLead
}: LeadProfileHeaderProps) {
    const { hasPermission } = usePermissions()
    const [actionsOpen, setActionsOpen] = React.useState(false)


    const getStatusChangeTooltip = () => {
        if (canEditLeadStatus) return undefined
        if (!profile) return 'You are not logged in'
        if (!hasPermission('edit_lead_status')) {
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

    const initials = lead.first_name && lead.last_name
        ? `${lead.first_name[0]}${lead.last_name[0]}`.toUpperCase()
        : lead.full_name
            ? lead.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
            : 'LP'

    const requirementText = lead.project_interested || lead.interested_in_location
        ? `Interested in ${[lead.project_interested, lead.interested_in_location].filter(Boolean).join(' in ')}`
        : lead.title || 'Lead Profile Details'

    const calculatedScore = (() => {
        let score = 25; 
        if (lead.phone || lead.mobile) score += 20;
        if (lead.email) score += 20;
        if (lead.city || lead.location) score += 15;
        if (lead.lead_source) score += 10;
        if (lead.company) score += 10;
        return Math.min(100, score);
    })();
    const scoreText = calculatedScore >= 80 ? 'High' : calculatedScore >= 50 ? 'Medium' : 'Low';
    const scoreColorClass = calculatedScore >= 80 ? 'text-success border-success/30' : calculatedScore >= 50 ? 'text-warning border-warning/30' : 'text-neutral-500 border-neutral-300';

    const showConvert = canEditLead && isAssignedLeadOwner(profile, lead.assigned_to) && !lead.is_deal && lead.status === 'Contacted'
    const showAssign = canAssignLead && !assignedUser && profile?.role !== 'administrator' && !isDealClosed
    const showReassign = canAssignLead && assignedUser && (profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator') && !isDealClosed
    const hasMoreActions = showConvert || showAssign || showReassign || isDealClosedLost

    return (
        <div className="mb-6 space-y-4">
            {/* Header row */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center">
                    <button
                        onClick={handleBackClick}
                        className={`mr-3 p-2 rounded-lg transition-all duration-200 border border-neutral-200 bg-white shadow-xs ${areTopActionsTemporarilyDisabled ? 'text-neutral-400 cursor-not-allowed' : 'text-neutral-600 hover:text-neutral-900 hover:bg-neutral-50 cursor-pointer'}`}
                        aria-disabled={areTopActionsTemporarilyDisabled}
                    >
                        <i className="fas fa-arrow-left text-sm"></i>
                    </button>

                    <div>
                        <h1 className="text-xl font-black text-neutral-800 tracking-tight flex items-center gap-1.5">
                            {lead.is_deal ? 'Deal Profile' : 'Lead Profile'}
                        </h1>
                        <p className="text-neutral-400 text-xs font-semibold">
                            Lead Details & Timeline
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {/* Call action */}
                    {hasPermission('available_for_calls') && (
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

                    {/* WhatsApp action */}
                    <button
                        data-top-action-button="whatsapp"
                        onClick={handleWhatsappClick}
                        disabled={areTopActionsTemporarilyDisabled}
                        className={`w-8 h-8 rounded-full font-medium text-xs flex items-center justify-center transition-all duration-300 shadow-md ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed bg-neutral-100 text-neutral-400' : 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer hover:scale-105'}`}
                        title="WhatsApp"
                    >
                        <i className="fab fa-whatsapp text-sm"></i>
                    </button>

                    {/* Email action */}
                    <button
                        data-top-action-button="email"
                        onClick={handleEmailClick}
                        disabled={areTopActionsTemporarilyDisabled}
                        className={`w-8 h-8 rounded-full font-medium text-xs flex items-center justify-center transition-all duration-300 shadow-md ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed bg-neutral-100 text-neutral-400' : 'bg-sky-500 text-white hover:bg-sky-600 cursor-pointer hover:scale-105'}`}
                        title="Send Email"
                    >
                        <i className="fas fa-envelope text-sm"></i>
                    </button>

                    {/* More Actions Dropdown */}
                    {hasMoreActions && (
                        <div className="relative">
                            <button
                                onClick={() => setActionsOpen(!actionsOpen)}
                                className="h-8 px-3 bg-white border border-neutral-200 text-neutral-700 rounded-lg font-bold text-xs shadow-sm hover:bg-neutral-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                            >
                                More Actions
                                <i className={`fas fa-chevron-down text-[10px] transition-transform duration-200 ${actionsOpen ? 'rotate-180' : ''}`}></i>
                            </button>
                            {actionsOpen && (
                                <>
                                    <div className="fixed inset-0 z-10" onClick={() => setActionsOpen(false)}></div>
                                    <div className="absolute right-0 mt-1.5 w-48 bg-white border border-neutral-200 rounded-lg shadow-lg z-20 overflow-hidden divide-y divide-neutral-100 animate-in fade-in slide-in-from-top-1 duration-100">
                                        {showConvert && (
                                            <button
                                                onClick={() => {
                                                    setActionsOpen(false);
                                                    handleConvertClick();
                                                }}
                                                className="w-full text-left px-3 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900 transition-colors flex items-center gap-2 cursor-pointer"
                                            >
                                                <i className="fas fa-exchange-alt text-neutral-400 text-[10px]"></i>
                                                Convert to Deal
                                            </button>
                                        )}
                                        {(showAssign || showReassign) && (
                                            <button
                                                onClick={() => {
                                                    setActionsOpen(false);
                                                    handleAssignClick();
                                                }}
                                                className="w-full text-left px-3 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-50 hover:text-neutral-900 transition-colors flex items-center gap-2 cursor-pointer"
                                            >
                                                <i className="fas fa-user-plus text-neutral-400 text-[10px]"></i>
                                                {showAssign ? 'Assign Agent' : 'Reassign Agent'}
                                            </button>
                                        )}
                                        {isDealClosedLost && (
                                            <>
                                                {profile?.role === 'organization' ? (
                                                    <button
                                                        onClick={() => {
                                                            setActionsOpen(false);
                                                            void handleOrganizationReopenClick();
                                                        }}
                                                        className="w-full text-left px-3 py-2 text-xs font-bold text-primary hover:bg-neutral-50 transition-colors flex items-center gap-2 cursor-pointer"
                                                    >
                                                        <i className="fas fa-redo text-primary text-[10px]"></i>
                                                        Reopen Deal
                                                    </button>
                                                ) : isAssignedLeadOwner(profile, lead.assigned_to) && (
                                                    <button
                                                        onClick={() => {
                                                            setActionsOpen(false);
                                                            void handleAgentManagerReopenClick();
                                                        }}
                                                        className="w-full text-left px-3 py-2 text-xs font-bold text-warning hover:bg-neutral-50 transition-colors flex items-center gap-2 cursor-pointer"
                                                    >
                                                        <i className={latestReopenRequest ? "fas fa-clock text-warning text-[10px]" : "fas fa-paper-plane text-warning text-[10px]"}></i>
                                                        {latestReopenRequest ? 'View Pending Request' : 'Request to Reopen'}
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    )}

                    {/* Delete action */}
                    {hasPermission('delete_lead_btn') && (
                        <button
                            data-top-action-button="delete"
                            onClick={handleDeleteClick}
                            disabled={areTopActionsTemporarilyDisabled}
                            className={`h-8 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs shadow-sm transition-all ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:scale-102 active:scale-98'}`}
                            title="Delete Lead"
                        >
                            <i className="fas fa-trash-alt mr-1.5 text-[10px]"></i>
                            Delete Lead
                        </button>
                    )}
                </div>
            </div>

            {/* Profile banner card */}
            <div className="bg-white rounded-lg border border-neutral-200 shadow-sm p-4 flex flex-col lg:flex-row items-center lg:items-stretch justify-between gap-4">
                {/* Left block (Avatar & status pill) */}
                <div className="flex flex-col items-center justify-center gap-2 flex-shrink-0">
                    <div className="w-14 h-14 bg-neutral-50 rounded-full flex items-center justify-center border border-neutral-200">
                        <span className="text-xl font-bold text-neutral-600 tracking-tight">{initials}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border shadow-xs ${getStatusColor(lead.status)}`}>
                        {lead.status || 'New Lead'}
                    </span>
                </div>

                {/* Middle details block */}
                <div className="flex-1 flex flex-col justify-center space-y-1.5 text-center lg:text-left">
                    <div className="flex items-center justify-center lg:justify-start gap-1.5">
                        <h2 className="text-xl font-bold text-neutral-800 tracking-tight">{displayName}</h2>
                        {canEditLead && onEditLead && (
                            <button
                                onClick={onEditLead}
                                className="text-neutral-400 hover:text-primary transition-colors cursor-pointer p-0.5"
                                title="Edit Lead Details"
                            >
                                <i className="fas fa-edit text-xs"></i>
                            </button>
                        )}
                    </div>
                    <p className="text-neutral-500 font-semibold text-xs">
                        {requirementText}
                    </p>
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 text-[11px] font-bold text-neutral-600 pt-0.5">
                        {(lead.phone || lead.mobile) && (
                            <span className="flex items-center gap-1">
                                <i className="fas fa-phone text-neutral-400"></i>
                                {lead.phone || lead.mobile}
                            </span>
                        )}
                        {lead.email && (
                            <span className="flex items-center gap-1">
                                <i className="fas fa-envelope text-neutral-400"></i>
                                {lead.email}
                            </span>
                        )}
                        {(lead.city || lead.state) && (
                            <span className="flex items-center gap-1">
                                <i className="fas fa-map-marker-alt text-neutral-400"></i>
                                {[lead.city, lead.state].filter(Boolean).join(', ')}
                            </span>
                        )}
                    </div>
                </div>

                {/* Vertical Divider for desktop */}
                <div className="hidden lg:block w-px bg-neutral-200 my-1"></div>

                {/* Right side stats block */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full lg:w-auto items-center">
                    {/* Lead Owner & Source */}
                    <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-1.5 lg:pr-3">
                        <div>
                            <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block mb-0.5">Lead Owner</span>
                            <div className="flex items-center gap-1.5">
                                <div className="w-6 h-6 rounded-full bg-neutral-100 flex items-center justify-center text-[10px] font-black text-neutral-600 border border-neutral-200 overflow-hidden">
                                    {assignedUser?.profile_image ? (
                                        <img src={assignedUser.profile_image} alt={assignedUser.name || 'Owner'} className="w-full h-full object-cover" />
                                    ) : (
                                        assignedUser?.name ? assignedUser.name.slice(0, 2).toUpperCase() : 'UA'
                                    )}
                                </div>
                                <span className="text-xs font-bold text-neutral-700">{assignedUser?.name || 'Unassigned'}</span>
                            </div>
                        </div>
                        <div>
                            <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block mb-0.5">Source</span>
                            <span className="text-xs font-bold text-neutral-700">{lead.lead_source || 'Website'}</span>
                        </div>
                    </div>

                    {/* Lead Score Circle Gauge */}
                    <div className="flex flex-col items-center justify-center sm:border-x sm:border-neutral-200 px-3">
                        <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider mb-1">Lead Score</span>
                        <div className="relative w-10 h-10 flex items-center justify-center">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                                <path
                                    className="text-neutral-100"
                                    strokeWidth="3.5"
                                    stroke="currentColor"
                                    fill="transparent"
                                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                />
                                <path
                                    className="text-emerald-500"
                                    strokeWidth="3.5"
                                    strokeDasharray={`${calculatedScore}, 100`}
                                    strokeLinecap="round"
                                    stroke="currentColor"
                                    fill="transparent"
                                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                                />
                            </svg>
                            <div className="absolute flex flex-col items-center justify-center">
                                <span className="text-xs font-bold text-neutral-800 leading-none">{calculatedScore}</span>
                            </div>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-600 mt-0.5">{scoreText}</span>
                    </div>

                    {/* Lead Status Dropdown Selector */}
                    <div className="flex flex-col items-center lg:items-start space-y-1 pl-1">
                        <span className="text-[9px] font-bold text-neutral-400 uppercase tracking-wider block mb-0.5">Lead Status</span>
                        {!lead.is_deal ? (
                            <div
                                className={`relative inline-block ${(areTopActionsTemporarilyDisabled || !canEditLeadStatus) ? 'cursor-not-allowed opacity-60' : ''}`}
                                title={getStatusChangeTooltip()}
                            >
                                <select
                                    value={lead.status || 'Not Contacted'}
                                    onChange={handleStatusChange}
                                    className={`appearance-none pl-2.5 pr-8 py-1 border rounded-lg text-xs font-bold focus:outline-none focus:ring-1 focus:ring-primary bg-white border-neutral-200 text-neutral-700 ${(areTopActionsTemporarilyDisabled || !canEditLeadStatus) ? 'pointer-events-none' : 'cursor-pointer'}`}
                                    style={{
                                        backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                        backgroundPosition: 'right 0.4rem center',
                                        backgroundRepeat: 'no-repeat',
                                        backgroundSize: '1em 1em'
                                    }}
                                    disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                                    aria-disabled={!canEditLeadStatus || areTopActionsTemporarilyDisabled}
                                >
                                    {statusOptions}
                                </select>
                            </div>
                        ) : (
                            <span className="text-xs font-bold text-neutral-700 bg-neutral-100 border border-neutral-200 px-2 py-1 rounded-lg">{lead.deal_stage || 'Qualified'}</span>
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
    canEditLead: boolean;
    onEditLead?: () => void;
}

type LeadRow = Database['public']['Tables']['leads']['Row']
