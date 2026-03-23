import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../../../../supabase/lib/supabase'
import type { Database } from '../../../../supabase/types/database.types'
import Swal from 'sweetalert2'
import { useProfile } from '../../hooks/useProfile'
import { useFeatures } from '../../hooks/useFeatures'
import TimelineView from '../../components/TimelineView'
import { createLeadUpdateTimelineEvent, createAutoTimelineEvent } from '../../utils/timelineUtils'
import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'
import { timelineService } from '../../services/timelineService'
import { QuotationExpiryService } from '../../services/quotationExpiryService.ts'
import type { ReopenRequest } from '../../components/ReopenDealModal'
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../../hooks/useNavigationGuard'
import type { NavigateOptions, To } from 'react-router-dom'
import { useFormContext } from '../../hooks/useFormContext'
import LeadProfileHeader from './LeadProfileHeader'
import LeadOwnerCard from './LeadOwnerCard'
import LeadProfileDealStages from './LeadProfileDealStages'
import LeadProfileToolbar from './LeadProfileToolbar'
import LeadProfileOverview from './LeadProfileOverview'
import LeadProfileModals from './LeadProfileModals'
import { SectionCard } from '../../components/ui/SectionCard'
import { MetricCard } from '../../components/ui/MetricCard'
import { createTaskHandlers } from './leadProfileTaskHandlers'
import { extractWhatsappDigits, sanitizeWhatsappInputDigits, buildWhatsappValue } from './leadProfileWhatsappUtils'
import { countCharacters } from './leadProfileFormatting'
import { formatDate } from '../../utils/dateFormat'
import UnitReleaseRequestModal from '../../components/UnitReleaseRequestModal'
import { unitReleaseRequestService } from '../../services/unitReleaseRequestService'
import { ProjectService } from '../../services/projectService'
import type { PlotHoldCleanupInput } from '../../types/project'
import type { LeadUnitSummary, UnitReleaseRequestWithRelations } from '../../types/unitRelease'
import { validateInputLength, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MAX_COMPANY_LENGTH, MAX_ADDRESS_LENGTH, MAX_GENERAL_TEXT_LENGTH, MAX_TITLE_LENGTH, sanitizeTitleInput } from '../../utils/inputSanitizers'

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

const LETTERS_ONLY_REGEX = /^[A-Za-z\s]+$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const POSTAL_CODE_REGEX = /^\d{6}$/
const ALPHA_ONLY_FIELDS = new Set<keyof LeadRow>(['first_name', 'last_name', 'city', 'state', 'country'])
const VALIDATED_FIELD_ORDER: Array<keyof LeadRow> = [
    'first_name',
    'last_name',
    'email',
    'secondary_email',
    'city',
    'state',
    'country',
    'postal_code'
]
const FIELD_LABELS: Record<string, string> = {
    first_name: 'First Name',
    last_name: 'Last Name',
    email: 'Email',
    secondary_email: 'Secondary Email',
    city: 'City',
    state: 'State',
    country: 'Country',
    postal_code: 'Postal Code'
}

