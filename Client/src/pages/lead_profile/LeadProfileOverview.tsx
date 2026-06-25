import React, { useState } from 'react'
import ClickToCall from '../../components/ClickToCall'
import CallHistory from '../../components/CallHistory'
import Tooltip from '../../components/Tooltip'
import { countCharacters } from './leadProfileFormatting'
import {
    extractWhatsappDigits,
    sanitizeWhatsappInputDigits,
    buildWhatsappValue
} from './leadProfileWhatsappUtils'
import type { Database } from '../../types/db'
import type { CrmUserProfile } from '../../types/user'
import { formatDate } from '../../utils/dateFormat'
import LeadUnitHoldCard from './LeadUnitHoldCard'
import type { LeadUnitSummary, UnitReleaseRequestWithRelations } from '../../types/unitRelease'
import { PretextContent } from '../../components/PretextContent'
import { usePermissions } from '../../components/layout/permissions-context'
import { useAuthorizationAccess } from '../../components/layout/authorization-context'
import { useFeatures } from '../../hooks/useFeatures'
import { canUserClickToCallOnLead, isAssignedLeadOwner, canUserViewCallHistory } from '../../utils/crmAccess'

import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, MAX_NAME_LENGTH, MAX_GENERAL_TEXT_LENGTH } from '../../utils/inputSanitizers'

const sanitizeAlphaInput = (value: string) => sanitizeAlphabeticInput(value)
import { hasPermissionSync } from '../../utils/permissions'

/**
 * AnimatedCounter component for animating number count-up with highlight effects
 * Shows extra highlighting when value is greater than 5 with breathing animation
 */
const AnimatedCounter: React.FC<{ value: number; size?: 'small' | 'large' }> = ({ value, size = 'large' }) => {
    const [displayValue, setDisplayValue] = React.useState(0);
    const [isAnimating, setIsAnimating] = React.useState(false);
    
    // Check if value is greater than 5 for special highlighting
    const isHighValue = value > 5;
    
    React.useEffect(() => {
        setIsAnimating(true);
        let start = 0;
        const end = value;
        const duration = 1500; // 1.5 seconds animation
        const increment = end / (duration / 16); // 60fps
        
        const timer = setInterval(() => {
            start += increment;
            if (start >= end) {
                setDisplayValue(end);
                clearInterval(timer);
                // Keep highlight for a moment after animation completes
                setTimeout(() => setIsAnimating(false), 500);
            } else {
                setDisplayValue(Math.floor(start));
            }
        }, 16);
        
        return () => {
            clearInterval(timer);
            setIsAnimating(false);
        };
    }, [value]);
    
    const sizeClasses = size === 'small' 
        ? 'text-sm px-2 py-0.5' 
        : 'text-2xl px-3 py-1';
    
    // Different colors and effects based on value
    const getHighlightClasses = () => {
        if (isHighValue) {
            // Red/danger highlight for > 5 enquiries with breathing animation
            if (isAnimating) {
                return 'bg-gradient-to-r from-red-500/40 via-red-400/30 to-red-500/40 text-red-900 shadow-xl shadow-red-500/60 scale-110 border-2 border-red-400';
            }
            // Continuous breathing effect after animation
            return 'bg-red-500/20 text-red-900 hover:bg-red-500/30 shadow-md shadow-red-500/30 border-2 border-red-300';
        } else {
            // Normal warning/yellow highlight for <= 5 enquiries
            if (isAnimating) {
                return 'bg-gradient-to-r from-warning/30 via-warning/20 to-warning/30 text-warning-dark shadow-lg shadow-warning/50 scale-105';
            }
            return 'bg-warning/10 text-warning-dark hover:bg-warning/20';
        }
    };
    
    return (
        <span 
            className={`
                inline-block 
                font-bold 
                ${sizeClasses}
                rounded-lg
                transition-all 
                duration-300 
                transform 
                hover:scale-110
                ${getHighlightClasses()}
                ${isHighValue && !isAnimating ? 'animate-breathe' : ''}
                ${isAnimating ? 'animate-pulse' : ''}
            `}
            style={{
                textShadow: isAnimating 
                    ? isHighValue 
                        ? '0 0 25px rgba(239, 68, 68, 0.8), 0 0 40px rgba(239, 68, 68, 0.4)' 
                        : '0 0 20px rgba(251, 191, 36, 0.5)' 
                    : isHighValue
                        ? '0 0 15px rgba(239, 68, 68, 0.4)'
                        : 'none',
            }}
        >
            {displayValue}
        </span>
    );
};

/**
 * Overview tab content for the lead profile page.
 * Handles personal/contact cards, company/site visit sections, and the sidebar panels.
 */
