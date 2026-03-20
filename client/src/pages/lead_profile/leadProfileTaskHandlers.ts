import React from 'react'
import type { NavigateFunction } from 'react-router-dom'

import { TaskService } from '../../services/taskService'
import type { TaskWithDetails } from '../../types/timeline'
import type { Database } from '../../../../supabase/types/database.types'

// Encapsulates task-related helpers for the lead profile page.

type LeadRow = Database['public']['Tables']['leads']['Row']

interface CreateTaskHandlersDeps {
    lead: LeadRow | null
    navigate: NavigateFunction
    shouldBlockTopAction: () => boolean
    setTaskListStatus: React.Dispatch<React.SetStateAction<'open' | 'closed'>>
    setShowTaskListModal: React.Dispatch<React.SetStateAction<boolean>>
    setTaskCounts: React.Dispatch<React.SetStateAction<{ open: number; closed: number }>>
    getActiveTab: () => 'overview' | 'timeline'
}

export const createTaskHandlers = ({
    lead,
    navigate,
    shouldBlockTopAction,
    setTaskListStatus,
    setShowTaskListModal,
    setTaskCounts,
    getActiveTab
}: CreateTaskHandlersDeps) => {
    const loadTaskCounts = async () => {
        if (!lead?.id) return

        try {
            const counts = await TaskService.getTaskCounts(lead.id)
            setTaskCounts(counts)
        } catch (error) {
            console.error('Error loading task counts:', error)
        }
    }

    const handleCreateTask = () => {
        if (shouldBlockTopAction()) {
            return
        }
        navigate(`/activities/new?leadId=${lead?.id}`)
    }

    const handleOpenTasks = () => {
        if (shouldBlockTopAction()) {
            return
        }
        if (lead?.id) {
            try {
                sessionStorage.setItem('activitiesLeadId', lead.id)
            } catch {
                // Ignore session storage errors
            }
            navigate(`/activities?leadId=${lead.id}`)
            return
        }
        setTaskListStatus('open')
        setShowTaskListModal(true)
    }

    const handleClosedTasks = () => {
        if (shouldBlockTopAction()) {
            return
        }
        if (lead?.id) {
            try {
                sessionStorage.setItem('activitiesLeadId', lead.id)
            } catch {
                // Ignore session storage errors
            }
            navigate(`/activities/closed?leadId=${lead.id}`)
            return
        }
        setTaskListStatus('closed')
        setShowTaskListModal(true)
    }

    const handleTaskCreated = () => {
        void loadTaskCounts()
        if (getActiveTab() === 'timeline') {
            // Timeline component handles its own refresh
        }
    }

    const handleTaskUpdated = () => {
        void loadTaskCounts()
        setShowTaskListModal(false)
        if (getActiveTab() === 'timeline') {
            // Timeline component handles its own refresh
        }
    }

    const handleTaskClick = (task: TaskWithDetails) => {
        navigate(`/activities/${task.id}`)
    }

    return {
        loadTaskCounts,
        handleCreateTask,
        handleOpenTasks,
        handleClosedTasks,
        handleTaskCreated,
        handleTaskUpdated,
        handleTaskClick
    }
}