const sanitizeAlphaInput = (value: string) => value.replace(/[^A-Za-z\s]/g, '')
const sanitizePostalInput = (value: string) => value.replace(/\D/g, '').slice(0, 6)
const sanitizeAlphaNumericInput = (value: string) => value.replace(/[^A-Za-z0-9\s,./#-]/g, '')
const sanitizeFaxInput = (value: string) => value.replace(/\D/g, '').slice(0, 15)

const validateLeadField = (fieldName: keyof LeadRow, rawValue: unknown): string | null => {
    if (!VALIDATED_FIELD_ORDER.includes(fieldName)) {
        return null
    }
    const label = FIELD_LABELS[fieldName as string] ?? 'Field'
    const value =
        typeof rawValue === 'string'
            ? rawValue.trim()
            : rawValue == null
                ? ''
                : String(rawValue).trim()

    if (!value) {
        return null
    }

    if (ALPHA_ONLY_FIELDS.has(fieldName)) {
        if (!LETTERS_ONLY_REGEX.test(value)) {
            return `${label} must contain alphabets only.`
        }
        return null
    }

    if (fieldName === 'email' || fieldName === 'secondary_email') {
        if (!EMAIL_REGEX.test(value)) {
            return `${label} must be a valid email address.`
        }
        return null
    }

    if (fieldName === 'postal_code') {
        if (!POSTAL_CODE_REGEX.test(value)) {
            return `${label} must be a 6-digit number.`
        }
        return null
    }

    return null
}

const collectLeadValidationErrors = (data: Partial<LeadRow>): string[] => {
    const errors: string[] = []
    for (const field of VALIDATED_FIELD_ORDER) {
        const error = validateLeadField(field, data[field])
        if (error) {
            errors.push(error)
        }
    }
    return errors
}

export default function LeadProfile() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const location = useLocation()
    const { data: profile } = useProfile()
    const { hasFeature } = useFeatures()
    const { setIsFormActive, setFormType, setHasUserInteracted } = useFormContext()
    const [lead, setLead] = useState<LeadRow | null>(null)
    const [assignedUser, setAssignedUser] = useState<Database['public']['Tables']['users']['Row'] | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isEditing, setIsEditing] = useState(false)
    const [formData, setFormData] = useState<Partial<LeadRow>>({})
    const [originalFormData, setOriginalFormData] = useState<Partial<LeadRow>>({})
    const [formErrors, setFormErrors] = useState<Partial<Record<keyof LeadRow, string>>>({})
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
    const hasShownAssignmentWarningRef = useRef(false)

    // Computed editing flags
    const isInlineFieldEditing = editingFields.size > 0
    const isGlobalEditing = isEditing
    const areTopActionsTemporarilyDisabled = isInlineFieldEditing || isGlobalEditing || isTimelineNoteEditing

    const hasInventoryFeature = hasFeature('inventory_management')

    // Track editing fields count - use size directly which changes when Set is modified
    const editingFieldsCount = editingFields.size
    // Create a string key from Set contents for dependency tracking
    const editingFieldsKey = Array.from(editingFields).sort().join(',')

    // Disable navbar during editing by syncing editing state with FormContext
    // This matches the same pattern used for sidebar disable in AppLayout
    useEffect(() => {
        const isAnyEditing = isEditing || editingFieldsCount > 0 || isTimelineNoteEditing

        if (isAnyEditing) {
            // Set form active for edit mode
            setFormType('edit')
            setIsFormActive(true)
        } else {
            // Clear form context when no editing is active
            // This ensures navbar is always enabled when not editing
            setIsFormActive(false)
            setFormType(null)
            setHasUserInteracted(false)
        }
    }, [isEditing, editingFieldsCount, editingFieldsKey, isTimelineNoteEditing, setIsFormActive, setFormType, setHasUserInteracted])

    // Additional safety: ensure FormContext is cleared when component is not editing
    // This prevents blur from persisting after multiple edit/cancel cycles
    useEffect(() => {
        if (!isEditing && editingFieldsCount === 0 && !isTimelineNoteEditing) {
            // Double-check that FormContext is cleared
            setIsFormActive(false)
            setFormType(null)
            setHasUserInteracted(false)
        }
    }, [isEditing, editingFieldsCount, isTimelineNoteEditing, setIsFormActive, setFormType, setHasUserInteracted])

    // Cleanup: reset form context when component unmounts or lead changes
    useEffect(() => {
        return () => {
            setIsFormActive(false)
            setFormType(null)
            setHasUserInteracted(false)
        }
    }, [id, setIsFormActive, setFormType, setHasUserInteracted])

    const showEditingInProgressWarning = useCallback(() => {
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
    }, [isTimelineNoteEditing, isInlineFieldEditing, timelineGuardMessage])

    const shouldBlockTopAction = useCallback(() => {
        if (areTopActionsTemporarilyDisabled) {
            showEditingInProgressWarning()
            return true
        }
        return false
    }, [areTopActionsTemporarilyDisabled, showEditingInProgressWarning])

    const {
        loadTaskCounts,
        handleCreateTask,
        handleOpenTasks,
        handleClosedTasks,
        handleTaskClick
    } = useMemo(() => createTaskHandlers({
        lead,
        navigate,
        shouldBlockTopAction,
        setTaskListStatus,
        setShowTaskListModal,
        setTaskCounts,
        getActiveTab: () => activeTab
    }), [lead, navigate, shouldBlockTopAction, setTaskListStatus, setShowTaskListModal, setTaskCounts, activeTab])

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
    const [showNegotiationModal, setShowNegotiationModal] = useState(false)
    const [showQualifiedModal, setShowQualifiedModal] = useState(false)
    const [showQuotationModal, setShowQuotationModal] = useState(false)

    const [unitHoldLoading, setUnitHoldLoading] = useState(false)
    const [leadUnits, setLeadUnits] = useState<LeadUnitSummary[]>([])
    const [releaseRequests, setReleaseRequests] = useState<UnitReleaseRequestWithRelations[]>([])
    const [releaseModalUnit, setReleaseModalUnit] = useState<LeadUnitSummary | null>(null)
    const [showReleaseModal, setShowReleaseModal] = useState(false)

    // Deal reassignment state
    const [showReassignModal, setShowReassignModal] = useState(false)

    // Deal reopen state
    const [showReopenDealModal, setShowReopenDealModal] = useState(false)
    const [latestReopenRequest, setLatestReopenRequest] = useState<ReopenRequest | null>(null)

    // Clear reopen request when lead changes (to avoid showing pending status from different deals)
    useEffect(() => {
        setLatestReopenRequest(null)
        // Ensure reopen modal is closed when lead changes
        setShowReopenDealModal(false)
    }, [lead?.id])

    // Fetch pending reopen request when lead loads and deal is closed lost
    // Only fetch existing requests, never create new ones automatically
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
                        const requestedById = typeof metadata.requested_by_id === 'string' ? metadata.requested_by_id : null
                        let isManagerAgentRequest = false

                        // For managers, check if the request is from one of their agents
                        if (profile?.role === 'manager' && requestedById) {
                            try {
                                const { data: managerAgents, error: agentsError } = await supabase
                                    .from('users')
                                    .select('id')
                                    .eq('parent_id', profile.id)
                                    .eq('role', 'agent')

                                if (agentsError) {
                                    console.error('Error fetching manager agents:', agentsError)
                                    setLatestReopenRequest(null)
                                    return
                                }

                                const agentIds = managerAgents?.map(agent => agent.id) || []
                                // Check if request is from one of the manager's agents
                                isManagerAgentRequest = agentIds.includes(requestedById)

                                // If not from manager's agents, don't show the request
                                if (!isManagerAgentRequest) {
                                    setLatestReopenRequest(null)
                                    return
                                }

                                // For managers, if request is from their agent, set it immediately (bypass date check)
                                // This allows managers to see that their agent has already requested
                                setLatestReopenRequest({
                                    reason: (metadata.reason as string) || '',
                                    requested_stage: (metadata.requested_stage as string) || 'Qualified',
                                    requested_by: (metadata.requested_by as string) || 'Unknown',
                                    requested_by_id: requestedById || '',
                                    requested_by_role: (metadata.requested_by_role as string) || 'agent',
                                    event_id: pendingRequest.id,
                                    metadata
                                })
                                return
                            } catch (error) {
                                console.error('Error checking manager agents:', error)
                                setLatestReopenRequest(null)
                                return
                            }
                        }

                        // For non-managers (agents/organizations), directly set the latest pending request
                        setLatestReopenRequest({
                            reason: (metadata.reason as string) || '',
                            requested_stage: (metadata.requested_stage as string) || 'Qualified',
                            requested_by: (metadata.requested_by as string) || 'Unknown',
                            requested_by_id: requestedById || '',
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
            } else {
                setLatestReopenRequest(null)
            }
        }

        fetchPendingRequest()
    }, [lead?.id, lead?.is_deal, lead?.deal_stage, lead?.deal_end_date, profile?.id, profile?.role])

    // Lead Owner Details collapse state
    const [isLeadOwnerExpanded, setIsLeadOwnerExpanded] = useState(false)

    const [assignableUsers, setAssignableUsers] = useState<{ id: string, name: string, email: string, role: string, phone?: string }[]>([])
    const [loadingAssignableUsers, setLoadingAssignableUsers] = useState(false)
    const [selectedNewAgent, setSelectedNewAgent] = useState<{ id: string, name: string, email: string, role: string, phone?: string } | null>(null)

    // Status change modal state
    const [showStatusChangeModal, setShowStatusChangeModal] = useState(false)
    const [showCallDescriptionModal, setShowCallDescriptionModal] = useState(false)
    const [pendingStatusChange, setPendingStatusChange] = useState<{
        oldStatus: string;
        newStatus: string;
        callDetails?: {
            call_status: string;
            duration: number;
            recording_url: string;
            call_id?: string;
        }
    } | null>(null)
    const [callDescriptionDetails, setCallDescriptionDetails] = useState<{
        call_status: string;
        duration: number;
        recording_url: string;
        call_id?: string;
    } | null>(null)

    // Organization statuses state
    const [organizationStatuses, setOrganizationStatuses] = useState<string[]>([])

    const refreshLead = useCallback(async () => {
        if (!id) {
            setError('Lead ID is required')
            setLead(null)
            setLoading(false)
            return
        }

        try {
            setLoading(true)
            const { data, error } = await supabase
                .from('leads')
                .select('*')
                .eq('id', id)
                .single()

            if (error) {
                setError(error.message)
                setLead(null)
                return
            }

            if (!data) {
                setError('Lead not found')
                setLead(null)
                return
            }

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
            setError(null)

            if (leadRecord.organization_id && !leadRecord.is_deal) {
                try {
                    const statuses = await OrganizationLeadStatusService.getOrganizationStatuses(leadRecord.organization_id)
                    setOrganizationStatuses(statuses)
                } catch (statusError) {
                    console.error('Error fetching organization statuses:', statusError)
                    setOrganizationStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
                }
            } else {
                setOrganizationStatuses(OrganizationLeadStatusService.LEGACY_STATUSES)
            }

            if (leadRecord.assigned_to) {
                const { data: userData, error: userError } = await supabase
                    .from('users')
                    .select('*')
                    .eq('id', leadRecord.assigned_to)
                    .single()

                if (!userError && userData) {
                    setAssignedUser(userData)
                } else {
                    setAssignedUser(null)
                }
            } else {
                setAssignedUser(null)
            }

            // Check for expired quotation (async, don't block UI)
            if (leadRecord.is_deal && leadRecord.deal_stage === 'Quotation') {
                void QuotationExpiryService.checkAndProcessExpiredQuotation(leadRecord.id).then((wasProcessed: boolean) => {
                    if (wasProcessed) {
                        // Refresh lead data to reflect released units
                        void refreshLead()
                    }
                }).catch((error: unknown) => {
                    console.error('Error checking quotation expiry:', error)
                    // Don't show error to user - just log it
                })
            }
        } catch (fetchError) {
            console.error('Failed to fetch lead data:', fetchError)
            setError('Failed to fetch lead data')
        } finally {
            setLoading(false)
        }
    }, [id])

    const plotIdsKey = JSON.stringify(lead?.plot_ids || [])
    const loadUnitHoldData = useCallback(async () => {
        if (!lead?.id || !hasInventoryFeature) {
            setLeadUnits([])
            setReleaseRequests([])
            return
        }

        const trackedUnitIds = new Set<string>()
        const currentPlotIds = JSON.parse(plotIdsKey) as string[]
        currentPlotIds.forEach(unitId => {
            if (unitId) {
                trackedUnitIds.add(unitId)
            }
        })

        if (lead.plot_id) {
            trackedUnitIds.add(lead.plot_id)
        }

        if (lead.primary_plot_id) {
            trackedUnitIds.add(lead.primary_plot_id)
        }

        try {
            setUnitHoldLoading(true)

            if (trackedUnitIds.size > 0) {
                const { data, error } = await supabase
                    .from('plots')
                    .select(`
                        id,
                        plot_number,
                        project_id,
                        status,
                        hold_by,
                        hold_valid_till,
                        projects ( name ),
                        blocks ( name )
                    `)
                    .in('id', Array.from(trackedUnitIds))

                if (error) {
                    throw error
                }

                const plotsWithRelations = (data ?? []) as {
                    id: string;
                    plot_number: string;
                    project_id: string;
                    status: string;
                    hold_by: string | null;
                    hold_valid_till: string | null;
                    projects: { name: string } | null | { name: string }[];
                    blocks: { name: string } | null | { name: string }[];
                }[]

                // Trigger lazy cleanup (only needs id, status, hold_by, hold_valid_till)
                const plotsForCleanup = plotsWithRelations as PlotHoldCleanupInput[]
                const cleanupPromises = ProjectService.cleanupExpiredHolds(plotsForCleanup)
                if (cleanupPromises.length > 0) {
                    // Wait for updates to complete to ensure UI consistency
                    await Promise.all(cleanupPromises).catch(err => console.error('Error cleaning up expired holds:', err))
                    // If any plot was modified (removed from lead), we should refresh the lead data
                    void refreshLead()
                }

                const resolveName = (relation: unknown): string | null => {
                    if (!relation) return null
                    if (Array.isArray(relation)) {
                        return relation[0]?.name ?? null
                    }
                    const rel = relation as { name?: string }
                    return rel.name ?? null
                }

                const parsedUnits: LeadUnitSummary[] = (data ?? []).map(plot => ({
                    id: plot.id,
                    plotNumber: plot.plot_number,
                    status: plot.status as LeadUnitSummary['status'],
                    holdBy: plot.hold_by,
                    holdValidTill: plot.hold_valid_till,
                    projectName: resolveName(plot.projects),
                    blockName: resolveName(plot.blocks)
                }))

                setLeadUnits(parsedUnits)
            } else {
                setLeadUnits([])
            }

            const requests = await unitReleaseRequestService.getRequestsByLead(lead.id)
            setReleaseRequests(requests)
        } catch (err) {
            console.error('Failed to load unit hold data:', err)
        } finally {
            setUnitHoldLoading(false)
        }
    }, [hasInventoryFeature, lead?.id, lead?.plot_id, plotIdsKey, lead?.primary_plot_id, refreshLead])

    useEffect(() => {
        void refreshLead()
    }, [refreshLead])

    // Listen for quotation expiry events to refresh lead data
    useEffect(() => {
        const handleQuotationExpired = (event: Event) => {
            const customEvent = event as CustomEvent<{ leadId: string; releasedUnits: string[] }>
            // Only refresh if it's for the current lead
            if (customEvent.detail.leadId === id) {
                void refreshLead()
                void loadUnitHoldData()
            }
        }

        window.addEventListener('quotationExpired', handleQuotationExpired as EventListener)
        return () => {
            window.removeEventListener('quotationExpired', handleQuotationExpired as EventListener)
        }
    }, [id, refreshLead, loadUnitHoldData])

    // Use ref to keep track of latest lead status without re-binding event listener
    const leadRef = useRef(lead)
    useEffect(() => {
        leadRef.current = lead
    }, [lead])

    // Listen for call completion events to show status change modal
    useEffect(() => {
        const handleCallCompleted = (event: Event) => {
            const customEvent = event as CustomEvent<{
                leadId: string;
                agentId: string;
                callId: string;
                callStatus: string;
                callDuration: number;
                recordingUrl?: string | null;
                hangupCause?: string;
                timestamp: string;
            }>

            console.log('📞 [LeadProfile] Received callCompleted event:', customEvent.detail)

            const currentLead = leadRef.current

            // Only process if it's for the current lead
            if (customEvent.detail.leadId === id && currentLead) {
                const hangupCause = customEvent.detail.hangupCause;
                console.log(`✅ [LeadProfile] Call completed for current lead. Cause: "${hangupCause || 'N/A'}"`)

                const callDetails = {
                    call_status: customEvent.detail.callStatus,
                    duration: customEvent.detail.callDuration,
                    recording_url: customEvent.detail.recordingUrl || '',
                    call_id: customEvent.detail.callId
                }

                // Check for successful call answer (CallerDesk usually returns "ANSWER" or "ANSWER(16-...)")
                // We trust "ANSWER" appearing in the cause as a sign of connection.
                const isAnswered = hangupCause && (hangupCause.startsWith('ANSWER') || hangupCause === 'Completed');

                if (!isAnswered) {
                    console.log(`ℹ️ [LeadProfile] Skipping popup. Hangup cause "${hangupCause}" is not a recognized answer status.`);
                    return;
                }

                // Check lead status and show appropriate modal
                // Normalize status for comparison
                const currentStatusNormalized = (currentLead.status || '').trim().toLowerCase();
                console.log(`[LeadProfile] Checking status: "${currentLead.status}" (normalized: "${currentStatusNormalized}")`);

                if (currentStatusNormalized === 'not contacted' || currentStatusNormalized === 'new' || currentStatusNormalized === 'uncontacted') {
                    // Also trigger on webhook completion as a fail-safe
                    console.log('✅ [LeadProfile] Lead status is "Not Contacted", showing status change modal via webhook')

                    setPendingStatusChange({
                        oldStatus: currentLead.status || 'Not Contacted',
                        newStatus: 'Attempted to Contact',
                        callDetails
                    })
                    setShowStatusChangeModal(true)
                } else if (currentStatusNormalized === 'attempted to contact') {
                    // Show status change modal for Attempted to Contact -> Contacted
                    console.log(`✅ [LeadProfile] Lead status is "${currentLead.status}", showing status change modal`)

                    setPendingStatusChange({
                        oldStatus: currentLead.status || '',
                        newStatus: 'Contacted',
                        callDetails
                    })

                    setShowStatusChangeModal(true)
                    console.log('✅ [LeadProfile] Status change modal opened for call completion')

                } else if (currentStatusNormalized === 'contacted' || currentStatusNormalized === 'follow up') {
                    // Lead is already "Contacted" or "Follow Up", show generic description modal
                    console.log(`✅ [LeadProfile] Lead status is "${currentLead.status}", showing call description modal`)

                    setCallDescriptionDetails(callDetails)
                    setShowCallDescriptionModal(true)
                    console.log('✅ [LeadProfile] Call description modal opened')

                } else {
                    // For any other status, don't show popup
                    console.log(`ℹ️ [LeadProfile] Lead status is "${currentLead.status}", not showing any modal`)
                }
            }
        }

        window.addEventListener('callCompleted', handleCallCompleted as EventListener)
        return () => {
            window.removeEventListener('callCompleted', handleCallCompleted as EventListener)
        }
    }, [id, setPendingStatusChange, setShowStatusChangeModal])

    // Listen for timeline event creation (specifically for calls started when lead is already Contacted)
    useEffect(() => {
        const handleTimelineEventCreated = (event: Event) => {
            const detail = (event as CustomEvent).detail;
            console.log('📅 [LeadProfile] Timeline event created:', detail);

            if (detail.leadId !== id) return;

            // Only care about calls
            if (detail.eventType === 'call' || detail.eventSubtype === 'outbound_call') {
                const currentLead = leadRef.current;
                const statusNorm = (currentLead?.status || '').trim().toLowerCase();
                const isContactedOrFollowUp = statusNorm === 'contacted' || statusNorm === 'follow up';

                // If lead is already Contacted or Follow Up, show description modal immediately so agent can type notes
                if (currentLead && isContactedOrFollowUp) {
                    console.log(`✅ [LeadProfile] New call started for "${currentLead.status}" lead. Opening description modal.`);
                    // We don't have call details yet (duration etc), but we can open the modal for notes.
                    setCallDescriptionDetails({
                        call_status: 'Initiated',
                        duration: 0,
                        recording_url: '',
                        call_id: '' // Unknown yet
                    });
                    setShowCallDescriptionModal(true);
                }
            }
        };

        window.addEventListener('timelineEventCreated', handleTimelineEventCreated as EventListener);

        return () => {
            window.removeEventListener('timelineEventCreated', handleTimelineEventCreated as EventListener);
        }
    }, [id, setShowCallDescriptionModal])

    useEffect(() => {
        if (lead?.id && hasInventoryFeature) {
            void loadUnitHoldData()
        }
    }, [lead?.id, hasInventoryFeature, loadUnitHoldData])

    const handleOpenReleaseModal = useCallback((unit: LeadUnitSummary) => {
        setReleaseModalUnit(unit)
        setShowReleaseModal(true)
    }, [])

    const handleCloseReleaseModal = useCallback(() => {
        setShowReleaseModal(false)
        setReleaseModalUnit(null)
    }, [])

    useEffect(() => {
        if (!profile || !lead) {
            return
        }

        if (profile.role !== 'agent') {
            return
        }

        if (lead.assigned_to === profile.id) {
            return
        }

        const navigateAway = () => {
            navigate('/leads')
        }

        if (hasShownAssignmentWarningRef.current) {
            navigateAway()
            return
        }

        hasShownAssignmentWarningRef.current = true

        const message = lead.assigned_to
            ? 'This lead is assigned to another agent. You do not have permission to view or convert it.'
            : 'This lead is currently unassigned. Leads must be assigned before agents can access or convert them.'

        void Swal.fire({
            title: 'Access Restricted',
            text: message,
            icon: 'warning',
            confirmButtonText: 'Go Back'
        }).then(() => {
            navigateAway()
        })
    }, [profile, lead, navigate])

    // Load task counts when lead is loaded
    useEffect(() => {
        if (lead?.id) {
            void loadTaskCounts()
        }
    }, [lead?.id, loadTaskCounts])

    // Initialize form data when lead is loaded
    useEffect(() => {
        if (lead) {
            setFormData(lead)
        }
    }, [lead])

    // Task-related handlers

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
            // Validate all fields before saving
            const validationErrors = collectLeadValidationErrors(formData)
            if (validationErrors.length > 0) {
                void Swal.fire({
                    title: 'Invalid Input',
                    html: `<ul class="text-left space-y-1">${validationErrors.map(error => `<li>${error}</li>`).join('')}</ul>`,
                    icon: 'warning',
                    confirmButtonText: 'OK',
                    confirmButtonColor: '#6366f1'
                })
                return
            }
            // Save changes
            handleSaveLead()
        } else {
            // Cancel any individual field edits when entering global edit mode
            setEditingFields(new Set())
            setIndividualFieldValues({})
            // Save original form data for comparison
            setOriginalFormData({ ...formData })
            // Clear any existing errors
            setFormErrors({})
            // Enter edit mode
            setIsEditing(true)
            // Ensure Timeline is disabled while editing
            setActiveTab('overview')
        }
    }

    const handleCancelEdit = () => {
        // Reset all editing states first
        setIsEditing(false)
        setFormData(lead || {})
        setOriginalFormData({})
        setFormErrors({})
        // Also cancel any individual field edits when global edit is cancelled
        setEditingFields(new Set())
        setIndividualFieldValues({})

        // Clear form context immediately - useEffect will also handle this
        setIsFormActive(false)
        setFormType(null)
        setHasUserInteracted(false)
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

    const guardDenyAction = useCallback(async (to?: To | number, options?: NavigateOptions) => {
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

                // Always navigate to leads list page when discarding (same behavior for browser back and page back button)
                // This ensures browser back discard goes to leads list, not just one step back
                navigate('/organization/leads?status=all', options)
                // Return true to signal that navigation was handled, so guard doesn't call window.history.back()
                return true
            }

            if (isGlobalEditing && handleCancelEditRef.current) {
                handleCancelEditRef.current()

                // Always navigate to leads list page when discarding (same behavior for browser back and page back button)
                // This ensures browser back discard goes to leads list, not just one step back
                navigate('/organization/leads?status=all', options)
                // Return true to signal that navigation was handled, so guard doesn't call window.history.back()
                return true
            }
        } catch (error) {
            console.error('Unsaved changes discard action failed:', error)
            return false
        }
        return true
    }, [editingFieldWithChanges, isGlobalEditing, isTimelineNoteEditing, navigate])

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

    // Use navigation guard to handle browser back button when editing fields

    useNavigationGuard('Please save or cancel your changes before navigating away.')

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
                        // Save changes using ref (avoids dependency on handleSaveLead in this effect)
                        if (handleSaveLeadRef.current) {
                            await handleSaveLeadRef.current()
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
                        // Discard changes using ref (avoids dependency on handleCancelEdit in this effect)
                        if (handleCancelEditRef.current) {
                            handleCancelEditRef.current()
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

    // Handle clicks outside individual editing fields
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

    // Handle individual field save
    const handleIndividualFieldSave = useCallback(async (fieldName: keyof LeadRow) => {
        if (!lead) return

        let newValueRaw = individualFieldValues[fieldName]
        // Normalize mobile and WhatsApp numbers to ensure consistent +91 prefix format
        if (fieldName === 'skype_id' || fieldName === 'mobile') {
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

        const fieldValidationError = validateLeadField(fieldName, newValue)
        if (fieldValidationError) {
            await Swal.fire({
                title: 'Invalid Input',
                text: fieldValidationError,
                icon: 'warning',
                confirmButtonText: 'OK',
                confirmButtonColor: '#6366f1'
            })
            return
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

        if (newStage === 'Negotiation' && hasInventoryFeature) {
            setShowNegotiationModal(true)
            return
        }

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

    useEffect(() => {
        const fetchAssignableUsers = async () => {
            // Only organizations, administrators, and managers can reassign
            if (!profile || (profile.role !== 'organization' && profile.role !== 'manager' && profile.role !== 'administrator')) {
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
                        .in('role', ['agent', 'independent_agent', 'channel_partner'])
                        .eq('organization_id', profile.id)
                } else if (profile.role === 'manager') {
                    // Manager can only see their own agents
                    query = query
                        .eq('role', 'agent')
                        .eq('parent_id', profile.id)
                } else if (profile.role === 'administrator') {
                    query = query
                        .in('role', ['agent', 'independent_agent', 'channel_partner'])

                    if (lead?.organization_id) {
                        query = query.eq('organization_id', lead.organization_id)
                    }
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
    }, [profile?.id, profile?.role, profile, lead?.organization_id])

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

        if (profile?.role === 'manager') {
            const { data: managedAgent, error: managedAgentError } = await supabase
                .from('users')
                .select('id')
                .eq('id', newAgentId)
                .eq('parent_id', profile.id)
                .eq('role', 'agent')
                .single()

            if (managedAgentError || !managedAgent) {
                await Swal.fire({
                    title: 'Permission Denied',
                    text: 'You can only reassign to agents under your management.',
                    icon: 'error',
                    confirmButtonText: 'OK'
                })
                setShowReassignModal(false)
                setSelectedNewAgent(null)
                return
            }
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

        // Additional validation for fields not in VALIDATED_FIELD_ORDER
        const additionalErrors: string[] = []

        // Validate street address
        if (formData.street?.trim()) {
            if (!/[A-Za-z]/.test(formData.street.trim())) {
                additionalErrors.push('Street address must include alphabetic characters')
            }
        }

        // Validate date of birth
        if (formData.date_of_birth) {
            const selectedDate = new Date(formData.date_of_birth)
            const today = new Date()
            today.setHours(23, 59, 59, 999)
            if (selectedDate > today) {
                additionalErrors.push('Date of birth cannot be in the future')
            }
        }

        // Validate phone
        if (formData.phone?.trim()) {
            const phoneValue = formData.phone.trim()
            const phoneDigits = phoneValue.replace(/\D/g, '')
            if (phoneValue.startsWith('+91')) {
                if (phoneDigits.length !== 12) {
                    additionalErrors.push('Phone number must be exactly 10 digits after +91 (e.g., +919876543210)')
                }
            } else if (phoneDigits.length < 10 || phoneDigits.length > 13) {
                additionalErrors.push('Phone number must be between 10 and 13 digits')
            }
        }

        // Validate mobile
        if (formData.mobile?.trim()) {
            const mobileDigits = extractWhatsappDigits(formData.mobile)
            if (mobileDigits.length > 0 && mobileDigits.length !== 10) {
                additionalErrors.push('Mobile number must be exactly 10 digits')
            }
        }

        // Validate website/web_page URLs
        if (formData.website?.trim()) {
            const urlPattern = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)[/]?$/
            if (!urlPattern.test(formData.website.trim()) && !formData.website.trim().startsWith('www.')) {
                additionalErrors.push('Website must be a valid URL (e.g., example.com or https://example.com)')
            }
        }

        if (formData.web_page?.trim()) {
            const urlPattern = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)[/]?$/
            if (!urlPattern.test(formData.web_page.trim()) && !formData.web_page.trim().startsWith('www.')) {
                additionalErrors.push('Web page must be a valid URL (e.g., example.com or https://example.com)')
            }
        }

        // Validate Twitter handle
        if (formData.twitter?.trim()) {
            const twitterPattern = /^@?[A-Za-z0-9_]{1,15}$/
            if (!twitterPattern.test(formData.twitter.trim())) {
                additionalErrors.push('Twitter handle must be 1-15 characters (letters, numbers, or underscore). Optional @ prefix.')
            }
        }

        const validationErrors = collectLeadValidationErrors(formData)
        const allErrors = [...validationErrors, ...additionalErrors]

        if (allErrors.length > 0) {
            await Swal.fire({
                title: 'Invalid Input',
                html: `<ul class="text-left space-y-1">${allErrors.map(error => `<li>${error}</li>`).join('')}</ul>`,
                icon: 'warning',
                confirmButtonText: 'OK',
                confirmButtonColor: '#6366f1'
            })
            return
        }

        try {
            const oldData = { ...lead }

            // Normalize WhatsApp and mobile numbers to ensure consistent +91 prefix format
            const whatsappDigits = extractWhatsappDigits(formData.skype_id ?? '')
            const normalizedWhatsapp = buildWhatsappValue(whatsappDigits)  // returns string | null

            const mobileDigits = extractWhatsappDigits(formData.mobile ?? '')
            const normalizedMobile = buildWhatsappValue(mobileDigits)  // returns string | null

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
                    mobile: normalizedMobile,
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
                    purpose_of_buying: formData.purpose_of_buying,
                    interested_in_location: formData.interested_in_location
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
            // Clear form errors on successful save
            setFormErrors({})
            setIsEditing(false)
            // Clear form context to enable navbar immediately
            setIsFormActive(false)
            setFormType(null)
            setHasUserInteracted(false)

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

        const isAlphaField = ALPHA_ONLY_FIELDS.has(fieldName)
        const isPostalField = fieldName === 'postal_code'
        const isStreetField = fieldName === 'street'
        const isFaxField = fieldName === 'fax'

        const FIELD_MAX_LENGTH: Partial<Record<keyof LeadRow, number>> = {
            first_name: MAX_NAME_LENGTH,
            last_name: MAX_NAME_LENGTH,
            title: MAX_TITLE_LENGTH,
            company: MAX_COMPANY_LENGTH,
            email: MAX_EMAIL_LENGTH,
            secondary_email: MAX_EMAIL_LENGTH,
            street: MAX_ADDRESS_LENGTH,
            city: MAX_GENERAL_TEXT_LENGTH,
            state: MAX_GENERAL_TEXT_LENGTH,
            country: MAX_GENERAL_TEXT_LENGTH,
            website: MAX_GENERAL_TEXT_LENGTH,
            web_page: MAX_GENERAL_TEXT_LENGTH,
            twitter: 15,
            postal_code: 6
        }

        const getSanitizedValue = (inputValue: string) => {
            if (isAlphaField) {
                return sanitizeAlphaInput(inputValue)
            }
            if (isPostalField) {
                return sanitizePostalInput(inputValue)
            }
            if (isStreetField) {
                return sanitizeAlphaNumericInput(inputValue)
            }
            if (isFaxField) {
                return sanitizeFaxInput(inputValue)
            }
            if (fieldName === 'title') {
                return sanitizeTitleInput(inputValue)
            }
            return inputValue
        }

        const validateField = (fieldName: keyof LeadRow, value: string): string | null => {
            const trimmedValue = value.trim()

            // Validate on blur/change for real-time feedback
            if (fieldName === 'postal_code' && trimmedValue) {
                if (!POSTAL_CODE_REGEX.test(trimmedValue)) {
                    return 'Postal Code must be exactly 6 digits'
                }
            }

            if (ALPHA_ONLY_FIELDS.has(fieldName) && trimmedValue) {
                if (!LETTERS_ONLY_REGEX.test(trimmedValue)) {
                    return `${FIELD_LABELS[fieldName as string] || 'Field'} must contain only letters`
                }
            }

            if ((fieldName === 'email' || fieldName === 'secondary_email') && trimmedValue) {
                if (!EMAIL_REGEX.test(trimmedValue)) {
                    return `${FIELD_LABELS[fieldName as string] || 'Email'} must be a valid email address`
                }
            }

            // Validate street address - must include alphabetic characters
            if (fieldName === 'street' && trimmedValue) {
                if (!/[A-Za-z]/.test(trimmedValue)) {
                    return 'Street address must include alphabetic characters'
                }
            }

            // Validate date of birth - cannot be in the future
            if (fieldName === 'date_of_birth' && trimmedValue) {
                const selectedDate = new Date(trimmedValue)
                const today = new Date()
                today.setHours(23, 59, 59, 999) // Set to end of today
                if (selectedDate > today) {
                    return 'Date of birth cannot be in the future'
                }
            }

            // Validate phone - must be valid format (10-13 digits, or 12 digits if starts with +91)
            if (fieldName === 'phone' && trimmedValue) {
                const phoneDigits = trimmedValue.replace(/\D/g, '')
                if (trimmedValue.startsWith('+91')) {
                    if (phoneDigits.length !== 12) {
                        return 'Phone number must be exactly 10 digits after +91 (e.g., +919876543210)'
                    }
                } else if (phoneDigits.length < 10 || phoneDigits.length > 13) {
                    return 'Phone number must be between 10 and 13 digits'
                }
            }

            // Validate mobile - if provided, must be exactly 10 digits after +91
            if (fieldName === 'mobile' && trimmedValue) {
                const mobileDigits = extractWhatsappDigits(trimmedValue)
                if (mobileDigits.length > 0 && mobileDigits.length !== 10) {
                    return 'Mobile number must be exactly 10 digits'
                }
            }

            // Validate website/web_page - should be valid URL format if provided
            if ((fieldName === 'website' || fieldName === 'web_page') && trimmedValue) {
                try {
                    // Allow URLs with or without protocol
                    const urlPattern = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)[/]?$/
                    if (!urlPattern.test(trimmedValue) && !trimmedValue.startsWith('www.')) {
                        return 'Please enter a valid URL (e.g., example.com or https://example.com)'
                    }
                } catch {
                    return 'Please enter a valid URL'
                }
            }

            // Validate Twitter handle - should start with @ or be valid format
            if (fieldName === 'twitter' && trimmedValue) {
                const twitterPattern = /^@?[A-Za-z0-9_]{1,15}$/
                if (!twitterPattern.test(trimmedValue)) {
                    return 'Twitter handle must be 1-15 characters (letters, numbers, or underscore). Optional @ prefix.'
                }
            }

            return null
        }

        // Global edit mode - show input field
        if (isEditing) {
            if (fieldName === 'skype_id' || fieldName === 'mobile') {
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
                                    if (formErrors[fieldName]) {
                                        setFormErrors(prev => {
                                            const newErrors = { ...prev }
                                            delete newErrors[fieldName]
                                            return newErrors
                                        })
                                    }
                                }}
                                onBlur={(e) => {
                                    const error = validateField(fieldName, buildWhatsappValue(extractWhatsappDigits(e.target.value)) || '')
                                    if (error) {
                                        setFormErrors(prev => ({ ...prev, [fieldName]: error }))
                                    } else {
                                        setFormErrors(prev => {
                                            const newErrors = { ...prev }
                                            delete newErrors[fieldName]
                                            return newErrors
                                        })
                                    }
                                }}
                                maxLength={10}
                                placeholder="9876543210"
                                title={digits}
                                className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary truncate overflow-hidden text-ellipsis whitespace-nowrap ${formErrors[fieldName]
                                    ? 'border-error focus:ring-error focus:border-error'
                                    : 'border-neutral-300'
                                    }`}
                                aria-invalid={!!formErrors[fieldName]}
                                aria-describedby={formErrors[fieldName] ? `${fieldName}-error` : undefined}
                            />
                        </div>
                        {formErrors[fieldName] && (
                            <p id={`${fieldName}-error`} className="mt-1 text-xs text-error" role="alert">
                                {formErrors[fieldName]}
                            </p>
                        )}
                        {!formErrors[fieldName] && (
                            <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
                        )}
                    </div>
                )
            }
            const fieldError = formErrors[fieldName]
            const hasError = !!fieldError

            return (
                <div>
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <input
                        type={isPostalField ? 'text' : type}
                        value={(formData[fieldName] as string) || ''}
                        onChange={(e) => {
                            let val = getSanitizedValue(e.target.value)
                            const max = isPostalField ? 6 : (FIELD_MAX_LENGTH[fieldName] ?? MAX_GENERAL_TEXT_LENGTH)
                            val = val.slice(0, max)
                            setFormData(prev => ({ ...prev, [fieldName]: val }))
                            const fieldTypeMap: Partial<Record<keyof LeadRow, 'email' | 'phone' | 'company' | 'address' | 'text' | 'title'>> = {
                                email: 'email', secondary_email: 'email', company: 'company', street: 'address', city: 'text', state: 'text', country: 'text', title: 'title', website: 'text', web_page: 'text', twitter: 'text'
                            }
                            const typeKey = fieldTypeMap[fieldName] || 'text'
                            const limitMsg = validateInputLength(val, typeKey)
                            if (limitMsg) {
                                setFormErrors(prev => ({ ...prev, [fieldName]: limitMsg }))
                                return
                            }
                            const otherError = validateField(fieldName, val)
                            if (otherError) {
                                setFormErrors(prev => ({ ...prev, [fieldName]: otherError }))
                            } else {
                                setFormErrors(prev => { const ne = { ...prev }; delete ne[fieldName]; return ne })
                            }
                        }}
                        onBlur={(e) => {
                            const error = validateField(fieldName, e.target.value)
                            if (error) {
                                setFormErrors(prev => ({ ...prev, [fieldName]: error }))
                            } else {
                                setFormErrors(prev => { const ne = { ...prev }; delete ne[fieldName]; return ne })
                            }
                        }}
                        title={(formData[fieldName] as string) || ''}
                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-primary focus:border-primary truncate overflow-hidden text-ellipsis whitespace-nowrap ${hasError
                            ? 'border-error focus:ring-error focus:border-error'
                            : 'border-neutral-300'
                            }`}
                        maxLength={isPostalField ? 6 : (FIELD_MAX_LENGTH[fieldName] ?? MAX_GENERAL_TEXT_LENGTH)}
                        inputMode={isPostalField ? 'numeric' : undefined}
                        aria-invalid={hasError}
                        aria-describedby={hasError ? `${fieldName}-error` : undefined}
                    />
                    {hasError && (
                        <p id={`${fieldName}-error`} className="mt-1 text-xs text-error" role="alert">
                            {fieldError}
                        </p>
                    )}
                    {isPostalField && !hasError && (
                        <p className="mt-1 text-xs text-neutral-500">Enter a 6-digit postal code.</p>
                    )}
                </div>
            )
        }

        // Individual edit mode - show input with save/cancel buttons in top right
        if (editingFields.has(fieldName)) {
            if (fieldName === 'skype_id' || fieldName === 'mobile') {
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
                                title={digits}
                                className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary truncate overflow-hidden text-ellipsis whitespace-nowrap"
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
                        type={isPostalField ? 'text' : type}
                        value={individualFieldValues[fieldName] || ''}
                        onChange={(e) => {
                            let val = getSanitizedValue(e.target.value)
                            const max = isPostalField ? 6 : (FIELD_MAX_LENGTH[fieldName] ?? MAX_GENERAL_TEXT_LENGTH)
                            val = val.slice(0, max)
                            setIndividualFieldValues(prev => ({ ...prev, [fieldName]: val }))
                            const fieldTypeMap: Partial<Record<keyof LeadRow, 'email' | 'phone' | 'company' | 'address' | 'text' | 'title'>> = {
                                email: 'email', secondary_email: 'email', company: 'company', street: 'address', city: 'text', state: 'text', country: 'text', title: 'title', website: 'text', web_page: 'text', twitter: 'text'
                            }
                            const typeKey = fieldTypeMap[fieldName] || 'text'
                            const limitMsg = validateInputLength(val, typeKey)
                            if (limitMsg) {
                                setFormErrors(prev => ({ ...prev, [fieldName]: limitMsg }))
                            } else {
                                const otherError = validateField(fieldName, val)
                                setFormErrors(prev => {
                                    const ne = { ...prev }
                                    if (otherError) ne[fieldName] = otherError; else delete ne[fieldName]
                                    return ne
                                })
                            }
                        }}
                        title={individualFieldValues[fieldName] || ''}
                        className={`w-full px-3 py-2 border rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary truncate overflow-hidden text-ellipsis whitespace-nowrap ${formErrors[fieldName] ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300'}`}
                        autoFocus
                        data-field-input={fieldName}
                        maxLength={isPostalField ? 6 : (FIELD_MAX_LENGTH[fieldName] ?? MAX_GENERAL_TEXT_LENGTH)}
                        inputMode={isPostalField ? 'numeric' : undefined}
                        aria-invalid={!!formErrors[fieldName]}
                        aria-describedby={formErrors[fieldName] ? `${fieldName}-error` : undefined}
                    />
                    {formErrors[fieldName] && (
                        <p id={`${fieldName}-error`} className="mt-1 text-xs text-error" role="alert">{formErrors[fieldName]}</p>
                    )}
                    {formErrors[fieldName] && (
                        <p id={`${fieldName}-error`} className="mt-1 text-xs text-error" role="alert">{formErrors[fieldName]}</p>
                    )}
                    {isPostalField && (
                        <p className="mt-1 text-xs text-neutral-500">Enter a 6-digit postal code.</p>
                    )}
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
                    <Tooltip content={value || ''} className="flex-1 min-w-0 block" maxLength={50}>
                        <p className="text-neutral-900 flex-1 min-w-0 truncate overflow-hidden text-ellipsis whitespace-nowrap">{value ?? '-'}</p>
                    </Tooltip>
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
                bg: 'bg-gradient-to-br from-success/5 to-success/10',
                border: 'border-success/20',
                text: 'text-success'
            },
            success: {
                bg: 'bg-gradient-to-br from-success/5 to-success/10',
                border: 'border-success/20',
                text: 'text-success'
            },
            info: {
                bg: 'bg-gradient-to-br from-[#edf9ef] to-success/10',
                border: 'border-success/20',
                text: 'text-success'
            },
            warning: {
                bg: 'bg-gradient-to-br from-[#f3fbf4] to-[#dcfce7]',
                border: 'border-success/20',
                text: 'text-success'
            },
            error: {
                bg: 'bg-gradient-to-br from-[#eef8ef] to-[#dcfce7]',
                border: 'border-success/20',
                text: 'text-success'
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
                const formatted = formatDate(value)
                return formatted === '--/--/----' ? value : formatted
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
            const inputValue: string = (individualFieldValues[fieldName] ?? '')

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

    const handleDeleteLead = async () => {
        if (!lead || !profile || (profile.role !== 'administrator' && profile.role !== 'organization')) return
        // demo

        const result = await Swal.fire({
            title: 'Delete Lead?',
            text: "You are about to permanently delete this lead. This action cannot be undone.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d3322f',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Yes, delete it!'
        })

        if (result.isConfirmed) {
            try {
                // Delete related records first to avoid foreign key constraints
                // 1. Delete call logs
                const { error: callLogsError } = await supabase
                    .from('call_logs')
                    .delete()
                    .eq('lead_id', lead.id)

                if (callLogsError) {
                    console.error('Error deleting call logs:', callLogsError)
                    throw new Error('Failed to delete related call logs')
                }

                // 2. Delete timeline events (and presumably cascading notes)
                const { error: timelineError } = await supabase
                    .from('timeline_events')
                    .delete()
                    .eq('lead_id', lead.id)

                if (timelineError) {
                    console.error('Error deleting timeline events:', timelineError)
                    throw new Error('Failed to delete related timeline events')
                }

                // 3. Delete tasks
                const { error: tasksError } = await supabase
                    .from('tasks')
                    .delete()
                    .eq('lead_id', lead.id)

                // Ignore task error if table doesn't have lead_id or other issue, as call_logs is the primary blocker reported
                if (tasksError) {
                    console.log('Note: Error deleting tasks (might not be linked or exist):', tasksError)
                }

                // 4. Finally delete the lead
                const { error } = await supabase
                    .from('leads')
                    .delete()
                    .eq('id', lead.id)

                if (error) {
                    throw error
                }

                await Swal.fire(
                    'Deleted!',
                    'The lead has been deleted.',
                    'success'
                )
                navigate('/leads')
            } catch (error) {
                console.error('Error deleting lead:', error)
                await Swal.fire(
                    'Error!',
                    'Failed to delete the lead.',
                    'error'
                )
            }
        }
    }

    return (
        <div className="mx-auto w-full max-w-[1480px]">
            <LeadProfileHeader
                lead={lead}
                profile={profile || null}
                assignedUser={assignedUser}
                canEditLeadStatus={canEditLeadStatus}
                organizationStatuses={organizationStatuses}
                areTopActionsTemporarilyDisabled={areTopActionsTemporarilyDisabled}
                shouldBlockTopAction={shouldBlockTopAction}
                latestReopenRequest={latestReopenRequest}
                onLatestReopenRequestChange={setLatestReopenRequest}
                onToggleReopenDealModal={setShowReopenDealModal}
                onToggleConvertModal={setShowConvertModal}
                onToggleReassignModal={setShowReassignModal}
                onBack={() => {
                    const state = location.state as { backTo?: string } | null
                    if (state?.backTo && typeof state.backTo === 'string') {
                        navigate(state.backTo)
                        return
                    }
                    navigate(-1)
                }}
                onNavigateToWhatsapp={(phoneNumber: string) => navigate(`/lead_whatsapp/${encodeURIComponent(phoneNumber)}`)}
                onInitiateStatusChange={(change: { oldStatus: string; newStatus: string }) => setPendingStatusChange(change)}
                onToggleStatusChangeModal={setShowStatusChangeModal}
                onDelete={handleDeleteLead}
            />

            {/* Lead Owner Information - Collapsible Design */}
            <LeadOwnerCard
                assignedUser={assignedUser}
                isExpanded={isLeadOwnerExpanded}
                onToggleExpanded={() => setIsLeadOwnerExpanded(!isLeadOwnerExpanded)}
                lead={lead}
                profile={profile || null}
                shouldBlockTopAction={shouldBlockTopAction}
                onOpenReassignModal={() => setShowReassignModal(true)}
                areTopActionsTemporarilyDisabled={areTopActionsTemporarilyDisabled}
            />

            <LeadProfileDealStages
                lead={lead}
                shouldBlockTopAction={shouldBlockTopAction}
                areTopActionsTemporarilyDisabled={areTopActionsTemporarilyDisabled}
                onShowClosedWonModal={setShowClosedWonModal}
                onShowClosedLostModal={setShowClosedLostModal}
                onShowSiteVisitModal={setShowSiteVisitModal}
                onShowNegotiationModal={hasInventoryFeature ? setShowNegotiationModal : undefined}
                onShowQualifiedModal={setShowQualifiedModal}
                onShowQuotationModal={hasInventoryFeature ? setShowQuotationModal : undefined}
                onStageChange={handleStageChange}
            />

            {lead?.is_deal && (
                <SectionCard
                    className="mb-4"
                    title="Deal Details"
                    subtitle="Quick summary for the active deal profile"
                    icon="fas fa-file-contract"
                >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <MetricCard
                            title="Current Stage"
                            value={lead.deal_stage || 'Qualified'}
                            icon="fas fa-chart-line"
                        />
                        <MetricCard
                            title="Deal Value"
                            value={lead.deal_value
                                ? `₹${Number(lead.deal_value).toLocaleString('en-IN', {
                                    minimumFractionDigits: 0,
                                    maximumFractionDigits: 2,
                                    useGrouping: true
                                })}`
                                : '-'}
                            icon="fas fa-indian-rupee-sign"
                        />
                        <MetricCard
                            title="Lead Source"
                            value={lead.lead_source || (lead.ad_platform === 'website' ? 'Website' : '-')}
                            icon="fas fa-bullhorn"
                            valueClassName="text-neutral-900 text-lg"
                        />
                        <MetricCard
                            title="Assigned Owner"
                            value={assignedUser?.name || 'Unassigned'}
                            icon="fas fa-user-tie"
                            valueClassName="text-neutral-900 text-lg"
                        />
                    </div>
                </SectionCard>
            )}

            {/* Tab Navigation */}
            <SectionCard className="mb-4" contentClassName="px-6 py-3">
                <div className="border-b border-[#dbe7dc]">
                    <nav className="-mb-px flex space-x-8">
                        <button
                            onClick={() => setActiveTab('overview')}
                            className={`py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'overview'
                                ? 'border-success text-success cursor-pointer'
                                : 'border-transparent text-neutral-500 hover:text-success hover:border-success/30 cursor-pointer'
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
                                ? 'border-success text-success cursor-pointer'
                                : areTopActionsTemporarilyDisabled
                                    ? 'border-transparent text-neutral-400 hover:text-neutral-500 cursor-pointer'
                                    : 'border-transparent text-neutral-500 hover:text-success hover:border-success/30 cursor-pointer'
                                }`}
                            title={areTopActionsTemporarilyDisabled ? 'Finish editing to view the timeline' : 'View timeline'}
                        >
                            <i className="fas fa-history mr-2"></i>
                            Timeline
                        </button>
                    </nav>
                </div>
            </SectionCard>

            {/* Action Toolbar - Only show if there are buttons to display */}
            {!isEditing && (
                <LeadProfileToolbar
                    lead={lead}
                    profile={profile || null}
                    activeTab={activeTab}
                    areTopActionsTemporarilyDisabled={areTopActionsTemporarilyDisabled}
                    taskCounts={taskCounts}
                    onCreateTask={handleCreateTask}
                    onShowOpenTasks={handleOpenTasks}
                    onShowClosedTasks={handleClosedTasks}
                    onEditLead={handleEditLead}
                />
            )}

            {/* Tab Content */}
            {activeTab === 'overview' ? (
                <LeadProfileOverview
                    lead={lead}
                    profile={profile || null}
                    isEditing={isEditing}
                    hasSiteVisitData={hasSiteVisitData}
                    formData={formData}
                    setFormData={setFormData}
                    editingFields={editingFields}
                    individualFieldValues={individualFieldValues}
                    setIndividualFieldValues={setIndividualFieldValues}
                    renderEditableField={renderEditableField}
                    renderEditableCard={renderEditableCard}
                    handleStartIndividualEdit={handleStartIndividualEdit}
                    handleIndividualFieldSave={handleIndividualFieldSave}
                    handleCancelIndividualEdit={handleCancelIndividualEdit}
                    handleEditLead={handleEditLead}
                    handleCancelEdit={handleCancelEdit}
                    hasInventoryFeature={hasInventoryFeature}
                    leadUnits={leadUnits}
                    unitReleaseRequests={releaseRequests}
                    unitHoldLoading={unitHoldLoading}
                    onRequestUnitRelease={handleOpenReleaseModal}
                    setPendingStatusChange={setPendingStatusChange}
                    setShowStatusChangeModal={setShowStatusChangeModal}
                />
            ) : (
                /* Timeline Tab */
                <TimelineView leadId={lead.id} />
            )}

            <LeadProfileModals
                lead={lead}
                profile={profile || null}
                onRefreshLead={refreshLead}
                showCallModal={showCallModal}
                setShowCallModal={setShowCallModal}
                showTaskListModal={showTaskListModal}
                setShowTaskListModal={setShowTaskListModal}
                taskListStatus={taskListStatus}
                handleTaskClick={handleTaskClick}
                showConvertModal={showConvertModal}
                setShowConvertModal={setShowConvertModal}
                showClosedWonModal={showClosedWonModal}
                setShowClosedWonModal={setShowClosedWonModal}
                showClosedLostModal={showClosedLostModal}
                setShowClosedLostModal={setShowClosedLostModal}
                showSiteVisitModal={showSiteVisitModal}
                setShowSiteVisitModal={setShowSiteVisitModal}
                showNegotiationModal={showNegotiationModal}
                setShowNegotiationModal={setShowNegotiationModal}
                showQualifiedModal={showQualifiedModal}
                setShowQualifiedModal={setShowQualifiedModal}
                showQuotationModal={showQuotationModal}
                setShowQuotationModal={setShowQuotationModal}
                hasInventoryFeature={hasInventoryFeature}
                showStatusChangeModal={showStatusChangeModal}
                setShowStatusChangeModal={setShowStatusChangeModal}
                pendingStatusChange={pendingStatusChange}
                setPendingStatusChange={setPendingStatusChange}
                showReopenDealModal={showReopenDealModal}
                setShowReopenDealModal={setShowReopenDealModal}
                latestReopenRequest={latestReopenRequest}
                setLatestReopenRequest={setLatestReopenRequest}
                showReassignModal={showReassignModal}
                setShowReassignModal={setShowReassignModal}
                assignableUsers={assignableUsers}
                loadingAssignableUsers={loadingAssignableUsers}
                selectedNewAgent={selectedNewAgent}
                setSelectedNewAgent={setSelectedNewAgent}
                handleReassign={handleReassign}
                assignedUser={assignedUser}
                showCallDescriptionModal={showCallDescriptionModal}
                setShowCallDescriptionModal={setShowCallDescriptionModal}
                callDescriptionDetails={callDescriptionDetails}
                setCallDescriptionDetails={setCallDescriptionDetails}
            />

            <UnitReleaseRequestModal
                isOpen={showReleaseModal}
                onClose={handleCloseReleaseModal}
                unit={releaseModalUnit}
                lead={lead}
                profile={profile || null}
                onSuccess={loadUnitHoldData}
            />
        </div>
    )
}
