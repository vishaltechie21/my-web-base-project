import { useState, useEffect } from 'react'
import { TaskService } from '../services/taskService'
import { useProfile } from '../hooks/useProfile'
import type { TaskWithDetails, TaskStatus, TaskPriority, TaskMetadata } from '../types/timeline'

interface TaskDetailsModalProps {
  isOpen: boolean
  onClose: () => void
  onTaskUpdated: () => void
  task: TaskWithDetails | null
  asPage?: boolean // When true, renders as page instead of modal
  showBackButton?: boolean // When rendering as a page, control visibility of back button
}

export default function TaskDetailsModal({
  isOpen,
  onClose,
  onTaskUpdated,
  task,
  asPage = false,
  showBackButton = true
}: TaskDetailsModalProps) {
  const { data: profile } = useProfile()
  const [isEditing, setIsEditing] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    description: '',
    task_status: 'open' as TaskStatus,
    task_priority: 'normal' as TaskPriority
  })
  const guardMessage = 'Please save or cancel your changes before leaving the task.'
  const shouldGuardNavigation = Boolean(isOpen && isEditing && profile?.role === 'agent')

  // Check if user can edit (not organization)
  const canEditTask = profile?.role !== 'organization'

  // Initialize form data when task changes
  useEffect(() => {
    if (task) {
      setFormData({
        description: task.description || '',
        task_status: task.task_metadata.task_status,
        task_priority: task.task_metadata.task_priority
      })
      setIsEditing(false)
    }
  }, [task])

  useEffect(() => {
    const detail = shouldGuardNavigation
      ? { disabled: true, message: guardMessage }
      : { disabled: false }

    window.dispatchEvent(
      new CustomEvent('lead-profile-edit-state-change', {
        detail
      })
    )
  }, [shouldGuardNavigation, guardMessage])

  useEffect(() => {
    return () => {
      window.dispatchEvent(
        new CustomEvent('lead-profile-edit-state-change', {
          detail: { disabled: false }
        })
      )
    }
  }, [])

  // Handle escape key (only for modal, not page)
  useEffect(() => {
    if (asPage) return

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isEditing) {
          handleCancelEdit()
        } else {
          onClose()
        }
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, isEditing, onClose, asPage])

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleSave = async () => {
    if (!task) return

    // Prevent organization users from updating tasks
    if (profile?.role === 'organization') {
      alert('Organization users do not have permission to update tasks')
      return
    }

    setIsSubmitting(true)

    try {
      const updates: Partial<TaskMetadata> = {}

      // Check what has changed
      if (formData.task_status !== task.task_metadata.task_status) {
        updates.task_status = formData.task_status
      }

      if (formData.task_priority !== task.task_metadata.task_priority) {
        updates.task_priority = formData.task_priority
      }

      const descriptionChanged = formData.description !== (task.description || '')

      await TaskService.updateTask(
        task.id,
        updates,
        descriptionChanged ? formData.description : undefined,
        profile?.id
      )

      onTaskUpdated()
      setIsEditing(false)

      // If rendering as page, navigate back after save
      if (asPage) {
        // Small delay to ensure state updates are processed
        setTimeout(() => {
          onClose()
        }, 100)
      }
    } catch (error) {
      console.error('Error updating task:', error)
      alert('Failed to update task. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCancelEdit = () => {
    if (task) {
      setFormData({
        description: task.description || '',
        task_status: task.task_metadata.task_status,
        task_priority: task.task_metadata.task_priority
      })
    }
    setIsEditing(false)
  }

  const getTaskTypeIcon = (taskType: string) => {
    switch (taskType) {
      case 'call':
        return 'fas fa-phone'
      case 'meeting':
        return 'fas fa-calendar-alt'
      case 'email':
        return 'fas fa-envelope'
      default:
        return 'fas fa-tasks'
    }
  }

  const getTaskTypeColor = (taskType: string) => {
    switch (taskType) {
      case 'call':
        return 'text-blue-600 bg-blue-100'
      case 'meeting':
        return 'text-green-600 bg-green-100'
      case 'email':
        return 'text-purple-600 bg-purple-100'
      default:
        return 'text-gray-600 bg-gray-100'
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'text-red-600 bg-red-100'
      case 'high':
        return 'text-orange-600 bg-orange-100'
      case 'normal':
        return 'text-blue-600 bg-blue-100'
      case 'low':
        return 'text-gray-600 bg-gray-100'
      default:
        return 'text-gray-600 bg-gray-100'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'text-yellow-700 bg-yellow-100'
      case 'closed':
        return 'text-green-700 bg-green-100'
      default:
        return 'text-gray-600 bg-gray-100'
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  }

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (!isOpen || !task) return null

  const hasChanges =
    formData.description !== (task.description || '') ||
    formData.task_status !== task.task_metadata.task_status ||
    formData.task_priority !== task.task_metadata.task_priority

  // Render as page or modal based on asPage prop
  if (asPage) {
    return (
      <div className="bg-background-secondary rounded-lg shadow-lg border w-full mx-auto">
        {/* Header - Only show when showBackButton is true (no page header above) */}
        {showBackButton && (
          <div className="flex items-center justify-between p-6 border-b border-neutral-200 flex-shrink-0">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                onClick={onClose}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              {/* Task Type Icon */}
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${getTaskTypeColor(task.task_metadata.task_type)}`}>
                <i className={`${getTaskTypeIcon(task.task_metadata.task_type)} text-lg`} />
              </div>

              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-semibold text-neutral-900 truncate">
                  {task.task_metadata.task_subject}
                </h3>
                <p className="text-sm text-neutral-500">
                  {task.task_metadata.task_type.charAt(0).toUpperCase() + task.task_metadata.task_type.slice(1)} Task
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!isEditing && canEditTask && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-3 py-1.5 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors flex items-center gap-2"
                >
                  <i className="fas fa-edit text-xs" />
                  Edit
                </button>
              )}
            </div>
          </div>
        )}

        {/* Edit button in top right when header is hidden */}
        {!showBackButton && (
          <div className="flex items-center justify-end p-6 border-b border-neutral-200">
            {!isEditing && canEditTask && (
              <button
                onClick={() => setIsEditing(true)}
                className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors flex items-center gap-2"
              >
                <i className="fas fa-edit text-sm" />
                Edit
              </button>
            )}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status, Priority, and Due Date Section */}
          <div className={`grid gap-6 ${task.task_metadata.due_date ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
            <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
              <label className="block text-sm font-semibold text-neutral-700 mb-3">
                Status
              </label>
              {isEditing && canEditTask ? (
                <select
                  value={formData.task_status}
                  onChange={(e) => handleInputChange('task_status', e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                >
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              ) : (
                <div className="mt-1">
                  <span className={`inline-flex px-4 py-2 rounded-lg text-sm font-medium ${getStatusColor(task.task_metadata.task_status)}`}>
                    {task.task_metadata.task_status.charAt(0).toUpperCase() + task.task_metadata.task_status.slice(1)}
                  </span>
                </div>
              )}
            </div>

            <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
              <label className="block text-sm font-semibold text-neutral-700 mb-3">
                Priority
              </label>
              {isEditing && canEditTask ? (
                <select
                  value={formData.task_priority}
                  onChange={(e) => handleInputChange('task_priority', e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              ) : (
                <div className="mt-1">
                  <span className={`inline-flex px-4 py-2 rounded-lg text-sm font-medium ${getPriorityColor(task.task_metadata.task_priority)}`}>
                    {task.task_metadata.task_priority.charAt(0).toUpperCase() + task.task_metadata.task_priority.slice(1)}
                  </span>
                </div>
              )}
            </div>

            {/* Due Date Section */}
            {task.task_metadata.due_date && (
              <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
                <label className="block text-sm font-semibold text-neutral-700 mb-3">
                  Due Date
                </label>
                <div className="flex items-center gap-3 text-neutral-700">
                  <div className="w-8 h-8 bg-warning/10 rounded-lg flex items-center justify-center">
                    <i className="fas fa-clock text-warning text-sm"></i>
                  </div>
                  <span className="font-medium">{formatDate(task.task_metadata.due_date)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Meeting Details (for meeting tasks) */}
          {task.task_metadata.task_type === 'meeting' && (
            <div className="bg-success-light border border-success rounded-lg p-5">
              <h4 className="font-semibold text-success-dark mb-4 flex items-center gap-2">
                <i className="fas fa-calendar-alt text-success" />
                Meeting Details
              </h4>
              <div className="space-y-3 text-sm">
                {task.task_metadata.meeting_date && (
                  <div className="flex items-center gap-3 text-success-dark">
                    <div className="w-6 h-6 bg-success/20 rounded flex items-center justify-center">
                      <i className="fas fa-calendar text-success text-xs" />
                    </div>
                    <span className="font-medium">Date: {formatDate(task.task_metadata.meeting_date)}</span>
                  </div>
                )}
                {task.task_metadata.meeting_time && (
                  <div className="flex items-center gap-3 text-success-dark">
                    <div className="w-6 h-6 bg-success/20 rounded flex items-center justify-center">
                      <i className="fas fa-clock text-success text-xs" />
                    </div>
                    <span className="font-medium">Time: {task.task_metadata.meeting_time}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Description Section */}
          <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
            <label className="block text-sm font-semibold text-neutral-700 mb-3">
              Description
            </label>
            {isEditing && canEditTask ? (
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                rows={5}
                className="w-full px-4 py-3 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                placeholder="Enter task description..."
              />
            ) : (
              <div className="p-4 bg-white border border-neutral-200 rounded-lg min-h-[120px]">
                {task.description ? (
                  <p className="text-neutral-700 whitespace-pre-wrap leading-relaxed">{task.description}</p>
                ) : (
                  <p className="text-neutral-400 italic">No description provided</p>
                )}
              </div>
            )}
          </div>

          {/* Task Information Section */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-5">
            <h4 className="text-sm font-semibold text-neutral-900 mb-4 flex items-center gap-2">
              <i className="fas fa-info-circle text-neutral-600"></i>
              Task Information
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <span className="text-neutral-600 text-xs uppercase tracking-wide">Created by</span>
                <div className="font-medium text-neutral-900 text-base">
                  {task.creator_name} ({task.creator_role.charAt(0).toUpperCase() + task.creator_role.slice(1)})
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-neutral-600 text-xs uppercase tracking-wide">Created on</span>
                <div className="font-medium text-neutral-900 text-base">
                  {formatDateTime(task.created_at)}
                </div>
              </div>
              {task.task_metadata.completed_at && (
                <div className="space-y-1">
                  <span className="text-neutral-600 text-xs uppercase tracking-wide">Completed on</span>
                  <div className="font-medium text-neutral-900 text-base">
                    {formatDateTime(task.task_metadata.completed_at)}
                  </div>
                </div>
              )}
              {task.lead_name && (
                <div className="space-y-1">
                  <span className="text-neutral-600 text-xs uppercase tracking-wide">Lead</span>
                  <div className="font-medium text-neutral-900 text-base">
                    {task.lead_name}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-neutral-200 flex-shrink-0">
          {isEditing ? (
            <div className="flex justify-end gap-2">
              <button
                onClick={handleCancelEdit}
                className="px-3 py-1.5 text-sm border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSubmitting || !hasChanges}
                className="px-3 py-1.5 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin text-xs" />
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="fas fa-save text-xs" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          ) : (
            asPage ? (
              showBackButton ? (
                <div className="flex justify-end">
                  <button
                    onClick={onClose}
                    className="px-3 py-1.5 text-sm bg-error text-white rounded-lg hover:bg-error-dark transition-colors cursor-pointer"
                  >
                    Back
                  </button>
                </div>
              ) : null
            ) : (
              <div className="flex justify-end">
                <button
                  onClick={onClose}
                  className="px-3 py-1.5 text-sm bg-error text-white rounded-lg hover:bg-error-dark transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            )
          )}
        </div>
      </div>
    )
  }

  // Render as modal (original behavior)
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Background blur overlay */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-md transition-all duration-300"
        onClick={isEditing ? undefined : onClose}
      />

      {/* Modal container */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col transform transition-all">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {/* Task Type Icon */}
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${getTaskTypeColor(task.task_metadata.task_type)}`}>
                <i className={`${getTaskTypeIcon(task.task_metadata.task_type)} text-lg`} />
              </div>

              <div className="flex-1 min-w-0">
                <h3 className="text-lg font-semibold text-gray-900 truncate">
                  {task.task_metadata.task_subject}
                </h3>
                <p className="text-sm text-gray-500">
                  {task.task_metadata.task_type.charAt(0).toUpperCase() + task.task_metadata.task_type.slice(1)} Task
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!isEditing && canEditTask && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-3 py-1.5 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors flex items-center gap-2"
                >
                  <i className="fas fa-edit text-xs" />
                  Edit
                </button>
              )}
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Status, Priority, and Due Date Section */}
            <div className={`grid gap-6 ${task.task_metadata.due_date ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
              <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
                <label className="block text-sm font-semibold text-neutral-700 mb-3">
                  Status
                </label>
                {isEditing && canEditTask ? (
                  <select
                    value={formData.task_status}
                    onChange={(e) => handleInputChange('task_status', e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  >
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                ) : (
                  <div className="mt-1">
                    <span className={`inline-flex px-4 py-2 rounded-lg text-sm font-medium ${getStatusColor(task.task_metadata.task_status)}`}>
                      {task.task_metadata.task_status.charAt(0).toUpperCase() + task.task_metadata.task_status.slice(1)}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
                <label className="block text-sm font-semibold text-neutral-700 mb-3">
                  Priority
                </label>
                {isEditing && canEditTask ? (
                  <select
                    value={formData.task_priority}
                    onChange={(e) => handleInputChange('task_priority', e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                ) : (
                  <div className="mt-1">
                    <span className={`inline-flex px-4 py-2 rounded-lg text-sm font-medium ${getPriorityColor(task.task_metadata.task_priority)}`}>
                      {task.task_metadata.task_priority.charAt(0).toUpperCase() + task.task_metadata.task_priority.slice(1)}
                    </span>
                  </div>
                )}
              </div>

              {/* Due Date Section */}
              {task.task_metadata.due_date && (
                <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
                  <label className="block text-sm font-semibold text-neutral-700 mb-3">
                    Due Date
                  </label>
                  <div className="flex items-center gap-3 text-neutral-700">
                    <div className="w-8 h-8 bg-warning/10 rounded-lg flex items-center justify-center">
                      <i className="fas fa-clock text-warning text-sm"></i>
                    </div>
                    <span className="font-medium">{formatDate(task.task_metadata.due_date)}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Meeting Details (for meeting tasks) */}
            {task.task_metadata.task_type === 'meeting' && (
              <div className="bg-success-light border border-success rounded-lg p-5">
                <h4 className="font-semibold text-success-dark mb-4 flex items-center gap-2">
                  <i className="fas fa-calendar-alt text-success" />
                  Meeting Details
                </h4>
                <div className="space-y-3 text-sm">
                  {task.task_metadata.meeting_date && (
                    <div className="flex items-center gap-3 text-success-dark">
                      <div className="w-6 h-6 bg-success/20 rounded flex items-center justify-center">
                        <i className="fas fa-calendar text-success text-xs" />
                      </div>
                      <span className="font-medium">Date: {formatDate(task.task_metadata.meeting_date)}</span>
                    </div>
                  )}
                  {task.task_metadata.meeting_time && (
                    <div className="flex items-center gap-3 text-success-dark">
                      <div className="w-6 h-6 bg-success/20 rounded flex items-center justify-center">
                        <i className="fas fa-clock text-success text-xs" />
                      </div>
                      <span className="font-medium">Time: {task.task_metadata.meeting_time}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Description Section */}
            <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
              <label className="block text-sm font-semibold text-neutral-700 mb-3">
                Description
              </label>
              {isEditing && canEditTask ? (
                <textarea
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  rows={5}
                  className="w-full px-4 py-3 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all resize-none"
                  placeholder="Enter task description..."
                />
              ) : (
                <div className="p-4 bg-white border border-neutral-200 rounded-lg min-h-[120px]">
                  {task.description ? (
                    <p className="text-neutral-700 whitespace-pre-wrap leading-relaxed">{task.description}</p>
                  ) : (
                    <p className="text-neutral-400 italic">No description provided</p>
                  )}
                </div>
              )}
            </div>

            {/* Task Information Section */}
            <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-5">
              <h4 className="text-sm font-semibold text-neutral-900 mb-4 flex items-center gap-2">
                <i className="fas fa-info-circle text-neutral-600"></i>
                Task Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <span className="text-neutral-600 text-xs uppercase tracking-wide">Created by</span>
                  <div className="font-medium text-neutral-900 text-base">
                    {task.creator_name} ({task.creator_role.charAt(0).toUpperCase() + task.creator_role.slice(1)})
                  </div>
                </div>
                <div className="space-y-1">
                  <span className="text-neutral-600 text-xs uppercase tracking-wide">Created on</span>
                  <div className="font-medium text-neutral-900 text-base">
                    {formatDateTime(task.created_at)}
                  </div>
                </div>
                {task.task_metadata.completed_at && (
                  <div className="space-y-1">
                    <span className="text-neutral-600 text-xs uppercase tracking-wide">Completed on</span>
                    <div className="font-medium text-neutral-900 text-base">
                      {formatDateTime(task.task_metadata.completed_at)}
                    </div>
                  </div>
                )}
                {task.lead_name && (
                  <div className="space-y-1">
                    <span className="text-neutral-600 text-xs uppercase tracking-wide">Lead</span>
                    <div className="font-medium text-neutral-900 text-base">
                      {task.lead_name}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-neutral-200 flex-shrink-0">
            {isEditing ? (
              <div className="flex justify-end gap-2">
                <button
                  onClick={handleCancelEdit}
                  className="px-3 py-1.5 text-sm border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={isSubmitting || !hasChanges}
                  className="px-3 py-1.5 text-sm bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin text-xs" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save text-xs" />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="flex justify-end">
                <button
                  onClick={onClose}
                  className="px-3 py-1.5 text-sm bg-error text-white rounded-lg hover:bg-error-dark transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}