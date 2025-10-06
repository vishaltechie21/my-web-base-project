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
    const [showEditModal, setShowEditModal] = useState(false)
    const [editingLead, setEditingLead] = useState<LeadRow | null>(null)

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
            } catch (err) {
                setError('Failed to fetch lead data')
            } finally {
                setLoading(false)
            }
        }

        fetchLead()
    }, [id])

    const getStatusColor = (status: string | null) => {
        switch (status) {
            case 'Qualified':
                return 'bg-green-50 text-green-700 border-green-200'
            case 'Contacted':
                return 'bg-blue-50 text-blue-700 border-blue-200'
            case 'Attempted to Contact':
                return 'bg-yellow-50 text-yellow-700 border-yellow-200'
            case 'Not Contacted':
                return 'bg-gray-50 text-gray-700 border-gray-200'
            default:
                return 'bg-red-50 text-red-700 border-red-200'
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
        if (lead) {
            setEditingLead(lead)
            setShowEditModal(true)
        }
    }

    const handleUpdateLead = async (updatedLead: LeadRow) => {
        try {
            const { error } = await supabase
                .from('leads')
                .update({
                    salutation: updatedLead.salutation,
                    first_name: updatedLead.first_name,
                    last_name: updatedLead.last_name,
                    company: updatedLead.company,
                    email: updatedLead.email,
                    phone: updatedLead.phone,
                    lead_source: updatedLead.lead_source,
                    status: updatedLead.status,
                    industry: updatedLead.industry,
                    title: updatedLead.title,
                    secondary_email: updatedLead.secondary_email,
                    mobile: updatedLead.mobile,
                    date_of_birth: updatedLead.date_of_birth,
                    fax: updatedLead.fax,
                    website: updatedLead.website,
                    web_page: updatedLead.web_page,
                    street: updatedLead.street,
                    city: updatedLead.city,
                    state: updatedLead.state,
                    postal_code: updatedLead.postal_code,
                    country: updatedLead.country,
                    twitter: updatedLead.twitter,
                    skype_id: updatedLead.skype_id,
                    email_opt_out: updatedLead.email_opt_out,
                    priority: updatedLead.priority,
                    currency: updatedLead.currency,
                    private: updatedLead.private,
                    updated_at: new Date().toISOString()
                })
                .eq('id', updatedLead.id)

            if (error) throw error

            // Update local state
            setLead(updatedLead)
            setShowEditModal(false)
            setEditingLead(null)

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

    if (loading) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="p-12 text-center">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
                        <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
                    </div>
                    <p className="text-gray-600 text-lg">Loading lead profile...</p>
                </div>
            </div>
        )
    }

    if (error || !lead) {
        return (
            <div className="mx-auto w-full max-w-7xl">
                <div className="p-6 bg-red-50 border border-red-200 rounded-lg m-6">
                    <div className="flex items-center">
                        <i className="fas fa-exclamation-triangle text-red-500 mr-3"></i>
                        <div>
                            <h3 className="text-red-800 font-semibold">Error Loading Lead</h3>
                            <p className="text-red-700">{error || 'Lead not found'}</p>
                        </div>
                    </div>
                    <button
                        onClick={() => navigate('/leads')}
                        className="mt-4 bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors duration-200"
                    >
                        <i className="fas fa-arrow-left mr-2"></i>
                        Back to Leads
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="mx-auto w-full max-w-7xl">
            {/* Header */}
            <div className="mb-8">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center">
                        <button
                            onClick={() => navigate('/leads')}
                            className="mr-4 p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors duration-200"
                        >
                            <i className="fas fa-arrow-left text-xl"></i>
                        </button>
                        <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                            <i className="fas fa-user text-white text-xl"></i>
                        </div>
                        <div>
                            <h1 className="text-4xl font-bold text-gray-800 mb-2">
                                {lead.salutation ? `${lead.salutation} ` : ''}{lead.first_name ? `${lead.first_name} ` : ''}{lead.last_name ?? 'Lead Profile'}
                            </h1>
                            <p className="text-gray-600 text-lg">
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
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-user mr-3 text-primary"></i>
                            Personal Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Full Name</label>
                                <p className="text-gray-900 font-semibold">
                                    {lead.salutation ? `${lead.salutation} ` : ''}{lead.first_name ? `${lead.first_name} ` : ''}{lead.last_name ?? '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Title</label>
                                <p className="text-gray-900">{lead.title ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
                                <p className="text-gray-900">
                                    {lead.email ? (
                                        <a href={`mailto:${lead.email}`} className="text-primary hover:underline">
                                            {lead.email}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Secondary Email</label>
                                <p className="text-gray-900">
                                    {lead.secondary_email ? (
                                        <a href={`mailto:${lead.secondary_email}`} className="text-primary hover:underline">
                                            {lead.secondary_email}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Phone</label>
                                <p className="text-gray-900">
                                    {lead.phone ? (
                                        <a href={`tel:${lead.phone}`} className="text-primary hover:underline">
                                            {lead.phone}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Mobile</label>
                                <p className="text-gray-900">
                                    {lead.mobile ? (
                                        <a href={`tel:${lead.mobile}`} className="text-primary hover:underline">
                                            {lead.mobile}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Date of Birth</label>
                                <p className="text-gray-900">{lead.date_of_birth ? formatDate(lead.date_of_birth) : '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Fax</label>
                                <p className="text-gray-900">{lead.fax ?? '-'}</p>
                            </div>
                        </div>
                    </div>

                    {/* Company Information */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-building mr-3 text-primary"></i>
                            Company Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Company</label>
                                <p className="text-gray-900 font-semibold">{lead.company ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Industry</label>
                                <p className="text-gray-900">{lead.industry ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Website</label>
                                <p className="text-gray-900">
                                    {lead.website ? (
                                        <a href={lead.website} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                            {lead.website}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Web Page</label>
                                <p className="text-gray-900">
                                    {lead.web_page ? (
                                        <a href={lead.web_page} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                            {lead.web_page}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Address Information */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-map-marker-alt mr-3 text-primary"></i>
                            Address Information
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="md:col-span-2">
                                <label className="block text-sm font-medium text-gray-600 mb-1">Street Address</label>
                                <p className="text-gray-900">{lead.street ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">City</label>
                                <p className="text-gray-900">{lead.city ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">State</label>
                                <p className="text-gray-900">{lead.state ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Postal Code</label>
                                <p className="text-gray-900">{lead.postal_code ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Country</label>
                                <p className="text-gray-900">{lead.country ?? '-'}</p>
                            </div>
                        </div>
                    </div>

                    {/* Social Media & Communication */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-share-alt mr-3 text-primary"></i>
                            Social Media & Communication
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Twitter</label>
                                <p className="text-gray-900">
                                    {lead.twitter ? (
                                        <a href={`https://twitter.com/${lead.twitter}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                                            @{lead.twitter}
                                        </a>
                                    ) : '-'}
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Skype ID</label>
                                <p className="text-gray-900">{lead.skype_id ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Email Opt Out</label>
                                <p className="text-gray-900">
                                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${lead.email_opt_out ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
                                        }`}>
                                        <i className={`fas ${lead.email_opt_out ? 'fa-times' : 'fa-check'} mr-1`}></i>
                                        {lead.email_opt_out ? 'Opted Out' : 'Subscribed'}
                                    </span>
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sidebar */}
                <div className="space-y-6">
                    {/* Lead Details */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-info-circle mr-3 text-primary"></i>
                            Lead Details
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Lead Source</label>
                                <span className="bg-primary/10 text-primary px-3 py-1 rounded-full text-sm font-semibold">
                                    {lead.lead_source ?? '-'}
                                </span>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Priority</label>
                                <span className={`px-3 py-1 rounded-full text-sm font-semibold ${lead.priority === 'High' ? 'bg-red-100 text-red-800' :
                                    lead.priority === 'Normal' ? 'bg-yellow-100 text-yellow-800' :
                                        'bg-green-100 text-green-800'
                                    }`}>
                                    {lead.priority ?? 'Low'}
                                </span>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Currency</label>
                                <p className="text-gray-900">{lead.currency ?? '-'}</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Private</label>
                                <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold ${lead.private ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
                                    }`}>
                                    <i className={`fas ${lead.private ? 'fa-lock' : 'fa-unlock'} mr-1`}></i>
                                    {lead.private ? 'Private' : 'Public'}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Timeline */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-clock mr-3 text-primary"></i>
                            Timeline
                        </h2>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-600 mb-1">Created</label>
                                <p className="text-gray-900 flex items-center">
                                    <i className="fas fa-calendar-plus mr-2 text-primary"></i>
                                    {formatDate(lead.created_at)}
                                </p>
                            </div>
                            {lead.activity_time && (
                                <div>
                                    <label className="block text-sm font-medium text-gray-600 mb-1">Last Activity</label>
                                    <p className="text-gray-900 flex items-center">
                                        <i className="fas fa-clock mr-2 text-primary"></i>
                                        {formatDate(lead.activity_time)}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="bg-white rounded-lg shadow-lg border p-6">
                        <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center">
                            <i className="fas fa-cogs mr-3 text-primary"></i>
                            Actions
                        </h2>
                        <div className="space-y-3">
                            <button 
                                onClick={handleEditLead}
                                className="w-full bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center justify-center">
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
                                className="w-full bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors duration-200 flex items-center justify-center">
                                <i className="fab fa-whatsapp mr-2"></i>
                                Whatsapp
                            </button>
                            {/* <button className="w-full bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors duration-200 flex items-center justify-center">
                <i className="fas fa-envelope mr-2"></i>
                Send Email
              </button>
              <button className="w-full bg-gray-600 text-white px-4 py-2 rounded-lg hover:bg-gray-700 transition-colors duration-200 flex items-center justify-center">
                <i className="fas fa-comments mr-2"></i>
                Add Note
              </button> */}
                        </div>
                    </div>
                </div>
            </div>

            {/* Edit Lead Modal */}
            {showEditModal && editingLead && (
                <EditLeadModal
                    lead={editingLead}
                    onClose={() => {
                        setShowEditModal(false)
                        setEditingLead(null)
                    }}
                    onSave={handleUpdateLead}
                />
            )}
        </div>
    )
}

// Edit Lead Modal Component
function EditLeadModal({ 
    lead, 
    onClose, 
    onSave 
}: { 
    lead: LeadRow
    onClose: () => void
    onSave: (updatedLead: LeadRow) => void
}) {
    const [formData, setFormData] = useState({
        salutation: lead.salutation || '',
        first_name: lead.first_name || '',
        last_name: lead.last_name || '',
        company: lead.company || '',
        email: lead.email || '',
        phone: lead.phone || '',
        lead_source: lead.lead_source || '',
        status: lead.status || 'Not Contacted',
        industry: lead.industry || '',
        title: lead.title || '',
        secondary_email: lead.secondary_email || '',
        mobile: lead.mobile || '',
        date_of_birth: lead.date_of_birth || '',
        fax: lead.fax || '',
        website: lead.website || '',
        web_page: lead.web_page || '',
        street: lead.street || '',
        city: lead.city || '',
        state: lead.state || '',
        postal_code: lead.postal_code || '',
        country: lead.country || '',
        twitter: lead.twitter || '',
        skype_id: lead.skype_id || '',
        email_opt_out: lead.email_opt_out || false,
        priority: lead.priority || 'Low',
        currency: lead.currency || '',
        private: lead.private || false
    })

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault()
        const updatedLead = {
            ...lead,
            ...formData
        }
        onSave(updatedLead)
    }

    const handleChange = (field: string, value: string | boolean) => {
        setFormData(prev => ({
            ...prev,
            [field]: value
        }))
    }

    return (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl mx-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between p-6 border-b border-gray-200 bg-gradient-to-r from-purple-50 to-purple-100 rounded-t-xl">
                    <div className="flex items-center">
                        <div className="w-10 h-10 bg-purple-600 rounded-lg flex items-center justify-center mr-3">
                            <i className="fas fa-edit text-white"></i>
                        </div>
                        <h2 className="text-xl font-semibold text-gray-900">Edit Lead</h2>
                    </div>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 transition-colors duration-200 p-2 hover:bg-gray-100 rounded-lg"
                    >
                        <i className="fas fa-times text-xl"></i>
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                    {/* Personal Information */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">Personal Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Salutation</label>
                                <select
                                    value={formData.salutation}
                                    onChange={(e) => handleChange('salutation', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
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
                                <label className="block text-sm font-medium text-gray-700 mb-2">Title</label>
                                <input
                                    type="text"
                                    value={formData.title}
                                    onChange={(e) => handleChange('title', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">First Name *</label>
                                <input
                                    type="text"
                                    value={formData.first_name}
                                    onChange={(e) => handleChange('first_name', e.target.value)}
                                    required
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Last Name *</label>
                                <input
                                    type="text"
                                    value={formData.last_name}
                                    onChange={(e) => handleChange('last_name', e.target.value)}
                                    required
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Email *</label>
                                <input
                                    type="email"
                                    value={formData.email}
                                    onChange={(e) => handleChange('email', e.target.value)}
                                    required
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Secondary Email</label>
                                <input
                                    type="email"
                                    value={formData.secondary_email}
                                    onChange={(e) => handleChange('secondary_email', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Phone</label>
                                <input
                                    type="tel"
                                    value={formData.phone}
                                    onChange={(e) => handleChange('phone', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Mobile</label>
                                <input
                                    type="tel"
                                    value={formData.mobile}
                                    onChange={(e) => handleChange('mobile', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Date of Birth</label>
                                <input
                                    type="date"
                                    value={formData.date_of_birth}
                                    onChange={(e) => handleChange('date_of_birth', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Fax</label>
                                <input
                                    type="tel"
                                    value={formData.fax}
                                    onChange={(e) => handleChange('fax', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Company Information */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">Company Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Company</label>
                                <input
                                    type="text"
                                    value={formData.company}
                                    onChange={(e) => handleChange('company', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Industry</label>
                                <input
                                    type="text"
                                    value={formData.industry}
                                    onChange={(e) => handleChange('industry', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Website</label>
                                <input
                                    type="url"
                                    value={formData.website}
                                    onChange={(e) => handleChange('website', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Web Page</label>
                                <input
                                    type="url"
                                    value={formData.web_page}
                                    onChange={(e) => handleChange('web_page', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Address Information */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">Address Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <label className="block text-sm font-medium text-gray-700 mb-2">Street Address</label>
                                <input
                                    type="text"
                                    value={formData.street}
                                    onChange={(e) => handleChange('street', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                                <input
                                    type="text"
                                    value={formData.city}
                                    onChange={(e) => handleChange('city', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">State</label>
                                <input
                                    type="text"
                                    value={formData.state}
                                    onChange={(e) => handleChange('state', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Postal Code</label>
                                <input
                                    type="text"
                                    value={formData.postal_code}
                                    onChange={(e) => handleChange('postal_code', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Country</label>
                                <input
                                    type="text"
                                    value={formData.country}
                                    onChange={(e) => handleChange('country', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Lead Details */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">Lead Details</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Lead Source</label>
                                <select
                                    value={formData.lead_source}
                                    onChange={(e) => handleChange('lead_source', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                >
                                    <option value="">Select Source</option>
                                    <option value="Google Ads">Google Ads</option>
                                    <option value="Facebook Ads">Facebook Ads</option>
                                    <option value="LinkedIn Ads">LinkedIn Ads</option>
                                    <option value="X Ads">X Ads</option>
                                    <option value="Website">Website</option>
                                    <option value="Referral">Referral</option>
                                    <option value="Cold Call">Cold Call</option>
                                    <option value="Email">Email</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                                <select
                                    value={formData.status}
                                    onChange={(e) => handleChange('status', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                >
                                    <option value="Not Contacted">Not Contacted</option>
                                    <option value="Contacted">Contacted</option>
                                    <option value="Qualified">Qualified</option>
                                    <option value="Unqualified">Unqualified</option>
                                    <option value="Converted">Converted</option>
                                    <option value="Lost">Lost</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Priority</label>
                                <select
                                    value={formData.priority}
                                    onChange={(e) => handleChange('priority', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                >
                                    <option value="Low">Low</option>
                                    <option value="Normal">Normal</option>
                                    <option value="High">High</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Currency</label>
                                <input
                                    type="text"
                                    value={formData.currency}
                                    onChange={(e) => handleChange('currency', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Social Media & Communication */}
                    <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-800 border-b border-gray-200 pb-2">Social Media & Communication</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Twitter</label>
                                <input
                                    type="text"
                                    value={formData.twitter}
                                    onChange={(e) => handleChange('twitter', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Skype ID</label>
                                <input
                                    type="text"
                                    value={formData.skype_id}
                                    onChange={(e) => handleChange('skype_id', e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                                />
                            </div>
                            <div className="md:col-span-2">
                                <div className="flex items-center space-x-4">
                                    <label className="flex items-center">
                                        <input
                                            type="checkbox"
                                            checked={formData.email_opt_out}
                                            onChange={(e) => handleChange('email_opt_out', e.target.checked)}
                                            className="mr-2"
                                        />
                                        <span className="text-sm font-medium text-gray-700">Email Opt Out</span>
                                    </label>
                                    <label className="flex items-center">
                                        <input
                                            type="checkbox"
                                            checked={formData.private}
                                            onChange={(e) => handleChange('private', e.target.checked)}
                                            className="mr-2"
                                        />
                                        <span className="text-sm font-medium text-gray-700">Private Lead</span>
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Form Actions */}
                    <div className="flex items-center justify-end space-x-3 pt-6 border-t border-gray-200">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-6 py-3 text-sm font-medium text-gray-700 bg-gray-100 border border-gray-300 rounded-lg hover:bg-gray-200 focus:outline-none focus:ring-2 focus:ring-gray-500 transition-colors duration-200"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="px-6 py-3 text-sm font-medium text-white bg-purple-600 border border-transparent rounded-lg hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors duration-200 flex items-center"
                        >
                            <i className="fas fa-save mr-2"></i>
                            Update Lead
                        </button>
                    </div>
                </form>
            </div>
        </div>
    )
}