export default function LeadProfileOverview({
    lead,
    profile,
    isEditing,
    hasSiteVisitData,
    formData,
    setFormData,
    editingFields,
    individualFieldValues,
    setIndividualFieldValues,
    renderEditableField,
    renderEditableCard,
    handleStartIndividualEdit,
    handleIndividualFieldSave,
    handleCancelIndividualEdit,
    handleEditLead,
    handleCancelEdit,
    hasInventoryFeature,
    leadUnits,
    unitReleaseRequests,
    unitHoldLoading,
    onRequestUnitRelease,
    setPendingStatusChange,
    setShowStatusChangeModal,
    canEditLead
}: LeadProfileOverviewProps) {
    const [firstNameError, setFirstNameError] = useState<string | null>(null)
    const [lastNameError, setLastNameError] = useState<string | null>(null)

    const handleFieldValueChange = (field: keyof LeadRow, value: string) => {
        setIndividualFieldValues(prev => ({ ...prev, [field]: value }))
    }

    const isAssignedOwner = isAssignedLeadOwner(profile, lead.assigned_to)
    const { hasPermission } = usePermissions()
    const { hasFeature } = useFeatures()
    const { can } = useAuthorizationAccess()
    const canClickToCallOnLead = canUserClickToCallOnLead(
        profile ?? null,
        lead.assigned_to,
        hasPermission,
        hasFeature,
        can
    ) && hasPermissionSync(profile || null, 'available_for_calls')
    const showCallHistory = canUserViewCallHistory(profile || null, hasPermission, hasFeature)
    // const isManager = profile?.role === 'manager'
    const isOrganization = profile?.role === 'organization'
    // const isAdministrator = profile?.role === 'administrator'

    const canEditRequirements = canEditLead && (isOrganization || isAssignedOwner)
    const sourceTrackingEntries = Array.isArray(lead.lead_source_tracking)
        ? lead.lead_source_tracking.filter((entry) => entry?.source_name)
        : []
    const leadSourceEntries = sourceTrackingEntries.length > 0
        ? sourceTrackingEntries
        : (lead.lead_source
            ? [{
                id: 0,
                lead_id: lead.id,
                source_name: lead.lead_source,
                source_count: lead.total_enquiries ?? lead.enquiry_count ?? 1,
                created_at: lead.created_at,
                updated_at: lead.created_at
            }]
            : [])
    const totalEnquiries = lead.total_enquiries ?? lead.enquiry_count ?? (leadSourceEntries.length > 0 ? 1 : 0)

    const leadDetailsVisibleCount = [
        lead.lead_source,
        totalEnquiries > 0 ? totalEnquiries : null,
        lead.subsource,
        lead.form_name,
        lead.priority,
        lead.website,
        lead.web_page,
        lead.message
    ].filter(Boolean).length

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-4">
                {(isEditing || lead.full_name || lead.salutation || lead.first_name || lead.last_name || lead.title || lead.email || lead.secondary_email || lead.phone || lead.mobile || lead.date_of_birth || lead.fax) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-user mr-3 text-primary"></i>
                            Personal Information
                        </h2>

                        {isEditing ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Salutation</label>
                                    <select
                                        value={formData?.salutation || ''}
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
                                        value={formData?.first_name || ''}
                                        maxLength={MAX_NAME_LENGTH}
                                        onChange={(e) => {
                                            const firstName = sanitizeAlphaInput(e.target.value)
                                            const error = validateNameInput(firstName)
                                            setFirstNameError(error)
                                            setFormData(prev => ({
                                                ...prev,
                                                first_name: firstName,
                                                full_name: `${firstName} ${prev.last_name || ''}`.trim()
                                            }))
                                        }}
                                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 ${firstNameError
                                            ? 'border-error focus:ring-error focus:border-error'
                                            : 'border-neutral-300 focus:ring-primary focus:border-primary'
                                            }`}
                                    />
                                    {firstNameError && (
                                        <p className="mt-1 text-xs text-error" role="alert">
                                            {firstNameError}
                                        </p>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Last Name</label>
                                    <input
                                        type="text"
                                        value={formData?.last_name || ''}
                                        maxLength={MAX_NAME_LENGTH}
                                        onChange={(e) => {
                                            const lastName = sanitizeAlphaInput(e.target.value)
                                            const error = validateNameInput(lastName)
                                            setLastNameError(error)
                                            setFormData(prev => ({
                                                ...prev,
                                                last_name: lastName,
                                                full_name: `${prev.first_name || ''} ${lastName}`.trim()
                                            }))
                                        }}
                                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 ${lastNameError
                                            ? 'border-error focus:ring-error focus:border-error'
                                            : 'border-neutral-300 focus:ring-primary focus:border-primary'
                                            }`}
                                    />
                                    {lastNameError && (
                                        <p className="mt-1 text-xs text-error" role="alert">
                                            {lastNameError}
                                        </p>
                                    )}
                                </div>
                                {renderEditableField('Title', formData?.title, 'title')}
                                {renderEditableField('Email', formData?.email, 'email', 'email')}
                                {renderEditableField('Secondary Email', formData?.secondary_email, 'secondary_email', 'email')}
                                {renderEditableField('Phone', formData?.phone || lead.phone, 'phone', 'tel')}
                                {renderEditableField('Mobile', formData?.mobile, 'mobile', 'tel')}
                                {renderEditableField('Date of Birth', formData?.date_of_birth, 'date_of_birth', 'date')}
                                {renderEditableField('Fax', formData?.fax, 'fax', 'tel')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {(lead.full_name || lead.salutation || lead.first_name || lead.last_name) && (
                                    <div className="bg-linear-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-user text-primary mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Full Name</h3>
                                        </div>
                                        <Tooltip
                                            content={lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '')}
                                            className="w-full"
                                            maxLength={30}
                                        >
                                            <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap">
                                                {lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '')}
                                            </p>
                                        </Tooltip>
                                    </div>
                                )}

                                {lead.title && renderEditableCard('Title', lead.title, 'title', 'fa-briefcase', 'info', 'text')}
                                {lead.email && renderEditableCard('Email', lead.email, 'email', 'fa-envelope', 'success', 'email')}
                                {lead.secondary_email && renderEditableCard('Secondary Email', lead.secondary_email, 'secondary_email', 'fa-envelope-open', 'warning', 'email')}
                                {lead.phone && (
                                    <div className="bg-linear-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-phone text-primary mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Phone</h3>
                                        </div>
                                        <div className="w-full min-w-0 overflow-hidden">
                                            <Tooltip content={lead.phone} className="w-full min-w-0 block" maxLength={15}>
                                                <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                                    {lead.phone}
                                                </p>
                                            </Tooltip>
                                        </div>
                                        {canClickToCallOnLead && (
                                            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-1/2 right-4 transform -translate-y-1/2">
                                                <ClickToCall
                                                    leadId={lead.id}
                                                    phoneNumber={lead.phone}
                                                    leadName={lead.full_name || lead.first_name || 'Lead'}
                                                    assignedAgentId={lead.assigned_to}
                                                    currentStatus={lead.status}
                                                    onStatusChangeInitiated={setPendingStatusChange && setShowStatusChangeModal ? (oldStatus: string, newStatus: string) => {
                                                        setPendingStatusChange({ oldStatus, newStatus });
                                                        setTimeout(() => {
                                                            setShowStatusChangeModal(true);
                                                        }, 100);
                                                    } : undefined}
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                                {lead.mobile && (
                                    <div className="bg-linear-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
                                        {editingFields.has('mobile') ? (
                                            <>
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-mobile text-info mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Mobile</h3>
                                                </div>
                                                <div className="flex rounded-lg shadow-sm">
                                                    <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                                                        +91
                                                    </span>
                                                    <input
                                                        type="tel"
                                                        value={extractWhatsappDigits(individualFieldValues.mobile ?? lead.mobile ?? '')}
                                                        onChange={(e) => {
                                                            const nextDigits = sanitizeWhatsappInputDigits(e.target.value)
                                                            handleFieldValueChange('mobile', buildWhatsappValue(nextDigits) ?? '')
                                                        }}
                                                        maxLength={10}
                                                        placeholder="9876543210"
                                                        className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-3 py-2 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
                                                        autoFocus
                                                        data-field-input="mobile"
                                                    />
                                                </div>
                                                <p className="mt-1 text-xs text-neutral-500">Enter up to 10 digits.</p>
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
                                                    <i className="fas fa-mobile text-info mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Mobile</h3>
                                                </div>
                                                <div className="w-full min-w-0 overflow-hidden">
                                                    <Tooltip content={lead.mobile} className="w-full min-w-0 block" maxLength={15}>
                                                        <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                                            {lead.mobile}
                                                        </p>
                                                    </Tooltip>
                                                </div>
                                                {canEditLead && (
                                                    <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-1/2 right-4 transform -translate-y-1/2 flex items-center gap-2">
                                                        {canClickToCallOnLead && (
                                                            <ClickToCall
                                                                leadId={lead.id}
                                                                phoneNumber={lead.mobile}
                                                                leadName={lead.full_name || lead.first_name || 'Lead'}
                                                                assignedAgentId={lead.assigned_to}
                                                                currentStatus={lead.status}
                                                                onStatusChangeInitiated={setPendingStatusChange && setShowStatusChangeModal ? (oldStatus: string, newStatus: string) => {
                                                                    setPendingStatusChange({ oldStatus, newStatus });
                                                                    setTimeout(() => {
                                                                        setShowStatusChangeModal(true);
                                                                    }, 100);
                                                                } : undefined}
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
                                                )}
                                            </>
                                        )}
                                    </div>
                                )}
                                {lead.date_of_birth && renderEditableCard('Date of Birth', lead.date_of_birth, 'date_of_birth', 'fa-birthday-cake', 'success', 'date')}
                                {lead.fax && renderEditableCard('Fax', lead.fax, 'fax', 'fa-fax', 'warning', 'tel')}
                            </div>
                        )}
                    </div>
                )}

                {lead.message && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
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
                            <div className="text-lg font-semibold text-neutral-900 wrap-break-word overflow-hidden">
                                <PretextContent text={lead.message} />
                            </div>
                        )}
                    </div>
                )}

                {(isEditing || lead.company || lead.industry) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-building mr-3 text-primary"></i>
                            Company Information
                        </h2>

                        {isEditing ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {renderEditableField('Company', formData?.company, 'company')}
                                {renderEditableField('Industry', formData?.industry, 'industry')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {lead.company && renderEditableCard('Company', lead.company, 'company', 'fa-building', 'primary', 'text')}
                                {lead.industry && renderEditableCard('Industry', lead.industry, 'industry', 'fa-industry', 'info', 'text')}
                            </div>
                        )}
                    </div>
                )}

                {(isEditing || lead.street || lead.city || lead.state || lead.postal_code || lead.country) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-map-marker-alt mr-3 text-primary"></i>
                            Address Information
                        </h2>

                        {isEditing ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="md:col-span-2">
                                    {renderEditableField('Street Address', formData?.street, 'street')}
                                </div>
                                {renderEditableField('City', formData?.city, 'city')}
                                {renderEditableField('State', formData?.state, 'state')}
                                {renderEditableField('Postal Code', formData?.postal_code, 'postal_code')}
                                {renderEditableField('Country', formData?.country, 'country')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {lead.street && (
                                    <div className="md:col-span-2 lg:col-span-3">
                                        {renderEditableCard('Street Address', lead.street, 'street', 'fa-map-marker-alt', 'primary', 'text')}
                                    </div>
                                )}
                                {lead.city && renderEditableCard('City', lead.city, 'city', 'fa-city', 'info', 'text')}
                                {lead.state && renderEditableCard('State', lead.state, 'state', 'fa-map', 'success', 'text')}
                                {lead.postal_code && renderEditableCard('Postal Code', lead.postal_code, 'postal_code', 'fa-mail-bulk', 'warning', 'text')}
                                {lead.country && renderEditableCard('Country', lead.country, 'country', 'fa-flag', 'primary', 'text')}
                            </div>
                        )}
                    </div>
                )}

                {(isEditing || lead.twitter || lead.skype_id) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-share-alt mr-3 text-primary"></i>
                            Social Media & Communication
                        </h2>

                        {isEditing ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {renderEditableField('Twitter', formData?.twitter, 'twitter')}
                                {renderEditableField('WhatsApp No.', formData?.skype_id, 'skype_id')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {lead.twitter && renderEditableCard('Twitter', lead.twitter, 'twitter', 'fab fa-twitter', 'primary', 'text')}
                                {lead.skype_id && renderEditableCard('WhatsApp No.', lead.skype_id, 'skype_id', 'fab fa-whatsapp', 'success', 'text')}
                            </div>
                        )}
                    </div>
                )}

                {(isEditing || lead.description) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4 overflow-hidden max-w-full">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center justify-between">
                            <div className="flex items-center">
                                <i className="fas fa-align-left mr-3 text-primary"></i>
                                Description
                            </div>
                            {!isEditing && !editingFields.has('description') && (isOrganization || (canEditLead && isAssignedOwner)) && (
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
                                    value={formData?.description ?? lead.description ?? ''}
                                    onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary min-h-[140px] resize-y"
                                    placeholder="Enter additional notes or details about the lead... (Minimum 20 characters)"
                                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                                />
                                <div className="mt-2 flex items-center justify-between text-sm">
                                    <span className="text-neutral-500">
                                        Character count: <span className={`font-semibold ${countCharacters(formData.description ?? lead.description ?? '') < 20 ? 'text-error' : 'text-neutral-700'}`}>
                                            {countCharacters(formData.description ?? lead.description ?? '')}
                                        </span>
                                    </span>
                                    <span className="flex items-center gap-2">
                                        {countCharacters(formData.description ?? lead.description ?? '') < 20 && countCharacters(formData.description ?? lead.description ?? '') > 0 && (
                                            <span className="text-error text-xs font-medium">Minimum 20 characters required</span>
                                        )}
                                        {validateInputLength(formData.description ?? lead.description ?? '', 'text') && (
                                            <span className="text-error text-xs font-medium">
                                                {validateInputLength(formData.description ?? lead.description ?? '', 'text')}
                                            </span>
                                        )}
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div>
                                {editingFields.has('description') ? (
                                    <div className="relative">
                                        <textarea
                                            value={individualFieldValues.description !== undefined ? (individualFieldValues.description ?? '') : (lead.description || '')}
                                            onChange={(e) => handleFieldValueChange('description', e.target.value)}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary min-h-[140px] resize-y"
                                            placeholder="Enter additional notes or details about the lead... (Minimum 20 characters)"
                                            maxLength={MAX_GENERAL_TEXT_LENGTH}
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
                                                Character count: <span className={`font-semibold ${countCharacters(individualFieldValues.description ?? lead.description ?? '') < 20 ? 'text-error' : 'text-neutral-700'}`}>
                                                    {countCharacters(individualFieldValues.description ?? lead.description ?? '')}
                                                </span>
                                            </span>
                                            <span className="flex items-center gap-2">
                                                {countCharacters(individualFieldValues.description ?? lead.description ?? '') < 20 && countCharacters(individualFieldValues.description ?? lead.description ?? '') > 0 && (
                                                    <span className="text-error text-xs font-medium">Minimum 20 characters required</span>
                                                )}
                                                {validateInputLength(individualFieldValues.description ?? lead.description ?? '', 'text') && (
                                                    <span className="text-error text-xs font-medium">
                                                        {validateInputLength(individualFieldValues.description ?? lead.description ?? '', 'text')}
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="relative overflow-hidden w-full">
                                        <div className="text-lg font-semibold text-neutral-900 wrap-break-word max-w-full">
                                            {lead.description ? (
                                                <PretextContent text={lead.description} />
                                            ) : (
                                                <span className="text-neutral-400 italic">No description available.</span>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {lead.form_data && typeof lead.form_data === 'object' && Object.keys(lead.form_data as object).length > 0 && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-file-alt mr-3 text-primary"></i>
                            Form Submission Data
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {Object.entries(lead.form_data as Record<string, unknown>).map(([key, value]) => {
                                // Skip some internal or basic info that's already shown
                                if (['first_name', 'last_name', 'full_name', 'email', 'phone', 'phone_number', 'ad_id', 'form_id', 'campaign_id', 'form_name'].includes(key.toLowerCase())) return null;
                                return (
                                    <div key={key} className="bg-neutral-50 rounded-lg p-3 border border-neutral-200">
                                        <h3 className="text-xs font-semibold text-neutral-500 uppercase tracking-wider mb-1">
                                            {key.replace(/_/g, ' ')}
                                        </h3>
                                        <p className="text-base text-neutral-900 font-medium break-all whitespace-pre-wrap">
                                            {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                                        </p>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {hasSiteVisitData && !isEditing && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-map-marker-alt mr-3 text-primary"></i>
                            Site Visit
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {lead.date && (
                                <div className="group relative">
                                    <h3 className="text-sm font-medium text-neutral-600 mb-1">Visit Date</h3>
                                    <p className="text-base text-neutral-900">
                                        {formatDate(lead.date)}
                                    </p>
                                </div>
                            )}
                            {lead.time && (
                                <div className="group relative">
                                    <h3 className="text-sm font-medium text-neutral-600 mb-1">Visit Time</h3>
                                    <p className="text-base text-neutral-900">{lead.time}</p>
                                </div>
                            )}
                            {lead.number_of_visitor && (
                                <div className="group relative">
                                    <h3 className="text-sm font-medium text-neutral-600 mb-1">Number of Visitors</h3>
                                    <p className="text-base text-neutral-900">
                                        {lead.number_of_visitor} {lead.number_of_visitor === 1 ? 'visitor' : 'visitors'}
                                    </p>
                                </div>
                            )}
                            {lead.project_interested && (
                                <div className="group relative md:col-span-2">
                                    <h3 className="text-sm font-medium text-neutral-600 mb-1">Preferred Site</h3>
                                    <p className="text-base text-neutral-900">{lead.project_interested}</p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {isEditing && (
                    <div className="flex items-center gap-4 pt-4">
                        <button
                            onClick={handleEditLead}
                            className="px-4 py-2 bg-success text-white rounded-lg hover:bg-success-dark transition-colors duration-200 flex items-center gap-2 shadow-sm cursor-pointer"
                        >
                            <i className="fas fa-save"></i>
                            Save Changes
                        </button>
                        <button
                            onClick={handleCancelEdit}
                            className="px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg hover:bg-neutral-200 transition-colors duration-200 flex items-center gap-2 cursor-pointer"
                        >
                            <i className="fas fa-times"></i>
                            Cancel
                        </button>
                    </div>
                )}
            </div>

            <div className="space-y-6">
                {hasInventoryFeature && (
                    <LeadUnitHoldCard
                        lead={lead}
                        profile={profile}
                        hasInventoryFeature={hasInventoryFeature}
                        units={leadUnits}
                        requests={unitReleaseRequests}
                        loading={unitHoldLoading}
                        onRequestRelease={onRequestUnitRelease}
                    />
                )}

                <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                    <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                        <i className="fas fa-clipboard-check mr-3 text-primary"></i>
                        Requirements
                    </h2>
                    {isEditing ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-neutral-600 mb-1">Purpose of Buying</label>
                                <select
                                    value={formData.purpose_of_buying || ''}
                                    onChange={(e) => setFormData(prev => ({ ...prev, purpose_of_buying: e.target.value }))}
                                    disabled={!canEditRequirements}
                                    className={`w-full px-3 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary ${!canEditRequirements ? 'bg-neutral-100 cursor-not-allowed' : ''}`}
                                >
                                    <option value="">Select Purpose</option>
                                    <option value="Investment">Investment</option>
                                    <option value="Self Use">Self Use</option>
                                    <option value="Resale">Resale</option>
                                    <option value="Rental Income">Rental Income</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-neutral-600 mb-1">Interested in Location</label>
                                <input
                                    type="text"
                                    value={formData.interested_in_location || ''}
                                    onChange={(e) => setFormData(prev => ({ ...prev, interested_in_location: e.target.value }))}
                                    disabled={!canEditRequirements}
                                    className={`w-full px-3 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary ${!canEditRequirements ? 'bg-neutral-100 cursor-not-allowed' : ''}`}
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-neutral-600 mb-1">Purpose of Buying</label>
                                <div className="flex items-start gap-2">
                                    <select
                                        value={
                                            editingFields.has('purpose_of_buying')
                                                ? (individualFieldValues.purpose_of_buying ?? '')
                                                : (lead.purpose_of_buying ?? '')
                                        }
                                        onFocus={() => {
                                            if (canEditRequirements && !editingFields.has('purpose_of_buying')) {
                                                handleStartIndividualEdit('purpose_of_buying')
                                            }
                                        }}
                                        onChange={(e) => {
                                            if (canEditRequirements) handleFieldValueChange('purpose_of_buying', e.target.value)
                                        }}
                                        disabled={!canEditRequirements}
                                        className={`flex-1 min-w-0 px-3 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary ${!canEditRequirements ? 'bg-neutral-100 text-neutral-600 cursor-not-allowed appearance-none' : ''}`}
                                        aria-readonly={!canEditRequirements}
                                    >
                                        <option value="">Select Purpose</option>
                                        <option value="Investment">Investment</option>
                                        <option value="Self Use">Self Use</option>
                                        <option value="Resale">Resale</option>
                                        <option value="Rental Income">Rental Income</option>
                                    </select>
                                    {canEditRequirements && editingFields.has('purpose_of_buying') && (
                                        <div className="flex items-center gap-1.5 mt-0.5 shrink-0" data-field-edit-controls="purpose_of_buying">
                                            <button
                                                onClick={() => handleIndividualFieldSave('purpose_of_buying')}
                                                className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                title="Save"
                                                data-field-save="purpose_of_buying"
                                            >
                                                <i className="fas fa-check text-sm"></i>
                                            </button>
                                            <button
                                                onClick={() => handleCancelIndividualEdit('purpose_of_buying')}
                                                className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                title="Cancel"
                                                data-field-cancel="purpose_of_buying"
                                            >
                                                <i className="fas fa-times text-sm"></i>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-neutral-600 mb-1">Interested in Location</label>
                                <div className="flex items-start gap-2">
                                    <input
                                        type="text"
                                        value={
                                            editingFields.has('interested_in_location')
                                                ? (individualFieldValues.interested_in_location ?? '')
                                                : (lead.interested_in_location ?? '')
                                        }
                                        onFocus={() => {
                                            if (canEditRequirements && !editingFields.has('interested_in_location')) {
                                                handleStartIndividualEdit('interested_in_location')
                                            }
                                        }}
                                        onChange={(e) => {
                                            if (canEditRequirements) handleFieldValueChange('interested_in_location', e.target.value)
                                        }}
                                        disabled={!canEditRequirements}
                                        readOnly={!canEditRequirements}
                                        className={`flex-1 min-w-0 px-3 py-2 border border-neutral-200 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary ${!canEditRequirements ? 'bg-neutral-100 text-neutral-600 cursor-not-allowed' : ''}`}
                                        aria-readonly={!canEditRequirements}
                                    />
                                    {canEditRequirements && editingFields.has('interested_in_location') && (
                                        <div className="flex items-center gap-1.5 mt-0.5 shrink-0" data-field-edit-controls="interested_in_location">
                                            <button
                                                onClick={() => handleIndividualFieldSave('interested_in_location')}
                                                className="px-2 py-1.5 text-success border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                title="Save"
                                                data-field-save="interested_in_location"
                                            >
                                                <i className="fas fa-check text-sm"></i>
                                            </button>
                                            <button
                                                onClick={() => handleCancelIndividualEdit('interested_in_location')}
                                                className="px-2 py-1.5 text-error border border-neutral-300 rounded hover:bg-neutral-100 transition-colors duration-200 flex items-center justify-center cursor-pointer"
                                                title="Cancel"
                                                data-field-cancel="interested_in_location"
                                            >
                                                <i className="fas fa-times text-sm"></i>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {lead.is_deal && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-handshake mr-3 text-primary"></i>
                            Deal Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {lead.deal_stage && (
                                <div className="bg-linear-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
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
                                            }`}>{lead.deal_stage}</span>
                                    </p>
                                </div>
                            )}
                            {lead.deal_value && (
                                <div className="bg-linear-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                    <div className="flex items-center mb-2">
                                        <i className="fas fa-indian-rupee-sign text-success mr-2"></i>
                                        <h3 className="text-sm font-medium text-neutral-600">Deal Value</h3>
                                    </div>
                                    <p className="text-lg font-semibold text-success flex items-center">
                                        <i className="fas fa-indian-rupee-sign text-success mr-1"></i>
                                        {Number(lead.deal_value).toLocaleString('en-IN', {
                                            minimumFractionDigits: 0,
                                            maximumFractionDigits: 2,
                                            useGrouping: true
                                        })}
                                    </p>
                                </div>
                            )}
                            {lead.deal_start_date && (
                                <div className="bg-linear-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                    <div className="flex items-center mb-2">
                                        <i className="fas fa-calendar-plus text-info mr-2"></i>
                                        <h3 className="text-sm font-medium text-neutral-600">Start Date</h3>
                                    </div>
                                    <p className="text-lg font-semibold text-neutral-900">
                                        {formatDate(lead.deal_start_date)}
                                    </p>
                                </div>
                            )}
                            {(lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost') && lead.deal_end_date && (
                                <div className="bg-linear-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                    <div className="flex items-center mb-2">
                                        <i className="fas fa-calendar-check text-warning mr-2"></i>
                                        <h3 className="text-sm font-medium text-neutral-600">End Date</h3>
                                    </div>
                                    <p className="text-lg font-semibold text-neutral-900">
                                        {formatDate(lead.deal_end_date)}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {(isEditing || lead.lead_source || lead.priority || lead.currency || lead.website || lead.web_page || lead.created_at) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-info-circle mr-3 text-primary"></i>
                            Lead Details
                        </h2>

                        {isEditing ? (
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Lead Source</label>
                                    <div className="space-y-2">
                                        <div className="flex flex-wrap gap-2">
                                            {leadSourceEntries.length > 0 ? (
                                                leadSourceEntries.map((entry) => (
                                                    <span
                                                        key={`${lead.id}-${entry.source_name}`}
                                                        className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold"
                                                    >
                                                        {entry.source_name} ({entry.source_count})
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold">
                                                    -
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-3 text-xs text-neutral-500">
                                            <span className="flex items-center gap-1">
                                                <i className="fas fa-layer-group animate-bounce" style={{ animationDuration: '2s' }}></i>
                                                <span className="font-medium">Total Enquiries:</span>
                                                <AnimatedCounter value={totalEnquiries} size="small" />
                                            </span>
                                            <span className="flex items-center">
                                                <i className="fas fa-lock mr-1"></i>
                                                Read-only
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                {lead.subsource && (
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Subsource</label>
                                        <div className="flex items-center">
                                            <span className="bg-info-light text-info-dark px-3 py-1 rounded-full text-sm font-semibold">
                                                {lead.subsource}
                                            </span>
                                            <span className="ml-2 text-xs text-neutral-500 flex items-center">
                                                <i className="fas fa-lock mr-1"></i>
                                                Read-only
                                            </span>
                                        </div>
                                    </div>
                                )}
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
                                {lead.message && (
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Message</label>
                                        <textarea
                                            value={lead.message}
                                            disabled
                                            readOnly
                                            className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-neutral-100 text-neutral-600 cursor-not-allowed min-h-[120px] whitespace-pre-line"
                                        />
                                        <p className="mt-1 text-xs text-neutral-500 flex items-center">
                                            <i className="fas fa-lock mr-1"></i>
                                            Read-only
                                        </p>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className={`grid grid-cols-1 ${leadDetailsVisibleCount > 1 ? 'md:grid-cols-2' : ''} gap-4`}>
                                {leadSourceEntries.length > 0 && (
                                    <div className="bg-linear-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-external-link-alt text-primary mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Lead Sources</h3>
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {leadSourceEntries.map((entry) => (
                                                <span
                                                    key={`${lead.id}-${entry.source_name}`}
                                                    className="inline-flex items-center rounded-full bg-primary/15 px-3 py-1 text-sm font-semibold text-primary"
                                                    title={`${entry.source_name} (${entry.source_count})`}
                                                >
                                                    {entry.source_name} ({entry.source_count})
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {totalEnquiries > 0 && (
                                    <div className={`
                                        rounded-xl p-6 border-2 shadow-lg hover:shadow-xl transition-all duration-300
                                        ${totalEnquiries > 5 
                                            ? 'bg-gradient-to-br from-red-100 via-red-50 to-red-100 border-red-400 hover:border-red-500 animate-breathe' 
                                            : 'bg-gradient-to-br from-warning/10 via-warning/5 to-warning/10 border-warning/30 hover:border-warning/50'
                                        }
                                    `}>
                                        <div className="flex items-center mb-3">
                                            <i className={`fas fa-layer-group text-xl mr-3 ${totalEnquiries > 5 ? 'text-red-600 animate-bounce' : 'text-warning animate-bounce'}`} style={{ animationDuration: totalEnquiries > 5 ? '1s' : '2s' }}></i>
                                            <h3 className={`text-base font-semibold ${totalEnquiries > 5 ? 'text-red-800' : 'text-neutral-700'}`}>
                                                Total Enquiries
                                                {totalEnquiries > 5 && <span className="ml-2 text-xs px-2 py-1 bg-red-600 text-white rounded-full animate-pulse">High!</span>}
                                            </h3>
                                        </div>
                                        <div className="flex items-center justify-center">
                                            <AnimatedCounter value={totalEnquiries} />
                                        </div>
                                    </div>
                                )}
                                {lead.subsource && (
                                    <div className="bg-linear-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-tag text-info mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Subsource</h3>
                                        </div>
                                        <Tooltip
                                            content={lead.subsource}
                                            className="w-full"
                                            maxLength={20}
                                        >
                                            <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap">
                                                {lead.subsource}
                                            </p>
                                        </Tooltip>
                                    </div>
                                )}
                                {lead.form_name && (
                                    <div className="bg-linear-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-list-alt text-info mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Form Name</h3>
                                        </div>
                                        <Tooltip
                                            content={lead.form_name}
                                            className="w-full"
                                            maxLength={30}
                                        >
                                            <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap">
                                                {lead.form_name}
                                            </p>
                                        </Tooltip>
                                    </div>
                                )}
                                {lead.priority && (
                                    <div className="bg-linear-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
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
                                {lead.created_at && (
                                    <div className="bg-linear-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-calendar text-info mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Lead Date and Time</h3>
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-lg font-semibold text-neutral-900">
                                                {formatDate(lead.created_at)}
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
                                {lead.website && (
                                    <div className="bg-linear-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-globe text-success mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Website</h3>
                                        </div>
                                        <div className="w-full min-w-0 overflow-hidden">
                                            <Tooltip content={lead.website} className="w-full min-w-0 block" maxLength={35}>
                                                <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                                    {lead.website}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    </div>
                                )}
                                {lead.web_page && (
                                    <div className="bg-linear-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-link text-warning mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Web Page</h3>
                                        </div>
                                        <div className="w-full min-w-0 overflow-hidden">
                                            <Tooltip content={lead.web_page} className="w-full min-w-0 block" maxLength={35}>
                                                <p className="text-lg font-semibold text-neutral-900 select-none truncate overflow-hidden text-ellipsis whitespace-nowrap w-full">
                                                    {lead.web_page}
                                                </p>
                                            </Tooltip>
                                        </div>
                                    </div>
                                )}
                                {lead.message && (
                                    <div className="bg-linear-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 md:col-span-2">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-comment-dots text-primary mr-2"></i>
                                            <h3 className="text-sm font-medium text-neutral-600">Message</h3>
                                        </div>
                                        <textarea
                                            value={lead.message}
                                            readOnly
                                            rows={Math.min(10, Math.max(3, Math.ceil((lead.message?.length ?? 0) / 60)))}
                                            className="w-full px-3 py-2 border border-neutral-200 rounded-lg bg-white/60 text-neutral-900 text-sm font-semibold resize-none focus:outline-none whitespace-pre-wrap leading-snug"
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {showCallHistory && (lead.phone || lead.mobile) && (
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
    )
}

type LeadRow = Database['public']['Tables']['leads']['Row'] & {
    lead_source_tracking?: Database['public']['Tables']['lead_source_tracking']['Row'][]
    total_enquiries?: number
}

type BaseLeadRow = Database['public']['Tables']['leads']['Row']

type LeadProfileOverviewProps = {
    lead: LeadRow
    profile: CrmUserProfile | null
    isEditing: boolean
    hasSiteVisitData: boolean
    formData: Partial<LeadRow>
    setFormData: React.Dispatch<React.SetStateAction<Partial<LeadRow>>>
    editingFields: Set<keyof BaseLeadRow>
    individualFieldValues: Partial<Record<keyof BaseLeadRow, string | null>>
    setIndividualFieldValues: React.Dispatch<React.SetStateAction<Partial<Record<keyof BaseLeadRow, string | null>>>>
    renderEditableField: (label: string, value: string | null | undefined, fieldName: keyof BaseLeadRow, type?: 'text' | 'email' | 'tel' | 'date') => React.ReactNode
    renderEditableCard: (
        label: string,
        value: string | null | undefined,
        fieldName: keyof BaseLeadRow,
        icon: string,
        color: 'primary' | 'success' | 'info' | 'warning' | 'error',
        type?: 'text' | 'email' | 'tel' | 'date'
    ) => React.ReactNode
    handleStartIndividualEdit: (fieldName: keyof BaseLeadRow) => void
    handleIndividualFieldSave: (fieldName: keyof BaseLeadRow) => Promise<void>
    handleCancelIndividualEdit: (fieldName: keyof BaseLeadRow) => void
    handleEditLead: () => void
    handleCancelEdit: () => void
    hasInventoryFeature: boolean
    leadUnits: LeadUnitSummary[]
    unitReleaseRequests: UnitReleaseRequestWithRelations[]
    unitHoldLoading: boolean
    onRequestUnitRelease: (unit: LeadUnitSummary) => void
    setPendingStatusChange?: React.Dispatch<React.SetStateAction<{ oldStatus: string; newStatus: string } | null>>
    setShowStatusChangeModal?: React.Dispatch<React.SetStateAction<boolean>>
    canEditLead: boolean
}
