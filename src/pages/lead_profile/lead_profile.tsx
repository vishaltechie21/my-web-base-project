import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import Swal from 'sweetalert2'
import ClickToCall from '../../components/ClickToCall'
import CallHistory from '../../components/CallHistory'
import { useProfile } from '../../hooks/useProfile'
import TimelineView from '../../components/TimelineView'
import { createWhatsAppTimelineEvent, createEmailTimelineEvent, createLeadUpdateTimelineEvent } from '../../utils/timelineUtils'
import TaskListModal from '../../components/TaskListModal'
import { TaskService } from '../../services/taskService'
import type { TaskWithDetails } from '../../types/timeline'
import DealConversionModal from '../../components/DealConversionModal'
import DealClosedWonModal from '../../components/DealClosedWonModal'
import DealClosedLostModal from '../../components/DealClosedLostModal'

// Custom Tooltip Component with Truncation
const Tooltip = ({ children, content, className = "", maxLength = 20 }: { children: React.ReactNode, content: string, className?: string, maxLength?: number }) => {
    const [isVisible, setIsVisible] = useState(false)
    
    if (!content) return <span className={className}>-</span>
    
    const shouldTruncate = content.length > maxLength
    const displayText = shouldTruncate ? content.substring(0, maxLength) + '...' : content

    return (
        <div 
            className={`relative inline-block select-none ${className}`}
            onMouseEnter={() => setIsVisible(true)}
            onMouseLeave={() => setIsVisible(false)}
        >
            <span className={shouldTruncate ? "cursor-help" : ""}>
                {displayText}
            </span>
            {isVisible && shouldTruncate && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-neutral-800 text-white text-sm rounded-lg shadow-lg z-50 max-w-md break-words">
                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-neutral-800"></div>
                    {content}
                </div>
            )}
        </div>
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
    const [activeTab, setActiveTab] = useState<'overview' | 'timeline'>('overview')
    // State for individually editing fields
    const [editingFields, setEditingFields] = useState<Set<keyof LeadRow>>(new Set())
    const [individualFieldValues, setIndividualFieldValues] = useState<Partial<Record<keyof LeadRow, string>>>({})
    const [showCallModal, setShowCallModal] = useState(false)
    
    // Task-related state
    const [showTaskListModal, setShowTaskListModal] = useState(false)
    const [taskListStatus, setTaskListStatus] = useState<'open' | 'closed'>('open')
    const [taskCounts, setTaskCounts] = useState({ open: 0, closed: 0 })
    
    // Deal conversion state
    const [showConvertModal, setShowConvertModal] = useState(false)
    
    // Deal closed modals state
    const [showClosedWonModal, setShowClosedWonModal] = useState(false)
    const [showClosedLostModal, setShowClosedLostModal] = useState(false)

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
                } else {
                    setLead(data)
                    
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
        navigate(`/activities/new?leadId=${lead?.id}`)
    }

    const handleOpenTasks = () => {
        if (lead?.id) {
            try { sessionStorage.setItem('activitiesLeadId', lead.id) } catch {}
            navigate(`/activities?leadId=${lead.id}`)
            return
        }
        setTaskListStatus('open')
        setShowTaskListModal(true)
    }

    const handleClosedTasks = () => {
        if (lead?.id) {
            try { sessionStorage.setItem('activitiesLeadId', lead.id) } catch {}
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
        switch (status) {
            case 'Qualified':
                return 'bg-success-light text-success-dark border-success-light'
            case 'Contacted':
                return 'bg-primary-100 text-primary-dark border-primary-100'
            case 'Attempted to Contact':
                return 'bg-warning-light text-warning-dark border-warning-light'
            case 'Not Contacted':
                return 'bg-neutral-50 text-neutral-700 border-neutral-200'
            default:
                return 'bg-error-light text-error-dark border-error-light'
        }
    }

    const getStatusIcon = (status: string | null) => {
        switch (status) {
            case 'Qualified':
                return 'fa-check-circle'
            case 'Contacted':
                return 'fa-phone'
            case 'Attempted to Contact':
                return 'fa-clock'
            case 'Not Contacted':
                return 'fa-user-clock'
            default:
                return 'fa-exclamation-triangle'
        }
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

    const handleEditLead = () => {
        if (isEditing) {
            // Save changes
            handleSaveLead()
        } else {
            // Cancel any individual field edits when entering global edit mode
            setEditingFields(new Set())
            setIndividualFieldValues({})
            // Enter edit mode
            setIsEditing(true)
            // Ensure Timeline is disabled while editing
            setActiveTab('overview')
        }
    }

    const handleCancelEdit = () => {
        setIsEditing(false)
        setFormData(lead || {})
        // Also cancel any individual field edits when global edit is cancelled
        setEditingFields(new Set())
        setIndividualFieldValues({})
    }

    // Handle individual field edit start
    const handleStartIndividualEdit = (fieldName: keyof LeadRow) => {
        if (!lead || isEditing) return // Don't allow individual edits when global edit is active
        if (fieldName === 'phone') return // Phone field is always non-editable
        
        const currentValue = lead[fieldName] as string | null | undefined
        setEditingFields(prev => new Set(prev).add(fieldName))
        setIndividualFieldValues(prev => ({
            ...prev,
            [fieldName]: currentValue?.toString() || ''
        }))
    }

    // Handle individual field edit cancel
    const handleCancelIndividualEdit = (fieldName: keyof LeadRow) => {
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
    }

    // Handle individual field save
    const handleIndividualFieldSave = async (fieldName: keyof LeadRow) => {
        if (!lead) return

        const newValue = individualFieldValues[fieldName]?.trim() || null
        const oldValue = lead[fieldName]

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
    }

    const handleStageChange = async (newStage: string) => {
      if (!lead) return

      try {
        const { error } = await supabase
          .from('leads')
          .update({ deal_stage: newStage })
          .eq('id', lead.id)

        if (error) throw error

        // Update local state
        setLead({ ...lead, deal_stage: newStage })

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

    const handleSaveLead = async () => {
        if (!lead) return

        try {
            // Store the old data before updating
            const oldData = { ...lead }
            
            const { error } = await supabase
                .from('leads')
                .update({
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
                    skype_id: formData.skype_id,
                    email_opt_out: formData.email_opt_out,
                    priority: formData.priority,
                    currency: formData.currency,
                    private: formData.private
                })
                .eq('id', lead.id)

            if (error) throw error

            // Update local state (preserve phone field as it's non-editable)
            setLead({ ...lead, ...formData, phone: lead.phone })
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

    // Helper function to render editable field
    const renderEditableField = (label: string, value: string | null | undefined, fieldName: keyof LeadRow, type: 'text' | 'email' | 'tel' | 'date' = 'text') => {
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
            return (
                <div className="relative">
                    <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                    <input
                        type={type}
                        value={individualFieldValues[fieldName] || ''}
                        onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, [fieldName]: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                        autoFocus
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                        <button
                            onClick={() => handleIndividualFieldSave(fieldName)}
                            className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                            title="Save"
                        >
                            <i className="fas fa-check text-sm"></i>
                        </button>
                        <button
                            onClick={() => handleCancelIndividualEdit(fieldName)}
                            className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                            title="Cancel"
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
                            className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 px-2 py-1.5 text-neutral-600 hover:text-primary rounded hover:bg-neutral-100 flex-shrink-0"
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
                <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} group hover:shadow-lg transition-all duration-200 relative`}>
                    <div className="flex items-center mb-2">
                        <i className={`fas ${icon} ${colors.text} mr-2`}></i>
                        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                    </div>
                    <Tooltip 
                        content={value || ''}
                        className="w-full"
                        maxLength={25}
                    >
                        <p className="text-lg font-semibold text-neutral-900 select-none">
                            {value ?? '-'}
                        </p>
                    </Tooltip>
                </div>
            )
        }

        // If individually editing this field, show edit form instead of card
        if (editingFields.has(fieldName)) {
            return (
                <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} relative`}>
                    <div className="flex items-center mb-2">
                        <i className={`fas ${icon} ${colors.text} mr-2`}></i>
                        <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                    </div>
                    <input
                        type={type}
                        value={individualFieldValues[fieldName] || ''}
                        onChange={(e) => setIndividualFieldValues(prev => ({ ...prev, [fieldName]: e.target.value }))}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary"
                        autoFocus
                    />
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                        <button
                            onClick={() => handleIndividualFieldSave(fieldName)}
                            className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                            title="Save"
                        >
                            <i className="fas fa-check text-sm"></i>
                        </button>
                        <button
                            onClick={() => handleCancelIndividualEdit(fieldName)}
                            className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                            title="Cancel"
                        >
                            <i className="fas fa-times text-sm"></i>
                        </button>
                    </div>
                </div>
            )
        }

        // Normal card view with edit icon on hover
        return (
            <div className={`${colors.bg} rounded-lg p-4 border ${colors.border} group hover:shadow-lg transition-all duration-200 relative`}>
                <div className="flex items-center mb-2">
                    <i className={`fas ${icon} ${colors.text} mr-2`}></i>
                    <h3 className="text-sm font-medium text-neutral-600">{label}</h3>
                </div>
                <Tooltip 
                    content={value || ''}
                    className="w-full"
                    maxLength={25}
                >
                    <p className="text-lg font-semibold text-neutral-900 select-none">
                        {value ?? '-'}
                    </p>
                </Tooltip>
                {!isEditing && (
                    <button
                        onClick={() => handleStartIndividualEdit(fieldName)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2 right-2 px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50"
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
        (lead.private !== null ? 'visible' : ''),
        lead.website,
        lead.web_page,
    ].filter(Boolean).length

    return (
        <div className="mx-auto w-full max-w-7xl">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center justify-between">
                    <div className="flex items-center">
                        <button
                            onClick={() => navigate(lead.is_deal ? '/deals' : '/leads')}
                            className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
                        >
                            <i className="fas fa-arrow-left text-xl"></i>
                        </button>
                        <div className="flex items-center">
                            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                                <i className={`fas ${lead.is_deal ? 'fa-handshake' : 'fa-user-circle'} text-white text-xl`}></i>
                            </div>
                            <div>
                                <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                                    {lead.is_deal ? 'Deal Profile' : 'Lead Profile'}
                                </h1>
                                <p className="text-neutral-600 text-lg">
                                    {lead.is_deal ? 'Deal Details & Information' : 'Lead Details & Information'}
                                </p>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        
                        <button
                            onClick={() => {
                                const phoneNumber = lead.phone || lead.mobile;
                                if (phoneNumber) {
                                    setShowCallModal(true);
                                } else {
                                    alert('No phone number available for this lead');
                                }
                            }}
                            className="whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm">
                            <i className="fas fa-phone"></i>
                            Call
                        </button>
                        <button
                            onClick={async () => {
                                const phoneNumber = lead.phone || lead.mobile;
                                if (phoneNumber) {
                                    await createWhatsAppTimelineEvent(
                                        lead.id,
                                        phoneNumber,
                                        'message_sent'
                                    );
                                    navigate(`/lead_whatsapp/${encodeURIComponent(phoneNumber)}`);
                                } else {
                                    alert('No phone number available for this lead');
                                }
                            }}
                            className="whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors duration-200 flex items-center gap-2 shadow-sm">
                            <i className="fab fa-whatsapp"></i>
                            WhatsApp
                        </button>
                        <button
                            onClick={async () => {
                                if (lead.email) {
                                    await createEmailTimelineEvent(
                                        lead.id,
                                        lead.email,
                                        'email_sent'
                                    );
                                    window.open(`mailto:${lead.email}`, '_blank');
                                } else {
                                    alert('No email address available for this lead');
                                }
                            }}
                            className="whitespace-nowrap px-4 py-2 bg-info text-white rounded-lg hover:bg-info-dark transition-colors duration-200 flex items-center gap-2 shadow-sm">
                            <i className="fas fa-envelope"></i>
                            Send Email
                        </button>
                        {!lead.is_deal && lead.status === 'Contacted' && (
                            <button
                                onClick={() => setShowConvertModal(true)}
                                className="whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors duration-200 flex items-center gap-2 shadow-sm">
                                <i className="fas fa-exchange-alt"></i>
                                Convert to Deal
                            </button>
                        )}

                        {/* Edit button placed after Convert to Deal */}
                        {!isEditing && (
                            <button
                                onClick={handleEditLead}
                                className="whitespace-nowrap px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors duration-200 flex items-center gap-2">
                                <i className="fas fa-edit"></i>
                                Edit
                            </button>
                        )}
                        <div className="relative inline-block">
                            <select
                                value={lead.status || 'Not Contacted'}
                                onChange={async (e) => {
                                    const newStatus = e.target.value;
                                    const oldStatus = lead.status;
                                    
                                    // Skip if status hasn't actually changed
                                    if (oldStatus === newStatus) {
                                        return;
                                    }
                                    
                                    try {
                                        const { error } = await supabase
                                            .from('leads')
                                            .update({ status: newStatus })
                                            .eq('id', lead.id);

                                        if (error) throw error;

                                        // Store old data for timeline event
                                        const oldData = { ...lead };
                                        
                                        // Update local state
                                        const updatedLead = { ...lead, status: newStatus };
                                        setLead(updatedLead);

                                        // Create timeline event for status change
                                        await createLeadUpdateTimelineEvent(
                                            lead.id,
                                            oldData,
                                            updatedLead
                                        );

                                        await Swal.fire({
                                            title: 'Success!',
                                            text: 'Lead status updated successfully',
                                            icon: 'success',
                                            timer: 2000,
                                            showConfirmButton: false
                                        });
                                    } catch (error) {
                                        console.error('Error updating status:', error);
                                        await Swal.fire({
                                            title: 'Error!',
                                            text: 'Failed to update status. Please try again.',
                                            icon: 'error'
                                        });
                                    }
                                }}
                                className={`appearance-none cursor-pointer pl-10 pr-10 py-2 rounded-lg text-sm font-semibold border-2 focus:outline-none focus:ring-2 focus:ring-primary hover:shadow-md transition-all duration-200 ${getStatusColor(lead.status)}`}
                                style={{
                                    backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                    backgroundPosition: 'right 0.5rem center',
                                    backgroundRepeat: 'no-repeat',
                                    backgroundSize: '1.2em 1.2em'
                                }}
                            >
                                <option value="Not Contacted">Not Contacted</option>
                                <option value="Attempted to Contact">Attempted to Contact</option>
                                <option value="Contacted">Contacted</option>
                                <option value="Unqualified">Unqualified</option>
                                <option value="Junk Lead">Junk Lead</option>
                                <option value="Lost Lead">Lost Lead</option>
                            </select>
                            <div className="absolute left-3 top-1/2 transform -translate-y-1/2 pointer-events-none">
                                <i className={`fas ${getStatusIcon(lead.status)} text-sm`}></i>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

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
                      return stages.indexOf(stage) < currentIndex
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

                    return (
                      <div key={stage} className="flex items-center">
                        <button
                          onClick={() => {
                            // Show modals for Closed Won and Closed Lost
                            if (stage === 'Closed Won') {
                              setShowClosedWonModal(true)
                            } else if (stage === 'Closed Lost') {
                              setShowClosedLostModal(true)
                            } else {
                              // For other stages, update directly
                              handleStageChange(stage)
                            }
                          }}
                          className={`px-6 py-3 rounded-lg font-semibold text-sm transition-all duration-200 whitespace-nowrap flex items-center ${
                            isActive
                              ? 'bg-primary-100 text-primary border-2 border-primary shadow-md'
                              : completed
                              ? 'bg-success/10 text-success-dark border border-success'
                              : 'bg-white text-neutral-700 border border-neutral-200 hover:bg-neutral-50'
                          }`}
                        >
                          <i className={`fas ${getStageIcon(stage)} mr-2`}></i>
                          {stage}
                          {isActive && <i className="fas fa-chevron-down ml-2 text-xs"></i>}
                        </button>
                        {index < 5 && (
                          <div className={`h-1 w-8 mx-1 rounded ${
                            completed
                              ? 'bg-success'
                              : isActive || (() => {
                                  const stages = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost']
                                  const currentIndex = stages.indexOf(lead.deal_stage || 'Qualified')
                                  return stages.indexOf(stage) === currentIndex - 1
                                })()
                              ? 'bg-primary'
                              : 'bg-neutral-200'
                          }`}></div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Tab Navigation */}
            <div className="mb-4">
                <div className="border-b border-gray-200">
                    <nav className="-mb-px flex space-x-8">
                        <button
                            onClick={() => setActiveTab('overview')}
                            className={`py-2 px-1 border-b-2 font-medium text-sm ${
                                activeTab === 'overview'
                                    ? 'border-primary text-primary'
                                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                        >
                            <i className="fas fa-user mr-2"></i>
                            Overview
                        </button>
                        <button
                            onClick={() => { if (!isEditing) setActiveTab('timeline') }}
                            disabled={isEditing}
                            className={`py-2 px-1 border-b-2 font-medium text-sm ${
                                activeTab === 'timeline'
                                    ? 'border-primary text-primary'
                                    : isEditing
                                        ? 'border-transparent text-neutral-400 cursor-not-allowed'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                            title={isEditing ? 'Timeline is disabled while editing' : 'View timeline'}
                        >
                            <i className="fas fa-history mr-2"></i>
                            Timeline
                        </button>
                    </nav>
                </div>
            </div>

            {/* Action Toolbar */}
            <div className="mb-6">
                <div className="bg-white rounded-lg shadow-sm border border-neutral-200 px-4 py-3">
                    <div className="flex items-center gap-2 overflow-x-auto">
                        {isEditing ? (
                            <>
                                <button
                                    onClick={handleEditLead}
                                    className="whitespace-nowrap px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors duration-200 flex items-center gap-2 shadow-sm">
                                    <i className="fas fa-save"></i>
                                    Save Changes
                                </button>
                                <button
                                    onClick={handleCancelEdit}
                                    className="whitespace-nowrap px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors duration-200 flex items-center gap-2">
                                    <i className="fas fa-times"></i>
                                    Cancel
                                </button>
                            </>
                        ) : (
                            <>
                                <button
                                    onClick={handleCreateTask}
                                    className="whitespace-nowrap px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer">
                                    <i className="fas fa-plus"></i>
                                    Create Task
                                </button>
                                <button
                                    onClick={handleOpenTasks}
                                    className="whitespace-nowrap px-4 py-2 bg-warning text-white rounded-lg hover:bg-warning-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer">
                                    <i className="fas fa-folder-open"></i>
                                    Open Tasks
                                    {taskCounts.open > 0 && (
                                        <span className="ml-1 bg-red-500 text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                            {taskCounts.open}
                                        </span>
                                    )}
                                </button>
                                <button
                                    onClick={handleClosedTasks}
                                    className="whitespace-nowrap px-4 py-2 bg-error text-white rounded-lg hover:bg-error-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer">
                                    <i className="fas fa-check-circle"></i>
                                    Closed Tasks
                                    {taskCounts.closed > 0 && (
                                        <span className="ml-1 bg-green-500 text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                            {taskCounts.closed}
                                        </span>
                                    )}
                                </button>
                                {/* Edit moved to top action row */}
                            </>
                        )}
                    </div>
                </div>
            </div>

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
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 group hover:shadow-lg transition-all duration-200 relative">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-phone text-primary mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Phone</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.phone}
                                                className="w-full"
                                                maxLength={15}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.phone}
                                                </p>
                                            </Tooltip>
                                            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-1/2 right-4 transform -translate-y-1/2">
                                                <ClickToCall
                                                    leadId={lead.id}
                                                    phoneNumber={lead.phone}
                                                    leadName={lead.full_name || lead.first_name || 'Lead'}
                                                    assignedAgentId={lead.assigned_to}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Mobile Card */}
                                    {lead.mobile && (
                                        <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 group hover:shadow-lg transition-all duration-200 relative">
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
                                                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                                                        <button
                                                            onClick={() => handleIndividualFieldSave('mobile')}
                                                            className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                                                            title="Save"
                                                        >
                                                            <i className="fas fa-check text-sm"></i>
                                                        </button>
                                                        <button
                                                            onClick={() => handleCancelIndividualEdit('mobile')}
                                                            className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center"
                                                            title="Cancel"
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
                                                    <Tooltip 
                                                        content={lead.mobile}
                                                        className="w-full"
                                                        maxLength={15}
                                                    >
                                                        <p className="text-lg font-semibold text-neutral-900 select-none">
                                                            {lead.mobile}
                                                        </p>
                                                    </Tooltip>
                                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-1/2 right-4 transform -translate-y-1/2 flex items-center gap-2">
                                                        <ClickToCall
                                                            leadId={lead.id}
                                                            phoneNumber={lead.mobile}
                                                            leadName={lead.full_name || lead.first_name || 'Lead'}
                                                            assignedAgentId={lead.assigned_to}
                                                        />
                                                        <button
                                                            onClick={() => handleStartIndividualEdit('mobile')}
                                                            className="px-2 py-1 text-neutral-600 hover:text-primary rounded hover:bg-white/50"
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
                                    {lead.date_of_birth && (
                                        <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-birthday-cake text-success mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Date of Birth</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-neutral-900">
                                                {new Date(lead.date_of_birth).toLocaleDateString('en-US', {
                                                    year: 'numeric',
                                                    month: 'long',
                                                    day: 'numeric'
                                                })}
                                            </p>
                                        </div>
                                    )}

                                    {/* Fax Card */}
                                    {lead.fax && (
                                        <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-fax text-warning mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Fax</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.fax}
                                                className="w-full"
                                                maxLength={15}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.fax}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Message - standalone container directly after Address Information */}
                    {(isEditing || lead.message) && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                            <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-comment-dots mr-3 text-primary"></i>
                                Message
                            </h2>
                            {isEditing ? (
                                <div>
                                    <textarea
                                        value={(formData.message as string) || lead.message || ''}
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
                                    {lead.company && (
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-building text-primary mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Company</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.company}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.company}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* Industry Card */}
                                    {lead.industry && (
                                        <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-industry text-info mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Industry</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.industry}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.industry}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Assigned Agent Information - Show if lead has assigned user */}
                    {assignedUser && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                            <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-user-tie mr-3 text-primary"></i>
                                Assigned Agent
                            </h2>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {/* Lead Owner Card */}
                                {assignedUser.name && (
                                    <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-user text-primary mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Lead Owner</h3>
                                        </div>
                                        <Tooltip 
                                            content={assignedUser.name}
                                            className="w-full"
                                            maxLength={20}
                                        >
                                            <p className="text-lg font-semibold text-neutral-900 select-none">
                                                {assignedUser.name}
                                            </p>
                                        </Tooltip>
                                    </div>
                                )}

                                {/* Agent Email Card */}
                                {assignedUser.email && (
                                    <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-envelope text-info mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Email</h3>
                                        </div>
                                        <div className="w-full overflow-hidden">
                                            <p className="text-lg font-semibold truncate">
                                                <a 
                                                    href={`mailto:${assignedUser.email}`}
                                                    className="text-info hover:text-info-dark hover:underline cursor-pointer"
                                                    title={assignedUser.email}
                                                >
                                                    {assignedUser.email}
                                                </a>
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {/* Agent Phone Card */}
                                {assignedUser.phone && (
                                    <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-phone text-success mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Phone</h3>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <p className="text-lg font-semibold text-neutral-900">
                                                {assignedUser.phone}
                                            </p>
                                            <i className="fas fa-phone-volume text-success ml-2"></i>
                                        </div>
                                    </div>
                                )}
                            </div>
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
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 md:col-span-2 lg:col-span-3">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-map-marker-alt text-primary mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Street Address</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.street}
                                                className="w-full"
                                                maxLength={30}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.street}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* City Card */}
                                    {lead.city && (
                                        <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-city text-info mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">City</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.city}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.city}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* State Card */}
                                    {lead.state && (
                                        <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-map text-success mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">State</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.state}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.state}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* Postal Code Card */}
                                    {lead.postal_code && (
                                        <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-mail-bulk text-warning mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Postal Code</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.postal_code}
                                                className="w-full"
                                                maxLength={15}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.postal_code}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* Country Card */}
                                    {lead.country && (
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-flag text-primary mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Country</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.country}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.country}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Social Media & Communication - Show if there's social media data OR if editing */}
                    {(isEditing || lead.twitter || lead.skype_id || lead.email_opt_out !== null) && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                            <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-share-alt mr-3 text-primary"></i>
                                Social Media & Communication
                            </h2>
                            
                            {isEditing ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {renderEditableField('Twitter', lead.twitter, 'twitter')}
                                    {renderEditableField('Skype ID', lead.skype_id, 'skype_id')}
                                    {/* Email Opt Out - Special handling for boolean */}
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Email Opt Out</label>
                                        <select
                                            value={formData.email_opt_out ? 'true' : 'false'}
                                            onChange={(e) => setFormData(prev => ({ ...prev, email_opt_out: e.target.value === 'true' }))}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                        >
                                            <option value="false">Subscribed</option>
                                            <option value="true">Opted Out</option>
                                        </select>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {/* Twitter Card */}
                                    {lead.twitter && (
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fab fa-twitter text-primary mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Twitter</h3>
                                            </div>
                                            <Tooltip 
                                                content={`@${lead.twitter}`}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    <a href={`https://twitter.com/${lead.twitter}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                                                        @{lead.twitter}
                                                    </a>
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* Skype ID Card */}
                                    {lead.skype_id && (
                                        <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fab fa-skype text-info mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Skype ID</h3>
                                            </div>
                                            <Tooltip 
                                                content={lead.skype_id}
                                                className="w-full"
                                                maxLength={20}
                                            >
                                                <p className="text-lg font-semibold text-neutral-900 select-none">
                                                    {lead.skype_id}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    )}

                                    {/* Email Opt Out Card */}
                                    {lead.email_opt_out !== null && (
                                        <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                            <div className="flex items-center mb-2">
                                                <i className={`fas ${lead.email_opt_out ? 'fa-times' : 'fa-check'} text-success mr-2`}></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Email Subscription</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-neutral-900">
                                                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${lead.email_opt_out ? 'bg-error-light text-error-dark' : 'bg-success-light text-success-dark'}`}>
                                                    {lead.email_opt_out ? 'Opted Out' : 'Subscribed'}
                                                </span>
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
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
                                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${
                                                lead.deal_stage === 'Qualified' ? 'bg-success-light text-success-dark border-success' :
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
                                            <i className="fas fa-dollar-sign text-success mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Deal Value</h3>
                                        </div>
                                        <p className="text-lg font-semibold text-success">
                                            ${Number(lead.deal_value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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
                    {(isEditing || lead.lead_source || lead.priority || lead.currency || lead.private !== null || lead.website || lead.web_page || lead.created_at) && (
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

                                    {/* Priority - Special handling for dropdown */}
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Priority</label>
                                        <select
                                            value={formData.priority || 'Normal'}
                                            onChange={(e) => setFormData(prev => ({ ...prev, priority: e.target.value as 'High' | 'Normal' | 'Urgent' }))}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                        >
                                            <option value="Normal">Normal</option>
                                            <option value="High">High</option>
                                            <option value="Urgent">Urgent</option>
                                        </select>
                                    </div>


                                    

                                    {/* Private - Special handling for boolean */}
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Private</label>
                                        <select
                                            value={formData.private ? 'true' : 'false'}
                                            onChange={(e) => setFormData(prev => ({ ...prev, private: e.target.value === 'true' }))}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                        >
                                            <option value="false">Public</option>
                                            <option value="true">Private</option>
                                        </select>
                                    </div>

                                    {/* Website / Web Page */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {renderEditableField('Website', lead.website, 'website', 'text')}
                                        {renderEditableField('Web Page', lead.web_page, 'web_page', 'text')}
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

                                   

                                    

                                    {/* Private Card */}
                                    {lead.private !== null && (
                                        <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                            <div className="flex items-center mb-2">
                                                <i className={`fas ${lead.private ? 'fa-lock' : 'fa-unlock'} text-primary mr-2`}></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Visibility</h3>
                                            </div>
                                            <p className="text-lg font-semibold text-neutral-900">
                                                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${lead.private ? 'bg-error-light text-error-dark' : 'bg-success-light text-success-dark'}`}>
                                                    {lead.private ? 'Private' : 'Public'}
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
                                    {lead.website && (
                                        <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-globe text-success mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Website</h3>
                                            </div>
                                            <div className="w-full overflow-hidden">
                                                <p className="text-lg font-semibold truncate">
                                                    <a 
                                                        href={lead.website.startsWith('http://') || lead.website.startsWith('https://') ? lead.website : `https://${lead.website}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-primary hover:text-primary-dark hover:underline cursor-pointer"
                                                        title={lead.website}
                                                    >
                                                        {lead.website}
                                                    </a>
                                                </p>
                                            </div>
                                        </div>
                                    )}

                                    {/* Web Page Card */}
                                    {lead.web_page && (
                                        <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                            <div className="flex items-center mb-2">
                                                <i className="fas fa-link text-warning mr-2"></i>
                                                <h3 className="text-sm font-medium text-neutral-600">Web Page</h3>
                                            </div>
                                            <div className="w-full overflow-hidden">
                                                <p className="text-lg font-semibold truncate">
                                                    <a 
                                                        href={lead.web_page.startsWith('http://') || lead.web_page.startsWith('https://') ? lead.web_page : `https://${lead.web_page}`}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-primary hover:text-primary-dark hover:underline cursor-pointer"
                                                        title={lead.web_page}
                                                    >
                                                        {lead.web_page}
                                                    </a>
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}


                    {/* Site Visit - Only show if there's site visit data */}
                    {(lead.date || lead.time || lead.number_of_visitor) && (
                        <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                            <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-map-marked-alt mr-3 text-primary"></i>
                                Site Visit
                            </h2>
                            <div className="space-y-4">
                                {/* Site Visit Date Card */}
                                {lead.date && (
                                    <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                        <div className="flex items-center mb-2">
                                            <h3 className="text-sm font-medium text-neutral-600">Visit Date</h3>
                                            <i className="fas fa-calendar text-primary"></i>
                                        </div>
                                        <p className="text-lg font-semibold text-neutral-900">
                                            {new Date(lead.date).toLocaleDateString('en-US', {
                                                year: 'numeric',
                                                month: 'long',
                                                day: 'numeric'
                                            })}
                                        </p>
                                    </div>
                                )}

                                {/* Site Visit Time Card */}
                                {lead.time && (
                                    <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                        <div className="flex items-center mb-2">
                                            <h3 className="text-sm font-medium text-neutral-600">Visit Time</h3>
                                            <i className="fas fa-clock text-info"></i>
                                        </div>
                                        <p className="text-lg font-semibold text-neutral-900">{lead.time}</p>
                                    </div>
                                )}

                                {/* Number of Visitors Card */}
                                {lead.number_of_visitor && (
                                    <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                        <div className="flex items-center mb-2">
                                            <h3 className="text-sm font-medium text-neutral-600">Number of Visitors</h3>
                                            <i className="fas fa-users text-success"></i>
                                        </div>
                                        <p className="text-lg font-semibold text-neutral-900">
                                            {lead.number_of_visitor} {lead.number_of_visitor === 1 ? 'visitor' : 'visitors'}
                                        </p>
                                    </div>
                                )}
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
                                className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-2 hover:bg-neutral-100 rounded-lg"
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
                                    className="px-6 py-2 text-sm font-medium text-neutral-700 bg-neutral-100 border border-neutral-300 rounded-lg hover:bg-neutral-200 focus:outline-none focus:ring-2 focus:ring-neutral-500 transition-colors duration-200"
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
                                    className="px-6 py-2 text-sm font-medium text-white bg-success border border-transparent rounded-lg hover:bg-success-dark focus:outline-none focus:ring-2 focus:ring-success transition-colors duration-200 flex items-center"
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
        </div>
    )
}