import React from 'react'
import type { Database } from '../../../types/db'
import type { CrmUserProfile } from '../../../types/user'
import { useFeatures } from '../../../hooks/useFeatures'
import { usePermissions } from '../../../components/layout/permissions-context'
import { canUserCreateTask } from '../../../utils/crmAccess'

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
    onEditLead,
    canEditLead
}: LeadProfileToolbarProps) {
    const { hasFeature } = useFeatures()
    const { hasPermission } = usePermissions()
    const isDealClosed = lead.is_deal === true && lead.deal_stage && (lead.deal_stage === 'Closed Won' || lead.deal_stage === 'Closed Lost')
    
    const showCreateTask = canUserCreateTask(profile, hasPermission, hasFeature)
    const hasTaskButtons = !isDealClosed && profile?.role !== 'administrator' && hasFeature('tasks')
    const hasEditButton = canEditLead && activeTab === 'overview' && !isDealClosed

    if (!hasTaskButtons && !hasEditButton) {
        return null
    }

    return (
        <div className="mb-6">
            <div className="bg-white rounded-lg shadow-sm border border-neutral-200 px-4 py-3">
                <div className="flex items-center gap-2 overflow-x-auto justify-between">
                    {hasTaskButtons && (
                        <div className="flex items-center gap-2">
                            {showCreateTask && profile?.role !== 'organization' && (
                                <button
                                    onClick={onCreateTask}
                                    disabled={areTopActionsTemporarilyDisabled}
                                    aria-disabled={areTopActionsTemporarilyDisabled}
                                    className={`whitespace-nowrap px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl transition-all duration-300 flex items-center gap-2 shadow-lg shadow-emerald-900/10 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:scale-[1.02] active:scale-95 cursor-pointer'}`}
                                >
                                    <i className="fas fa-plus"></i>
                                    Create Task
                                </button>
                            )}
                            <button
                                onClick={onShowOpenTasks}
                                disabled={areTopActionsTemporarilyDisabled}
                                aria-disabled={areTopActionsTemporarilyDisabled}
                                className={`whitespace-nowrap px-4 py-2 bg-warning text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-warning-dark cursor-pointer'}`}
                            >
                                <i className="fas fa-folder-open"></i>
                                Open Tasks
                                {taskCounts.open > 0 && (
                                    <span className="ml-1 bg-error text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
                                        {taskCounts.open}
                                    </span>
                                )}
                            </button>
                            <button
                                onClick={onShowClosedTasks}
                                disabled={areTopActionsTemporarilyDisabled}
                                aria-disabled={areTopActionsTemporarilyDisabled}
                                className={`whitespace-nowrap px-4 py-2 bg-error text-white rounded-lg transition-colors duration-200 flex items-center gap-2 shadow-sm ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-error-dark cursor-pointer'}`}
                            >
                                <i className="fas fa-check-circle"></i>
                                Closed Tasks
                                {taskCounts.closed > 0 && (
                                    <span className="ml-1 bg-success text-white text-xs rounded-full px-2 py-0.5 min-w-[1.25rem] h-5 flex items-center justify-center">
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
                                className={`whitespace-nowrap px-4 py-2 bg-neutral-100 text-neutral-700 rounded-lg transition-colors duration-200 flex items-center gap-2 ${areTopActionsTemporarilyDisabled ? 'opacity-60 cursor-not-allowed' : 'hover:bg-neutral-200 cursor-pointer'}`}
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
    canEditLead: boolean
}

type LeadRow = Database['public']['Tables']['leads']['Row']
