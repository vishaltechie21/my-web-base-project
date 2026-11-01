import React from 'react'
import type { Database } from '../../../../types/db'
import { formatDate } from '../../../../utils/dateFormat'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface DealDetailsGridProps {
    lead: LeadRow
}

export default function DealDetailsGrid({ lead }: DealDetailsGridProps) {
    const leadDetails = lead as LeadRow & {
        site_visit_date?: string | null
        project_id?: string | null
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Personal Intelligence Card */}
            <div className="bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm space-y-8">
                <h3 className="text-xl font-black text-neutral-900 flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center border border-emerald-100">
                        <i className="fas fa-id-card text-emerald-600"></i>
                    </div>
                    Intelligence
                </h3>
                
                <div className="grid grid-cols-1 gap-6">
                    <DetailItem label="Full Name" value={lead.full_name || '—'} icon="fa-user" />
                    <DetailItem label="Primary Contact" value={lead.phone || lead.mobile || '—'} icon="fa-phone" />
                    <DetailItem label="Email Address" value={lead.email || '—'} icon="fa-envelope" />
                    <DetailItem label="Organization" value={lead.company || '—'} icon="fa-building" />
                </div>
            </div>

            {/* Deal Architecture Card */}
            <div className="bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm space-y-8">
                <h3 className="text-xl font-black text-neutral-900 flex items-center gap-3">
                    <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center border border-teal-100">
                        <i className="fas fa-layer-group text-teal-600"></i>
                    </div>
                    Architecture
                </h3>
                
                <div className="grid grid-cols-1 gap-6">
                    <DetailItem label="Interest Level" value="High Intensity" icon="fa-fire" color="rose" />
                    <DetailItem label="Source Channel" value={lead.lead_source || 'Organic'} icon="fa-bullhorn" />
                    <DetailItem label="Platform" value={lead.ad_platform || 'Internal'} icon="fa-globe" />
                    <DetailItem label="Requirement" value={lead.message || 'Standard Inquiry'} icon="fa-comment-dots" />
                </div>
            </div>

            {/* Site Visit & Physical Card */}
            <div className="md:col-span-2 bg-white rounded-[2.5rem] p-8 border border-neutral-100 shadow-sm space-y-8">
                 <div className="flex items-center justify-between">
                    <h3 className="text-xl font-black text-neutral-900 flex items-center gap-3">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center border border-blue-100">
                            <i className="fas fa-map-location-dot text-blue-600"></i>
                        </div>
                        Field Intelligence
                    </h3>
                    <span className="px-4 py-1.5 bg-blue-50 text-blue-700 rounded-xl text-[10px] font-black uppercase tracking-widest border border-blue-100">
                        Physical Verification
                    </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div className="p-6 bg-neutral-50/50 rounded-3xl border border-neutral-100">
                        <div className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">Visit Scheduled</div>
                        <div className="text-lg font-black text-neutral-900">{leadDetails.site_visit_date ? formatDate(leadDetails.site_visit_date) : 'Not Scheduled'}</div>
                    </div>
                    <div className="p-6 bg-neutral-50/50 rounded-3xl border border-neutral-100">
                        <div className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">Project Interest</div>
                        <div className="text-lg font-black text-neutral-900">{leadDetails.project_id ? 'Verified Project' : 'General Inquiry'}</div>
                    </div>
                    <div className="p-6 bg-neutral-50/50 rounded-3xl border border-neutral-100">
                        <div className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2">Location Context</div>
                        <div className="text-lg font-black text-neutral-900 truncate">{lead.city || 'Undisclosed'}</div>
                    </div>
                </div>
            </div>
        </div>
    )
}

function DetailItem({ label, value, icon, color = 'emerald' }: { label: string, value: string, icon: string, color?: string }) {
    return (
        <div className="flex items-start gap-4 group">
            <div className={`w-10 h-10 rounded-xl bg-${color}-50 flex items-center justify-center text-${color}-600 border border-${color}-100/50 transition-transform group-hover:scale-110`}>
                <i className={`fas ${icon} text-sm`}></i>
            </div>
            <div className="flex-1 min-w-0">
                <div className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">{label}</div>
                <div className="text-base font-black text-neutral-900 truncate tracking-tight">{value}</div>
            </div>
        </div>
    )
}
