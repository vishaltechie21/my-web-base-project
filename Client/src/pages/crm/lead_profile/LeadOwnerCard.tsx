import React from 'react'
import type { Database } from '../../../types/db'
import type { CrmUserProfile } from '../../../types/user'

/**
 * Redesigned Lead Owner Card with premium Neo-Aurora emerald theme.
 * Replaces legacy blue elements with modern gradients and glassmorphism.
 */
export default function LeadOwnerCard({
    assignedUser,
    isExpanded,
    onToggleExpanded,
    lead,
    profile,
    shouldBlockTopAction,
    onOpenReassignModal,
    areTopActionsTemporarilyDisabled,
    canAssignLead
}: LeadOwnerCardProps) {
    if (!isExpanded) return null

    if (!assignedUser || !assignedUser.name) {
        const canAssign = canAssignLead
        
        if (!canAssign) return null

        return (
            <div className="relative overflow-hidden rounded-lg border-2 border-dashed border-emerald-200 bg-emerald-50/30 shadow-sm mb-6 p-6 transition-all duration-300 hover:border-emerald-300">
                <div className="flex flex-col items-center text-center space-y-4">
                    <div className="w-16 h-16 bg-white rounded-lg flex items-center justify-center shadow-md border border-emerald-100">
                        <i className="fas fa-user-plus text-emerald-400 text-2xl"></i>
                    </div>
                    <div>
                        <h3 className="text-lg font-bold text-emerald-900">
                            No Agent Assigned
                        </h3>
                        <p className="text-emerald-600/70 text-xs mt-1">Ready for assignment to your team</p>
                    </div>
                    <button
                        onClick={() => {
                            if (shouldBlockTopAction()) return
                            onOpenReassignModal()
                        }}
                        disabled={areTopActionsTemporarilyDisabled}
                        className={`mt-2 px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-lg font-bold shadow-md transition-all ${
                            areTopActionsTemporarilyDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:shadow-emerald-300 active:scale-95 text-xs'
                        }`}
                    >
                        <i className="fas fa-plus-circle mr-2"></i>
                        Assign Agent
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="relative overflow-hidden rounded-lg bg-white shadow-md border border-neutral-200 transition-all duration-350 hover:shadow-emerald-500/5 group">
            {/* Header / Main Info */}
            <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 bg-emerald-50 rounded-lg flex items-center justify-center border border-emerald-100">
                            <i className="fas fa-user-shield text-emerald-600 text-xs"></i>
                        </div>
                        <h2 className="text-sm font-bold text-neutral-800 tracking-tight">
                            Assigned Agent
                        </h2>
                    </div>
                    <div className="flex items-center gap-2">
                        {canAssignLead && (profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator') &&
                            !(lead.is_deal && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) && (
                            <button
                                onClick={() => {
                                    if (shouldBlockTopAction()) return
                                    onOpenReassignModal()
                                }}
                                disabled={areTopActionsTemporarilyDisabled}
                                className={`p-1.5 rounded-lg transition-all duration-300 ${areTopActionsTemporarilyDisabled ? 'bg-neutral-100 text-neutral-400' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-600 hover:text-white cursor-pointer shadow-sm'}`}
                                title="Reassign Agent"
                            >
                                <i className="fas fa-user-edit text-xs"></i>
                            </button>
                        )}
                        <button
                            onClick={onToggleExpanded}
                            className="w-8 h-8 rounded-lg bg-rose-50 text-rose-500 hover:bg-rose-100 transition-all duration-300 border border-rose-100 shadow-sm flex items-center justify-center cursor-pointer"
                            title="Close Section"
                        >
                            <i className="fas fa-times text-xs"></i>
                        </button>
                    </div>
                </div>

                <div className="flex flex-col items-center text-center">
                    <div className="relative mb-4">
                        <div className="w-20 h-20 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-lg flex items-center justify-center shadow-lg border-2 border-white transform transition-transform group-hover:scale-105 duration-700">
                            <span className="text-white text-2xl font-black">
                                {assignedUser.name.split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                            </span>
                        </div>
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-lg flex items-center justify-center border-2 border-white shadow-md">
                            <i className="fas fa-check text-white text-[10px]"></i>
                        </div>
                    </div>

                    <h3 className="text-lg font-bold text-neutral-900 mb-1 tracking-tight">
                        {assignedUser.name}
                    </h3>
                    <div className="inline-flex items-center px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded-md text-[9px] font-bold uppercase tracking-wider mb-6 border border-emerald-100/50">
                        Assigned Agent
                    </div>

                    <div className="w-full space-y-3">
                        {assignedUser.email && (
                            <a
                                href={`mailto:${assignedUser.email}`}
                                className="flex items-center gap-3 p-3 bg-neutral-50/50 rounded-lg border border-neutral-250 hover:border-emerald-250 hover:bg-emerald-50/30 transition-all duration-300 group/link"
                            >
                                <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm border border-neutral-200 group-hover/link:bg-emerald-500 group-hover/link:text-white transition-all duration-300">
                                    <i className="fas fa-envelope text-[10px]"></i>
                                </div>
                                <span className="text-xs font-semibold text-neutral-600 truncate">{assignedUser.email}</span>
                            </a>
                        )}

                        {assignedUser.phone && (
                            <div className="flex items-center gap-3 p-3 bg-neutral-50/50 rounded-lg border border-neutral-250">
                                <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm border border-neutral-200">
                                    <i className="fas fa-phone text-[10px] text-emerald-500"></i>
                                </div>
                                <span className="text-xs font-semibold text-neutral-600">{assignedUser.phone}</span>
                            </div>
                        )}

                        {canAssignLead &&
                        !(lead.is_deal && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) && (
                            <button
                                onClick={() => {
                                    if (shouldBlockTopAction()) {
                                        return
                                    }
                                    onOpenReassignModal()
                                }}
                                disabled={areTopActionsTemporarilyDisabled}
                                aria-disabled={areTopActionsTemporarilyDisabled}
                                className={`ml-auto px-3 py-1.5 text-xs font-bold text-primary bg-primary/10 border border-primary/20 rounded-lg transition-colors duration-200 flex items-center gap-1.5 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-primary/20 cursor-pointer'}`}
                                title={`Reassign ${lead.is_deal ? 'deal' : 'lead'}`}
                            >
                                <i className="fas fa-user-edit text-[10px]"></i>
                                Reassign
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Quick Stats Overlay (Premium Mint) */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-600 p-4 flex items-center justify-between text-white/90 rounded-b-lg">
                <div className="flex flex-col">
                    <span className="text-[9px] font-bold uppercase tracking-wider opacity-70">Leads Managed</span>
                    <span className="text-sm font-black tracking-tight">42</span>
                </div>
                <div className="w-px h-8 bg-white/20"></div>
                <div className="flex flex-col text-right">
                    <span className="text-[9px] font-bold uppercase tracking-wider opacity-70">Win Ratio</span>
                    <span className="text-sm font-black tracking-tight">84%</span>
                </div>
            </div>
        </div>
    )
}

interface LeadOwnerCardProps {
    assignedUser: Database['public']['Tables']['users']['Row'] | null
    isExpanded: boolean
    onToggleExpanded: () => void
    lead: LeadRow
    profile: CrmUserProfile | null
    shouldBlockTopAction: () => boolean
    onOpenReassignModal: () => void
    areTopActionsTemporarilyDisabled: boolean
    canAssignLead: boolean
}

type LeadRow = Database['public']['Tables']['leads']['Row']
