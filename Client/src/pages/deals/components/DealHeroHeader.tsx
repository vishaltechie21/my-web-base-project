import React from 'react'
import type { Database } from '../../../types/db'
import { formatDate } from '../../../utils/dateFormat'

type LeadRow = Database['public']['Tables']['leads']['Row']

interface DealHeroHeaderProps {
    lead: LeadRow
    onBack: () => void
    onRefresh: () => void
}

export default function DealHeroHeader({ lead, onBack, onRefresh }: DealHeroHeaderProps) {
    const fullName = lead.full_name || `${lead.first_name || ''} ${lead.last_name || ''}`.trim() || 'Unnamed Deal'
    const dealValue = lead.deal_value ? Number(lead.deal_value).toLocaleString('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }) : '₹0'

    return (
        <div className="relative overflow-hidden rounded-[3rem] bg-gradient-to-br from-emerald-600 via-emerald-500 to-teal-500 p-10 shadow-2xl border border-emerald-400/20">
            {/* Ambient Background Elements */}
            <div className="absolute inset-0 opacity-10 pointer-events-none" 
                 style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, white 1px, transparent 1px), radial-gradient(circle at 80% 20%, white 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3 blur-[100px]"></div>
            <div className="absolute bottom-0 left-0 w-96 h-96 bg-teal-400/10 rounded-full translate-y-1/2 -translate-x-1/4 blur-[80px]"></div>

            <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-10">
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-8">
                    {/* Action & Avatar */}
                    <div className="flex flex-col gap-4">
                        <button
                            onClick={onBack}
                            className="w-14 h-14 bg-white/10 hover:bg-white/20 text-white rounded-2xl flex items-center justify-center backdrop-blur-md border border-white/20 transition-all hover:-translate-x-1 shadow-lg group"
                        >
                            <i className="fas fa-arrow-left text-xl group-hover:scale-110 transition-transform"></i>
                        </button>
                        
                        <div className="relative">
                            <div className="w-28 h-28 bg-white rounded-[2rem] flex items-center justify-center shadow-2xl shadow-emerald-900/40 ring-8 ring-white/10">
                                <span className="text-emerald-600 text-5xl font-black tracking-tighter">
                                    {fullName[0].toUpperCase()}
                                </span>
                            </div>
                            <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-emerald-100 rounded-2xl flex items-center justify-center shadow-xl border-4 border-white">
                                <i className="fas fa-handshake text-emerald-600"></i>
                            </div>
                        </div>
                    </div>

                    {/* Info Section */}
                    <div className="flex-1 text-center sm:text-left space-y-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
                                <span className="px-4 py-1 bg-white/20 text-white rounded-full text-[10px] font-black uppercase tracking-widest border border-white/30 backdrop-blur-sm">
                                    Active Opportunity
                                </span>
                                <span className="px-4 py-1 bg-emerald-400/20 text-emerald-50 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-300/20 backdrop-blur-sm">
                                    {lead.deal_stage || 'Qualified'}
                                </span>
                            </div>
                            <h1 className="text-5xl md:text-6xl font-black text-white tracking-tight leading-[1.1]">
                                {fullName}
                            </h1>
                        </div>

                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-6">
                            <div className="flex items-center gap-3 text-emerald-50 bg-white/10 px-5 py-2.5 rounded-2xl border border-white/10 backdrop-blur-sm">
                                <i className="fas fa-building text-emerald-200"></i>
                                <span className="font-bold">{lead.company || 'Private Deal'}</span>
                            </div>
                            <div className="flex items-center gap-3 text-emerald-50 bg-white/10 px-5 py-2.5 rounded-2xl border border-white/10 backdrop-blur-sm">
                                <i className="fas fa-calendar-alt text-emerald-200"></i>
                                <span className="font-bold">Created {formatDate(lead.created_at)}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Value Section */}
                <div className="bg-white/10 backdrop-blur-xl rounded-[2.5rem] p-8 border border-white/20 shadow-2xl min-w-[280px] text-center sm:text-right">
                    <div className="text-[10px] font-black text-white/60 uppercase tracking-[0.2em] mb-2">Target Revenue</div>
                    <div className="text-5xl font-black text-white tracking-tighter mb-4">
                        {dealValue}
                    </div>
                    <div className="flex items-center justify-center sm:justify-end gap-3 mt-4 pt-4 border-t border-white/10">
                        <button className="w-11 h-11 bg-white text-emerald-600 rounded-xl flex items-center justify-center shadow-lg hover:scale-110 transition-all">
                            <i className="fas fa-phone"></i>
                        </button>
                        <button className="w-11 h-11 bg-[#25D366] text-white rounded-xl flex items-center justify-center shadow-lg hover:scale-110 transition-all">
                            <i className="fab fa-whatsapp"></i>
                        </button>
                        <button className="w-11 h-11 bg-[#0078D4] text-white rounded-xl flex items-center justify-center shadow-lg hover:scale-110 transition-all">
                            <i className="fas fa-envelope"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    )
}
