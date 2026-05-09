import React from 'react'
import type { Database } from '../../types/db'
import type { CrmUserProfile } from '../../types/user'

/**
 * Lead owner summary card with collapsible contact details.
 * Extracted from lead_profile.tsx to reduce container size while preserving behaviour.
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
    if (!assignedUser || !assignedUser.name) {
        // If the user has permission to reassign, show an unassigned card instead of null
        const canAssign = canAssignLead && (profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator')
        
        if (!canAssign) return null

        return (
            <div className="relative overflow-hidden rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 shadow-sm mb-6 p-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4">
                        <div className="w-14 h-14 bg-neutral-200 rounded-full flex items-center justify-center border-2 border-neutral-300">
                            <i className="fas fa-user-slash text-neutral-400 text-xl"></i>
                        </div>
                        <div>
                            <h3 className="text-xl font-bold text-neutral-600">
                                Unassigned
                                <span className="text-base font-medium ml-2 opacity-70">(No Owner)</span>
                            </h3>
                            <p className="text-sm text-neutral-500">Assign an agent to manage this lead</p>
                        </div>
                    </div>
                    <button
                        onClick={() => {
                            if (shouldBlockTopAction()) return
                            onOpenReassignModal()
                        }}
                        disabled={areTopActionsTemporarilyDisabled}
                        className={`px-4 py-2 bg-primary text-white rounded-xl font-semibold shadow-md hover:shadow-lg transition-all ${
                            areTopActionsTemporarilyDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-primary-dark active:scale-95'
                        }`}
                    >
                        <i className="fas fa-user-plus mr-2"></i>
                        Assign Agent
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="relative overflow-hidden rounded-2xl bg-white shadow-xl border border-neutral-100 hover:shadow-2xl transition-all duration-300 group">
            {/* Header / Main Info */}
            <div className="p-6">
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-lg font-bold text-neutral-800 flex items-center">
                        <i className="fas fa-user-tie mr-3 text-emerald-500"></i>
                        Assigned Manager
                    </h2>
                    {canAssignLead && (profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator') &&
                        !(lead.is_deal && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')) && (
                        <button
                            onClick={() => {
                                if (shouldBlockTopAction()) return
                                onOpenReassignModal()
                            }}
                            disabled={areTopActionsTemporarilyDisabled}
                            className={`p-2 rounded-xl transition-all duration-300 ${areTopActionsTemporarilyDisabled ? 'bg-neutral-100 text-neutral-400' : 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100 cursor-pointer hover:rotate-12'}`}
                            title="Reassign Agent"
                        >
                            <i className="fas fa-user-edit text-sm"></i>
                        </button>
                    )}
                </div>

                <div className="flex flex-col items-center text-center">
                    <div className="relative mb-4">
                        <div className="w-20 h-20 bg-gradient-to-br from-emerald-500 to-teal-500 rounded-2xl flex items-center justify-center shadow-xl border-4 border-white transform transition-transform group-hover:scale-105 duration-500">
                            <span className="text-white text-2xl font-black">
                                {assignedUser.name.split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                            </span>
                        </div>
                        <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-emerald-500 rounded-lg flex items-center justify-center border-2 border-white shadow-md">
                            <i className="fas fa-check text-white text-[10px]"></i>
                        </div>
                    </div>

                    <h3 className="text-xl font-extrabold text-neutral-900 mb-1 tracking-tight">
                        {assignedUser.name}
                    </h3>
                    <p className="text-xs font-bold text-emerald-600 uppercase tracking-widest mb-6">
                        Lead Owner
                    </p>

                    <div className="w-full space-y-3">
                        {assignedUser.email && (
                            <a
                                href={`mailto:${assignedUser.email}`}
                                className="flex items-center gap-3 p-3 bg-neutral-50 rounded-xl border border-neutral-100 hover:border-emerald-200 hover:bg-emerald-50/30 transition-all duration-300 group/link"
                            >
                                <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm border border-neutral-100 group-hover/link:bg-emerald-500 group-hover/link:text-white transition-all duration-300">
                                    <i className="fas fa-envelope text-xs"></i>
                                </div>
                                <span className="text-sm font-medium text-neutral-600 truncate">{assignedUser.email}</span>
                            </a>
                        )}

                        {assignedUser.phone && (
                            <div className="flex items-center gap-3 p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                                <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm border border-neutral-100">
                                    <i className="fas fa-phone text-xs text-emerald-500"></i>
                                </div>
                                <span className="text-sm font-medium text-neutral-600">{assignedUser.phone}</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Quick Stats Overlay (Minimalist) */}
            <div className="bg-emerald-600 px-6 py-3 flex items-center justify-between text-white/90">
                <div className="flex flex-col">
                    <span className="text-[10px] font-bold uppercase tracking-tighter opacity-70">Active Deals</span>
                    <span className="text-sm font-black">12</span>
                </div>
                <div className="w-px h-6 bg-white/20"></div>
                <div className="flex flex-col text-right">
                    <span className="text-[10px] font-bold uppercase tracking-tighter opacity-70">Success Rate</span>
                    <span className="text-sm font-black">84%</span>
                </div>
            </div>
        </div>
    )
    )
}

type LeadOwnerCardProps = {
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
