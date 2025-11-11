import React, { useEffect, useState, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import Swal from 'sweetalert2'
import ClickToCall from '../../components/ClickToCall'
import CallHistory from '../../components/CallHistory'
import { useProfile } from '../../hooks/useProfile'
import TimelineView from '../../components/TimelineView'
import { createWhatsAppTimelineEvent, createEmailTimelineEvent, createLeadUpdateTimelineEvent, createAutoTimelineEvent } from '../../utils/timelineUtils'
import TaskListModal from '../../components/TaskListModal'
import { TaskService } from '../../services/taskService'
import type { TaskWithDetails } from '../../types/timeline'
import DealConversionModal from '../../components/DealConversionModal'
import DealClosedWonModal from '../../components/DealClosedWonModal'
import DealClosedLostModal from '../../components/DealClosedLostModal'
import DealSiteVisitModal from '../../components/DealSiteVisitModal'
import StatusChangeModal from '../../components/StatusChangeModal'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import { timelineService } from '../../services/timelineService'
import ReopenDealModal, { type ReopenRequest } from '../../components/ReopenDealModal'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'

// Custom Tooltip Component with Truncation
const Tooltip = ({ content, className = "", maxLength = 20, children }: { children: React.ReactNode, content: string, className?: string, maxLength?: number }) => {
    const [isVisible, setIsVisible] = useState(false)
    const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 })
    const elementRef = useRef<HTMLDivElement>(null)

    // Show tooltip if content is long enough to potentially be truncated
    // For URLs, always show tooltip if longer than 15 chars
    const isURL = content ? (content.startsWith('http://') || content.startsWith('https://') || content.startsWith('www.')) : false
    const shouldShowTooltip = content ? (content.length > maxLength || (isURL && content.length > 15)) : false

    const updateTooltipPosition = useRef(() => {
        if (elementRef.current && shouldShowTooltip) {
            const rect = elementRef.current.getBoundingClientRect()
            setTooltipPosition({
                top: rect.top - 10,
                left: rect.left + (rect.width / 2)
            })
        }
    })

    useEffect(() => {
        updateTooltipPosition.current = () => {
            if (elementRef.current && shouldShowTooltip) {
                const rect = elementRef.current.getBoundingClientRect()
                setTooltipPosition({
                    top: rect.top - 10,
                    left: rect.left + (rect.width / 2)
                })
            }
        }
    }, [shouldShowTooltip])

    const handleMouseEnter = () => {
        if (shouldShowTooltip) {
            updateTooltipPosition.current()
            setIsVisible(true)
        }
    }

    const handleMouseLeave = () => {
        setIsVisible(false)
    }

    useEffect(() => {
        if (isVisible) {
            const handleScroll = () => {
                updateTooltipPosition.current()
            }
            window.addEventListener('scroll', handleScroll, true)
            return () => {
                window.removeEventListener('scroll', handleScroll, true)
            }
        }
    }, [isVisible])

    if (!content) return <span className={className}>-</span>

    return (
        <>
            <div
                ref={elementRef}
                className={`select-none ${className}`}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                {children}
            </div>
            {isVisible && shouldShowTooltip && typeof window !== 'undefined' && createPortal(
                <div
                    className="fixed px-3 py-2 bg-neutral-800 text-white text-sm rounded-lg shadow-lg z-[9999] max-w-md break-words whitespace-normal pointer-events-none"
                    style={{
                        top: `${tooltipPosition.top}px`,
                        left: `${tooltipPosition.left}px`,
                        transform: 'translate(-50%, -100%)',
                        marginTop: '-8px'
                    }}
                >
                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-neutral-800"></div>
                    {content}
                </div>,
                document.body
            )}
        </>
    )
}

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function LeadProfile() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const { data: profile } = useProfile()
    const [lead, setLead] = useState<LeadRow | null>(null)
    const [assignedUser, setAssignedUser] = useState<Database['public']['Tables']['users']['Row'] | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isEditing, setIsEditing] = useState(false)
    const [formData, setFormData] = useState<Partial<LeadRow>>({})
    const [originalFormData, setOriginalFormData] = useState<Partial<LeadRow>>({})
    const [activeTab, setActiveTab] = useState<'overview' | 'timeline'>('overview')
    // State for individually editing fields
    const [editingFields, setEditingFields] = useState<Set<keyof LeadRow>>(new Set())
    const [individualFieldValues, setIndividualFieldValues] = useState<Partial<Record<keyof LeadRow, string | null>>>({})
    const [originalFieldValues, setOriginalFieldValues] = useState<Partial<Record<keyof LeadRow, string>>>({})
    const activeEditingFieldRef = useRef<keyof LeadRow | null>(null)
    const [showCallModal, setShowCallModal] = useState(false)
    const [isTimelineNoteEditing, setIsTimelineNoteEditing] = useState(false)
    const [activeTimelineEventId, setActiveTimelineEventId] = useState<string | null>(null)
    const [timelineGuardMessage, setTimelineGuardMessage] = useState('Please save or cancel the timeline note before continuing.')

    // Task-related state
    const [showTaskListModal, setShowTaskListModal] = useState(false)
    const [taskListStatus, setTaskListStatus] = useState<'open' | 'closed'>('open')
    const [taskCounts, setTaskCounts] = useState({ open: 0, closed: 0 })

    // Computed editing flags
    const isInlineFieldEditing = editingFields.size > 0
    const isGlobalEditing = isEditing
    const areTopActionsTemporarilyDisabled = isInlineFieldEditing || isGlobalEditing || isTimelineNoteEditing

    const showEditingInProgressWarning = () => {
        const message = isTimelineNoteEditing
            ? timelineGuardMessage
            : isInlineFieldEditing
                ? 'Please save or cancel the field you are editing before continuing.'
                : 'Please save or cancel your changes before continuing.'

        void Swal.fire({
            title: 'Finish Editing',
            text: message,
            icon: 'info',
            confirmButtonText: 'OK'
        })
    }

    const shouldBlockTopAction = () => {
        if (areTopActionsTemporarilyDisabled) {
            showEditingInProgressWarning()
            return true
        }
        return false
    }

    useEffect(() => {
        const handler = (event: Event) => {
            const customEvent = event as CustomEvent<{ disabled?: boolean; message?: string; eventId?: string | null }>
            const disabled = Boolean(customEvent.detail?.disabled)
            const messageFromDetail = customEvent.detail?.message?.trim()
            setIsTimelineNoteEditing(disabled)
            const eventId = typeof customEvent.detail?.eventId === 'string' ? customEvent.detail?.eventId : null
            setActiveTimelineEventId(disabled ? eventId : null)
            if (messageFromDetail && messageFromDetail.length > 0) {
                setTimelineGuardMessage(messageFromDetail)
            } else if (!disabled) {
                setTimelineGuardMessage('Please save or cancel the timeline note before continuing.')
            }
        }

        window.addEventListener('timeline-note-edit-state-change', handler as EventListener)

        return () => {
            window.removeEventListener('timeline-note-edit-state-change', handler as EventListener)
        }
    }, [])

    useEffect(() => {
        const handler = (event: Event) => {
            const customEvent = event as CustomEvent<{ onConfirm?: (() => Promise<unknown> | unknown) | null; onDeny?: (() => Promise<unknown> | unknown) | null }>
            timelineGuardActionsRef.current = {
                onConfirm: customEvent.detail?.onConfirm ?? null,
                onDeny: customEvent.detail?.onDeny ?? null
            }
        }

        window.addEventListener('timeline-note-guard-actions', handler as EventListener)

        return () => {
            window.removeEventListener('timeline-note-guard-actions', handler as EventListener)
        }
    }, [])

    const canEditLeadStatus = profile?.role === 'agent'
    const hasSiteVisitData = Boolean(
        lead?.date ||
        lead?.time ||
        lead?.project_interested ||
        lead?.number_of_visitor
    )

    // Deal conversion state
    const [showConvertModal, setShowConvertModal] = useState(false)

    // Deal closed modals state
    const [showClosedWonModal, setShowClosedWonModal] = useState(false)
    const [showClosedLostModal, setShowClosedLostModal] = useState(false)
    const [showSiteVisitModal, setShowSiteVisitModal] = useState(false)

    // Deal reassignment state
    const [showReassignModal, setShowReassignModal] = useState(false)

    // Deal reopen state
    const [showReopenDealModal, setShowReopenDealModal] = useState(false)
    const [latestReopenRequest, setLatestReopenRequest] = useState<ReopenRequest | null>(null)

    // Clear reopen request when lead changes (to avoid showing pending status from different deals)
    useEffect(() => {
        setLatestReopenRequest(null)
    }, [lead?.id])

    // Fetch pending reopen request when lead loads and deal is closed lost
    useEffect(() => {
        const fetchPendingRequest = async () => {
            if (!lead?.id) return
            const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost'
            
            if (isDealClosedLost) {
                try {
                    const events = await timelineService.getLeadTimelineEvents(lead.id)
                    const pendingRequest = events.find(
                        (e) => 
                            e.lead_id === lead.id &&
                            e.title === 'Deal Reopen Request' && 
                            e.metadata && 
                            typeof e.metadata === 'object' &&
                            'request_type' in e.metadata &&
                            e.metadata.request_type === 'reopen_deal' &&
                            'status' in e.metadata &&
                            e.metadata.status === 'pending'
                    )

                    if (pendingRequest && pendingRequest.metadata && typeof pendingRequest.metadata === 'object') {
                        const metadata = pendingRequest.metadata as Record<string, unknown>
                        setLatestReopenRequest({
                            reason: (metadata.reason as string) || '',
                            requested_stage: (metadata.requested_stage as string) || 'Qualified',
                            requested_by: (metadata.requested_by as string) || 'Unknown',
                            requested_by_id: (metadata.requested_by_id as string) || '',
                            requested_by_role: (metadata.requested_by_role as string) || 'agent'
                        })
                    } else {
                        setLatestReopenRequest(null)
                    }
                } catch (error) {
                    console.error('Error fetching pending reopen request:', error)
                    setLatestReopenRequest(null)
                }
            } else {
                setLatestReopenRequest(null)
            }
        }

        fetchPendingRequest()
    }, [lead?.id, lead?.is_deal, lead?.deal_stage])

    // Lead Owner Details collapse state
    const [isLeadOwnerExpanded, setIsLeadOwnerExpanded] = useState(false)

    const [assignableUsers, setAssignableUsers] = useState<{ id: string, name: string, email: string, role: string, phone?: string }[]>([])
    const [loadingAssignableUsers, setLoadingAssignableUsers] = useState(false)
    const [selectedNewAgent, setSelectedNewAgent] = useState<{ id: string, name: string, email: string, role: string, phone?: string } | null>(null)

    // Status change modal state
    const [showStatusChangeModal, setShowStatusChangeModal] = useState(false)
    const [pendingStatusChange, setPendingStatusChange] = useState<{ oldStatus: string; newStatus: string } | null>(null)

    // Organization statuses state
    const [organizationStatuses, setOrganizationStatuses] = useState<string[]>([])
    const [loadingStatuses, setLoadingStatuses] = useState(false)

    useEffect(() => {
        if (!id) {
            setError('Lead ID is required')
            setLoading(false)
            return
        }

        const fetchLead = async () => {
            try {
                setLoading(true)
                const { data, error } = await supabase
                    .from('leads')
                    .select('*')
                    .eq('id', id)
                    .single()

                if (error) {
                    setError(error.message)
                } else if (data) {
                    let leadRecord = data
                    const subsourceValue = leadRecord.subsource?.toLowerCase().trim()
                    const isSiteVisitSubsource =
                        subsourceValue === 'site visit' ||
                        subsourceValue === 'site visite'

                    if (isSiteVisitSubsource) {
                        const updatePayload: Partial<LeadRow> = {}

                        if (!leadRecord.is_deal) {
                            updatePayload.is_deal = true
                        }

                        const needsSiteVisitStage =
                            !leadRecord.deal_stage || leadRecord.deal_stage === 'Qualified'

                        if (needsSiteVisitStage) {
                            updatePayload.deal_stage = 'Site Visit'
                        }

                        if (Object.keys(updatePayload).length > 0) {
                            try {
                                const { error: updateError } = await supabase
                                    .from('leads')
                                    .update(updatePayload)
                                    .eq('id', leadRecord.id)

                                if (!updateError) {
                                    leadRecord = {
                                        ...leadRecord,
                                        ...updatePayload
                                    }
                                } else {
                                    console.error('Error updating site visit lead defaults:', updateError)
                                }
                            } catch (updateException) {
                                console.error('Exception updating site visit lead defaults:', updateException)
                            }
                        }
                    }

                    setLead(leadRecord)

                    // Fetch organization statuses if lead has organization_id and is not a deal
                    if (data?.organization_id && !data.is_deal) {
                        setLoadingStatuses(true)
                        try {
                            const statuses = await OrganizationLeadStatusService.getOrganizationStatuses(data.organization_id)
                            setOrganizationStatuses(statuses)
                        } catch (err) {
                            console.error('Error fetching organization statuses:', err)
                            // Fallback to legacy statuses
                            setOrganizationStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
                        } finally {
                            setLoadingStatuses(false)
                        }
                    } else {
                        // For leads without organization_id or deals, use legacy statuses
                        setOrganizationStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
                    }

                    // Fetch assigned user details if lead has assigned_to
                    if (data.assigned_to) {
                        const { data: userData, error: userError } = await supabase
                            .from('users')
                            .select('*')
                            .eq('id', data.assigned_to)
                            .single()

                        if (!userError && userData) {
                            setAssignedUser(userData)
                        }
                    } else {
                        setAssignedUser(null)
                    }
                }
            } catch {
                setError('Failed to fetch lead data')
            } finally {
                setLoading(false)
            }
        }

        fetchLead()
    }, [id])

    // Load task counts when lead is loaded
    useEffect(() => {
        if (lead?.id) {
            loadTaskCounts()
        }
    }, [lead?.id])

    const loadTaskCounts = async () => {
        if (!lead?.id) return

        try {
            const counts = await TaskService.getTaskCounts(lead.id)
            setTaskCounts(counts)
        } catch (error) {
            console.error('Error loading task counts:', error)
        }
    }

    // Initialize form data when lead is loaded
    useEffect(() => {
        if (lead) {
            setFormData(lead)
        }
    }, [lead])

    // Task-related handlers
    const handleCreateTask = () => {
        if (shouldBlockTopAction()) {
            return
        }
        navigate(`/activities/new?leadId=${lead?.id}`)
    }

    const handleOpenTasks = () => {
        if (shouldBlockTopAction()) {
            return
        }
        if (lead?.id) {
            try { sessionStorage.setItem('activitiesLeadId', lead.id) } catch { }
            navigate(`/activities?leadId=${lead.id}`)
            return
        }
        setTaskListStatus('open')
        setShowTaskListModal(true)
    }

    const handleClosedTasks = () => {
        if (shouldBlockTopAction()) {
            return
        }
        if (lead?.id) {
            try { sessionStorage.setItem('activitiesLeadId', lead.id) } catch { }
            navigate(`/activities/closed?leadId=${lead.id}`)
            return
        }
        setTaskListStatus('closed')
        setShowTaskListModal(true)
    }

    const handleTaskCreated = () => {
        loadTaskCounts()
        // Refresh timeline if it's the active tab
        if (activeTab === 'timeline') {
            // The TimelineView component will handle its own refresh
        }
    }

    const handleTaskUpdated = () => {
        loadTaskCounts()
        setShowTaskListModal(false)
        // Refresh timeline if it's the active tab
        if (activeTab === 'timeline') {
            // The TimelineView component will handle its own refresh
        }
    }


    const handleTaskClick = (task: TaskWithDetails) => {
        navigate(`/activities/${task.id}`)
    }

    const getStatusColor = (status: string | null) => {
        return OrganizationLeadStatusService.getStatusColor(status)
    }

    const getStatusIcon = (status: string | null) => {
        return OrganizationLeadStatusService.getStatusIcon(status)
    }

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })
    }

    // Check if there are unsaved changes
    const hasUnsavedChanges = useCallback(() => {
        if (!isEditing || !lead) return false
        
        // Compare formData with originalFormData
        const keysToCheck: (keyof LeadRow)[] = [
            'salutation', 'first_name', 'last_name', 'full_name', 'company',
            'email', 'secondary_email', 'mobile', 'date_of_birth', 'fax',
            'website', 'web_page', 'street', 'city', 'state', 'postal_code',
            'country', 'twitter', 'skype_id', 'email_opt_out', 'priority',
            'currency', 'private', 'description', 'title', 'industry',
            'status', 'date', 'time', 'project_interested', 'number_of_visitor', 'message'
        ]
        
        for (const key of keysToCheck) {
            const currentValue = formData[key]
            const originalValue = originalFormData[key]
            
            // Handle null/undefined comparison
            if (currentValue !== originalValue) {
                // Additional check for empty strings vs null/undefined
                if (String(currentValue || '').trim() !== String(originalValue || '').trim()) {
                    return true
                }
            }
        }
        
        return false
    }, [isEditing, formData, originalFormData, lead])

    const handleEditLead = () => {
        if (isEditing) {
            // Save changes
            handleSaveLead()
        } else {
            // Cancel any individual field edits when entering global edit mode
            setEditingFields(new Set())
            setIndividualFieldValues({})
            // Save original form data for comparison
            setOriginalFormData({ ...formData })
            // Enter edit mode
            setIsEditing(true)
            // Ensure Timeline is disabled while editing
            setActiveTab('overview')
        }
    }

    const handleCancelEdit = () => {
        setIsEditing(false)
        setFormData(lead || {})
        setOriginalFormData({})
        // Also cancel any individual field edits when global edit is cancelled
        setEditingFields(new Set())
        setIndividualFieldValues({})
    }


    // Track if there are unsaved changes (memoized)
    const unsavedChanges = hasUnsavedChanges()
    const navigateRef = useRef(navigate)
    const handleIndividualFieldSaveRef = useRef<((fieldName: keyof LeadRow) => Promise<void>) | null>(null)
    const handleCancelIndividualEditRef = useRef<((fieldName: keyof LeadRow) => void) | null>(null)
    const handleSaveLeadRef = useRef<(() => Promise<void>) | null>(null)
    const handleCancelEditRef = useRef<(() => void) | null>(null)
    const bypassInterceptorRef = useRef(false)
    const timelineGuardActionsRef = useRef<{ onConfirm?: (() => Promise<unknown> | unknown) | null; onDeny?: (() => Promise<unknown> | unknown) | null }>({
        onConfirm: null,
        onDeny: null
    })

    // Update navigate ref when navigate changes
    useEffect(() => {
        navigateRef.current = navigate
    }, [navigate])

    // Check if current editing field has unsaved changes
    const hasUnsavedIndividualFieldChanges = useCallback((fieldName: keyof LeadRow): boolean => {
        if (!lead || !editingFields.has(fieldName)) return false
        
        const currentValue = individualFieldValues[fieldName]?.trim() || ''
        const originalValue = originalFieldValues[fieldName]?.trim() || ''
        
        // Compare values (handle null/undefined)
        return String(currentValue) !== String(originalValue)
    }, [lead, editingFields, individualFieldValues, originalFieldValues])

    const editingFieldWithChanges = React.useMemo<keyof LeadRow | null>(() => {
        if (editingFields.size === 0) return null
        for (const field of editingFields) {
            if (hasUnsavedIndividualFieldChanges(field)) {
                return field
            }
        }
        return null
    }, [editingFields, hasUnsavedIndividualFieldChanges])

    const guardConfirmAction = useCallback(async () => {
        try {
            if (isTimelineNoteEditing) {
                const action = timelineGuardActionsRef.current.onConfirm
                if (action) {
                    const result = await action()
                    return result !== false
                }
                return false
            }

            if (editingFieldWithChanges && handleIndividualFieldSaveRef.current) {
                await handleIndividualFieldSaveRef.current(editingFieldWithChanges)
                return true
            }

            if (isGlobalEditing && handleSaveLeadRef.current) {
                await handleSaveLeadRef.current()
                return true
            }
        } catch (error) {
            console.error('Unsaved changes confirm action failed:', error)
            return false
        }
        return true
    }, [editingFieldWithChanges, isGlobalEditing, isTimelineNoteEditing])

    const guardDenyAction = useCallback(async () => {
        try {
            if (isTimelineNoteEditing) {
                const action = timelineGuardActionsRef.current.onDeny
                if (action) {
                    const result = await action()
                    return result !== false
                }
                return false
            }

            if (editingFieldWithChanges && handleCancelIndividualEditRef.current) {
                handleCancelIndividualEditRef.current(editingFieldWithChanges)
                return true
            }

            if (isGlobalEditing && handleCancelEditRef.current) {
                handleCancelEditRef.current()
                return true
            }
        } catch (error) {
            console.error('Unsaved changes discard action failed:', error)
            return false
        }
        return true
    }, [editingFieldWithChanges, isGlobalEditing, isTimelineNoteEditing])

    const guardMessage = React.useMemo(() => {
        if (isTimelineNoteEditing) {
            return timelineGuardMessage
        }
        if (editingFieldWithChanges) {
            return 'You have unsaved changes in this field. Do you want to save or discard them before leaving?'
        }
        if (isGlobalEditing) {
            return 'You have unsaved changes. Do you want to save or discard them before leaving?'
        }
        return 'Please save or cancel your changes before continuing.'
    }, [editingFieldWithChanges, isGlobalEditing, isTimelineNoteEditing, timelineGuardMessage])

    const guardConfirmText = isTimelineNoteEditing ? 'Save Note' : 'Save Changes'
    const guardDenyText = isTimelineNoteEditing ? 'Discard Note' : 'Discard Changes'
    const shouldAttachBeforeUnload = isTimelineNoteEditing || Boolean(editingFieldWithChanges) || (isGlobalEditing && unsavedChanges)

    useUnsavedChangesPrompt({
        active: areTopActionsTemporarilyDisabled,
        message: guardMessage,
        confirmText: areTopActionsTemporarilyDisabled ? guardConfirmText : undefined,
        denyText: areTopActionsTemporarilyDisabled ? guardDenyText : undefined,
        cancelText: 'Cancel',
        onConfirm: areTopActionsTemporarilyDisabled ? guardConfirmAction : null,
        onDeny: areTopActionsTemporarilyDisabled ? guardDenyAction : null,
        beforeUnload: shouldAttachBeforeUnload,
        source: isTimelineNoteEditing ? 'timeline' : 'lead',
        timelineEventId: isTimelineNoteEditing ? activeTimelineEventId : null
    })

    // Intercept navigation clicks (React Router NavLink and regular links) and top action buttons
    useEffect(() => {
        if (!isEditing || !unsavedChanges) return

        const handleLinkClick = async (e: MouseEvent) => {
            const target = e.target as HTMLElement
            
            // Check if click is on SweetAlert dialog
            if (target.closest('.swal2-container')) {
                return
            }
            
            // Check if click is on top action buttons (WhatsApp, Email, Convert to Deal, Contacted, etc.)
            const topActionButton = target.closest('button[data-top-action-button], select[data-top-action-button]')
            if (topActionButton) {
                // Store the button element for later execution
                const buttonElement = topActionButton as HTMLElement
                const buttonType = buttonElement.tagName
                
                // Prevent the default action
                e.preventDefault()
                e.stopPropagation()
                e.stopImmediatePropagation()
                
                // Show confirmation dialog
                try {
                    const result = await Swal.fire({
                        title: 'Unsaved Changes',
                        text: 'You have unsaved changes. Do you want to save or discard them before leaving?',
                        icon: 'warning',
                        showCancelButton: true,
                        showDenyButton: true,
                        confirmButtonText: 'Save Changes',
                        denyButtonText: 'Discard Changes',
                        cancelButtonText: 'Cancel',
                        confirmButtonColor: '#6366f1',
                        denyButtonColor: '#ef4444',
                        allowOutsideClick: false,
                        allowEscapeKey: false,
                        didOpen: () => {
                            const container = document.querySelector('.swal2-container') as HTMLElement
                            if (container) {
                                container.style.zIndex = '10000'
                            }
                        }
                    })
                    
                    if (result.isConfirmed) {
                        // Save changes
                        await handleSaveLead()
                        // Small delay to ensure state is updated, then trigger the button action
                        setTimeout(() => {
                            // Set bypass flag to allow the click through
                            bypassInterceptorRef.current = true
                            if (buttonType === 'BUTTON') {
                                // Use native click() which will trigger React's onClick handler
                                (buttonElement as HTMLButtonElement).click()
                            } else if (buttonType === 'SELECT') {
                                // For select elements, trigger change event
                                const selectElement = buttonElement as HTMLSelectElement
                                const changeEvent = new Event('change', {
                                    bubbles: true,
                                    cancelable: true
                                })
                                selectElement.dispatchEvent(changeEvent)
                            }
                            // Reset bypass flag after a short delay
                            setTimeout(() => {
                                bypassInterceptorRef.current = false
                            }, 50)
                        }, 100)
                    } else if (result.isDenied) {
                        // Discard changes
                        handleCancelEdit()
                        // Small delay to ensure state is updated, then trigger the button action
                        setTimeout(() => {
                            // Set bypass flag to allow the click through
                            bypassInterceptorRef.current = true
                            if (buttonType === 'BUTTON') {
                                // Use native click() which will trigger React's onClick handler
                                (buttonElement as HTMLButtonElement).click()
                            } else if (buttonType === 'SELECT') {
                                // For select elements, trigger change event
                                const selectElement = buttonElement as HTMLSelectElement
                                const changeEvent = new Event('change', {
                                    bubbles: true,
                                    cancelable: true
                                })
                                selectElement.dispatchEvent(changeEvent)
                            }
                            // Reset bypass flag after a short delay
                            setTimeout(() => {
                                bypassInterceptorRef.current = false
                            }, 50)
                        }, 100)
                    }
                    // If cancelled, do nothing - stay in edit mode, don't trigger button action
                } catch (error) {
                    console.error('Error handling top action button confirmation:', error)
                }
                return // Exit early since we've handled the top action button
            }
            
            // Find the closest anchor tag (React Router NavLink renders as <a>)
            const link = target.closest('a[href]') as HTMLAnchorElement | null
            
            if (!link) return
            
            // Get the href
            const href = link.getAttribute('href')
            if (!href) return
            
            // Skip non-navigation links
            if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('http://') || href.startsWith('https://')) {
                // Allow external links to work normally
                if (href.startsWith('http://') || href.startsWith('https://')) {
                    return
                }
                return
            }
            
            // Don't intercept if it's the current page
            const currentPath = window.location.pathname
            if (currentPath === href) return
            
            // Prevent default navigation
            e.preventDefault()
            e.stopPropagation()
            e.stopImmediatePropagation()
            
            // Show confirmation dialog
            try {
                const result = await Swal.fire({
                    title: 'Unsaved Changes',
                    text: 'You have unsaved changes. Do you want to save or discard them before leaving?',
                    icon: 'warning',
                    showCancelButton: true,
                    showDenyButton: true,
                    confirmButtonText: 'Save Changes',
                    denyButtonText: 'Discard Changes',
                    cancelButtonText: 'Cancel',
                    confirmButtonColor: '#6366f1',
                    denyButtonColor: '#ef4444',
                    allowOutsideClick: false,
                    allowEscapeKey: false,
                    didOpen: () => {
                        const container = document.querySelector('.swal2-container') as HTMLElement
                        if (container) {
                            container.style.zIndex = '10000'
                        }
                    }
                })
                
                if (result.isConfirmed) {
                    // Save changes using ref
                        if (handleSaveLeadRef.current) {
                            await handleSaveLeadRef.current()
                    }
                    // Small delay to ensure state is updated
                    setTimeout(() => {
                        navigateRef.current(href)
                    }, 100)
                } else if (result.isDenied) {
                    // Discard changes using ref
                        if (handleCancelEditRef.current) {
                            handleCancelEditRef.current()
                    }
                    // Small delay to ensure state is updated
                    setTimeout(() => {
                        navigateRef.current(href)
                    }, 100)
                }
                // If cancelled, do nothing - stay on page
            } catch (error) {
                console.error('Error handling navigation confirmation:', error)
            }
        }

        // Add event listener to document to catch all link clicks
        // Use capture phase to intercept before React Router handles it
        document.addEventListener('click', handleLinkClick, true)
        
        return () => {
            document.removeEventListener('click', handleLinkClick, true)
        }
    }, [isEditing, unsavedChanges])

    // Intercept clicks outside individual editing fields
    useEffect(() => {
        // Only intercept if we have editing fields with unsaved changes
        const editingFieldsArray = Array.from(editingFields)
        if (editingFieldsArray.length === 0) return

        // Check if any editing field has unsaved changes
        const fieldWithChanges = editingFieldsArray.find(field => hasUnsavedIndividualFieldChanges(field))
        if (!fieldWithChanges) return

        const handleOutsideClick = async (e: MouseEvent) => {
            // If bypass flag is set, allow all clicks (used when programmatically triggering button clicks)
            if (bypassInterceptorRef.current) {
                return
            }
            
            const target = e.target as HTMLElement

            // Check if click is on a save or cancel button (using data attributes)
            if (target.closest('button[data-field-save]') || target.closest('button[data-field-cancel]')) {
                return // Allow save/cancel buttons to work
            }
            
            // Check if click is within the editing field container (the div with save/cancel buttons)
            const editingContainer = target.closest('[data-field-edit-controls]')
            if (editingContainer) {
                return // Allow clicks within the editing container
            }
            
            // Check if click is on the input field itself (within editing container)
            const clickedInput = target.closest('input, textarea, select')
            if (clickedInput) {
                const parentContainer = clickedInput.closest('[data-field-edit-container]')
                if (parentContainer) {
                    return // This is the editing field's input, allow it
                }
            }
            
            // Check if click is on a navigation link (let navigation blocking handle it if in global edit mode)
            const link = target.closest('a[href]')
            if (link && isEditing) {
                // Let global navigation blocking handle it
                return
            }
            
            // Check if click is on SweetAlert dialog
            if (target.closest('.swal2-container')) {
                return
            }
            
            // Check if click is on top action buttons (WhatsApp, Email, Convert to Deal, Contacted, etc.)
            const topActionButton = target.closest('button[data-top-action-button], select[data-top-action-button]')
            if (topActionButton) {
                // Store the button element for later execution
                const buttonElement = topActionButton as HTMLElement
                const buttonType = buttonElement.tagName
                
                // Prevent the default action
                e.preventDefault()
                e.stopPropagation()
                e.stopImmediatePropagation()
                
                // Show confirmation dialog
                try {
                    const result = await Swal.fire({
                        title: 'Unsaved Changes',
                        text: `You have unsaved changes in this field. Do you want to save or discard them?`,
                        icon: 'warning',
                        showCancelButton: true,
                        showDenyButton: true,
                        confirmButtonText: 'Save Changes',
                        denyButtonText: 'Discard Changes',
                        cancelButtonText: 'Cancel',
                        confirmButtonColor: '#6366f1',
                        denyButtonColor: '#ef4444',
                        allowOutsideClick: false,
                        allowEscapeKey: false,
                        didOpen: () => {
                            const container = document.querySelector('.swal2-container') as HTMLElement
                            if (container) {
                                container.style.zIndex = '10000'
                            }
                        }
                    })
                    
                    if (result.isConfirmed) {
                        // Save the field using ref
                        if (handleIndividualFieldSaveRef.current) {
                            await handleIndividualFieldSaveRef.current(fieldWithChanges)
                        }
                        // Small delay to ensure state is updated, then trigger the button action
                        setTimeout(() => {
                            // Set bypass flag to allow the click through
                            bypassInterceptorRef.current = true
                            if (buttonType === 'BUTTON') {
                                // Use native click() which will trigger React's onClick handler
                                (buttonElement as HTMLButtonElement).click()
                            } else if (buttonType === 'SELECT') {
                                // For select elements, trigger change event
                                const selectElement = buttonElement as HTMLSelectElement
                                const changeEvent = new Event('change', {
                                    bubbles: true,
                                    cancelable: true
                                })
                                selectElement.dispatchEvent(changeEvent)
                            }
                            // Reset bypass flag after a short delay
                            setTimeout(() => {
                                bypassInterceptorRef.current = false
                            }, 50)
                        }, 100)
                    } else if (result.isDenied) {
                        // Discard changes using ref
                        if (handleCancelIndividualEditRef.current) {
                            handleCancelIndividualEditRef.current(fieldWithChanges)
                        }
                        // Small delay to ensure state is updated, then trigger the button action
                        setTimeout(() => {
                            // Set bypass flag to allow the click through
                            bypassInterceptorRef.current = true
                            if (buttonType === 'BUTTON') {
                                // Use native click() which will trigger React's onClick handler
                                (buttonElement as HTMLButtonElement).click()
                            } else if (buttonType === 'SELECT') {
                                // For select elements, trigger change event
                                const selectElement = buttonElement as HTMLSelectElement
                                const changeEvent = new Event('change', {
                                    bubbles: true,
                                    cancelable: true
                                })
                                selectElement.dispatchEvent(changeEvent)
                            }
                            // Reset bypass flag after a short delay
                            setTimeout(() => {
                                bypassInterceptorRef.current = false
                            }, 50)
                        }, 100)
                    }
                    // If cancelled, do nothing - stay in edit mode, don't trigger button action
                } catch (error) {
                    console.error('Error handling individual field confirmation:', error)
                }
                return // Exit early since we've handled the top action button
            }
            
            // For all other clicks, show confirmation if there are unsaved changes
            e.preventDefault()
            e.stopPropagation()
            e.stopImmediatePropagation()
            
            // Show confirmation dialog
            try {
                const result = await Swal.fire({
                    title: 'Unsaved Changes',
                    text: `You have unsaved changes in this field. Do you want to save or discard them?`,
                    icon: 'warning',
                    showCancelButton: true,
                    showDenyButton: true,
                    confirmButtonText: 'Save Changes',
                    denyButtonText: 'Discard Changes',
                    cancelButtonText: 'Cancel',
                    confirmButtonColor: '#6366f1',
                    denyButtonColor: '#ef4444',
                    allowOutsideClick: false,
                    allowEscapeKey: false,
                    didOpen: () => {
                        const container = document.querySelector('.swal2-container') as HTMLElement
                        if (container) {
                            container.style.zIndex = '10000'
                        }
                    }
                })
                
                if (result.isConfirmed) {
                    // Save the field using ref
                    if (handleIndividualFieldSaveRef.current) {
                        await handleIndividualFieldSaveRef.current(fieldWithChanges)
                    }
                } else if (result.isDenied) {
                    // Discard changes using ref
                    if (handleCancelIndividualEditRef.current) {
                        handleCancelIndividualEditRef.current(fieldWithChanges)
                    }
                }
                // If cancelled, do nothing - stay in edit mode
            } catch (error) {
                console.error('Error handling individual field confirmation:', error)
            }
        }

        // Add event listener with a small delay to avoid immediate triggering
        const timeoutId = setTimeout(() => {
            document.addEventListener('click', handleOutsideClick, true)
        }, 200)
        
        return () => {
            clearTimeout(timeoutId)
            document.removeEventListener('click', handleOutsideClick, true)
        }
    }, [editingFields, individualFieldValues, hasUnsavedIndividualFieldChanges, isEditing])

    // Handle individual field edit start
    const handleStartIndividualEdit = (fieldName: keyof LeadRow) => {
        if (!lead || isEditing) return // Don't allow individual edits when global edit is active
        if (fieldName === 'phone') return // Phone field is always non-editable
        if (editingFields.size > 0 && !editingFields.has(fieldName)) {
            showEditingInProgressWarning()
            return
        }

        let currentValue = lead[fieldName] as string | null | undefined

        // For date fields, convert to YYYY-MM-DD format for input
        if (fieldName === 'date_of_birth' && currentValue) {
            try {
                const date = new Date(currentValue)
                currentValue = date.toISOString().split('T')[0]
            } catch {
                // Keep original value if date parsing fails
            }
        }

        // For Twitter, remove @ prefix for editing
        if (fieldName === 'twitter' && currentValue && currentValue.startsWith('@')) {
            currentValue = currentValue.substring(1)
        }

        const valueString = currentValue?.toString() || ''
        
        // Store original value for comparison
        setOriginalFieldValues(prev => ({
            ...prev,
            [fieldName]: valueString
        }))
        
        setEditingFields(prev => new Set(prev).add(fieldName))
        setIndividualFieldValues(prev => ({
            ...prev,
            [fieldName]: valueString
        }))
        
        // Track active editing field
        activeEditingFieldRef.current = fieldName
    }

    // Handle individual field edit cancel
    const handleCancelIndividualEdit = useCallback((fieldName: keyof LeadRow) => {
        setEditingFields(prev => {
            const newSet = new Set(prev)
            newSet.delete(fieldName)
            return newSet
        })
        setIndividualFieldValues(prev => {
            const newValues = { ...prev }
            delete newValues[fieldName]
            return newValues
        })
        setOriginalFieldValues(prev => {
            const newValues = { ...prev }
            delete newValues[fieldName]
            return newValues
        })
        
        // Clear active editing field
        if (activeEditingFieldRef.current === fieldName) {
            activeEditingFieldRef.current = null
        }
    }, [])

    // Update function refs when they're defined
    useEffect(() => {
        handleCancelIndividualEditRef.current = handleCancelIndividualEdit
    }, [handleCancelIndividualEdit])

    // Helper function to count characters in text
    const countCharacters = (text: string | null | undefined): number => {
        if (!text) return 0
        return text.length
    }

    const extractWhatsappDigits = (value: string | null | undefined): string => {
        if (!value) return ''
        const digitsOnly = value.replace(/\D/g, '')
        if (digitsOnly.length <= 2) {
            return ''
        }
        if (digitsOnly.startsWith('91') && digitsOnly.length > 10) {
            return digitsOnly.slice(2, 12)
        }
        return digitsOnly.slice(0, 10)
    }

    const sanitizeWhatsappInputDigits = (value: string): string => {
        if (!value) return ''
        return value.replace(/\D/g, '').slice(0, 10)
    }

    const buildWhatsappValue = (digits: string): string | null => {
        const trimmed = digits.trim()
        if (!trimmed) return null
        return `+91${trimmed}`
    }

    // Handle individual field save
    const handleIndividualFieldSave = useCallback(async (fieldName: keyof LeadRow) => {
        if (!lead) return

        let newValueRaw = individualFieldValues[fieldName]
        if (fieldName === 'skype_id') {
            const digits = extractWhatsappDigits(newValueRaw ?? '')
            newValueRaw = buildWhatsappValue(digits)
        }

        const newValue =
            typeof newValueRaw === 'string'
                ? (newValueRaw.trim() === '' ? null : newValueRaw.trim())
                : newValueRaw ?? null
        const oldValue = lead[fieldName]

        // Validate character count for description field (min 20 characters)
        if (fieldName === 'description' && newValue) {
            const charCount = countCharacters(newValue)
            if (charCount < 20) {
                await Swal.fire({
                    title: 'Character Limit Too Short',
                    text: `Description must contain at least 20 characters. Current character count: ${charCount}`,
                    icon: 'warning',
                    confirmButtonText: 'OK',
                    confirmButtonColor: '#6366f1'
                })
                return
            }
        }

        // Skip if value hasn't changed
        if (oldValue === newValue) {
            handleCancelIndividualEdit(fieldName)
            return
        }

        try {
            // Store old data for timeline event
            const oldData = { ...lead }

            // Update the specific field in database
            const updatePayload: Partial<LeadRow> = { [fieldName]: newValue }

            // Special handling for full_name when first_name or last_name changes
            if (fieldName === 'first_name' || fieldName === 'last_name') {
                const firstName = fieldName === 'first_name' ? newValue : (lead.first_name || '')
                const lastName = fieldName === 'last_name' ? newValue : (lead.last_name || '')
                updatePayload.full_name = `${firstName} ${lastName}`.trim() || null
            }

            // Special handling for number_of_visitor (convert string to number)
            if (fieldName === 'number_of_visitor') {
                updatePayload.number_of_visitor = newValue ? parseInt(newValue, 10) : null
            }

            const { error } = await supabase
                .from('leads')
                .update(updatePayload)
                .eq('id', lead.id)

            if (error) throw error

            // Refresh lead data
            const { data: updatedLead, error: fetchError } = await supabase
                .from('leads')
                .select('*')
                .eq('id', lead.id)
                .single()

            if (fetchError) throw fetchError

            if (updatedLead) {
                setLead(updatedLead)
                // Update formData to keep it in sync (in case user switches to global edit mode)
                setFormData(updatedLead)
                // Create timeline event for the change
                await createLeadUpdateTimelineEvent(lead.id, oldData, updatedLead)
            }

            // Exit individual edit mode
            handleCancelIndividualEdit(fieldName)
            
            // Clear active editing field
            if (activeEditingFieldRef.current === fieldName) {
                activeEditingFieldRef.current = null
            }

            await Swal.fire({
                title: 'Success!',
                text: 'Field updated successfully',
                icon: 'success',
                timer: 2000,
                showConfirmButton: false
            })
        } catch (error) {
            console.error('Error updating field:', error)
            await Swal.fire({
                title: 'Error!',
                text: 'Failed to update field. Please try again.',
                icon: 'error'
            })
        }
    }, [lead, individualFieldValues, handleCancelIndividualEdit])

    // Update function refs
    useEffect(() => {
        handleIndividualFieldSaveRef.current = handleIndividualFieldSave
    }, [handleIndividualFieldSave])

    const handleStageChange = async (newStage: string) => {
        if (shouldBlockTopAction()) {
            return
        }
        if (!lead) return

        // Prevent changing stage if deal is already closed
        if (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost') {
            await Swal.fire({
                title: 'Cannot Change Stage',
                text: 'This deal is already closed and cannot be moved to another stage. Closed deals are final.',
                icon: 'warning',
                timer: 3000,
                showConfirmButton: true
            })
            return
        }

        try {
            const oldStage = lead.deal_stage || 'Not Set'

            const { error } = await supabase
                .from('leads')
                .update({ deal_stage: newStage })
                .eq('id', lead.id)

            if (error) throw error

            // Update local state
            setLead({ ...lead, deal_stage: newStage })

            // Get current user info for timeline event
            const savedSession = localStorage.getItem('user_session')
            let userName = 'Unknown User'
            if (savedSession) {
                try {
                    const parsed = JSON.parse(savedSession)
                    const { data: userProfile } = await supabase
                        .from('users')
                        .select('name')
                        .eq('id', parsed.user_id)
                        .single()
                    if (userProfile?.name) {
                        userName = userProfile.name
                    }
                } catch (e) {
                    console.error('Error getting user name:', e)
                }
            }

            // Create timeline event for stage change
            await createAutoTimelineEvent({
                leadId: lead.id,
                eventType: 'status_change',
                eventSubtype: 'status_updated',
                title: 'Deal Stage Changed',
                description: `Deal stage changed from "${oldStage}" to "${newStage}" by ${userName}`,
                metadata: {
                    old_stage: oldStage,
                    new_stage: newStage,
                    field: 'deal_stage',
                    changed_by: userName
                }
            })

            await Swal.fire({
                title: 'Success!',
                text: `Deal stage updated to ${newStage}`,
                icon: 'success',
                timer: 2000,
                showConfirmButton: false
            })
        } catch (error) {
            console.error('Error updating deal stage:', error)
            await Swal.fire({
                title: 'Error!',
                text: 'Failed to update deal stage. Please try again.',
                icon: 'error'
            })
        }
    }

    // Fetch assignable users for reassignment (Organization and Manager only)
    useEffect(() => {
        const fetchAssignableUsers = async () => {
            // Only organizations and managers can reassign
            if (!profile || (profile.role !== 'organization' && profile.role !== 'manager')) {
                setAssignableUsers([])
                return
            }

            setLoadingAssignableUsers(true)
            try {
                let query = supabase
                    .from('users')
                    .select('id, name, email, role, phone')
                    .eq('status', 'active')

                if (profile.role === 'organization') {
                    // Organization can see all agents in their org (managers are excluded)
                    query = query
                        .eq('role', 'agent')
                        .eq('organization_id', profile.id)
                } else if (profile.role === 'manager') {
                    // Manager can only see their own agents
                    query = query
                        .eq('role', 'agent')
                        .eq('parent_id', profile.id)
                }

                const { data, error } = await query.order('name')

                if (error) throw error
                setAssignableUsers(data || [])
            } catch (error) {
                console.error('Error fetching assignable users:', error)
                setAssignableUsers([])
            } finally {
                setLoadingAssignableUsers(false)
            }
        }

        fetchAssignableUsers()
    }, [profile?.id, profile?.role])

    // Handle deal/lead reassignment
    const handleReassign = async (newAgentId: string, newAgentName: string) => {
        if (!lead) return

        // Prevent reassignment of closed deals
        if (lead.is_deal && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) {
            await Swal.fire({
                title: 'Cannot Reassign',
                text: 'Closed deals (Closed Won or Closed Lost) cannot be reassigned.',
                icon: 'warning',
                timer: 3000,
                showConfirmButton: false
            })
            setShowReassignModal(false)
            return
        }

        try {
            // Get current user info for timeline event
            const savedSession = localStorage.getItem('user_session')
            interface UserSession {
                user_id: string
                name?: string
                email?: string
                role?: string
            }
            let userName = 'Unknown User'
            if (savedSession) {
                try {
                    const parsed = JSON.parse(savedSession) as UserSession
                    if (parsed.user_id) {
                        const { data: userProfile } = await supabase
                            .from('users')
                            .select('name')
                            .eq('id', parsed.user_id)
                            .single()
                        if (userProfile?.name) {
                            userName = userProfile.name
                        }
                    }
                } catch (e) {
                    console.error('Error getting user name:', e)
                }
            }

            const oldAgentName = assignedUser?.name || 'Unassigned'
            const isInitialAssignment = !assignedUser

            // Update assignment
            const { error } = await supabase
                .from('leads')
                .update({ assigned_to: newAgentId })
                .eq('id', lead.id)

            if (error) throw error

            // Fetch new assigned user details
            const { data: newAssignedUser, error: userError } = await supabase
                .from('users')
                .select('*')
                .eq('id', newAgentId)
                .single()

            if (userError) throw userError

            // Update local state
            setAssignedUser(newAssignedUser)
            setLead({ ...lead, assigned_to: newAgentId })

            // Create timeline event for assignment or reassignment
            await createAutoTimelineEvent({
                leadId: lead.id,
                eventType: 'assignment',
                eventSubtype: isInitialAssignment ? 'lead_assigned' : 'lead_reassigned',
                title: isInitialAssignment
                    ? `${lead.is_deal ? 'Deal' : 'Lead'} Assigned`
                    : `${lead.is_deal ? 'Deal' : 'Lead'} Reassigned`,
                description: isInitialAssignment
                    ? `${lead.is_deal ? 'Deal' : 'Lead'} assigned to "${newAgentName}" by ${userName}`
                    : `${lead.is_deal ? 'Deal' : 'Lead'} reassigned from "${oldAgentName}" to "${newAgentName}" by ${userName}`,
                metadata: {
                    old_agent: oldAgentName,
                    old_agent_id: lead.assigned_to || '',
                    new_agent: newAgentName,
                    new_agent_id: newAgentId,
                    assigned_by: userName,
                    reassigned_by: userName,
                    field: 'assigned_to'
                }
            })

            setShowReassignModal(false)

            await Swal.fire({
                title: 'Success!',
                text: `${lead.is_deal ? 'Deal' : 'Lead'} successfully ${isInitialAssignment ? 'assigned' : 'reassigned'} to ${newAgentName}`,
                icon: 'success',
                timer: 2000,
                showConfirmButton: false
            })
        } catch (error) {
            console.error('Error reassigning:', error)
            await Swal.fire({
                title: 'Error!',
                text: 'Failed to reassign. Please try again.',
                icon: 'error'
            })
        }
    }

    const handleSaveLead = async () => {
        if (!lead) return

        // Validate character count for description field (min 20 characters)
        if (formData.description) {
            const charCount = countCharacters(formData.description)
            if (charCount < 20) {
                await Swal.fire({
                    title: 'Character Limit Too Short',
                    text: `Description must contain at least 20 characters. Current character count: ${charCount}`,
                    icon: 'warning',
                    confirmButtonText: 'OK',
                    confirmButtonColor: '#6366f1'
                })
                return
            }
        }

        try {
            const oldData = { ...lead }

            const whatsappDigits = extractWhatsappDigits(formData.skype_id ?? '')
            const normalizedWhatsapp = buildWhatsappValue(whatsappDigits)  // returns string | null

            const { data, error } = await supabase  // Add data to destructuring
                .from('leads')
                .update({
                    // ...existing fields...
                    message: formData.message,  // Add this line
                    salutation: formData.salutation,
                    first_name: formData.first_name,
                    last_name: formData.last_name,
                    full_name: formData.full_name,
                    company: formData.company,
                    email: formData.email,
                    phone: lead.phone, // Phone field is non-editable, preserve original value
                    status: formData.status,
                    industry: formData.industry,
                    title: formData.title,
                    secondary_email: formData.secondary_email,
                    mobile: formData.mobile,
                    date_of_birth: formData.date_of_birth,
                    fax: formData.fax,
                    website: formData.website,
                    web_page: formData.web_page,
                    street: formData.street,
                    city: formData.city,
                    state: formData.state,
                    postal_code: formData.postal_code,
                    country: formData.country,
                    twitter: formData.twitter,
                    skype_id: normalizedWhatsapp,
                    email_opt_out: formData.email_opt_out,
                    priority: formData.priority,
                    currency: formData.currency,
                    private: formData.private,
                    description: formData.description,
                    date: formData.date,
                    time: formData.time,
                    project_interested: formData.project_interested,
                    number_of_visitor: formData.number_of_visitor,
                })
                .eq('id', lead.id)
                .select()  // Add select() to return updated data

            if (error) throw error

            // Update local state with returned data
            if (data && data[0]) {
                setLead(data[0])
                setFormData(data[0])
                // Reset original form data after successful save
                setOriginalFormData(data[0])
            }
            setIsEditing(false)

            // Create timeline event for the update (exclude phone from changes as it's non-editable)
            const newDataWithoutPhone = { ...formData, phone: lead.phone }
            await createLeadUpdateTimelineEvent(lead.id, oldData, newDataWithoutPhone)

            await Swal.fire({
                title: 'Success!',
                text: 'Lead updated successfully',
                icon: 'success',
                timer: 2000,
                showConfirmButton: false
            })
        } catch (error) {
            console.error('Error updating lead:', error)
            await Swal.fire({
                title: 'Error!',
                text: 'Failed to update lead. Please try again.',
                icon: 'error'
            })
        }
    }

    // Update function refs when they're defined (runs on every render to keep refs up to date)
    useEffect(() => {
        handleSaveLeadRef.current = handleSaveLead
        handleCancelEditRef.current = handleCancelEdit
    })

    // Helper function to render editable field
    const renderEditableField = (label: string, value: string | null | undefined, fieldName: keyof LeadRow, type: 'text' | 'email' | 'tel' | 'date' = 'text') => {
        // Individual field edit buttons are always enabled (not disabled for closed deals)
        // Phone field is always non-editable
        if (fieldName === 'phone') {
            return (
                <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <p className="text-neutral-900">{value ?? '-'}</p>
                </div>
            )
        }

        // Global edit mode - show input field
        if (isEditing) {
            if (fieldName === 'skype_id') {
                const currentValue = (formData[fieldName] !== undefined ? formData[fieldName] : lead?.[fieldName]) as string | null | undefined
                const digits = extractWhatsappDigits(currentValue)

                return (
                    <div>
                        <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                        <div className="flex rounded-lg shadow-sm">
                            <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                                +91
                            </span>
                            <input
                                type="tel"
                                value={digits}
                                onChange={(e) => {
                                    const nextDigits = sanitizeWhatsappInputDigits(e.target.value)
                                    setFormData(prev => ({
                                        ...prev,
                                        [fieldName]: buildWhatsappValue(nextDigits)
                                    }))
                                }}
                                maxLength={10}
                                placeholder="9876543210"
                                className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                            />
                        </div>
                        <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
                    </div>
                )
            }
            return (
                <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <input
                        type={type}
                        value={formData[fieldName] as string || ''}
                        onChange={(e) => setFormData(prev => ({ ...prev, [fieldName]: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    />
                </div>
            )
        }

        // Individual edit mode - show input with save/cancel buttons in top right
        if (editingFields.has(fieldName)) {
            if (fieldName === 'skype_id') {
                const currentValue = individualFieldValues[fieldName] ?? (lead?.[fieldName] as string | null | undefined)
                const digits = extractWhatsappDigits(currentValue || '')

                return (
                    <div className="relative" data-field-edit-container={fieldName}>
                        <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                        <div className="flex rounded-lg shadow-sm">
                            <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                                +91
                            </span>
                            <input
                                type="tel"
                                value={digits}
                                onChange={(e) => {
                                    const nextDigits = sanitizeWhatsappInputDigits(e.target.value)
                                    setIndividualFieldValues(prev => ({
                                        ...prev,
                                        [fieldName]: buildWhatsappValue(nextDigits)
                                    }))
                                }}
                                maxLength={10}
                                placeholder="9876543210"
                                className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                                autoFocus
                                data-field-input={fieldName}
                            />
                        </div>
                        <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls={fieldName}>
                            <button
                                onClick={() => handleIndividualFieldSave(fieldName)}
                                className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                title="Save"
                                data-field-save={fieldName}
                            >
                                <i className="fas fa-check text-sm"></i>
                            </button>
                            <button
                                onClick={() => handleCancelIndividualEdit(fieldName)}
                                className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                title="Cancel"
                                data-field-cancel={fieldName}
                            >
                                <i className="fas fa-times text-sm"></i>
                            </button>
                        </div>
                    </div>
                )
            }
            return (
                <div className="relative" data-field-edit-container={fieldName}>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <input
                        type={type}
                        value={individualFieldValues[fieldName] || ''}
                        onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, [fieldName]: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                        autoFocus
                        data-field-input={fieldName}
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls={fieldName}>
                        <button
                            onClick={() => handleIndividualFieldSave(fieldName)}
                            className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                            title="Save"
                            data-field-save={fieldName}
                        >
                            <i className="fas fa-check text-sm"></i>
                        </button>
                        <button
                            onClick={() => handleCancelIndividualEdit(fieldName)}
                            className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                            title="Cancel"
                            data-field-cancel={fieldName}
                        >
                            <i className="fas fa-times text-sm"></i>
                        </button>
                    </div>
                </div>
            )
        }

        // View mode - show value with edit icon
        return (
            <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                <div className="flex items-center gap-3 group">
                    <p className="text-neutral-900 flex-1 min-w-0">{value ?? '-'}</p>
                    {!isEditing && (
                        <button
                            onClick={() => handleStartIndividualEdit(fieldName)}
                            className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 px-2 py-1.5 text-neutral-600 hover:text-primary rounded hover:bg-neutral-100 flex-shrink-0 cursor-pointer"
                            title="Edit"
                        >
                            <i className="fas fa-edit text-sm"></i>
                        </button>
                    )}
                </div>
            </div>
        )
    }

    // Helper function to get color classes for cards
    const getColorClasses = (colorType: 'primary' | 'success' | 'info' | 'warning' | 'error') => {
        const colorMap = {
            primary: {
                bg: 'bg-gradient-to-br from-primary/5 to-primary/10',
                border: 'border-primary/20',
                text: 'text-primary'
            },
            success: {
                bg: 'bg-gradient-to-br from-success/5 to-success/10',
                border: 'border-success/20',
                text: 'text-success'
            },
            info: {
                bg: 'bg-gradient-to-br from-info/5 to-info/10',
                border: 'border-info/20',
                text: 'text-info'
            },
            warning: {
                bg: 'bg-gradient-to-br from-warning/5 to-warning/10',
                border: 'border-warning/20',
                text: 'text-warning'
            },
            error: {
                bg: 'bg-gradient-to-br from-error/5 to-error/10',
                border: 'border-error/20',
                text: 'text-error'
            }
        }
        return colorMap[colorType]
    }

    // Helper function to render editable card (for card view when not in global edit mode)
    const renderEditableCard = (
        label: string,
        value: string | null | undefined,
        fieldName: keyof LeadRow,
        icon: string,
        colorType: 'primary' | 'success' | 'info' | 'warning' | 'error',
        type: 'text' | 'email' | 'tel' | 'date' = 'text'
    ) => {
        const colors = getColorClasses(colorType)

        // Phone field is always non-editable
        if (fieldName === 'phone') {
            return (
                <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} group hover:shadow-lg transition-all duration-200 relative overflow-hidden`}>
                    <div className="flex items-center mb-2">
                        <i className={`fas ${icon} ${colors.text} mr-2`}></i>
                        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                    </div>
                    <div className="w-full min-w-0 overflow-hidden">
                        <Tooltip
                            content={value || ''}
                            className="w-full min-w-0 block"
                            maxLength={25}
                        >
                            <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                {value ?? '-'}
                            </p>
                        </Tooltip>
                    </div>
                </div>
            )
        }

        // Format display value for special cases
        const getDisplayValue = () => {
            if (!value) return '-'
            if (fieldName === 'date_of_birth') {
                try {
                    return new Date(value).toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                    })
                } catch {
                    return value
                }
            }
            if (fieldName === 'twitter' && !value.startsWith('@')) {
                return `@${value}`
            }
            return value
        }

        const displayValue = getDisplayValue()

        // If individually editing this field, show edit form instead of card
        if (editingFields.has(fieldName)) {
            // For date fields, convert to YYYY-MM-DD format for input
            const inputValue = fieldName === 'date_of_birth' && individualFieldValues[fieldName]
                ? individualFieldValues[fieldName]
                : individualFieldValues[fieldName] || ''

            return (
                <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} relative`} data-field-edit-container={fieldName}>
                    <div className="flex items-center mb-2">
                        <i className={`${icon.startsWith('fab') ? 'fab' : 'fas'} ${icon} ${colors.text} mr-2`}></i>
                        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                    </div>
                    <input
                        type={type}
                        value={inputValue}
                        data-field-input={fieldName}
                        onChange={(e) => {
                            let val = e.target.value
                            // For Twitter, remove @ prefix if user types it
                            if (fieldName === 'twitter' && val.startsWith('@')) {
                                val = val.substring(1)
                            }
                            setIndividualFieldValues(prev => ({ ...prev, [fieldName]: val }))
                        }}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                        autoFocus
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls={fieldName}>
                        <button
                            onClick={() => handleIndividualFieldSave(fieldName)}
                            className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                            title="Save"
                            data-field-save={fieldName}
                        >
                            <i className="fas fa-check text-sm"></i>
                        </button>
                        <button
                            onClick={() => handleCancelIndividualEdit(fieldName)}
                            className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                            title="Cancel"
                            data-field-cancel={fieldName}
                        >
                            <i className="fas fa-times text-sm"></i>
                        </button>
                    </div>
                </div>
            )
        }

        // Normal card view with edit icon on hover
        return (
            <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} group hover:shadow-lg transition-all duration-200 relative overflow-hidden`}>
                <div className="flex items-center mb-2">
                    <i className={`${icon.startsWith('fab') ? 'fab' : 'fas'} ${icon} ${colors.text} mr-2`}></i>
                    <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                </div>
                <div className="w-full min-w-0 overflow-hidden">
                    <Tooltip
                        content={value || ''}
                        className="w-full min-w-0 block"
                        maxLength={25}
                    >
                        <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                            {displayValue}
                        </p>
                    </Tooltip>
                </div>
                {!isEditing && (
                    <button
                        onClick={() => handleStartIndividualEdit(fieldName)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                        title="Edit"
                    >
                        <i className="fas fa-edit text-sm"></i>
                    </button>
                )}
            </div>
        )
    }
    if (loading) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="p-12 text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
                        <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
                    </div>
                    <p className="text-neutral-600 text-lg">Loading lead details...</p>
                </div>
            </div>
        )
    }

    if (error || !lead) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="p-6 bg-error-light border border-error-light rounded-lg m-6">
                    <div className="flex items-center">
                        <i className="fas fa-exclamation-triangle text-error mr-3"></i>
                        <div>
                            <h3 className="text-error-dark font-semibold">Error Loading Lead</h3>
                            <p className="text-error">{error || 'Lead not found'}</p>
                        </div>
                    </div>
                </div>
            </div>
        )
    }

    // Compute how many view-mode cards are visible in Lead Details to adjust grid columns
    const leadDetailsVisibleCount = [
        lead.lead_source,
        lead.form_name,
        lead.priority,
        lead.website,
        lead.web_page,
    ].filter(Boolean).length

    return (
        <div className="mx-auto w-full max-w-7xl">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-start justify-between">
                    <div className="flex items-start">
                        {/* Back Button - Left aligned */}
                        <button
                            onClick={() => {
                                if (shouldBlockTopAction()) {
                                    return
                                }
                                navigate(-1)
                            }}
                            className={`mr-4 mt-1 p-2 rounded-lg transition-colors duration-200 ${areTopActionsTemporarilyDisabled ? 'text-neutral-400 cursor-not-allowed' : 'text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 cursor-pointer'}`}
                            aria-disabled={areTopActionsTemporarilyDisabled}
                        >
                            <i className="fas fa-arrow-left text-xl"></i>
                        </button>

                        {/* Lead Icon and Information */}
                        <div className="flex items-start">
                            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg flex-shrink-0">
                                <i className={`fas ${lead.is_deal ? 'fa-handshake' : 'fa-user-circle'} text-white text-xl`}></i>
                            </div>
                            <div>
                                <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                                    {(() => {
                                        const fullName = lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '');
                                        const name = fullName.trim() || (lead.is_deal ? 'Deal Profile' : 'Lead Profile');

                                        // Truncate to 15 characters (including spaces) and add ellipsis
                                        const maxLength = 15
                                        const truncatedName = name.length > maxLength ? name.substring(0, maxLength) + '...' : name

                                        // Only show tooltip if name is longer than 15 characters
                                        if (name.length > maxLength) {
                                            return (
                                                <Tooltip content={name} maxLength={maxLength}>
                                                    <span className="cursor-help">{truncatedName}</span>
                                                </Tooltip>
                                            )
                                        }

                                        return <span>{name}</span>
                                    })()}
                                </h1>
                                <p className="text-neutral-600 text-lg">
                                    {lead.is_deal ? 'Deal Details & Information' : 'Lead Details & Information'}
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        {/* Check if deal is closed - Only disable buttons for closed deals, not for leads or open deals */}
                        {(() => {
                            const isDealClosed = lead.is_deal === true && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost');
                            const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost';
                            
                            return (
                                <>
                                    {/* Reopen Deal Button - Show only when deal is Closed Lost (not Closed Won) */}
                                    {isDealClosedLost && (
                                        <>
                                            {profile?.role === 'organization' ? (
                                                <button
                                                    onClick={async () => {
                                                        if (shouldBlockTopAction()) {
                                                            return
                                                        }
                                                        setLatestReopenRequest(null)
                                                        // Fetch latest reopen request when organization opens modal
                                                        try {
                                                            const events = await timelineService.getLeadTimelineEvents(lead.id)
                                                            const reopenRequest = events.find(
                                                                (e) => 
                                                                    e.lead_id === lead.id &&
                                                                    e.title === 'Deal Reopen Request' && 
                                                                    e.metadata && 
                                                                    typeof e.metadata === 'object' &&
                                                                    'request_type' in e.metadata &&
                                                                    e.metadata.request_type === 'reopen_deal' &&
                                                                    'status' in e.metadata &&
                                                                    e.metadata.status === 'pending'
                                                            )
                                                            
                                                            if (reopenRequest && reopenRequest.metadata && typeof reopenRequest.metadata === 'object') {
                                                                const metadata = reopenRequest.metadata as Record<string, unknown>
                                                                setLatestReopenRequest({
                                                                    reason: (metadata.reason as string) || '',
                                                                    requested_stage: (metadata.requested_stage as string) || 'Qualified',
                                                                    requested_by: (metadata.requested_by as string) || 'Unknown',
                                                                    requested_by_id: (metadata.requested_by_id as string) || '',
                                                                    requested_by_role: (metadata.requested_by_role as string) || 'agent'
                                                                })
                                                            } else {
                                                                // No pending request found, allow organization to reopen directly
                                                                setLatestReopenRequest(null)
                                                            }
                                                        } catch (error) {
                                                            console.error('Error fetching reopen request:', error)
                                                            setLatestReopenRequest(null)
                                                        }
                                                        setShowReopenDealModal(true)
                                                    }}
                                                    className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                                                    aria-disabled={areTopActionsTemporarilyDisabled}
                                                >
                                                    <i className="fas fa-redo"></i>
                                                    Reopen Deal
                                                </button>
                                            ) : (profile?.role === 'agent' || profile?.role === 'manager') ? (
                                                latestReopenRequest ? (
                                                    <button
                                                        onClick={async () => {
                                                            if (shouldBlockTopAction()) {
                                                                return
                                                            }
                                                            // Fetch latest pending request when opening modal
                                                            try {
                                                                const events = await timelineService.getLeadTimelineEvents(lead.id)
                                                                const pendingRequest = events.find(
                                                                    (e) => 
                                                                        e.lead_id === lead.id &&
                                                                        e.title === 'Deal Reopen Request' && 
                                                                        e.metadata && 
                                                                        typeof e.metadata === 'object' &&
                                                                        'request_type' in e.metadata &&
                                                                        e.metadata.request_type === 'reopen_deal' &&
                                                                        'status' in e.metadata &&
                                                                        e.metadata.status === 'pending'
                                                                )

                                                                if (pendingRequest && pendingRequest.metadata && typeof pendingRequest.metadata === 'object') {
                                                                    const metadata = pendingRequest.metadata as Record<string, unknown>
                                                                    setLatestReopenRequest({
                                                                        reason: (metadata.reason as string) || '',
                                                                        requested_stage: (metadata.requested_stage as string) || 'Qualified',
                                                                        requested_by: (metadata.requested_by as string) || 'Unknown',
                                                                        requested_by_id: (metadata.requested_by_id as string) || '',
                                                                        requested_by_role: (metadata.requested_by_role as string) || 'agent'
                                                                    })
                                                                }
                                                            } catch (error) {
                                                                console.error('Error fetching pending reopen request:', error)
                                                            }
                                                            setShowReopenDealModal(true)
                                                        }}
                                                        className="whitespace-nowrap px-4 py-2 bg-warning text-white rounded-lg hover:bg-warning-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer"
                                                    >
                                                        <i className="fas fa-clock"></i>
                                                        Requested
                                                    </button>
                                                ) : (
                                                    <button
                                                        onClick={async () => {
                                                            if (shouldBlockTopAction()) {
                                                                return
                                                            }
                                                            setLatestReopenRequest(null)
                                                            // Fetch pending reopen request for current lead when agent/manager opens modal
                                                            try {
                                                                const events = await timelineService.getLeadTimelineEvents(lead.id)
                                                                const pendingRequest = events.find(
                                                                    (e) => 
                                                                        e.lead_id === lead.id &&
                                                                        e.title === 'Deal Reopen Request' && 
                                                                        e.metadata && 
                                                                        typeof e.metadata === 'object' &&
                                                                        'request_type' in e.metadata &&
                                                                        e.metadata.request_type === 'reopen_deal' &&
                                                                        'status' in e.metadata &&
                                                                        e.metadata.status === 'pending'
                                                                )

                                                                if (pendingRequest && pendingRequest.metadata && typeof pendingRequest.metadata === 'object') {
                                                                    const metadata = pendingRequest.metadata as Record<string, unknown>
                                                                    setLatestReopenRequest({
                                                                        reason: (metadata.reason as string) || '',
                                                                        requested_stage: (metadata.requested_stage as string) || 'Qualified',
                                                                        requested_by: (metadata.requested_by as string) || 'Unknown',
                                                                        requested_by_id: (metadata.requested_by_id as string) || '',
                                                                        requested_by_role: (metadata.requested_by_role as string) || 'agent'
                                                                    })
                                                                } else {
                                                                    // No pending request found, allow creating new request
                                                                    setLatestReopenRequest(null)
                                                                }
                                                            } catch (error) {
                                                                console.error('Error fetching pending reopen request:', error)
                                                                setLatestReopenRequest(null)
                                                            }
                                                            setShowReopenDealModal(true)
                                                        }}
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

                                    {/* Communication buttons - Always enabled, even for closed deals */}
                                    {profile?.role === 'agent' && (
                                        <button
                                            data-top-action-button="call"
                                            onClick={() => {
                                                if (shouldBlockTopAction()) {
                                                    return
                                                }
                                                const phoneNumber = lead.phone || lead.mobile
                                                if (phoneNumber) {
                                                    setShowCallModal(true)
                                                } else {
                                                    alert('No phone number available for this lead')
                                                }
                                            }}
                                            disabled={areTopActionsTemporarilyDisabled}
                                            aria-disabled={areTopActionsTemporarilyDisabled}
                                            className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-primary-dark cursor-pointer'}`}
                                        >
                                            <i className="fas fa-phone"></i>
                                            Call
                                        </button>
                                    )}
                                    <button
                                        data-top-action-button="whatsapp"
                                        onClick={async () => {
                                            if (shouldBlockTopAction()) {
                                                return
                                            }
                                            const phoneNumber = lead.phone || lead.mobile
                                            if (phoneNumber) {
                                                await createWhatsAppTimelineEvent(
                                                    lead.id,
                                                    phoneNumber,
                                                    'message_sent'
                                                )
                                                navigate(`/lead_whatsapp/${encodeURIComponent(phoneNumber)}`)
                                            } else {
                                                alert('No phone number available for this lead')
                                            }
                                        }}
                                        disabled={areTopActionsTemporarilyDisabled}
                                        aria-disabled={areTopActionsTemporarilyDisabled}
                                        className={`whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success-dark cursor-pointer'}`}
                                    >
                                        <i className="fab fa-whatsapp"></i>
                                        WhatsApp
                                    </button>
                                    <button
                                        data-top-action-button="email"
                                        onClick={async () => {
                                            if (shouldBlockTopAction()) {
                                                return
                                            }
                                            if (lead.email) {
                                                await createEmailTimelineEvent(
                                                    lead.id,
                                                    lead.email,
                                                    'email_sent'
                                                )
                                                window.open(`mailto:${lead.email}`, '_blank')
                                            } else {
                                                alert('No email address available for this lead')
                                            }
                                        }}
                                        disabled={areTopActionsTemporarilyDisabled}
                                        aria-disabled={areTopActionsTemporarilyDisabled}
                                        className={`whitespace-nowrap px-4 py-2 bg-info text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-info-dark cursor-pointer'}`}
                                    >
                                        <i className="fas fa-envelope"></i>
                                        Send Email
                                    </button>
                                    {!lead.is_deal && lead.status === 'Contacted' && (
                                        <button
                                            data-top-action-button="convert"
                                            onClick={() => {
                                                if (shouldBlockTopAction()) {
                                                    return
                                                }
                                                setShowConvertModal(true)
                                            }}
                                            disabled={areTopActionsTemporarilyDisabled}
                                            aria-disabled={areTopActionsTemporarilyDisabled}
                                            className={`whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success-dark cursor-pointer'}`}
                                        >
                                            <i className="fas fa-exchange-alt"></i>
                                            Convert to Deal
                                        </button>
                                    )}
                                    {/* Assign Agent button - Only show when no agent is assigned and user has permission */}
                                    {!assignedUser && (profile?.role === 'organization' || profile?.role === 'manager') && !isDealClosed && (
                                            <button
                                                data-top-action-button="assign"
                                            onClick={() => {
                                                if (shouldBlockTopAction()) {
                                                    return
                                                }
                                                setShowReassignModal(true)
                                            }}
                                            className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
                                            aria-disabled={areTopActionsTemporarilyDisabled}
                                        >
                                                <i className="fas fa-user-plus"></i>
                                                Assign Agent
                                            </button>
                                        )}
                                </>
                            );
                        })()}
                        {/* Only show lead status dropdown for leads, not deals - deals use deal_stage instead */}
                        {!lead.is_deal && (
                            <div className="relative inline-block">
                                <select
                                    value={lead.status || 'Not Contacted'}
                                    onChange={async (e) => {
                                        if (!canEditLeadStatus) {
                                            e.preventDefault()
                                            e.target.value = lead.status || 'Not Contacted'
                                            return
                                        }
                                        if (shouldBlockTopAction()) {
                                            e.target.value = lead.status || 'Not Contacted'
                                            return
                                        }
                                        const newStatus = e.target.value;
                                        const oldStatus = lead.status;

                                        // Skip if status hasn't actually changed
                                        if (oldStatus === newStatus) {
                                            return;
                                        }

                                        // Validate that the new status is allowed for this organization
                                        const isAllowed = organizationStatuses.length > 0
                                            ? organizationStatuses.includes(newStatus)
                                            : true; // Allow if no statuses loaded yet (fallback)

                                        if (!isAllowed) {
                                            await Swal.fire({
                                                title: 'Status Not Allowed',
                                                text: `The status "${newStatus}" is not configured for this organization.`,
                                                icon: 'error',
                                                confirmButtonText: 'OK'
                                            });
                                            e.target.value = oldStatus || 'Not Contacted';
                                            return;
                                        }

                                        // Define status progression order (forward-only flow)
                                        // Use organization statuses to build order, or fallback to legacy
                                        const statusList = organizationStatuses.length > 0
                                            ? organizationStatuses
                                            : OrganizationLeadStatusService.LEGACY_STATUSES;

                                        const statusOrder: Record<string, number> = {};
                                        statusList.forEach((status, index) => {
                                            statusOrder[status] = index;
                                        });

                                        const currentStatusOrder = statusOrder[oldStatus || 'Not Contacted'] ?? 0;
                                        const newStatusOrder = statusOrder[newStatus] ?? statusList.length;

                                        // Prevent backward status changes - only allow forward progression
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
                                            });
                                            // Reset the dropdown to current status
                                            e.target.value = oldStatus || 'Not Contacted';
                                            return;
                                        }

                                        // Immediately revert the dropdown to old status (controlled component)
                                        e.target.value = oldStatus || 'Not Contacted';

                                        // Store the pending status change and open modal
                                        setPendingStatusChange({
                                            oldStatus: oldStatus || 'Not Contacted',
                                            newStatus: newStatus
                                        });
                                        setShowStatusChangeModal(true);
                                    }}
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
                                    {(() => {
                                        // Use organization-specific statuses or fallback to legacy
                                        const statusList = organizationStatuses.length > 0
                                            ? organizationStatuses
                                            : OrganizationLeadStatusService.LEGACY_STATUSES;

                                        // Build status order map for progression logic
                                        const statusOrder: Record<string, number> = {};
                                        statusList.forEach((status, index) => {
                                            statusOrder[status] = index;
                                        });

                                        const currentStatusOrder = statusOrder[lead.status || 'Not Contacted'] ?? 0;

                                        return statusList.map(status => {
                                            const statusOrderValue = statusOrder[status] ?? statusList.length;
                                            // Disable options that are "backward" (lower number) than current status
                                            // This prevents going backward in the progression
                                            const isDisabled = statusOrderValue < currentStatusOrder;

                                            return (
                                                <option
                                                    key={status}
                                                    value={status}
                                                    disabled={isDisabled}
                                                >
                                                    {status}
                                                </option>
                                            );
                                        });
                                    })()}
                                </select>
                                <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                                    <i className={`fas ${getStatusIcon(lead.status)} text-sm`}></i>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Lead Owner Information - Collapsible Design */}
            {assignedUser && assignedUser.name && (
                <div className="relative overflow-hidden rounded-2xl border border-neutral-200 shadow-lg mb-6 hover:shadow-xl transition-all duration-300">
                    {/* Header Section with Blue Gradient - Always Visible */}
                    <button
                        onClick={() => setIsLeadOwnerExpanded(!isLeadOwnerExpanded)}
                        className="w-full px-6 py-5 text-left cursor-pointer hover:opacity-95 transition-opacity duration-200"
                        style={{ 
                            background: 'linear-gradient(135deg, var(--color-primary-700) 0%, var(--color-primary-600) 50%, var(--color-primary) 100%)'
                        }}
                    >
                        <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-4 flex-1 min-w-0">
                                {/* Avatar with Theme Colors */}
                                <div className="relative">
                                    <div className="w-14 h-14 bg-primary-100 rounded-full flex items-center justify-center border-2 border-primary-300 shadow-lg">
                                        <span className="text-primary font-bold text-lg">
                                            {assignedUser.name.split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                                        </span>
                                    </div>
                                    <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-success rounded-full border-2 border-primary-300 flex items-center justify-center shadow-md">
                                        <i className="fas fa-check text-white text-xs"></i>
                                    </div>
                                </div>
                                {/* Name and Role */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center space-x-2">
                                        <h3 className="text-xl font-bold text-white truncate drop-shadow-sm">
                                            {assignedUser.name}
                                            <span className="text-base font-medium ml-2 opacity-90">(Lead Owner)</span>
                                        </h3>
                                    </div>
                                </div>
                            </div>
                            
                            {/* Expand/Collapse Icon */}
                            <div className="flex-shrink-0 ml-4">
                                <i className={`fas fa-chevron-${isLeadOwnerExpanded ? 'up' : 'down'} text-white text-lg transition-transform duration-200`}></i>
                            </div>
                        </div>
                    </button>

                    {/* Contact Information Section - Collapsible */}
                    {isLeadOwnerExpanded && (
                        <div className="px-6 py-4 bg-white border-t border-neutral-200 transition-all duration-300 ease-in-out">
                            <div className="flex flex-wrap items-center gap-3">
                                {/* Email Badge */}
                                {assignedUser.email && (
                                    <a
                                        href={`mailto:${assignedUser.email}`}
                                        className="group inline-flex items-center space-x-2 px-4 py-2.5 bg-info-light/50 hover:bg-info-light border border-info/20 rounded-xl text-sm font-semibold text-info-dark transition-all duration-200 hover:shadow-md hover:scale-105"
                                        title={assignedUser.email}
                                    >
                                        <div className="w-8 h-8 bg-info/10 rounded-lg flex items-center justify-center group-hover:bg-info/20 transition-colors">
                                            <i className="fas fa-envelope text-info text-xs"></i>
                                        </div>
                                        <span className="truncate max-w-[200px]">{assignedUser.email}</span>
                                        <i className="fas fa-external-link-alt text-info/60 text-xs opacity-0 group-hover:opacity-100 transition-opacity"></i>
                                    </a>
                                )}

                                {/* Phone Badge */}
                                {assignedUser.phone && (
                                    <div className="inline-flex items-center space-x-2 px-4 py-2.5 bg-success-light/50 border border-success/20 rounded-xl text-sm font-semibold text-success-dark">
                                        <div className="w-8 h-8 bg-success/10 rounded-lg flex items-center justify-center">
                                            <i className="fas fa-phone text-success text-xs"></i>
                                        </div>
                                        <span className="truncate max-w-[150px]">{assignedUser.phone}</span>
                                    </div>
                                )}

                                {/* Reassign button - Only show for Organization and Manager roles, and only if deal is not closed */}
                                {(profile?.role === 'organization' || profile?.role === 'manager') &&
                                 !(lead.is_deal && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) && (
                                    <button
                                        onClick={() => {
                                            if (shouldBlockTopAction()) {
                                                return
                                            }
                                            setShowReassignModal(true)
                                        }}
                                        disabled={areTopActionsTemporarilyDisabled}
                                        aria-disabled={areTopActionsTemporarilyDisabled}
                                        className={`ml-auto px-4 py-2.5 text-sm font-medium text-primary bg-primary/10 border border-primary/20 rounded-xl transition-colors duration-200 flex items-center gap-2 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-primary/20 cursor-pointer'}`}
                                        title={`Reassign ${lead.is_deal ? 'deal' : 'lead'}`}
                                    >
                                        <i className="fas fa-user-edit"></i>
                                        Reassign
                                    </button>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Deal Stage Navigation Bar - Only show if is_deal */}
            {lead.is_deal && (
                <div className="mb-6 bg-white rounded-lg shadow-lg border p-4">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-6">
                            {/* Start Date */}
                            {lead.deal_start_date && (
                                <div className="flex items-center">
                                    <span className="text-sm font-medium text-neutral-600 mr-2">START</span>
                                    <span className="text-sm font-semibold text-neutral-900">
                                        {new Date(lead.deal_start_date).toLocaleDateString('en-US', {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric'
                                        })}
                                    </span>
                                </div>
                            )}
                            {/* End Date - Only show if deal is closed (won or lost) */}
                            {(lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost') && lead.deal_end_date && (
                                <div className="flex items-center">
                                    <span className="text-sm font-medium text-neutral-600 mr-2">END</span>
                                    <span className="text-sm font-semibold text-neutral-900">
                                        {new Date(lead.deal_end_date).toLocaleDateString('en-US', {
                                            month: 'short',
                                            day: 'numeric',
                                            year: 'numeric'
                                        })}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Stage Navigation */}
                    <div className="flex items-center overflow-x-auto pb-2">
                        {['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost'].map((stage, index) => {
                            const isActive = lead.deal_stage === stage
                            const isCompleted = () => {
                                const stages = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost']
                                const currentIndex = stages.indexOf(lead.deal_stage || 'Qualified')
                                const stageIndex = stages.indexOf(stage)

                                // If deal is Closed Lost, exclude Closed Won from completed stages
                                if (lead.deal_stage === 'Closed Lost' && stage === 'Closed Won') {
                                    return false
                                }

                                // If deal is Closed Won, exclude Closed Lost from completed stages
                                if (lead.deal_stage === 'Closed Won' && stage === 'Closed Lost') {
                                    return false
                                }

                                // Normal completion check - only stages before current are completed
                                return stageIndex < currentIndex
                            }
                            const completed = isCompleted()

                            // Get icon for each stage
                            const getStageIcon = (stageName: string) => {
                                switch (stageName) {
                                    case 'Qualified':
                                        return 'fa-check-circle'
                                    case 'Site Visit':
                                        return 'fa-map-marked-alt'
                                    case 'Quotation':
                                        return 'fa-file-invoice-dollar'
                                    case 'Negotiation':
                                        return 'fa-handshake'
                                    case 'Closed Won':
                                        return 'fa-thumbs-up'
                                    case 'Closed Lost':
                                        return 'fa-thumbs-down'
                                    default:
                                        return 'fa-circle'
                                }
                            }

                            // Check if deal is closed to disable all stage buttons
                            const isDealClosed = lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost'

                            return (
                                <div key={stage} className="flex items-center">
                                    <button
                                        onClick={() => {
                                            if (shouldBlockTopAction()) {
                                                return
                                            }
                                            // Prevent any changes if deal is already closed
                                            if (isDealClosed) {
                                                return
                                            }

                                            // Show modals for Closed Won, Closed Lost, and Site Visit
                                            if (stage === 'Closed Won') {
                                                setShowClosedWonModal(true)
                                            } else if (stage === 'Closed Lost') {
                                                setShowClosedLostModal(true)
                                            } else if (stage === 'Site Visit') {
                                                setShowSiteVisitModal(true)
                                            } else {
                                                // For other stages, update directly
                                                handleStageChange(stage)
                                            }
                                        }}
                                        disabled={isDealClosed || areTopActionsTemporarilyDisabled}
                                        aria-disabled={isDealClosed || areTopActionsTemporarilyDisabled}
                                        className={`px-6 py-3 rounded-lg font-semibold text-sm transition-all duration-200 whitespace-nowrap flex items-center ${(isDealClosed || areTopActionsTemporarilyDisabled)
                                            ? '!cursor-not-allowed opacity-60'
                                            : 'cursor-pointer'
                                            } ${
                                            // Highlight active/closed stage
                                            isActive && isDealClosed && lead.deal_stage === 'Closed Won'
                                                ? 'bg-success-light text-success-dark border-2 border-success shadow-md'
                                                : isActive && isDealClosed && lead.deal_stage === 'Closed Lost'
                                                    ? 'bg-error-light text-error-dark border-2 border-error shadow-md'
                                                    : isActive && !isDealClosed
                                                        ? 'bg-primary-100 text-primary border-2 border-primary shadow-md'
                                                        : completed
                                                            ? 'bg-success/10 text-success-dark border border-success'
                                                            : 'bg-theme-secondary text-neutral-700 border border-neutral-200 hover:bg-neutral-50'
                                            }`}
                                        title={isDealClosed ? 'This deal is closed and cannot be changed' : undefined}
                                    >
                                        <i className={`fas ${getStageIcon(stage)} mr-2`}></i>
                                        {stage}
                                        {isActive && <i className="fas fa-chevron-down ml-2 text-xs"></i>}
                                    </button>
                                    {index < 5 && (() => {
                                        const stages = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost']
                                        const nextStage = stages[index + 1]
                                        const nextStageIndex = stages.indexOf(nextStage)
                                        const currentIndex = stages.indexOf(lead.deal_stage || 'Qualified')

                                        // Connector from Closed Won to Closed Lost
                                        if (stage === 'Closed Won' && nextStage === 'Closed Lost') {
                                            // This connector should always be gray because:
                                            // - If deal is Closed Won, it didn't continue to Closed Lost (path not taken)
                                            // - If deal is Closed Lost, it didn't go through Closed Won (path not taken)
                                            return <div className="h-1 w-8 mx-1 rounded bg-neutral-200"></div>
                                        }

                                        // Connector from Negotiation to Closed Won
                                        if (stage === 'Negotiation' && nextStage === 'Closed Won') {
                                            // If deal is Closed Lost, connector to Closed Won should be gray (path not taken)
                                            if (lead.deal_stage === 'Closed Lost') {
                                                return <div className="h-1 w-8 mx-1 rounded bg-neutral-200"></div>
                                            }
                                            // If deal is Closed Won, connector should be green (path taken)
                                            if (lead.deal_stage === 'Closed Won') {
                                                return <div className="h-1 w-8 mx-1 rounded bg-success"></div>
                                            }
                                        }

                                        // Default connector logic for other stages
                                        return (
                                            <div className={`h-1 w-8 mx-1 rounded ${completed
                                                ? 'bg-success'
                                                : isActive || (nextStageIndex === currentIndex)
                                                    ? (isDealClosed && lead.deal_stage === 'Closed Won')
                                                        ? 'bg-success'
                                                        : (isDealClosed && lead.deal_stage === 'Closed Lost')
                                                            ? 'bg-error'
                                                            : 'bg-primary'
                                                    : 'bg-neutral-200'
                                                }`}></div>
                                        )
                                    })()}
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            {/* Tab Navigation */}
            <div className="mb-4">
                <div className="border-b border-neutral-200">
                    <nav className="-mb-px flex space-x-8">
                        <button
                            onClick={() => setActiveTab('overview')}
                            className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'overview'
                                ? 'border-primary text-primary cursor-pointer'
                                : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
                                }`}
                        >
                            <i className="fas fa-user mr-2"></i>
                            Overview
                        </button>
                        <button
                            onClick={() => {
                                if (shouldBlockTopAction()) {
                                    return
                                }
                                setActiveTab('timeline')
                            }}
                            className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'timeline'
                                ? 'border-primary text-primary cursor-pointer'
                                : areTopActionsTemporarilyDisabled
                                    ? 'border-transparent text-neutral-400 hover:text-neutral-500 cursor-pointer'
                                    : 'border-transparent text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 cursor-pointer'
                                }`}
                            title={areTopActionsTemporarilyDisabled ? 'Finish editing to view the timeline' : 'View timeline'}
                        >
                            <i className="fas fa-history mr-2"></i>
                            Timeline
                        </button>
                    </nav>
                </div>
            </div>

            {/* Action Toolbar - Only show if there are buttons to display */}
            {!isEditing && (() => {
                const isDealClosed = lead.is_deal === true && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost');
                
                // Check if there are any buttons to show
                const hasTaskButtons = !isDealClosed; // Task buttons show when deal is not closed
                const hasEditButton = activeTab === 'overview' && !isDealClosed; // Edit button shows on overview tab when deal is not closed
                
                // Only render toolbar if there are buttons to display
                if (!hasTaskButtons && !hasEditButton) {
                    return null;
                }
                
                return (
                    <div className="mb-6">
                        <div className="bg-white rounded-lg shadow-sm border border-neutral-200 px-4 py-3">
                            <div className="flex items-center gap-2 overflow-x-auto justify-between">
                                {/* Task buttons - Hide completely when deal is closed */}
                                {hasTaskButtons && (
                                    <div className="flex items-center gap-2">
                                        {profile?.role !== 'organization' && (
                                            <button
                                                onClick={handleCreateTask}
                                                disabled={areTopActionsTemporarilyDisabled}
                                                aria-disabled={areTopActionsTemporarilyDisabled}
                                                className={`whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-primary-dark cursor-pointer'}`}>
                                                <i className="fas fa-plus"></i>
                                                Create Task
                                            </button>
                                        )}
                                        <button
                                            onClick={handleOpenTasks}
                                            disabled={areTopActionsTemporarilyDisabled}
                                            aria-disabled={areTopActionsTemporarilyDisabled}
                                            className={`whitespace-nowrap px-4 py-2 bg-warning text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-warning-dark cursor-pointer'}`}>
                                            <i className="fas fa-folder-open"></i>
                                            Open Tasks
                                            {taskCounts.open > 0 && (
                                                <span className="ml-1 bg-error text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                                    {taskCounts.open}
                                                </span>
                                            )}
                                        </button>
                                        <button
                                            onClick={handleClosedTasks}
                                            disabled={areTopActionsTemporarilyDisabled}
                                            aria-disabled={areTopActionsTemporarilyDisabled}
                                            className={`whitespace-nowrap px-4 py-2 bg-error text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-error-dark cursor-pointer'}`}>
                                            <i className="fas fa-check-circle"></i>
                                            Closed Tasks
                                            {taskCounts.closed > 0 && (
                                                <span className="ml-1 bg-success text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                                    {taskCounts.closed}
                                                </span>
                                            )}
                                        </button>
                                    </div>
                                )}
                                {/* Edit button - Hide only when deal is closed, otherwise show (enabled) */}
                                {hasEditButton && (
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={() => {
                                                if (areTopActionsTemporarilyDisabled) {
                                                    return
                                                }
                                                handleEditLead()
                                            }}
                                            disabled={areTopActionsTemporarilyDisabled}
                                            aria-disabled={areTopActionsTemporarilyDisabled}
                                            className={`whitespace-nowrap px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg transition-colors duration-200 flex items-center gap-2 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-neutral-200 cursor-pointer'}`}>
                                            <i className="fas fa-edit"></i>
                                            Edit
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Tab Content */}
            {activeTab === 'overview' ? (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Main Information */}
                    <div className="lg:col-span-2 space-y-4">
                        {/* Personal Information - Show if there's personal data OR if editing */}
                        {(isEditing || lead.full_name || lead.salutation || lead.first_name || lead.last_name || lead.title || lead.email || lead.secondary_email || lead.phone || lead.mobile || lead.date_of_birth || lead.fax) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-user mr-3 text-primary"></i>
                                    Personal Information
                                </h2>

                                {isEditing ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* Full Name - Special handling for multiple fields */}
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-600 mb-1">Salutation</label>
                                            <select
                                                value={formData.salutation || ''}
                                                onChange={(e) => setFormData(prev => ({ ...prev, salutation: e.target.value }))}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                            >
                                                <option value="">Select Salutation</option>
                                                <option value="Mr.">Mr.</option>
                                                <option value="Mrs.">Mrs.</option>
                                                <option value="Ms.">Ms.</option>
                                                <option value="Dr.">Dr.</option>
                                                <option value="Prof.">Prof.</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-600 mb-1">First Name</label>
                                            <input
                                                type="text"
                                                value={formData.first_name || ''}
                                                onChange={(e) => {
                                                    const firstName = e.target.value
                                                    setFormData(prev => ({
                                                        ...prev,
                                                        first_name: firstName,
                                                        full_name: `${firstName} ${prev.last_name || ''}`.trim()
                                                    }))
                                                }}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-600 mb-1">Last Name</label>
                                            <input
                                                type="text"
                                                value={formData.last_name || ''}
                                                onChange={(e) => {
                                                    const lastName = e.target.value
                                                    setFormData(prev => ({
                                                        ...prev,
                                                        last_name: lastName,
                                                        full_name: `${prev.first_name || ''} ${lastName}`.trim()
                                                    }))
                                                }}
                                                className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                            />
                                        </div>
                                        {renderEditableField('Title', lead.title, 'title')}
                                        {renderEditableField('Email', lead.email, 'email', 'email')}
                                        {renderEditableField('Secondary Email', lead.secondary_email, 'secondary_email', 'email')}
                                        {renderEditableField('Phone', lead.phone, 'phone', 'tel')}
                                        {renderEditableField('Mobile', lead.mobile, 'mobile', 'tel')}
                                        {renderEditableField('Date of Birth', lead.date_of_birth, 'date_of_birth', 'date')}
                                        {renderEditableField('Fax', lead.fax, 'fax', 'tel')}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {/* Full Name Card */}
                                        {(lead.full_name || lead.salutation || lead.first_name || lead.last_name) && (
                                            <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-user text-primary mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Full Name</h3>
                                                </div>
                                                <Tooltip
                                                    content={lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '')}
                                                    className="w-full"
                                                    maxLength={20}
                                                >
                                                    <p className="text-lg font-semibold text-neutral-900 select-none">
                                                        {lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '')}
                                                    </p>
                                                </Tooltip>
                                            </div>
                                        )}

                                        {/* Title Card */}
                                        {lead.title && renderEditableCard('Title', lead.title, 'title', 'fa-briefcase', 'info', 'text')}

                                        {/* Email Card */}
                                        {lead.email && renderEditableCard('Email', lead.email, 'email', 'fa-envelope', 'success', 'email')}

                                        {/* Secondary Email Card */}
                                        {lead.secondary_email && renderEditableCard('Secondary Email', lead.secondary_email, 'secondary_email', 'fa-envelope-open', 'warning', 'email')}

                                        {/* Phone Card */}
                                        {lead.phone && (
                                            <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-phone text-primary mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Phone</h3>
                                                </div>
                                                <div className="w-full min-w-0 overflow-hidden">
                                                    <Tooltip
                                                        content={lead.phone}
                                                        className="w-full min-w-0 block"
                                                        maxLength={15}
                                                    >
                                                        <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                                            {lead.phone}
                                                        </p>
                                                    </Tooltip>
                                                </div>
                                                {profile?.role === 'agent' && (
                                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-1/2 right-4 transform -translate-y-1/2">
                                                        <ClickToCall
                                                            leadId={lead.id}
                                                            phoneNumber={lead.phone}
                                                            leadName={lead.full_name || lead.first_name || 'Lead'}
                                                            assignedAgentId={lead.assigned_to}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {/* Mobile Card */}
                                        {lead.mobile && (
                                            <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
                                                {editingFields.has('mobile') ? (
                                                    <>
                                                        <div className="flex items-center mb-2">
                                                            <i className="fas fa-mobile-alt text-info mr-2"></i>
                                                            <h3 className="text-sm font-medium text-neutral-600">Mobile</h3>
                                                        </div>
                                                        <input
                                                            type="tel"
                                                            value={individualFieldValues.mobile || ''}
                                                            onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, mobile: e.target.value }))}
                                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                                                            autoFocus
                                                        />
                                                        <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls="mobile">
                                                            <button
                                                                onClick={() => handleIndividualFieldSave('mobile')}
                                                                className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                                title="Save"
                                                                data-field-save="mobile"
                                                            >
                                                                <i className="fas fa-check text-sm"></i>
                                                            </button>
                                                            <button
                                                                onClick={() => handleCancelIndividualEdit('mobile')}
                                                                className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                                title="Cancel"
                                                                data-field-cancel="mobile"
                                                            >
                                                                <i className="fas fa-times text-sm"></i>
                                                            </button>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div className="flex items-center mb-2">
                                                            <i className="fas fa-mobile-alt text-info mr-2"></i>
                                                            <h3 className="text-sm font-medium text-neutral-600">Mobile</h3>
                                                        </div>
                                                        <div className="w-full min-w-0 overflow-hidden">
                                                            <Tooltip
                                                                content={lead.mobile}
                                                                className="w-full min-w-0 block"
                                                                maxLength={15}
                                                            >
                                                                <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                                                    {lead.mobile}
                                                                </p>
                                                            </Tooltip>
                                                        </div>
                                                        <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-1/2 right-4 transform -translate-y-1/2 flex items-center gap-2">
                                                            {profile?.role === 'agent' && (
                                                                <ClickToCall
                                                                    leadId={lead.id}
                                                                    phoneNumber={lead.mobile}
                                                                    leadName={lead.full_name || lead.first_name || 'Lead'}
                                                                    assignedAgentId={lead.assigned_to}
                                                                />
                                                            )}
                                                            <button
                                                                onClick={() => handleStartIndividualEdit('mobile')}
                                                                className="px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                                                                title="Edit"
                                                            >
                                                                <i className="fas fa-edit text-sm"></i>
                                                            </button>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        {/* Date of Birth Card */}
                                        {lead.date_of_birth && renderEditableCard('Date of Birth', lead.date_of_birth, 'date_of_birth', 'fa-birthday-cake', 'success', 'date')}

                                        {/* Fax Card */}
                                        {lead.fax && renderEditableCard('Fax', lead.fax, 'fax', 'fa-fax', 'warning', 'tel')}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Message - standalone container directly after Address Information - Only show for website leads with message data */}
                        {(lead.lead_source === 'Website' && lead.message) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-comment-dots mr-3 text-primary"></i>
                                    Message
                                </h2>
                                {isEditing ? (
                                    <div>
                                        <textarea
                                            value={formData.message ?? lead.message ?? ''}
                                            onChange={(e) => setFormData(prev => ({ ...prev, message: e.target.value }))}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary min-h-[140px]"
                                        />
                                    </div>
                                ) : (
                                    <p className="text-lg font-semibold text-neutral-900 whitespace-pre-line">
                                        {lead.message}
                                    </p>
                                )}
                            </div>
                        )}

                        {/* Company Information - Show if there's company data OR if editing */}
                        {(isEditing || lead.company || lead.industry) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-building mr-3 text-primary"></i>
                                    Company Information
                                </h2>

                                {isEditing ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {renderEditableField('Company', lead.company, 'company')}
                                        {renderEditableField('Industry', lead.industry, 'industry')}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {/* Company Card */}
                                        {lead.company && renderEditableCard('Company', lead.company, 'company', 'fa-building', 'primary', 'text')}

                                        {/* Industry Card */}
                                        {lead.industry && renderEditableCard('Industry', lead.industry, 'industry', 'fa-industry', 'info', 'text')}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Address Information - Show if there's address data OR if editing */}
                        {(isEditing || lead.street || lead.city || lead.state || lead.postal_code || lead.country) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-map-marker-alt mr-3 text-primary"></i>
                                    Address Information
                                </h2>

                                {isEditing ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="md:col-span-2">
                                            {renderEditableField('Street Address', lead.street, 'street')}
                                        </div>
                                        {renderEditableField('City', lead.city, 'city')}
                                        {renderEditableField('State', lead.state, 'state')}
                                        {renderEditableField('Postal Code', lead.postal_code, 'postal_code')}
                                        {renderEditableField('Country', lead.country, 'country')}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {/* Street Address Card */}
                                        {lead.street && (
                                            <div className="md:col-span-2 lg:col-span-3">
                                                {renderEditableCard('Street Address', lead.street, 'street', 'fa-map-marker-alt', 'primary', 'text')}
                                            </div>
                                        )}

                                        {/* City Card */}
                                        {lead.city && renderEditableCard('City', lead.city, 'city', 'fa-city', 'info', 'text')}

                                        {/* State Card */}
                                        {lead.state && renderEditableCard('State', lead.state, 'state', 'fa-map', 'success', 'text')}

                                        {/* Postal Code Card */}
                                        {lead.postal_code && renderEditableCard('Postal Code', lead.postal_code, 'postal_code', 'fa-mail-bulk', 'warning', 'text')}

                                        {/* Country Card */}
                                        {lead.country && renderEditableCard('Country', lead.country, 'country', 'fa-flag', 'primary', 'text')}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Social Media & Communication - Show if there's social media data OR if editing */}
                        {(isEditing || lead.twitter || lead.skype_id) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-share-alt mr-3 text-primary"></i>
                                    Social Media & Communication
                                </h2>

                                {isEditing ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {renderEditableField('Twitter', lead.twitter, 'twitter')}
                                        {renderEditableField('WhatsApp No.', lead.skype_id, 'skype_id')}
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {/* Twitter Card */}
                                        {lead.twitter && renderEditableCard('Twitter', lead.twitter, 'twitter', 'fab fa-twitter', 'primary', 'text')}

                                        {/* WhatsApp No. Card */}
                                        {lead.skype_id && renderEditableCard('WhatsApp No.', lead.skype_id, 'skype_id', 'fab fa-whatsapp', 'success', 'text')}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Description - standalone container after Social Media & Communication */}
                        {(isEditing || lead.description) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4 overflow-hidden max-w-full">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center justify-between">
                                    <div className="flex items-center">
                                        <i className="fas fa-align-left mr-3 text-primary"></i>
                                        Description
                                    </div>
                                    {!isEditing && !editingFields.has('description') && (
                                        <button
                                            onClick={() => handleStartIndividualEdit('description')}
                                            className="px-2 py-1.5 text-neutral-600 hover:text-primary rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                                            title="Edit Description"
                                        >
                                            <i className="fas fa-edit text-sm"></i>
                                        </button>
                                    )}
                                </h2>
                                {isEditing ? (
                                    <div>
                                        <textarea
                                            value={formData.description ?? lead.description ?? ''}
                                            onChange={(e) => {
                                                setFormData(prev => ({ ...prev, description: e.target.value }))
                                            }}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary min-h-[140px] resize-y"
                                            placeholder="Enter additional notes or details about the lead... (Minimum 20 characters)"
                                        />
                                        <div className="mt-2 flex items-center justify-between text-sm">
                                            <span className="text-neutral-500">
                                                Character count: <span className={`font-semibold ${countCharacters(formData.description ?? lead.description ?? '') < 20 ? 'text-error' :
                                                    'text-neutral-700'
                                                    }`}>
                                                    {countCharacters(formData.description ?? lead.description ?? '')}
                                                </span>
                                            </span>
                                            {countCharacters(formData.description ?? lead.description ?? '') < 20 && countCharacters(formData.description ?? lead.description ?? '') > 0 && (
                                                <span className="text-error text-xs font-medium">Minimum 20 characters required</span>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        {editingFields.has('description') ? (
                                            <div className="relative">
                                                <textarea
                                                    value={individualFieldValues.description !== undefined ? (individualFieldValues.description ?? '') : (lead.description || '')}
                                                    onChange={(e) => {
                                                        setIndividualFieldValues(prev => ({ ...prev, description: e.target.value }))
                                                    }}
                                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary min-h-[140px] resize-y"
                                                    placeholder="Enter additional notes or details about the lead... (Minimum 20 characters)"
                                                    autoFocus
                                                />
                                                <div className="absolute top-2 right-2 flex items-center gap-1.5" data-field-edit-controls="description">
                                                    <button
                                                        onClick={() => handleIndividualFieldSave('description')}
                                                        disabled={countCharacters(individualFieldValues.description ?? lead.description ?? '') < 20}
                                                        className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center bg-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
                                                        title="Save"
                                                        data-field-save="description"
                                                    >
                                                        <i className="fas fa-check text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleCancelIndividualEdit('description')}
                                                        className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center bg-white shadow-sm"
                                                        title="Cancel"
                                                        data-field-cancel="description"
                                                    >
                                                        <i className="fas fa-times text-sm"></i>
                                                    </button>
                                                </div>
                                                <div className="mt-2 flex items-center justify-between text-sm">
                                                    <span className="text-neutral-500">
                                                        Character count: <span className={`font-semibold ${countCharacters(individualFieldValues.description ?? lead.description ?? '') < 20 ? 'text-error' :
                                                            'text-neutral-700'
                                                            }`}>
                                                            {countCharacters(individualFieldValues.description ?? lead.description ?? '')}
                                                        </span>
                                                    </span>
                                                    {countCharacters(individualFieldValues.description ?? lead.description ?? '') < 20 && countCharacters(individualFieldValues.description ?? lead.description ?? '') > 0 && (
                                                        <span className="text-error text-xs font-medium">Minimum 20 characters required</span>
                                                    )}
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="relative overflow-hidden w-full">
                                                <p className="text-lg font-semibold text-neutral-900 whitespace-pre-wrap break-all max-w-full">
                                                    {lead.description || '-'}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Site Visit Information - Hide while editing */}
                        {hasSiteVisitData && !isEditing && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-map-marker-alt mr-3 text-primary"></i>
                                    Site Visit
                                </h2>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {/* Visit Date Display */}
                                        {lead.date && (
                                            <div className="group relative">
                                                <h3 className="text-sm font-medium text-neutral-600 mb-1">Visit Date</h3>
                                                <p className="text-base text-neutral-900">
                                                    {new Date(lead.date).toLocaleDateString('en-US', {
                                                        year: 'numeric',
                                                        month: 'long',
                                                        day: 'numeric'
                                                    })}
                                                </p>
                                            </div>
                                        )}

                                        {/* Visit Time Display */}
                                        {lead.time && (
                                            <div className="group relative">
                                                <h3 className="text-sm font-medium text-neutral-600 mb-1">Visit Time</h3>
                                                <p className="text-base text-neutral-900">{lead.time}</p>
                                            </div>
                                        )}

                                        {/* Number of Visitors Display */}
                                        {lead.number_of_visitor && (
                                            <div className="group relative">
                                                <h3 className="text-sm font-medium text-neutral-600 mb-1">Number of Visitors</h3>
                                                <p className="text-base text-neutral-900">
                                                    {lead.number_of_visitor} {lead.number_of_visitor === 1 ? 'visitor' : 'visitors'}
                                                </p>
                                            </div>
                                        )}

                                        {/* Preferred Site Display */}
                                        {lead.project_interested && (
                                            <div className="group relative md:col-span-2">
                                                <h3 className="text-sm font-medium text-neutral-600 mb-1">Preferred Site</h3>
                                                <p className="text-base text-neutral-900">{lead.project_interested}</p>
                                            </div>
                                        )}
                                    </div>
                            </div>
                        )}

                        {/* Save and Cancel Buttons - Show after Description container when editing */}
                        {isEditing && (
                            <div className="flex items-center gap-4 pt-4">
                                <button
                                    onClick={handleEditLead}
                                    className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer">
                                    <i className="fas fa-save"></i>
                                    Save Changes
                                </button>
                                <button
                                    onClick={handleCancelEdit}
                                    className="px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors duration-200 flex items-center gap-2 cursor-pointer">
                                    <i className="fas fa-times"></i>
                                    Cancel
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Sidebar */}
                    <div className="space-y-6">
                        {/* Deal Information - Show if is_deal */}
                        {lead.is_deal && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-handshake mr-3 text-primary"></i>
                                    Deal Information
                                </h2>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {/* Deal Stage Card */}
                                    {lead.deal_stage && (
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-chart-line text-primary mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Stage</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-neutral-900">
                                                <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${lead.deal_stage === 'Qualified' ? 'bg-success-light text-success-dark border-success' :
                                                    lead.deal_stage === 'Site Visit' ? 'bg-primary-100 text-primary-dark border-primary' :
                                                        lead.deal_stage === 'Quotation' ? 'bg-info-light text-info-dark border-info' :
                                                            lead.deal_stage === 'Negotiation' ? 'bg-warning-light text-warning-dark border-warning' :
                                                                lead.deal_stage === 'Closed Won' ? 'bg-success text-white border-success' :
                                                                    lead.deal_stage === 'Closed Lost' ? 'bg-error text-white border-error' :
                                                                        'bg-neutral-100 text-neutral-700 border-neutral-200'
                                                    }`}>
                                                    {lead.deal_stage}
                                                </span>
                                            </p>
                                        </div>
                                    )}

                                    {/* Deal Value Card */}
                                    {lead.deal_value && (
                                        <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-indian-rupee-sign text-success mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Deal Value</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-success flex items-center">
                                                <i className="fas fa-indian-rupee-sign text-success mr-1"></i>
                                                {Number(lead.deal_value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </p>
                                        </div>
                                    )}

                                    {/* Deal Start Date Card */}
                                    {lead.deal_start_date && (
                                        <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-calendar-plus text-info mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Start Date</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-neutral-900">
                                                {new Date(lead.deal_start_date).toLocaleDateString('en-US', {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    year: 'numeric'
                                                })}
                                            </p>
                                        </div>
                                    )}

                                    {/* Deal End Date Card - Only show if closed */}
                                    {(lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost') && lead.deal_end_date && (
                                        <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-calendar-check text-warning mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">End Date</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-neutral-900">
                                                {new Date(lead.deal_end_date).toLocaleDateString('en-US', {
                                                    month: 'short',
                                                    day: 'numeric',
                                                    year: 'numeric'
                                                })}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Lead Details - Show if there's lead details data OR if editing */}
                        {(isEditing || lead.lead_source || lead.priority || lead.currency || lead.website || lead.web_page || lead.created_at) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-info-circle mr-3 text-primary"></i>
                                    Lead Details
                                </h2>

                                {isEditing ? (
                                    <div className="space-y-4">
                                        {/* Lead Source - Read-only field */}
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-600 mb-1">Lead Source</label>
                                            <div className="flex items-center">
                                                <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold">
                                                    {lead.lead_source ?? '-'}
                                                </span>
                                                <span className="ml-2 text-xs text-neutral-500 flex items-center">
                                                    <i className="fas fa-lock mr-1"></i>
                                                    Read-only
                                                </span>
                                            </div>
                                        </div>

                                        {/* Form Name - Read-only field */}
                                        {lead.form_name && (
                                            <div>
                                                <label className="block text-sm font-medium text-neutral-600 mb-1">Form Name</label>
                                                <div className="flex items-center">
                                                    <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold">
                                                        {lead.form_name}
                                                    </span>
                                                    <span className="ml-2 text-xs text-neutral-500 flex items-center">
                                                        <i className="fas fa-lock mr-1"></i>
                                                        Read-only
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {/* Priority - Read-only */}
                                        <div>
                                            <label className="block text-sm font-medium text-neutral-600 mb-1">Priority</label>
                                            <div className="relative">
                                                <select
                                                    value={formData.priority ?? lead.priority ?? 'Normal'}
                                                    disabled
                                                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-neutral-100 text-neutral-600 cursor-not-allowed appearance-none"
                                                    aria-readonly="true"
                                                >
                                                    <option value="Normal">Normal</option>
                                                    <option value="High">High</option>
                                                    <option value="Urgent">Urgent</option>
                                                </select>
                                                <div className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-neutral-400">
                                                    <i className="fas fa-lock"></i>
                                                </div>
                                            </div>
                                            <p className="mt-1 text-xs text-neutral-500 flex items-center">
                                                <i className="fas fa-lock mr-1"></i>
                                                Read-only
                                            </p>
                                        </div>

                                        {/* Website / Web Page - Read-only */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-sm font-medium text-neutral-600 mb-1">Website</label>
                                                <input
                                                    type="text"
                                                    value={formData.website ?? lead.website ?? ''}
                                                    readOnly
                                                    disabled
                                                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-neutral-100 text-neutral-600 cursor-not-allowed"
                                                />
                                                <p className="mt-1 text-xs text-neutral-500 flex items-center">
                                                    <i className="fas fa-lock mr-1"></i>
                                                    Read-only
                                                </p>
                                            </div>
                                            <div>
                                                <label className="block text-sm font-medium text-neutral-600 mb-1">Web Page</label>
                                                <input
                                                    type="text"
                                                    value={formData.web_page ?? lead.web_page ?? ''}
                                                    readOnly
                                                    disabled
                                                    className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-neutral-100 text-neutral-600 cursor-not-allowed"
                                                />
                                                <p className="mt-1 text-xs text-neutral-500 flex items-center">
                                                    <i className="fas fa-lock mr-1"></i>
                                                    Read-only
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div className={`grid grid-cols-1 ${leadDetailsVisibleCount > 1 ? 'md:grid-cols-2' : ''} gap-4`}>
                                        {/* Lead Source Card */}
                                        {lead.lead_source && (
                                            <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-external-link-alt text-primary mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Lead Source</h3>
                                                </div>
                                                <Tooltip
                                                    content={lead.lead_source}
                                                    className="w-full"
                                                    maxLength={20}
                                                >
                                                    <p className="text-lg font-semibold text-neutral-900 select-none">
                                                        {lead.lead_source}
                                                    </p>
                                                </Tooltip>
                                            </div>
                                        )}

                                        {/* Form Name Card */}
                                        {lead.form_name && (
                                            <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-list-alt text-info mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Form Name</h3>
                                                </div>
                                                <Tooltip
                                                    content={lead.form_name}
                                                    className="w-full"
                                                    maxLength={30}
                                                >
                                                    <p className="text-lg font-semibold text-neutral-900 select-none">
                                                        {lead.form_name}
                                                    </p>
                                                </Tooltip>
                                            </div>
                                        )}

                                        {/* Priority Card */}
                                        {lead.priority && (
                                            <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-flag text-warning mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Priority</h3>
                                                </div>
                                                <p className="text-lg font-semibold text-neutral-900">
                                                    <span className={`px-3 py-1 rounded-full text-sm font-semibold ${lead.priority === 'High' ? 'bg-error-light text-error-dark' :
                                                        lead.priority === 'Normal' ? 'bg-warning-light text-warning-dark' :
                                                            'bg-success-light text-success-dark'
                                                        }`}>
                                                        {lead.priority}
                                                    </span>
                                                </p>
                                            </div>
                                        )}

                                        {/* Lead Date Card */}
                                        {lead.created_at && (
                                            <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-calendar text-info mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Lead Date</h3>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-lg font-semibold text-neutral-900">
                                                        {new Date(lead.created_at).toLocaleDateString('en-US', {
                                                            month: 'short',
                                                            day: 'numeric',
                                                            year: 'numeric'
                                                        })}
                                                    </p>
                                                    <p className="text-sm text-neutral-600">
                                                        {new Date(lead.created_at).toLocaleTimeString('en-US', {
                                                            hour: '2-digit',
                                                            minute: '2-digit',
                                                            hour12: true
                                                        })}
                                                    </p>
                                                </div>
                                            </div>
                                        )}

                                        {/* Website Card */}
                                        {lead.website && renderEditableCard('Website', lead.website, 'website', 'fa-globe', 'success', 'text')}

                                        {/* Web Page Card */}
                                        {lead.web_page && renderEditableCard('Web Page', lead.web_page, 'web_page', 'fa-link', 'warning', 'text')}
                                    </div>
                                )}
                            </div>
                        )}


                        {/* Site Visit - Show if deal stage is Site Visit or there's site visit data */}
                        {(lead.is_deal && (lead.deal_stage === 'Site Visit' || lead.date || lead.time || lead.project_interested || lead.number_of_visitor)) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-map-marked-alt mr-3 text-primary"></i>
                                    Site Visit
                                </h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {/* Site Visit Date Card - Editable */}
                                    <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 relative group">
                                        {editingFields.has('date') ? (
                                            <>
                                                <label className="block text-sm font-medium text-neutral-600 mb-2">Visit Date *</label>
                                                <input
                                                    type="date"
                                                    value={individualFieldValues.date || lead.date || ''}
                                                    onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, date: e.target.value }))}
                                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                                                    autoFocus
                                                />
                                                <div className="mt-2 flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => handleIndividualFieldSave('date')}
                                                        className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Save"
                                                    >
                                                        <i className="fas fa-check text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleCancelIndividualEdit('date')}
                                                        className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Cancel"
                                                    >
                                                        <i className="fas fa-times text-sm"></i>
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center mb-2">
                                                    <h3 className="text-sm font-medium text-neutral-600">Visit Date</h3>
                                                    <i className="fas fa-calendar text-primary ml-auto"></i>
                                                </div>
                                                <p className="text-lg font-semibold text-neutral-900">
                                                    {lead.date ? new Date(lead.date).toLocaleDateString('en-US', {
                                                        year: 'numeric',
                                                        month: 'long',
                                                        day: 'numeric'
                                                    }) : '-'}
                                                </p>
                                                <button
                                                    onClick={() => handleStartIndividualEdit('date')}
                                                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                                                    title="Edit"
                                                >
                                                    <i className="fas fa-edit text-sm"></i>
                                                </button>
                                            </>
                                        )}
                                    </div>

                                    {/* Site Visit Time Card - Editable */}
                                    <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 relative group">
                                        {editingFields.has('time') ? (
                                            <>
                                                <label className="block text-sm font-medium text-neutral-600 mb-2">Visit Time *</label>
                                                <select
                                                    value={individualFieldValues.time || lead.time || ''}
                                                    onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, time: e.target.value }))}
                                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                                                    style={{
                                                        backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                                        backgroundPosition: 'right 0.5rem center',
                                                        backgroundRepeat: 'no-repeat',
                                                        backgroundSize: '1.2em 1.2em'
                                                    }}
                                                    autoFocus
                                                >
                                                    <option value="">Select time</option>
                                                    {['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '12:30 PM', '01:00 PM', '01:30 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM', '06:00 PM'].map((time) => (
                                                        <option key={time} value={time}>{time}</option>
                                                    ))}
                                                </select>
                                                <div className="mt-2 flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => handleIndividualFieldSave('time')}
                                                        className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Save"
                                                    >
                                                        <i className="fas fa-check text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleCancelIndividualEdit('time')}
                                                        className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Cancel"
                                                    >
                                                        <i className="fas fa-times text-sm"></i>
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center mb-2">
                                                    <h3 className="text-sm font-medium text-neutral-600">Visit Time</h3>
                                                    <i className="fas fa-clock text-info ml-auto"></i>
                                                </div>
                                                <p className="text-lg font-semibold text-neutral-900">{lead.time || '-'}</p>
                                                <button
                                                    onClick={() => handleStartIndividualEdit('time')}
                                                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                                                    title="Edit"
                                                >
                                                    <i className="fas fa-edit text-sm"></i>
                                                </button>
                                            </>
                                        )}
                                    </div>

                                    {/* Property/Project - Editable */}
                                    <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20 relative group">
                                        {editingFields.has('project_interested') ? (
                                            <>
                                                <label className="block text-sm font-medium text-neutral-600 mb-2">Property *</label>
                                                <input
                                                    type="text"
                                                    value={individualFieldValues.project_interested || lead.project_interested || ''}
                                                    onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, project_interested: e.target.value }))}
                                                    placeholder="Enter property name"
                                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                                                    autoFocus
                                                />
                                                <div className="mt-2 flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => handleIndividualFieldSave('project_interested')}
                                                        className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Save"
                                                    >
                                                        <i className="fas fa-check text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleCancelIndividualEdit('project_interested')}
                                                        className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Cancel"
                                                    >
                                                        <i className="fas fa-times text-sm"></i>
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center mb-2">
                                                    <h3 className="text-sm font-medium text-neutral-600">Property</h3>
                                                    <i className="fas fa-building text-success ml-auto"></i>
                                                </div>
                                                <p className="text-lg font-semibold text-neutral-900">{lead.project_interested || '-'}</p>
                                                <button
                                                    onClick={() => handleStartIndividualEdit('project_interested')}
                                                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                                                    title="Edit"
                                                >
                                                    <i className="fas fa-edit text-sm"></i>
                                                </button>
                                            </>
                                        )}
                                    </div>

                                    {/* Number of Visitors Card - Editable */}
                                    <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20 relative group">
                                        {editingFields.has('number_of_visitor') ? (
                                            <>
                                                <label className="block text-sm font-medium text-neutral-600 mb-2">Number of Visitors</label>
                                                <select
                                                    value={individualFieldValues.number_of_visitor || lead.number_of_visitor?.toString() || '1'}
                                                    onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, number_of_visitor: e.target.value }))}
                                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                                                    style={{
                                                        backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                                        backgroundPosition: 'right 0.5rem center',
                                                        backgroundRepeat: 'no-repeat',
                                                        backgroundSize: '1.2em 1.2em'
                                                    }}
                                                    autoFocus
                                                >
                                                    {Array.from({ length: 10 }, (_, i) => i + 1).map((num) => (
                                                        <option key={num} value={num.toString()}>
                                                            {num} {num === 1 ? 'Person' : 'People'}
                                                        </option>
                                                    ))}
                                                </select>
                                                <div className="mt-2 flex items-center gap-1.5">
                                                    <button
                                                        onClick={() => handleIndividualFieldSave('number_of_visitor')}
                                                        className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Save"
                                                    >
                                                        <i className="fas fa-check text-sm"></i>
                                                    </button>
                                                    <button
                                                        onClick={() => handleCancelIndividualEdit('number_of_visitor')}
                                                        className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                        title="Cancel"
                                                    >
                                                        <i className="fas fa-times text-sm"></i>
                                                    </button>
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <div className="flex items-center mb-2">
                                                    <h3 className="text-sm font-medium text-neutral-600">Number of Visitors</h3>
                                                    <i className="fas fa-users text-warning ml-auto"></i>
                                                </div>
                                                <p className="text-lg font-semibold text-neutral-900">
                                                    {lead.number_of_visitor ? `${lead.number_of_visitor} ${lead.number_of_visitor === 1 ? 'visitor' : 'visitors'}` : '-'}
                                                </p>
                                                <button
                                                    onClick={() => handleStartIndividualEdit('number_of_visitor')}
                                                    className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50 cursor-pointer"
                                                    title="Edit"
                                                >
                                                    <i className="fas fa-edit text-sm"></i>
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}


                        {/* Call History - Show if there are phone numbers */}
                        {(lead.phone || lead.mobile) && (
                            <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                                <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                    <i className="fas fa-history mr-3 text-primary"></i>
                                    Call History
                                </h2>
                                <CallHistory leadId={lead.id} leadPhone={lead.phone} leadMobile={lead.mobile} />
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                /* Timeline Tab */
                <TimelineView leadId={lead.id} />
            )}

            {/* Call Modal */}
            {showCallModal && lead && (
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
                                    onClick={async () => {
                                        if (lead.phone || lead.mobile) {
                                            if (!profile?.organization_token) {
                                                alert('Organization token not found');
                                                return;
                                            }

                                            try {
                                                // Import the tataTeleAPI
                                                const { tataTeleAPI } = await import('../../lib/tata-tele-api');
                                                const { createCallTimelineEvent } = await import('../../utils/timelineUtils');

                                                // Get available agents
                                                const availableAgents = await tataTeleAPI.getAvailableAgents(profile.organization_token);

                                                if (availableAgents.length === 0) {
                                                    alert('No available agents to make the call');
                                                    return;
                                                }

                                                const agent = availableAgents[0];

                                                const result = await tataTeleAPI.initiateCall({
                                                    organizationToken: profile.organization_token,
                                                    leadId: lead.id,
                                                    phoneNumber: lead.phone || lead.mobile || '',
                                                    agentId: agent.agent_id
                                                });

                                                if (result.success) {
                                                    await Swal.fire({
                                                        title: 'Call Initiated',
                                                        text: `Call initiated successfully! Call ID: ${result.callId}`,
                                                        icon: 'success',
                                                        timer: 2000,
                                                        showConfirmButton: false
                                                    });

                                                    // Create timeline event for the call
                                                    await createCallTimelineEvent(
                                                        lead.id,
                                                        lead.phone || lead.mobile || '',
                                                        'outbound',
                                                        'initiated',
                                                        0
                                                    );

                                                    setShowCallModal(false);
                                                } else {
                                                    alert(result.message || 'Failed to initiate call');
                                                }
                                            } catch (error) {
                                                console.error('Error initiating call:', error);
                                                alert('Failed to initiate call');
                                            }
                                        }
                                    }}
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

            {/* Task Modals */}

            {showTaskListModal && lead && (
                <TaskListModal
                    isOpen={showTaskListModal}
                    onClose={() => setShowTaskListModal(false)}
                    onTaskClick={handleTaskClick}
                    leadId={lead.id}
                    status={taskListStatus}
                    title={taskListStatus === 'open' ? 'Open Tasks' : 'Closed Tasks'}
                />
            )}


            {/* Deal Conversion Modal */}
            {showConvertModal && lead && profile && (
                <DealConversionModal
                    isOpen={showConvertModal}
                    onClose={() => setShowConvertModal(false)}
                    onSuccess={async () => {
                        // Refresh the lead data
                        const { data } = await supabase
                            .from('leads')
                            .select('*')
                            .eq('id', lead.id)
                            .single()

                        if (data) {
                            setLead(data)
                        }
                    }}
                    lead={lead}
                    currentUserId={profile.id}
                />
            )}

            {/* Deal Closed Won Modal */}
            {showClosedWonModal && lead && (
                <DealClosedWonModal
                    isOpen={showClosedWonModal}
                    onClose={() => setShowClosedWonModal(false)}
                    onSuccess={async () => {
                        // Refresh the lead data
                        const { data } = await supabase
                            .from('leads')
                            .select('*')
                            .eq('id', lead.id)
                            .single()

                        if (data) {
                            setLead(data)
                        }
                    }}
                    leadId={lead.id}
                    currentDealValue={lead.deal_value}
                />
            )}

            {/* Deal Closed Lost Modal */}
            {showClosedLostModal && lead && (
                <DealClosedLostModal
                    isOpen={showClosedLostModal}
                    onClose={() => setShowClosedLostModal(false)}
                    onSuccess={async () => {
                        // Refresh the lead data
                        const { data } = await supabase
                            .from('leads')
                            .select('*')
                            .eq('id', lead.id)
                            .single()

                        if (data) {
                            setLead(data)
                        }
                    }}
                    leadId={lead.id}
                />
            )}

            {/* Status Change Modal */}
            {showStatusChangeModal && lead && pendingStatusChange && (
                <StatusChangeModal
                    isOpen={showStatusChangeModal}
                    onClose={() => {
                        setShowStatusChangeModal(false)
                        setPendingStatusChange(null)
                    }}
                    onSuccess={async () => {
                        // Refresh the lead data
                        const { data } = await supabase
                            .from('leads')
                            .select('*')
                            .eq('id', lead.id)
                            .single()

                        if (data) {
                            setLead(data)
                        }
                        setShowStatusChangeModal(false)
                        setPendingStatusChange(null)
                    }}
                    oldStatus={pendingStatusChange.oldStatus}
                    newStatus={pendingStatusChange.newStatus}
                    leadId={lead.id}
                    lead={lead}
                />
            )}

            {/* Deal Site Visit Modal */}
            {showSiteVisitModal && lead && (
                <DealSiteVisitModal
                    isOpen={showSiteVisitModal}
                    onClose={() => setShowSiteVisitModal(false)}
                    onSuccess={async () => {
                        // Refresh the lead data
                        const { data } = await supabase
                            .from('leads')
                            .select('*')
                            .eq('id', lead.id)
                            .single()

                        if (data) {
                            setLead(data)
                        }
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

            {/* Reopen Deal Modal */}
            {showReopenDealModal && lead && (
                <ReopenDealModal
                    isOpen={showReopenDealModal}
                    onClose={async () => {
                        setShowReopenDealModal(false)
                        // Refetch pending request to update button state after modal closes
                        const isDealClosedLost = lead.is_deal === true && lead.deal_stage === 'Closed Lost'
                        if (isDealClosedLost && lead.id) {
                            try {
                                const events = await timelineService.getLeadTimelineEvents(lead.id)
                                const pendingRequest = events.find(
                                    (e) => 
                                        e.lead_id === lead.id &&
                                        e.title === 'Deal Reopen Request' && 
                                        e.metadata && 
                                        typeof e.metadata === 'object' &&
                                        'request_type' in e.metadata &&
                                        e.metadata.request_type === 'reopen_deal' &&
                                        'status' in e.metadata &&
                                        e.metadata.status === 'pending'
                                )

                                if (pendingRequest && pendingRequest.metadata && typeof pendingRequest.metadata === 'object') {
                                    const metadata = pendingRequest.metadata as Record<string, unknown>
                                    setLatestReopenRequest({
                                        reason: (metadata.reason as string) || '',
                                        requested_stage: (metadata.requested_stage as string) || 'Qualified',
                                        requested_by: (metadata.requested_by as string) || 'Unknown',
                                        requested_by_id: (metadata.requested_by_id as string) || '',
                                        requested_by_role: (metadata.requested_by_role as string) || 'agent'
                                    })
                                } else {
                                    setLatestReopenRequest(null)
                                }
                            } catch (error) {
                                console.error('Error fetching pending reopen request:', error)
                                setLatestReopenRequest(null)
                            }
                        } else {
                            setLatestReopenRequest(null)
                        }
                    }}
                    onSuccess={async () => {
                        // Refresh the lead data
                        const { data } = await supabase
                            .from('leads')
                            .select('*')
                            .eq('id', lead.id)
                            .single()

                        if (data) {
                            setLead(data)
                        }
                        // Refetch pending request after deal is reopened (should be null now)
                        const isDealClosedLost = data?.is_deal === true && data?.deal_stage === 'Closed Lost'
                        if (isDealClosedLost && lead.id) {
                            try {
                                const events = await timelineService.getLeadTimelineEvents(lead.id)
                                const pendingRequest = events.find(
                                    (e) => 
                                        e.lead_id === lead.id &&
                                        e.title === 'Deal Reopen Request' && 
                                        e.metadata && 
                                        typeof e.metadata === 'object' &&
                                        'request_type' in e.metadata &&
                                        e.metadata.request_type === 'reopen_deal' &&
                                        'status' in e.metadata &&
                                        e.metadata.status === 'pending'
                                )

                                if (pendingRequest && pendingRequest.metadata && typeof pendingRequest.metadata === 'object') {
                                    const metadata = pendingRequest.metadata as Record<string, unknown>
                                    setLatestReopenRequest({
                                        reason: (metadata.reason as string) || '',
                                        requested_stage: (metadata.requested_stage as string) || 'Qualified',
                                        requested_by: (metadata.requested_by as string) || 'Unknown',
                                        requested_by_id: (metadata.requested_by_id as string) || '',
                                        requested_by_role: (metadata.requested_by_role as string) || 'agent'
                                    })
                                } else {
                                    setLatestReopenRequest(null)
                                }
                            } catch (error) {
                                console.error('Error fetching pending reopen request:', error)
                                setLatestReopenRequest(null)
                            }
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

            {/* Reassign/Assign Agent Modal */}
            {showReassignModal && lead && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
                    {/* Backdrop */}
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

                    {/* Modal Container */}
                    <div className="relative bg-white rounded-lg shadow-2xl w-full max-w-md mx-4 border border-neutral-200">
                        {/* Header */}
                        <div className="flex items-center justify-between p-6 border-b border-neutral-200 bg-gradient-to-r from-primary/5 to-primary/10">
                            <div className="flex items-center">
                                <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3 shadow-sm">
                                    <i className={`fas ${assignedUser ? 'fa-user-edit' : 'fa-user-plus'} text-white`}></i>
                                </div>
                                <div>
                                    <h2 className="text-xl font-semibold text-neutral-900">
                                        {assignedUser ? `Reassign ${lead.is_deal ? 'Deal' : 'Lead'}` : `Assign Agent to ${lead.is_deal ? 'Deal' : 'Lead'}`}
                                    </h2>
                                    <p className="text-sm text-neutral-600 mt-0.5">
                                        {assignedUser ? 'Select a new agent to reassign' : 'Select an agent to assign'}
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

                        {/* Content */}
                        <div className="p-6">
                            {/* Current Assignment Info - Only show when reassigning */}
                            {assignedUser && (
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

                            {/* Agent Selection */}
                            <div className="mb-6">
                                <label className="block text-sm font-medium text-neutral-700 mb-2">
                                    <i className="fas fa-user mr-2 text-primary"></i>
                                    {assignedUser ? 'Select New Agent *' : 'Select Agent *'}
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
                                                const user = assignableUsers.find(u => u.id === selectedId)
                                                setSelectedNewAgent(user || null)
                                            } else {
                                                setSelectedNewAgent(null)
                                            }
                                        }}
                                    >
                                        <option value="" disabled>Choose an agent...</option>
                                        {assignableUsers
                                            .filter(user => user.id !== lead.assigned_to) // Exclude currently assigned
                                            .map((user) => (
                                                <option key={user.id} value={user.id}>
                                                    {user.name} {user.email ? `(${user.email})` : ''} - {user.role === 'manager' ? 'Manager' : 'Agent'}
                                                </option>
                                            ))}
                                    </select>
                                )}

                                {/* Help Text */}
                                {assignableUsers.length > 0 && (
                                    <p className="mt-2 mb-4 text-xs text-neutral-600">
                                        <i className="fas fa-info-circle mr-1 text-primary"></i>
                                        {profile?.role === 'organization'
                                            ? 'You can reassign to any manager or agent in your organization'
                                            : 'You can reassign to any agent under your management'}
                                    </p>
                                )}

                                {/* New Agent Preview - Show when agent is selected */}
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

                        {/* Footer Actions */}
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
                                        Swal.fire({
                                            title: 'No Selection',
                                            text: 'Please select an agent to reassign to.',
                                            icon: 'warning',
                                            timer: 2000,
                                            showConfirmButton: false
                                        })
                                        return
                                    }
                                    handleReassign(selectedNewAgent.id, selectedNewAgent.name)
                                }}
                                disabled={assignableUsers.length === 0 || loadingAssignableUsers || !selectedNewAgent}
                                className="px-4 py-2.5 text-sm font-medium text-white bg-primary border border-transparent rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2 shadow-sm"
                            >
                                <i className="fas fa-check"></i>
                                {assignedUser ? 'Confirm Reassignment' : 'Assign Agent'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}