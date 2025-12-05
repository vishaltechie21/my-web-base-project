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
import type { Database } from '../../../supabase/types/database.types'
import type { CrmUserProfile } from '../../types/user'
import { formatDate } from '../../utils/dateFormat'
import LeadUnitHoldCard from './LeadUnitHoldCard'
import type { LeadUnitSummary, UnitReleaseRequestWithRelations } from '../../types/unitRelease'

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
    onRequestUnitRelease
}: LeadProfileOverviewProps) {
    const [firstNameError, setFirstNameError] = useState<string | null>(null)
    const [lastNameError, setLastNameError] = useState<string | null>(null)

    const handleFieldValueChange = (field: keyof LeadRow, value: string) => {
        setIndividualFieldValues(prev => ({ ...prev, [field]: value }))
    }

    const leadDetailsVisibleCount = [
        lead.lead_source,
        lead.form_name,
        lead.priority,
        lead.website,
        lead.web_page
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
                                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 ${
                                            firstNameError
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
                                        value={formData.last_name || ''}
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
                                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 ${
                                            lastNameError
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
                                {(lead.full_name || lead.salutation || lead.first_name || lead.last_name) && (
                                    <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20">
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
                                {lead.mobile && (
                                    <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 group hover:shadow-lg transition-all duration-200 relative overflow-hidden">
                                        {editingFields.has('mobile') ? (
                                            <>
                                                <div className="flex items-center mb-2">
                                                    <i className="fas fa-mobile-alt text-info mr-2"></i>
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
                                                    <i className="fas fa-mobile-alt text-info mr-2"></i>
                                                    <h3 className="text-sm font-medium text-neutral-600">Mobile</h3>
                                                </div>
                                                <div className="w-full min-w-0 overflow-hidden">
                                                    <Tooltip content={lead.mobile} className="w-full min-w-0 block" maxLength={15}>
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
                                {lead.date_of_birth && renderEditableCard('Date of Birth', lead.date_of_birth, 'date_of_birth', 'fa-birthday-cake', 'success', 'date')}
                                {lead.fax && renderEditableCard('Fax', lead.fax, 'fax', 'fa-fax', 'warning', 'tel')}
                            </div>
                        )}
                    </div>
                )}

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
                                    {renderEditableField('Street Address', lead.street, 'street')}
                                </div>
                                {renderEditableField('City', lead.city, 'city')}
                                {renderEditableField('State', lead.state, 'state')}
                                {renderEditableField('Postal Code', lead.postal_code, 'postal_code')}
                                {renderEditableField('Country', lead.country, 'country')}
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
                                {renderEditableField('Twitter', lead.twitter, 'twitter')}
                                {renderEditableField('WhatsApp No.', lead.skype_id, 'skype_id')}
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
                                        <p className="text-lg font-semibold text-neutral-900 whitespace-pre-wrap break-all max-w-full">
                                            {lead.description || '-'}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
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
                {lead.is_deal && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-handshake mr-3 text-primary"></i>
                            Deal Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                            }`}>{lead.deal_stage}</span>
                                    </p>
                                </div>
                            )}
                            {lead.deal_value && (
                                <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20">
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
                                <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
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
                                <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20">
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
                            </div>
                        ) : (
                            <div className={`grid grid-cols-1 ${leadDetailsVisibleCount > 1 ? 'md:grid-cols-2' : ''} gap-4`}>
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
                                {lead.created_at && (
                                    <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20">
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
                                {lead.website && renderEditableCard('Website', lead.website, 'website', 'fa-globe', 'success', 'text')}
                                {lead.web_page && renderEditableCard('Web Page', lead.web_page, 'web_page', 'fa-link', 'warning', 'text')}
                            </div>
                        )}
                    </div>
                )}

                {(lead.is_deal && (lead.deal_stage === 'Site Visit' || lead.date || lead.time || lead.project_interested || lead.number_of_visitor)) && (
                    <div className="bg-background-secondary rounded-lg shadow-lg border p-4">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-map-marked-alt mr-3 text-primary"></i>
                            Site Visit
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-lg p-4 border border-primary/20 relative group">
                                {editingFields.has('date') ? (
                                    <>
                                        <label className="block text-sm font-medium text-neutral-600 mb-2">Visit Date <span className="text-error">*</span></label>
                                        <input
                                            type="date"
                                            value={individualFieldValues.date || lead.date || ''}
                                            onChange={(e) => handleFieldValueChange('date', e.target.value)}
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
                                            {lead.date ? formatDate(lead.date) : '-'}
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

                            <div className="bg-gradient-to-br from-info/5 to-info/10 rounded-lg p-4 border border-info/20 relative group">
                                {editingFields.has('time') ? (
                                    <>
                                        <label className="block text-sm font-medium text-neutral-600 mb-2">Visit Time <span className="text-error">*</span></label>
                                        <select
                                            value={individualFieldValues.time || lead.time || ''}
                                            onChange={(e) => handleFieldValueChange('time', e.target.value)}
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
                                            {timeOptions.map((time) => (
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

                            <div className="bg-gradient-to-br from-success/5 to-success/10 rounded-lg p-4 border border-success/20 relative group">
                                {editingFields.has('project_interested') ? (
                                    <>
                                        <label className="block text-sm font-medium text-neutral-600 mb-2">Property <span className="text-error">*</span></label>
                                        <input
                                            type="text"
                                            value={individualFieldValues.project_interested || lead.project_interested || ''}
                                            onChange={(e) => handleFieldValueChange('project_interested', e.target.value)}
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

                            <div className="bg-gradient-to-br from-warning/5 to-warning/10 rounded-lg p-4 border border-warning/20 relative group">
                                {editingFields.has('number_of_visitor') ? (
                                    <>
                                        <label className="block text-sm font-medium text-neutral-600 mb-2">Number of Visitors</label>
                                        <select
                                            value={individualFieldValues.number_of_visitor || lead.number_of_visitor?.toString() || '1'}
                                            onChange={(e) => handleFieldValueChange('number_of_visitor', e.target.value)}
                                            className="w-full px-3 py-2 border border-neutral-300 rounded-lg bg-white focus:ring-2 focus:ring-primary focus:border-primary appearance-none cursor-pointer"
                                            style={{
                                                backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20'%3e%3cpath stroke='%236b7280' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5' d='m6 8 4 4 4-4'/%3e%3c/svg%3e")`,
                                                backgroundPosition: 'right 0.5rem center',
                                                backgroundRepeat: 'no-repeat',
                                                backgroundSize: '1.2em 1.2em'
                                            }}
                                            autoFocus
                                        >
                                            {Array.from({ length: 10 }, (_, index) => index + 1).map((num) => (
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
    )
}

// Generate all 24-hour time slots (30-minute intervals)
const generateTimeSlots = (): string[] => {
  const slots: string[] = []
  
  // Generate times from 12:00 AM to 11:30 PM
  for (let hour = 0; hour < 24; hour++) {
    for (let minute = 0; minute < 60; minute += 30) {
      let displayHour = hour
      let meridiem = 'AM'
      
      if (hour === 0) {
        displayHour = 12
        meridiem = 'AM'
      } else if (hour === 12) {
        displayHour = 12
        meridiem = 'PM'
      } else if (hour > 12) {
        displayHour = hour - 12
        meridiem = 'PM'
      } else {
        meridiem = 'AM'
      }
      
      const timeString = `${displayHour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')} ${meridiem}`
      slots.push(timeString)
    }
  }
  
  return slots
}

const timeOptions = generateTimeSlots()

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
}

type LeadRow = Database['public']['Tables']['leads']['Row']