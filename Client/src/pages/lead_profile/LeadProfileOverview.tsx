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

import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, MAX_NAME_LENGTH, MAX_GENERAL_TEXT_LENGTH } from '../../utils/inputSanitizers'

const sanitizeAlphaInput = (value: string) => sanitizeAlphabeticInput(value)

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

    const isAgent = profile?.role === 'agent'
    // const isManager = profile?.role === 'manager'
    // const isOrganization = profile?.role === 'organization'
    // const isAdministrator = profile?.role === 'administrator'

    const canEditRequirements = isAgent

    const leadDetailsVisibleCount = [
        lead.lead_source,
        lead.subsource,
        lead.form_name,
        lead.priority,
        lead.website,
        lead.web_page,
        lead.message
    ].filter(Boolean).length

    return (
        <div className="space-y-8">
            <div className="space-y-6">
                {(isEditing || lead.full_name || lead.salutation || lead.first_name || lead.last_name || lead.title || lead.email || lead.secondary_email || lead.phone || lead.mobile || lead.date_of_birth || lead.fax) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
                            <i className="fas fa-user mr-3 text-emerald-500"></i>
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
                                    <div className="bg-emerald-50/50 rounded-2xl p-4 border border-emerald-100 hover:border-emerald-200 transition-all duration-300">
                                        <div className="flex items-center mb-2">
                                            <i className="fas fa-user text-emerald-600 mr-2 text-xs"></i>
                                            <h3 className="text-xs font-bold text-neutral-500 uppercase tracking-wider">Full Name</h3>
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
                                    <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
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
                                        {isAgent && (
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
                                    <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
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
                                {isAgent && (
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
                        <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
                            <i className="fas fa-comment-dots mr-3 text-emerald-500"></i>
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
                            <div className="text-lg font-semibold text-neutral-900 break-words overflow-hidden">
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
                            {!isEditing && !editingFields.has('description') && canEditLead && (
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
                                        <div className="text-lg font-semibold text-neutral-900 break-words max-w-full">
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

            {/* Requirements Section */}
            <div className="bg-white rounded-3xl shadow-xl border border-neutral-100 p-6">
                <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
                    <i className="fas fa-clipboard-check mr-3 text-emerald-500"></i>
                    Lead Requirements
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100">
                        <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">Purpose of Buying</label>
                        <p className="text-lg font-bold text-neutral-800">{lead.purpose_of_buying || 'Not Specified'}</p>
                    </div>
                    <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100">
                        <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">Interested Location</label>
                        <p className="text-lg font-bold text-neutral-800">{lead.interested_in_location || 'Anywhere'}</p>
                    </div>
                </div>
            </div>

            {/* Deal Information (if applicable) */}
            {lead.is_deal && (
                <div className="bg-white rounded-3xl shadow-xl border border-neutral-100 p-6">
                    <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
                        <i className="fas fa-handshake mr-3 text-emerald-500"></i>
                        Deal Details
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="bg-emerald-50 rounded-2xl p-4 border border-emerald-100">
                            <label className="block text-xs font-bold text-emerald-600 uppercase tracking-widest mb-2">Value</label>
                            <p className="text-2xl font-black text-emerald-800">
                                ₹{Number(lead.deal_value || 0).toLocaleString('en-IN')}
                            </p>
                        </div>
                        <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100">
                            <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">Stage</label>
                            <span className="inline-flex items-center px-3 py-1 bg-emerald-500 text-white text-xs font-black rounded-lg">
                                {lead.deal_stage}
                            </span>
                        </div>
                        <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100">
                            <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">Start Date</label>
                            <p className="text-sm font-bold text-neutral-800">{formatDate(lead.deal_start_date)}</p>
                        </div>
                        <div className="bg-neutral-50 rounded-2xl p-4 border border-neutral-100">
                            <label className="block text-xs font-bold text-neutral-400 uppercase tracking-widest mb-2">End Date</label>
                            <p className="text-sm font-bold text-neutral-800">{formatDate(lead.deal_end_date) || '-'}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* Call History */}
            {(lead.phone || lead.mobile) && (
                <div className="bg-white rounded-3xl shadow-xl border border-neutral-100 p-6">
                    <h2 className="text-xl font-bold text-neutral-800 mb-6 flex items-center">
                        <i className="fas fa-phone-alt mr-3 text-emerald-500"></i>
                        Communication History
                    </h2>
                    <div className="bg-neutral-50 rounded-2xl p-2 border border-neutral-100">
                        <CallHistory leadId={lead.id} leadPhone={lead.phone} leadMobile={lead.mobile} />
                    </div>
                </div>
            )}
        </div>
    )
}

type LeadProfileOverviewProps = {
    lead: LeadRow
    profile: CrmUserProfile | null
    isEditing: boolean
    hasSiteVisitData: boolean
    formData: Partial<LeadRow>
    setFormData: React.Dispatch<React.SetStateAction<Partial<LeadRow>>>
    editingFields: Set<keyof LeadRow>
    individualFieldValues: Partial<Record<keyof LeadRow, string | null>>
    setIndividualFieldValues: React.Dispatch<React.SetStateAction<Partial<Record<keyof LeadRow, string | null>>>>
    renderEditableField: (label: string, value: string | null | undefined, fieldName: keyof LeadRow, type?: 'text' | 'email' | 'tel' | 'date') => React.ReactNode
    renderEditableCard: (
        label: string,
        value: string | null | undefined,
        fieldName: keyof LeadRow,
        icon: string,
        color: 'primary' | 'success' | 'info' | 'warning' | 'error',
        type?: 'text' | 'email' | 'tel' | 'date'
    ) => React.ReactNode
    handleStartIndividualEdit: (fieldName: keyof LeadRow) => void
    handleIndividualFieldSave: (fieldName: keyof LeadRow) => Promise<void>
    handleCancelIndividualEdit: (fieldName: keyof LeadRow) => void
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

type LeadRow = Database['public']['Tables']['leads']['Row']
