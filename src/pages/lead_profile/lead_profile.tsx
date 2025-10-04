import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../../../supabase/lib/supabase'
import type { Database } from '../../../supabase/types/database.types'

type LeadRow = Database['public']['Tables']['leads']['Row']

export default function LeadProfile() {
    const { id } = useParams<{ id: string }>()
    const navigate = useNavigate()
    const [lead, setLead] = useState<LeadRow | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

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
                            <button className="w-full bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 flex items-center justify-center">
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
        </div>
    )
}