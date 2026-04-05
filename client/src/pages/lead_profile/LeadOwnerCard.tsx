import React from 'react'
import type { Database } from '../../../../supabase/types/database.types'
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
    areTopActionsTemporarilyDisabled
}: LeadOwnerCardProps) {
    if (!assignedUser || !assignedUser.name) {
        // If the user has permission to reassign, show an unassigned card instead of null
        const canAssign = profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator'
        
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
        <div className="relative overflow-hidden rounded-[28px] border border-[#d8ead9] bg-white shadow-[0_18px_45px_rgba(15,23,42,0.08)] mb-6 hover:shadow-[0_24px_55px_rgba(15,23,42,0.12)] transition-all duration-300">
            <button
                onClick={onToggleExpanded}
                className="w-full px-6 py-5 text-left cursor-pointer hover:opacity-95 transition-opacity duration-200"
                style={{
                    background: 'linear-gradient(135deg, #166534 0%, #16a34a 55%, #22c55e 100%)'
                }}
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-4 flex-1 min-w-0">
                        <div className="relative">
                            <div className="w-14 h-14 bg-white/90 rounded-full flex items-center justify-center border-2 border-white/40 shadow-lg">
                                <span className="text-success font-bold text-lg">
                                    {assignedUser.name.split(' ').map((n: string) => n[0]).join('').toUpperCase()}
                                </span>
                            </div>
                            <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-[#86efac] rounded-full border-2 border-white/50 flex items-center justify-center shadow-md">
                                <i className="fas fa-check text-white text-xs"></i>
                            </div>
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2">
                                <h3 className="text-xl font-bold text-white truncate drop-shadow-sm">
                                    {assignedUser.name}
                                    <span className="text-base font-medium ml-2 opacity-90">(Lead Owner)</span>
                                </h3>
                            </div>
                        </div>
                    </div>
                    <div className="flex-shrink-0 ml-4">
                        <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'} text-white text-lg transition-transform duration-200`}></i>
                    </div>
                </div>
            </button>

            {isExpanded && (
                <div className="px-6 py-4 bg-[linear-gradient(180deg,_#f7fcf8,_#ffffff)] border-t border-[#dbe7dc] transition-all duration-300 ease-in-out">
                    <div className="flex flex-wrap items-center gap-3">
                        {assignedUser.email && (
                            <a
                                href={`mailto:${assignedUser.email}`}
                                className="group inline-flex items-center space-x-2 px-4 py-2.5 bg-[#edf9ef] hover:bg-success/10 border border-success/20 rounded-xl text-sm font-semibold text-success-dark transition-all duration-200 hover:shadow-md hover:scale-105"
                                title={assignedUser.email}
                            >
                                <div className="w-8 h-8 bg-success/10 rounded-lg flex items-center justify-center group-hover:bg-success/20 transition-colors">
                                    <i className="fas fa-envelope text-success text-xs"></i>
                                </div>
                                <span className="truncate max-w-[200px]">{assignedUser.email}</span>
                                <i className="fas fa-external-link-alt text-success/60 text-xs opacity-0 group-hover:opacity-100 transition-opacity"></i>
                            </a>
                        )}

                        {assignedUser.phone && (
                            <div className="inline-flex items-center space-x-2 px-4 py-2.5 bg-success-light/50 border border-success/20 rounded-xl text-sm font-semibold text-success-dark">
                                <div className="w-8 h-8 bg-success/10 rounded-lg flex items-center justify-center">
                                    <i className="fas fa-phone text-success text-xs"></i>
                                </div>
                                <span className="truncate max-w-[150px]">{assignedUser.phone}</span>
                            </div>
                        )}

                        {(profile?.role === 'organization' || profile?.role === 'manager' || profile?.role === 'administrator') &&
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
                                className={`ml-auto px-4 py-2.5 text-sm font-medium text-success bg-success/10 border border-success/20 rounded-xl transition-colors duration-200 flex items-center gap-2 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success/20 cursor-pointer'}`}
                                title={`Reassign ${lead.is_deal ? 'deal' : 'lead'}`}
                            >
                                <i className="fas fa-user-edit"></i>
                                Reassign
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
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
}

type LeadRow = Database['public']['Tables']['leads']['Row']
