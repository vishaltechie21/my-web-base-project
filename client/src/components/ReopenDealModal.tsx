import { useState, useEffect } from 'react'
import { supabase } from '../../../supabase/lib/supabase'
import Swal from 'sweetalert2'
import { timelineService } from '../services/timelineService'
import { NotificationService } from '../services/notificationService'
import type { CreateNotificationRequest } from '../types/notification'
import type { Database, Json } from '../../../supabase/types/database.types'
import { validateInputLength, MAX_GENERAL_TEXT_LENGTH } from '../utils/inputSanitizers'

type Lead = Database['public']['Tables']['leads']['Row']

export interface ReopenRequest {
    reason: string
    requested_stage: string
    requested_by: string
    requested_by_id: string
    requested_by_role: string
    event_id?: string
    metadata?: Record<string, unknown> | null
}

interface ReopenDealModalProps {
    isOpen: boolean
    onClose: () => void
    onSuccess: () => void
    lead: Lead
    userRole: string | undefined
    latestReopenRequest: ReopenRequest | null
    onLatestRequestChange: (request: ReopenRequest | null) => void
}

export default function ReopenDealModal({
    isOpen,
    onClose,
    onSuccess,
    lead,
    userRole,
    latestReopenRequest,
    onLatestRequestChange
}: ReopenDealModalProps) {
    const [reopenDescription, setReopenDescription] = useState('')
    const [reopenSelectedStage, setReopenSelectedStage] = useState<string>('Qualified')
    const [isReopening, setIsReopening] = useState(false)
    const [descriptionError, setDescriptionError] = useState<string | null>(null)

    // Reset form when modal closes
    useEffect(() => {
        if (!isOpen) {
            setReopenDescription('')
            setReopenSelectedStage('Qualified')
            setDescriptionError(null)
        }
    }, [isOpen])

    // Set initial values from pending request when modal opens
    useEffect(() => {
        if (isOpen) {
            if (latestReopenRequest) {
                setReopenDescription(latestReopenRequest.reason)
                setReopenSelectedStage(latestReopenRequest.requested_stage)
            } else {
                // Reset to defaults if no pending request
                setReopenDescription('')
                setReopenSelectedStage('Qualified')
            }
        }
    }, [isOpen, latestReopenRequest])

    const handleClose = () => {
        setReopenDescription('')
        setReopenSelectedStage('Qualified')
        onClose()
    }

    const handleSubmit = async () => {
        // Safety check: Prevent submission if modal is not explicitly opened by user
        if (!isOpen) {
            console.warn('Attempted to submit reopen request when modal is not open')
            return
        }

        // If agent/manager has a pending request, don't allow submission
        if (userRole !== 'organization' && latestReopenRequest) {
            await Swal.fire({
                title: 'Request Already Pending!',
                text: 'You already have a pending reopen request. Please wait for the organization to approve or reject it before submitting a new request.',
                icon: 'info',
                didOpen: () => {
                    const container = document.querySelector('.swal2-container') as HTMLElement
                    if (container) {
                        container.style.zIndex = '10000'
                    }
                }
            })
            return
        }

        // Validation: Description required for agents/managers, and for organization when there isn't a pending request
        const needsDescription = userRole !== 'organization' || (userRole === 'organization' && !latestReopenRequest)
        if (needsDescription && !reopenDescription.trim()) {
            await Swal.fire({
                title: 'Description Required!',
                text: 'Please provide a reason for reopening the deal.',
                icon: 'warning',
                didOpen: () => {
                    const container = document.querySelector('.swal2-container') as HTMLElement
                    if (container) {
                        container.style.zIndex = '10000'
                    }
                }
            })
            return
        }

        // Validate description length
        if (needsDescription && reopenDescription.trim()) {
            const lengthError = validateInputLength(reopenDescription, 'text', MAX_GENERAL_TEXT_LENGTH)
            if (lengthError) {
                setDescriptionError(lengthError)
                await Swal.fire({
                    title: 'Description Too Long!',
                    text: lengthError,
                    icon: 'warning',
                    didOpen: () => {
                        const container = document.querySelector('.swal2-container') as HTMLElement
                        if (container) {
                            container.style.zIndex = '10000'
                        }
                    }
                })
                return
            }
        }

        // Additional safety check: Ensure we have a valid lead ID
        if (!lead?.id) {
            await Swal.fire({
                title: 'Error!',
                text: 'Invalid deal information. Please refresh and try again.',
                icon: 'error',
                didOpen: () => {
                    const container = document.querySelector('.swal2-container') as HTMLElement
                    if (container) {
                        container.style.zIndex = '10000'
                    }
                }
            })
            return
        }

        if (!reopenSelectedStage) {
            await Swal.fire({
                title: 'Stage Required!',
                text: 'Please select a stage to move the deal to.',
                icon: 'warning',
                didOpen: () => {
                    const container = document.querySelector('.swal2-container') as HTMLElement
                    if (container) {
                        container.style.zIndex = '10000'
                    }
                }
            })
            return
        }

        setIsReopening(true)
        try {
            // Get current user info
            const savedSession = localStorage.getItem('user_session')
            let userId: string | null = null
            let userName = 'Unknown User'
            let currentUserRole = 'agent'

            if (savedSession) {
                try {
                    const parsed = JSON.parse(savedSession)
                    userId = parsed.user_id
                    const { data: userProfile } = await supabase
                        .from('users')
                        .select('name, role')
                        .eq('id', userId)
                        .single()
                    if (userProfile) {
                        userName = userProfile.name || 'Unknown User'
                        currentUserRole = userProfile.role || 'agent'
                    }
                } catch (e) {
                    console.error('Error getting user info:', e)
                }
            }

            const isRequestMode = userRole !== 'organization'

            if (isRequestMode) {
                // Request mode: Create timeline event and send notification to organization
                if (!lead.organization_id) {
                    throw new Error('Organization ID is required for reopen request')
                }

                // Create timeline event for the request
                const metadata: Record<string, unknown> = {
                    request_type: 'reopen_deal',
                    requested_by: userName,
                    requested_by_role: currentUserRole,
                    requested_by_id: userId,
                    requested_stage: reopenSelectedStage,
                    reason: reopenDescription.trim(),
                    current_stage: lead.deal_stage || 'Closed',
                    status: 'pending',
                    timestamp: new Date().toISOString()
                }

                const eventId = await timelineService.createTimelineEvent({
                    lead_id: lead.id,
                    event_type: 'status_change',
                    event_subtype: 'status_updated',
                    title: 'Deal Reopen Request',
                    description: `${userName} (${currentUserRole}) requested to reopen this deal. Reason: ${reopenDescription.trim()}. Requested stage: ${reopenSelectedStage}`,
                    metadata: metadata as Json,
                    priority: 'high',
                    is_private: false
                })

                // Immediately reflect pending state in parent so header button updates
                onLatestRequestChange({
                    reason: reopenDescription.trim(),
                    requested_stage: reopenSelectedStage,
                    requested_by: userName,
                    requested_by_id: userId || '',
                    requested_by_role: currentUserRole,
                    event_id: eventId || undefined,
                    metadata
                })

                // Dispatch custom event to notify timeline components to refresh
                window.dispatchEvent(new CustomEvent('timelineEventCreated', {
                    detail: { leadId: lead.id, eventId }
                }))

                // Add note with reopen reason details for better visibility in timeline
                if (eventId) {
                    try {
                        await timelineService.addTimelineNote({
                            event_id: eventId,
                            content: `Reason for reopening: ${reopenDescription.trim()}\n\nRequested stage: ${reopenSelectedStage}`,
                            is_private: false
                        })
                    } catch (noteError) {
                        console.error('Error adding timeline note:', noteError)
                    }
                }

                // Send notification to organization
                try {
                    if (!lead.organization_id) {
                        console.warn('⚠️ Cannot send notification: Organization ID is missing')
                        throw new Error('Organization ID is required for notification')
                    }

                    const leadName = lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '') || 'Deal'
                    
                    console.log('📧 Creating notification for reopen request:', {
                        organization_id: lead.organization_id,
                        lead_id: lead.id,
                        lead_name: leadName,
                        requested_by: userName
                    })

                    const notificationRequest: CreateNotificationRequest = {
                        user_id: lead.organization_id,
                        title: 'Deal Reopen Request',
                        body: `${userName} has requested to reopen the deal "${leadName}" and move it to ${reopenSelectedStage} stage. Reason: ${reopenDescription.trim()}`,
                        type: 'lead_updated',
                        priority: 'high',
                        channels: ['in_app', 'push', 'email'],
                        lead_id: lead.id,
                        organization_id: lead.organization_id,
                        action_type: 'deal_reopen_request',
                        metadata: {
                            requested_by: userName,
                            requested_by_role: currentUserRole,
                            requested_by_id: userId,
                            requested_stage: reopenSelectedStage,
                            reason: reopenDescription.trim(),
                            current_stage: lead.deal_stage || 'Closed',
                            lead_name: leadName,
                            timestamp: new Date().toISOString()
                        }
                    }

                    const notification = await NotificationService.createNotification(notificationRequest)
                    console.log('✅ Notification created successfully:', notification.id)
                } catch (notificationError) {
                    console.error('❌ Error sending notification:', notificationError)
                    if (notificationError instanceof Error) {
                        console.error('❌ Error details:', {
                            message: notificationError.message,
                            stack: notificationError.stack
                        })
                    }
                    // Don't throw - allow the request to succeed even if notification fails
                    // But log it clearly for debugging
                }

                // Close modal and show success
                handleClose()

                setTimeout(async () => {
                    await Swal.fire({
                        title: 'Request Submitted!',
                        text: 'Your request to reopen the deal has been sent to the organization for approval.',
                        icon: 'success',
                        didOpen: () => {
                            const container = document.querySelector('.swal2-container') as HTMLElement
                            if (container) {
                                container.style.zIndex = '10000'
                            }
                        }
                    })
                }, 300)
            } else {
                // Actual reopen mode: Update deal stage and clear end date
                const { data: currentLead } = await supabase
                    .from('leads')
                    .select('deal_stage, deal_end_date')
                    .eq('id', lead.id)
                    .single()

                const oldStage = currentLead?.deal_stage || 'Not Set'
                
                // Use the original request reason if available, otherwise use organization's description
                const reopenReason = latestReopenRequest?.reason || reopenDescription.trim() || 'Deal reopened by organization'

                // Update deal to reopen it
                const { error } = await supabase
                    .from('leads')
                    .update({
                        deal_stage: reopenSelectedStage,
                        deal_end_date: null // Clear end date when reopening
                    })
                    .eq('id', lead.id)

                if (error) throw error

                // Create timeline event for reopening
                const eventId = await timelineService.createTimelineEvent({
                    lead_id: lead.id,
                    event_type: 'status_change',
                    event_subtype: 'status_updated',
                    title: 'Deal Reopened',
                    description: `Deal reopened by ${userName} (Organization). Moved from "${oldStage}" to "${reopenSelectedStage}". ${latestReopenRequest ? `Original request reason: ${reopenReason}` : `Reason: ${reopenReason}`}`,
                    metadata: {
                        old_stage: oldStage,
                        new_stage: reopenSelectedStage,
                        field: 'deal_stage',
                        changed_by: userName,
                        changed_by_role: 'organization',
                        reason: reopenReason,
                        original_request_reason: latestReopenRequest?.reason || null,
                        requested_by: latestReopenRequest?.requested_by || null,
                        requested_by_id: latestReopenRequest?.requested_by_id || null,
                        action: 'reopened',
                        timestamp: new Date().toISOString()
                    },
                    priority: 'high',
                    is_private: false
                })

                // Dispatch custom event to notify timeline components to refresh
                window.dispatchEvent(new CustomEvent('timelineEventCreated', {
                    detail: { leadId: lead.id, eventId }
                }))

                // Add note with reopen reason details for better visibility in timeline
                if (eventId) {
                    try {
                        await timelineService.addTimelineNote({
                            event_id: eventId,
                            content: `Reason for reopening: ${reopenReason}\n\nDeal moved from "${oldStage}" to "${reopenSelectedStage}" stage.${latestReopenRequest ? `\n\nOriginal request by: ${latestReopenRequest.requested_by} (${latestReopenRequest.requested_by_role})` : ''}`,
                            is_private: false
                        })
                    } catch (noteError) {
                        console.error('Error adding timeline note:', noteError)
                    }
                }

                // Mark pending reopen request as approved (if it exists)
                if (latestReopenRequest?.event_id) {
                    try {
                        const updatedMetadata = {
                            ...(latestReopenRequest.metadata || {}),
                            status: 'approved',
                            approved_at: new Date().toISOString(),
                            approved_by: userName,
                            approved_by_role: 'organization',
                            approved_stage: reopenSelectedStage
                        }
                        await timelineService.updateTimelineEvent(latestReopenRequest.event_id, {
                            metadata: updatedMetadata as Json
                        })
                    } catch (updateError) {
                        console.error('Error updating reopen request status:', updateError)
                    }
                }

                // Send notification to the requester (agent/manager) if this was a requested reopen
                if (latestReopenRequest && latestReopenRequest.requested_by_id) {
                    try {
                        const leadName = lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '') || 'Deal'
                        
                        console.log('📧 Sending approval notification to requester:', {
                            requester_id: latestReopenRequest.requested_by_id,
                            lead_id: lead.id,
                            lead_name: leadName
                        })

                        const approvalNotification: CreateNotificationRequest = {
                            user_id: latestReopenRequest.requested_by_id,
                            title: 'Deal Reopen Request Approved',
                            body: `Your request to reopen the deal "${leadName}" has been approved by ${userName} (Organization). The deal has been moved to ${reopenSelectedStage} stage.`,
                            type: 'lead_updated',
                            priority: 'high',
                            channels: ['in_app', 'push', 'email'],
                            lead_id: lead.id,
                            organization_id: lead.organization_id || undefined,
                            action_type: 'deal_reopen_approved',
                            metadata: {
                                approved_by: userName,
                                approved_by_role: 'organization',
                                new_stage: reopenSelectedStage,
                                original_request_reason: reopenReason,
                                lead_name: leadName,
                                timestamp: new Date().toISOString()
                            }
                        }

                        await NotificationService.createNotification(approvalNotification)
                        console.log('✅ Approval notification sent to requester')
                    } catch (notificationError) {
                        console.error('❌ Error sending approval notification:', notificationError)
                        // Don't throw - allow the reopen to succeed even if notification fails
                    }
                }

                // Close modal and show success
                handleClose()
                onSuccess()

                setTimeout(async () => {
                    await Swal.fire({
                        title: 'Deal Reopened!',
                        text: `The deal has been successfully reopened and moved to ${reopenSelectedStage} stage.`,
                        icon: 'success',
                        didOpen: () => {
                            const container = document.querySelector('.swal2-container') as HTMLElement
                            if (container) {
                                container.style.zIndex = '10000'
                            }
                        }
                    })
                }, 300)
            }
        } catch (error) {
            console.error('Error processing reopen request:', error)
            await Swal.fire({
                title: 'Error!',
                text: userRole !== 'organization'
                    ? 'Failed to submit reopen request. Please try again.'
                    : 'Failed to reopen deal. Please try again.',
                icon: 'error',
                didOpen: () => {
                    const container = document.querySelector('.swal2-container') as HTMLElement
                    if (container) {
                        container.style.zIndex = '10000'
                    }
                }
            })
        } finally {
            setIsReopening(false)
        }
    }

    if (!isOpen) return null

    return (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            {/* Backdrop */}
            <div
                className="absolute inset-0 backdrop-blur-sm transition-opacity"
                style={{
                    backgroundColor: 'rgba(0, 0, 0, 0.5)',
                    backdropFilter: 'blur(4px)'
                }}
                onClick={handleClose}
                aria-hidden="true"
            />

            {/* Modal */}
            <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-md mx-4 max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-6 border-b border-neutral-200 flex-shrink-0">
                    <h2 className="text-2xl font-semibold text-neutral-800">
                        {userRole === 'organization' ? 'Reopen Deal' : 'Request to Reopen Deal'}
                    </h2>
                    <button
                        onClick={handleClose}
                        className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded"
                    >
                        <i className="fas fa-times text-xl"></i>
                    </button>
                </div>

                {/* Content - Scrollable */}
                <div className="p-6 space-y-6 overflow-y-auto flex-1 min-h-0">
                    {/* Description/Reason Field */}
                    {userRole === 'organization' ? (
                        // Organization view: Show read-only request details if available, otherwise require description input
                        latestReopenRequest ? (
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    Reopen Request from {latestReopenRequest.requested_by} ({latestReopenRequest.requested_by_role})
                                </label>
                                <div className="bg-neutral-50 border-2 border-neutral-200 rounded-lg p-4 space-y-4">
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                                            Requested Stage
                                        </label>
                                        <p className="text-sm font-medium text-neutral-900">{latestReopenRequest.requested_stage}</p>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                                            Reason for Reopening
                                        </label>
                                        <div className="p-3 bg-white border border-neutral-200 rounded-lg min-h-[60px] max-h-[300px] overflow-y-auto scrollbar-thin">
                                            <p className="text-sm text-neutral-700 whitespace-pre-wrap break-words overflow-wrap-anywhere leading-relaxed">
                                                {latestReopenRequest.reason || 'No reason provided'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                                <p className="mt-2 text-xs text-neutral-500">
                                    This request was submitted by {latestReopenRequest.requested_by}. You can change the stage below if needed.
                                </p>
                            </div>
                        ) : (
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    Reason for Reopening <span className="text-error">*</span>
                                </label>
                                <textarea
                                    value={reopenDescription}
                                    onChange={(e) => {
                                        const value = e.target.value
                                        setReopenDescription(value)
                                        const error = validateInputLength(value, 'text', MAX_GENERAL_TEXT_LENGTH)
                                        setDescriptionError(error)
                                    }}
                                    placeholder="Enter reason for reopening the deal..."
                                    rows={4}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                    className={`w-full px-3 py-2 border-2 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary resize-none ${
                                        descriptionError
                                            ? 'border-error focus:ring-error focus:border-error'
                                            : 'border-primary'
                                    }`}
                                    required
                                    aria-invalid={Boolean(descriptionError)}
                                />
                                {descriptionError ? (
                                    <p className="mt-1 text-xs text-error" role="alert">
                                        {descriptionError}
                                    </p>
                                ) : (
                                    <p className="mt-1 text-xs text-neutral-500">
                                        Please provide a brief explanation for why this deal should be reopened. 
                                    </p>
                                )}
                            </div>
                        )
                    ) : (
                        // Agent/Manager view: Show pending request if exists, otherwise editable form
                        latestReopenRequest ? (
                            // Show pending request in read-only mode
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    Your Pending Reopen Request
                                </label>
                                <div className="bg-warning-light/30 border-2 border-warning rounded-lg p-4 space-y-4">
                                    <div className="flex items-center gap-2 mb-2">
                                        <i className="fas fa-clock text-warning"></i>
                                        <span className="text-sm font-semibold text-warning-dark">Status: Pending Approval</span>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                                            Requested Stage
                                        </label>
                                        <p className="text-sm font-medium text-neutral-900">{latestReopenRequest.requested_stage}</p>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-neutral-600 mb-1 uppercase tracking-wide">
                                            Reason for Reopening
                                        </label>
                                        <div className="p-3 bg-white border border-neutral-200 rounded-lg min-h-[60px] max-h-[300px] overflow-y-auto scrollbar-thin">
                                            <p className="text-sm text-neutral-700 whitespace-pre-wrap break-words overflow-wrap-anywhere leading-relaxed">
                                                {latestReopenRequest.reason || 'No reason provided'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                                <p className="mt-2 text-xs text-neutral-500">
                                    Your request is pending approval from the organization. You cannot submit a new request until this one is approved or rejected.
                                </p>
                            </div>
                        ) : (
                            // Editable description field for new request
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    Reason for Reopening <span className="text-error">*</span>
                                </label>
                                <textarea
                                    value={reopenDescription}
                                    onChange={(e) => {
                                        const value = e.target.value
                                        setReopenDescription(value)
                                        const error = validateInputLength(value, 'text', MAX_GENERAL_TEXT_LENGTH)
                                        setDescriptionError(error)
                                    }}
                                    placeholder="Enter reason for reopening the deal..."
                                    rows={4}
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                    className={`w-full px-3 py-2 border-2 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary resize-none ${
                                        descriptionError
                                            ? 'border-error focus:ring-error focus:border-error'
                                            : 'border-primary'
                                    }`}
                                    required
                                    aria-invalid={Boolean(descriptionError)}
                                />
                                {descriptionError ? (
                                    <p className="mt-1 text-xs text-error" role="alert">
                                        {descriptionError}
                                    </p>
                                ) : (
                                    <p className="mt-1 text-xs text-neutral-500">
                                        Please provide a brief explanation for why this deal should be reopened. 
                                    </p>
                                )}
                            </div>
                        )
                    )}

                    {/* Stage Selection */}
                    <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                            Move to Stage <span className="text-error">*</span>
                        </label>
                        <select
                            value={reopenSelectedStage}
                            onChange={(e) => setReopenSelectedStage(e.target.value)}
                            disabled={latestReopenRequest !== null && userRole !== 'organization'}
                            className={`w-full px-3 py-2 border-2 border-primary rounded-lg focus:ring-2 focus:ring-primary focus:border-primary ${latestReopenRequest !== null && userRole !== 'organization' ? 'bg-neutral-100 cursor-not-allowed opacity-60' : ''}`}
                            required
                        >
                            {['Qualified', 'Site Visit', 'Quotation', 'Negotiation'].map((stage) => (
                                <option key={stage} value={stage}>
                                    {stage}
                                </option>
                            ))}
                        </select>
                        <p className="mt-1 text-xs text-neutral-500">
                            {latestReopenRequest !== null && userRole !== 'organization' 
                                ? 'Stage cannot be changed for pending requests.'
                                : 'Select the stage to move this deal to when reopened.'}
                        </p>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 p-6 border-t border-neutral-200 bg-neutral-50 rounded-b-lg flex-shrink-0">
                    <button
                        onClick={handleClose}
                        disabled={isReopening}
                        className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleSubmit}
                        disabled={
                            isReopening ||
                            (userRole !== 'organization' && latestReopenRequest !== null) ||
                            ((userRole !== 'organization' || (userRole === 'organization' && !latestReopenRequest)) && !reopenDescription.trim()) ||
                            !reopenSelectedStage ||
                            Boolean(descriptionError)
                        }
                        className="px-4 py-2 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed flex items-center"
                    >
                        {isReopening ? (
                            <>
                                <i className="fas fa-spinner fa-spin mr-2"></i>
                                {userRole === 'organization' ? 'Reopening...' : 'Submitting...'}
                            </>
                        ) : (
                            <>
                                <i className="fas fa-check mr-2"></i>
                                {userRole === 'organization' ? 'Reopen Deal' : 'Submit Request'}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    )
}

