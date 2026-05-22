import React from 'react'
import type { Database } from '../../types/db'
import type { CrmUserProfile } from '../../types/user'
import Tooltip from '../../components/Tooltip'
import ClickToCall from '../../components/ClickToCall'
import CallHistory from '../../components/CallHistory'
import { PretextContent } from '../../components/PretextContent'
import type { LeadUnitSummary, UnitReleaseRequestWithRelations } from '../../types/inventory'

/**
 * Modernized Lead Profile Overview tab with premium Neo-Aurora theme.
 * Focuses on high-contrast typography, emerald-green accents, and spacious card-based layout.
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
    renderEditableField,
    renderEditableCard,
    handleStartIndividualEdit,
    handleIndividualFieldSave,
    handleCancelIndividualEdit,
    canEditLead,
    setPendingStatusChange,
    setShowStatusChangeModal
}: LeadProfileOverviewProps) {

    const isAgent = profile?.role === 'agent'
    // const isManager = profile?.role === 'manager'
    const isOrganization = profile?.role === 'organization'
    // const isAdministrator = profile?.role === 'administrator'

    const formatDate = (dateString: string | null | undefined) => {
        if (!dateString) return '-'
        return new Date(dateString).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        })
    }

    return (
        <div className="space-y-8 pb-12">
            {/* Essential Contact Information */}
            <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-900/5 border border-neutral-100 p-8 overflow-hidden">
                <div className="flex items-center justify-between mb-8">
                    <h2 className="text-2xl font-black text-neutral-800 flex items-center tracking-tight">
                        <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center mr-4 border border-emerald-100 shadow-sm">
                            <i className="fas fa-address-card text-emerald-600"></i>
                        </div>
                        Contact Details
                    </h2>
                    {!isEditing && canEditLead && (
                        <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-emerald-100/50">
                            <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse mr-2"></span>
                            Verified Lead
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Name Card */}
                    <div className="bg-neutral-50/50 rounded-3xl p-6 border border-neutral-100 transition-all duration-300 hover:shadow-xl hover:shadow-emerald-900/5 group">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Full Name</span>
                            <i className="fas fa-user text-emerald-500 text-[10px]"></i>
                        </div>
                        <p className="text-xl font-black text-neutral-900 tracking-tight leading-tight">
                            {lead.full_name || (lead.salutation ? `${lead.salutation} ` : '') + (lead.first_name ? `${lead.first_name} ` : '') + (lead.last_name ?? '')}
                        </p>
                    </div>

                    {/* Email Card */}
                    <div className="bg-neutral-50/50 rounded-3xl p-6 border border-neutral-100 transition-all duration-300 hover:shadow-xl hover:shadow-emerald-900/5 group relative overflow-hidden">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">Primary Email</span>
                            <i className="fas fa-envelope text-emerald-500 text-[10px]"></i>
                        </div>
                        <p className="text-xl font-black text-neutral-900 tracking-tight leading-tight truncate">
                            {lead.email || <span className="text-neutral-300 italic">Not available</span>}
                        </p>
                    </div>

                    {/* Phone/Mobile Card */}
                    <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-3xl p-6 shadow-xl shadow-emerald-900/20 group relative overflow-hidden">
                        <div className="flex items-center justify-between mb-3">
                            <span className="text-[10px] font-black text-white/60 uppercase tracking-widest">Phone Number</span>
                            <i className="fas fa-phone text-white/80 text-[10px]"></i>
                        </div>
                        <p className="text-xl font-black text-white tracking-tight leading-tight mb-2">
                            {lead.phone || lead.mobile || 'No Number'}
                        </p>
                        {isAgent && (lead.phone || lead.mobile) && (
                            <div className="mt-4 flex items-center justify-end">
                                <ClickToCall
                                    leadId={lead.id}
                                    phoneNumber={lead.phone || lead.mobile || ''}
                                    leadName={lead.full_name || 'Lead'}
                                    assignedAgentId={lead.assigned_to}
                                    currentStatus={lead.status}
                                    className="!bg-white !text-emerald-700 !rounded-xl !px-4 !py-2 !font-black !text-xs !shadow-lg"
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Message & Description */}
            {(lead.message || lead.description) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {lead.message && (
                        <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-900/5 border border-neutral-100 p-8">
                            <h2 className="text-xl font-black text-neutral-800 mb-6 flex items-center tracking-tight">
                                <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center mr-3 border border-emerald-100">
                                    <i className="fas fa-comment-dots text-emerald-600"></i>
                                </div>
                                Inquiry Message
                            </h2>
                            <div className="text-base font-bold text-neutral-700 leading-relaxed bg-neutral-50/50 p-6 rounded-3xl border border-neutral-100">
                                <PretextContent text={lead.message} />
                            </div>
                        </div>
                    )}
                    {lead.description && (
                        <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-900/5 border border-neutral-100 p-8">
                            <h2 className="text-xl font-black text-neutral-800 mb-6 flex items-center tracking-tight">
                                <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center mr-3 border border-emerald-100">
                                    <i className="fas fa-align-left text-emerald-600"></i>
                                </div>
                                Account Notes
                            </h2>
                            <div className="text-base font-bold text-neutral-700 leading-relaxed bg-neutral-50/50 p-6 rounded-3xl border border-neutral-100">
                                <PretextContent text={lead.description} />
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Address & Company Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Company Card */}
                <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-900/5 border border-neutral-100 p-8">
                    <h2 className="text-xl font-black text-neutral-800 mb-6 flex items-center tracking-tight">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center mr-3 border border-emerald-100">
                            <i className="fas fa-building text-emerald-600"></i>
                        </div>
                        Professional Details
                    </h2>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="p-4 bg-neutral-50/50 rounded-2xl border border-neutral-100">
                            <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Company</label>
                            <p className="text-base font-black text-neutral-800 truncate">{lead.company || '-'}</p>
                        </div>
                        <div className="p-4 bg-neutral-50/50 rounded-2xl border border-neutral-100">
                            <label className="block text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">Industry</label>
                            <p className="text-base font-black text-neutral-800 truncate">{lead.industry || '-'}</p>
                        </div>
                    </div>
                </div>

                {/* Address Card */}
                <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-900/5 border border-neutral-100 p-8">
                    <h2 className="text-xl font-black text-neutral-800 mb-6 flex items-center tracking-tight">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center mr-3 border border-emerald-100">
                            <i className="fas fa-map-marker-alt text-emerald-600"></i>
                        </div>
                        Location
                    </h2>
                    <p className="text-base font-black text-neutral-800 leading-snug bg-neutral-50/50 p-6 rounded-3xl border border-neutral-100">
                        {[lead.street, lead.city, lead.state, lead.country].filter(Boolean).join(', ') || 'No address provided'}
                    </p>
                </div>
            </div>

            {/* Call History / Communications */}
            {(lead.phone || lead.mobile) && (
                <div className="bg-white rounded-[2.5rem] shadow-2xl shadow-emerald-900/5 border border-neutral-100 p-8">
                    <div className="flex items-center justify-between mb-8">
                        <h2 className="text-xl font-black text-neutral-800 flex items-center tracking-tight">
                            <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center mr-4 border border-emerald-100 shadow-sm">
                                <i className="fas fa-phone-alt text-emerald-600"></i>
                            </div>
                            Call Logs
                        </h2>
                    </div>
                    <div className="rounded-[2rem] overflow-hidden border border-neutral-100 bg-neutral-50/30">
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
