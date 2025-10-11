import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'
import Swal from 'sweetalert2'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function LeadProfile() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const [lead, setLead] = useState<LeadRow | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [isEditing, setIsEditing] = useState(false)
    const [formData, setFormData] = useState<Partial<LeadRow>>({})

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
                }
            } catch {
                setError('Failed to fetch lead data')
            } finally {
                setLoading(false)
            }
        }

        fetchLead()
    }, [id])

    // Initialize form data when lead is loaded
    useEffect(() => {
        if (lead) {
            setFormData(lead)
        }
    }, [lead])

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
            // Enter edit mode
            setIsEditing(true)
        }
    }

    const handleCancelEdit = () => {
        setIsEditing(false)
        setFormData(lead || {})
    }

    const handleSaveLead = async () => {
        if (!lead) return

        try {
            const { error } = await supabase
                .from('leads')
                .update({
                    salutation: formData.salutation,
                    first_name: formData.first_name,
                    last_name: formData.last_name,
                    full_name: formData.full_name,
                    company: formData.company,
                    email: formData.email,
                    phone: formData.phone,
                    // lead_source: formData.lead_source, // Removed - lead source is read-only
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

            // Update local state
            setLead({ ...lead, ...formData })
            setIsEditing(false)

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
        return (
            <div>
                <label className="block text-sm font-medium text-neutral-600 mb-1">{label}</label>
                <p className="text-neutral-900">{value ?? '-'}</p>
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

    return (
        <div className="mx-auto w-full max-w-7xl">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center justify-between">
                    <div className="flex items-center">
                        <button
                            onClick={() => navigate('/leads')}
                            className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
                        >
                            <i className="fas fa-arrow-left text-xl"></i>
                        </button>
                        <div>
                            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Lead Profile</h1>
                            <p className="text-neutral-600 text-lg">
                                Lead Details & Information
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center space-x-3">
                        <span className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold border ${getStatusColor(lead.status)}`}>
                            <i className={`fas ${getStatusIcon(lead.status)} mr-2`}></i>
                            {lead.status ?? 'Not Contacted'}
                        </span>
                    </div>
                </div>
            </div>

            {/* Profile Content */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main Information */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Personal Information */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-user mr-3 text-primary"></i>
                            Personal Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Full Name - Special handling for multiple fields */}
                            {isEditing ? (
                                <>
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
                                </>
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Full Name</label>
                                    <p className="text-neutral-900 font-semibold">
                                        {lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '-')}
                                    </p>
                                </div>
                            )}
                            {renderEditableField('Title', lead.title, 'title')}
                            {renderEditableField('Email', lead.email, 'email', 'email')}
                            {renderEditableField('Secondary Email', lead.secondary_email, 'secondary_email', 'email')}
                            {renderEditableField('Phone', lead.phone, 'phone', 'tel')}
                            {renderEditableField('Mobile', lead.mobile, 'mobile', 'tel')}
                            {renderEditableField('Date of Birth', lead.date_of_birth, 'date_of_birth', 'date')}
                            {renderEditableField('Fax', lead.fax, 'fax', 'tel')}
                        </div>
                    </div>

                    {/* Company Information */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-building mr-3 text-primary"></i>
                            Company Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {renderEditableField('Company', lead.company, 'company')}
                            {renderEditableField('Industry', lead.industry, 'industry')}
                            {renderEditableField('Website', lead.website, 'website', 'text')}
                            {renderEditableField('Web Page', lead.web_page, 'web_page', 'text')}
                        </div>
                    </div>

                    {/* Address Information */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-map-marker-alt mr-3 text-primary"></i>
                            Address Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="md:col-span-2">
                                {renderEditableField('Street Address', lead.street, 'street')}
                            </div>
                            {renderEditableField('City', lead.city, 'city')}
                            {renderEditableField('State', lead.state, 'state')}
                            {renderEditableField('Postal Code', lead.postal_code, 'postal_code')}
                            {renderEditableField('Country', lead.country, 'country')}
                        </div>
                    </div>

                    {/* Social Media & Communication */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-share-alt mr-3 text-primary"></i>
                            Social Media & Communication
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {renderEditableField('Twitter', lead.twitter, 'twitter')}
                            {renderEditableField('Skype ID', lead.skype_id, 'skype_id')}
                            {/* Email Opt Out - Special handling for boolean */}
                            {isEditing ? (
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
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Email Opt Out</label>
                                    <p className="text-neutral-900">
                                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${lead.email_opt_out ? 'bg-error-light text-error-dark' : 'bg-success-light text-success-dark'}`}>
                                            <i className={`fas ${lead.email_opt_out ? 'fa-times' : 'fa-check'} mr-1`}></i>
                                            {lead.email_opt_out ? 'Opted Out' : 'Subscribed'}
                                        </span>
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Sidebar */}
                <div className="space-y-6">
                    {/* Lead Details */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-info-circle mr-3 text-primary"></i>
                            Lead Details
                        </h2>
                        <div className="space-y-4">
                            {/* Lead Source - Read-only field */}
                            <div>
                                <label className="block text-sm font-medium text-neutral-600 mb-1">Lead Source</label>
                                <div className="flex items-center">
                                    <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold">
                                        {lead.lead_source ?? '-'}
                                    </span>
                                    {isEditing && (
                                        <span className="ml-2 text-xs text-neutral-500 flex items-center">
                                            <i className="fas fa-lock mr-1"></i>
                                            Read-only
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Priority - Special handling for dropdown */}
                            {isEditing ? (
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
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Priority</label>
                                    <span className={`px-3 py-1 rounded-full text-sm font-semibold ${lead.priority === 'High' ? 'bg-error-light text-error-dark' :
                                        lead.priority === 'Normal' ? 'bg-warning-light text-warning-dark' :
                                            'bg-success-light text-success-dark'
                                        }`}>
                                        {lead.priority ?? 'Normal'}
                                    </span>
                                </div>
                            )}

                            {renderEditableField('Currency', lead.currency, 'currency')}

                            {/* Status - Special handling for dropdown */}
                            {isEditing ? (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Status</label>
                                    <select
                                        value={formData.status || 'Not Contacted'}
                                        onChange={(e) => setFormData(prev => ({ ...prev, status: e.target.value }))}
                                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                    >
                                        <option value="Not Contacted">Not Contacted</option>
                                        <option value="Attempted to Contact">Attempted to Contact</option>
                                        <option value="Contacted">Contacted</option>
                                        <option value="Qualified">Qualified</option>
                                        <option value="Unqualified">Unqualified</option>
                                        <option value="Junk Lead">Junk Lead</option>
                                        <option value="Lost Lead">Lost Lead</option>
                                    </select>
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Status</label>
                                    <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold border ${getStatusColor(lead.status)}`}>
                                        <i className={`fas ${getStatusIcon(lead.status)} mr-1`}></i>
                                        {lead.status ?? 'Not Contacted'}
                                    </span>
                                </div>
                            )}

                            {/* Private - Special handling for boolean */}
                            {isEditing ? (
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
                            ) : (
                                <div>
                                    <label className="block text-sm font-medium text-neutral-600 mb-1">Private</label>
                                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${lead.private ? 'bg-error-light text-error-dark' : 'bg-success-light text-success-dark'}`}>
                                        <i className={`fas ${lead.private ? 'fa-lock' : 'fa-unlock'} mr-1`}></i>
                                        {lead.private ? 'Private' : 'Public'}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Site Visit - Only show if there's site visit data */}
                    {(lead.date || lead.time || lead.number_of_visitor) && (
                        <div className="bg-white rounded-lg shadow-lg border p-6">
                            <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                                <i className="fas fa-map-marked-alt mr-3 text-primary"></i>
                                Site Visit
                            </h2>
                            <div className="space-y-4">
                                {/* Site Visit Date */}
                                {lead.date && (
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Visit Date</label>
                                        <p className="text-neutral-900 flex items-center">
                                            <i className="fas fa-calendar mr-2 text-primary"></i>
                                            {new Date(lead.date).toLocaleDateString('en-US', {
                                                year: 'numeric',
                                                month: 'long',
                                                day: 'numeric'
                                            })}
                                        </p>
                                    </div>
                                )}

                                {/* Site Visit Time */}
                                {lead.time && (
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Visit Time</label>
                                        <p className="text-neutral-900 flex items-center">
                                            <i className="fas fa-clock mr-2 text-primary"></i>
                                            {lead.time}
                                        </p>
                                    </div>
                                )}

                                {/* Number of Visitors */}
                                {lead.number_of_visitor && (
                                    <div>
                                        <label className="block text-sm font-medium text-neutral-600 mb-1">Number of Visitors</label>
                                        <p className="text-neutral-900 flex items-center">
                                            <i className="fas fa-users mr-2 text-primary"></i>
                                            {lead.number_of_visitor} {lead.number_of_visitor === 1 ? 'visitor' : 'visitors'}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Timeline */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-clock mr-3 text-primary"></i>
                            Timeline
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-neutral-600 mb-1">Created</label>
                                <p className="text-neutral-900 flex items-center">
                                    <i className="fas fa-calendar-plus mr-2 text-primary"></i>
                                    {formatDate(lead.created_at)}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-neutral-800 mb-4 flex items-center">
                            <i className="fas fa-cogs mr-3 text-primary"></i>
                            Actions
                        </h2>
                        <div className="space-y-3">
                            {isEditing ? (
                                <>
                                    <button
                                        onClick={handleEditLead}
                                        className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors duration-200 flex items-center justify-center cursor-pointer">
                                        <i className="fas fa-save mr-2"></i>
                                        Save Changes
                                    </button>
                                    <button
                                        onClick={handleCancelEdit}
                                        className="w-full bg-neutral-600 text-white px-4 py-2 rounded-lg hover:bg-neutral-700 transition-colors duration-200 flex items-center justify-center">
                                        <i className="fas fa-times mr-2"></i>
                                        Cancel
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        onClick={handleEditLead}
                                        className="w-full bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center justify-center cursor-pointer">
                                        <i className="fas fa-edit mr-2"></i>
                                        Edit Lead
                                    </button>
                                    <button
                                        onClick={() => {
                                            const phoneNumber = lead.phone || lead.mobile;
                                            if (phoneNumber) {
                                                navigate(`/lead_whatsapp/${encodeURIComponent(phoneNumber)}`);
                                            } else {
                                                alert('No phone number available for this lead');
                                            }
                                        }}
                                        className="w-full bg-success text-white px-4 py-2 rounded-lg hover:bg-success-dark transition-colors duration-200 flex items-center justify-center">
                                        <i className="fab fa-whatsapp mr-2"></i>
                                        Whatsapp
                                    </button>
                                    <button
                                        onClick={() => {
                                            if (lead.email) {
                                                window.open(`mailto:${lead.email}`, '_blank');
                                            } else {
                                                alert('No email address available for this lead');
                                            }
                                        }}
                                        className="w-full bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center justify-center">
                                        <i className="fas fa-envelope mr-2"></i>
                                        Send Email
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    )
}