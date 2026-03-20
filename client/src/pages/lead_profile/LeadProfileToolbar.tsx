import React from 'react'
import type { Database } from '../../../../supabase/types/database.types'
import type { CrmUserProfile } from '../../types/user'
import { useFeatures } from '../../hooks/useFeatures'

/**
 * Lead profile toolbar that groups task actions and the edit toggle.
 * Keeps business logic in the container while rendering role-aware buttons.
 */
export default function LeadProfileToolbar({
    lead,
    profile,
    activeTab,
    areTopActionsTemporarilyDisabled,
    taskCounts,
    onCreateTask,
    onShowOpenTasks,
    onShowClosedTasks,
    onEditLead
}: LeadProfileToolbarProps) {
    const { hasFeature } = useFeatures()
    const isDealClosed = lead.is_deal === true && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')
    const hasTaskButtons = !isDealClosed && profile?.role !== 'administrator' && hasFeature('tasks')
    const hasEditButton = activeTab === 'overview' && !isDealClosed

    if (!hasTaskButtons && !hasEditButton) {
        return null
    }

    return (
        <div className="mb-6">
            <div className="rounded-[24px] border border-[#d8ead9] bg-[linear-gradient(180deg,_#f7fcf8,_#ffffff)] px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2 overflow-x-auto justify-between">
                    {hasTaskButtons && (
                        <div className="flex items-center gap-2">
                            {profile?.role !== 'organization' && (
                                <button
                                    onClick={onCreateTask}
                                    disabled={areTopActionsTemporarilyDisabled}
                                    aria-disabled={areTopActionsTemporarilyDisabled}
                                    className={`whitespace-nowrap px-4 py-2.5 bg-success text-white rounded-full transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success-dark cursor-pointer'}`}
                                >
                                    <i className="fas fa-plus"></i>
                                    Create Task
                                </button>
                            )}
                            <button
                                onClick={onShowOpenTasks}
                                disabled={areTopActionsTemporarilyDisabled}
                                aria-disabled={areTopActionsTemporarilyDisabled}
                                className={`whitespace-nowrap px-4 py-2.5 bg-[#edf9ef] text-success border border-success/20 rounded-full transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success hover:text-white cursor-pointer'}`}
                            >
                                <i className="fas fa-folder-open"></i>
                                Open Tasks
                                {taskCounts.open > 0 && (
                                    <span className="ml-1 bg-success text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                        {taskCounts.open}
                                    </span>
                                )}
                            </button>
                            <button
                                onClick={onShowClosedTasks}
                                disabled={areTopActionsTemporarilyDisabled}
                                aria-disabled={areTopActionsTemporarilyDisabled}
                                className={`whitespace-nowrap px-4 py-2.5 bg-[#166534] text-white rounded-full transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-[#14532d] cursor-pointer'}`}
                            >
                                <i className="fas fa-check-circle"></i>
                                Closed Tasks
                                {taskCounts.closed > 0 && (
                                    <span className="ml-1 bg-[#86efac] text-success-dark text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                        {taskCounts.closed}
                                    </span>
                                )}
                            </button>
                        </div>
                    )}

                    {hasEditButton && (
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => {
                                    if (!areTopActionsTemporarilyDisabled) {
                                        onEditLead()
                                    }
                                }}
                                disabled={areTopActionsTemporarilyDisabled}
                                aria-disabled={areTopActionsTemporarilyDisabled}
                                className={`whitespace-nowrap px-4 py-2.5 bg-white text-success border border-success/20 rounded-full transition-colors duration-200 flex items-center gap-2 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-success hover:text-white cursor-pointer'}`}
                            >
                                <i className="fas fa-edit"></i>
                                Edit
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

type LeadProfileToolbarProps = {
    lead: LeadRow
    profile: CrmUserProfile | null
    activeTab: 'overview' | 'timeline'
    areTopActionsTemporarilyDisabled: boolean
    taskCounts: { open: number; closed: number }
    onCreateTask: () => void
    onShowOpenTasks: () => void
    onShowClosedTasks: () => void
    onEditLead: () => void
}

type LeadRow = Database['public']['Tables']['leads']['Row']
