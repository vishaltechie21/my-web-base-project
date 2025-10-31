import { useState, useEffect } from 'react'
import { TaskService } from '../services/taskService'
import type { TaskWithDetails, TaskStatus, TaskPriority } from '../types/timeline'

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
  const [isEditing, setIsEditing] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    description: '',
    task_status: 'open' as TaskStatus,
    task_priority: 'normal' as TaskPriority
  })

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

    setIsSubmitting(true)

    try {
      const updates: any = {}
      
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
        descriptionChanged ? formData.description : undefined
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
      <div className="bg-white rounded-lg shadow-lg border border-neutral-200 w-full mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {asPage && showBackButton && (
              <button
                onClick={onClose}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
            )}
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
            {!isEditing && (
              <button
                onClick={() => setIsEditing(true)}
                className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <i className="fas fa-edit text-xs" />
                Edit
              </button>
            )}
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Status and Priority */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status
              </label>
              {isEditing ? (
                <select
                  value={formData.task_status}
                  onChange={(e) => handleInputChange('task_status', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              ) : (
                <span className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(task.task_metadata.task_status)}`}>
                  {task.task_metadata.task_status.charAt(0).toUpperCase() + task.task_metadata.task_status.slice(1)}
                </span>
              )}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Priority
              </label>
              {isEditing ? (
                <select
                  value={formData.task_priority}
                  onChange={(e) => handleInputChange('task_priority', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              ) : (
                <span className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${getPriorityColor(task.task_metadata.task_priority)}`}>
                  {task.task_metadata.task_priority.charAt(0).toUpperCase() + task.task_metadata.task_priority.slice(1)}
                </span>
              )}
            </div>
          </div>

          {/* Meeting Details (for meeting tasks) */}
          {task.task_metadata.task_type === 'meeting' && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h4 className="font-medium text-green-800 mb-2 flex items-center gap-2">
                <i className="fas fa-calendar-alt" />
                Meeting Details
              </h4>
              <div className="space-y-2 text-sm text-green-700">
                {task.task_metadata.meeting_date && (
                  <div className="flex items-center gap-2">
                    <i className="fas fa-calendar text-xs" />
                    <span>Date: {formatDate(task.task_metadata.meeting_date)}</span>
                  </div>
                )}
                {task.task_metadata.meeting_time && (
                  <div className="flex items-center gap-2">
                    <i className="fas fa-clock text-xs" />
                    <span>Time: {task.task_metadata.meeting_time}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Due Date */}
          {task.task_metadata.due_date && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Due Date
              </label>
              <div className="flex items-center gap-2 text-gray-600">
                <i className="fas fa-clock text-sm" />
                <span>{formatDate(task.task_metadata.due_date)}</span>
              </div>
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description
            </label>
            {isEditing ? (
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                rows={4}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                placeholder="Enter task description..."
              />
            ) : (
              <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg min-h-[100px]">
                {task.description ? (
                  <p className="text-gray-700 whitespace-pre-wrap">{task.description}</p>
                ) : (
                  <p className="text-gray-500 italic">No description provided</p>
                )}
              </div>
            )}
          </div>

          {/* Task Metadata */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <h4 className="font-medium text-gray-800 mb-3">Task Information</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-600">Created by:</span>
                <div className="font-medium text-gray-900">
                  {task.creator_name} ({task.creator_role.charAt(0).toUpperCase() + task.creator_role.slice(1)})
                </div>
              </div>
              <div>
                <span className="text-gray-600">Created on:</span>
                <div className="font-medium text-gray-900">
                  {formatDateTime(task.created_at)}
                </div>
              </div>
              {task.task_metadata.completed_at && (
                <>
                  <div>
                    <span className="text-gray-600">Completed on:</span>
                    <div className="font-medium text-gray-900">
                      {formatDateTime(task.task_metadata.completed_at)}
                    </div>
                  </div>
                </>
              )}
              {task.lead_name && (
                <div>
                  <span className="text-gray-600">Lead:</span>
                  <div className="font-medium text-gray-900">
                    {task.lead_name}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-200 flex-shrink-0">
          {isEditing ? (
            <div className="flex gap-3">
              <button
                onClick={handleCancelEdit}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSubmitting || !hasChanges}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="fas fa-save" />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          ) : (
            asPage ? (
              showBackButton ? (
                <button
                  onClick={onClose}
                  className="w-full px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors cursor-pointer"
                >
                  Back
                </button>
              ) : null
            ) : (
              <button
                onClick={onClose}
                className="w-full px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors cursor-pointer"
              >
                Close
              </button>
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
              {!isEditing && (
                <button
                  onClick={() => setIsEditing(true)}
                  className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
                >
                  <i className="fas fa-edit text-xs" />
                  Edit
                </button>
              )}
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Status and Priority */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Status
                </label>
                {isEditing ? (
                  <select
                    value={formData.task_status}
                    onChange={(e) => handleInputChange('task_status', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="open">Open</option>
                    <option value="closed">Closed</option>
                  </select>
                ) : (
                  <span className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${getStatusColor(task.task_metadata.task_status)}`}>
                    {task.task_metadata.task_status.charAt(0).toUpperCase() + task.task_metadata.task_status.slice(1)}
                  </span>
                )}
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Priority
                </label>
                {isEditing ? (
                  <select
                    value={formData.task_priority}
                    onChange={(e) => handleInputChange('task_priority', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                ) : (
                  <span className={`inline-flex px-3 py-1 rounded-full text-sm font-medium ${getPriorityColor(task.task_metadata.task_priority)}`}>
                    {task.task_metadata.task_priority.charAt(0).toUpperCase() + task.task_metadata.task_priority.slice(1)}
                  </span>
                )}
              </div>
            </div>

            {/* Meeting Details (for meeting tasks) */}
            {task.task_metadata.task_type === 'meeting' && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h4 className="font-medium text-green-800 mb-2 flex items-center gap-2">
                  <i className="fas fa-calendar-alt" />
                  Meeting Details
                </h4>
                <div className="space-y-2 text-sm text-green-700">
                  {task.task_metadata.meeting_date && (
                    <div className="flex items-center gap-2">
                      <i className="fas fa-calendar text-xs" />
                      <span>Date: {formatDate(task.task_metadata.meeting_date)}</span>
                    </div>
                  )}
                  {task.task_metadata.meeting_time && (
                    <div className="flex items-center gap-2">
                      <i className="fas fa-clock text-xs" />
                      <span>Time: {task.task_metadata.meeting_time}</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Due Date */}
            {task.task_metadata.due_date && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Due Date
                </label>
                <div className="flex items-center gap-2 text-gray-600">
                  <i className="fas fa-clock text-sm" />
                  <span>{formatDate(task.task_metadata.due_date)}</span>
                </div>
              </div>
            )}

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              {isEditing ? (
                <textarea
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  placeholder="Enter task description..."
                />
              ) : (
                <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg min-h-[100px]">
                  {task.description ? (
                    <p className="text-gray-700 whitespace-pre-wrap">{task.description}</p>
                  ) : (
                    <p className="text-gray-500 italic">No description provided</p>
                  )}
                </div>
              )}
            </div>

            {/* Task Metadata */}
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h4 className="font-medium text-gray-800 mb-3">Task Information</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-gray-600">Created by:</span>
                  <div className="font-medium text-gray-900">
                    {task.creator_name} ({task.creator_role.charAt(0).toUpperCase() + task.creator_role.slice(1)})
                  </div>
                </div>
                <div>
                  <span className="text-gray-600">Created on:</span>
                  <div className="font-medium text-gray-900">
                    {formatDateTime(task.created_at)}
                  </div>
                </div>
                {task.task_metadata.completed_at && (
                  <>
                    <div>
                      <span className="text-gray-600">Completed on:</span>
                      <div className="font-medium text-gray-900">
                        {formatDateTime(task.task_metadata.completed_at)}
                      </div>
                    </div>
                  </>
                )}
                {task.lead_name && (
                  <div>
                    <span className="text-gray-600">Lead:</span>
                    <div className="font-medium text-gray-900">
                      {task.lead_name}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-gray-200 flex-shrink-0">
            {isEditing ? (
              <div className="flex gap-3">
                <button
                  onClick={handleCancelEdit}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={isSubmitting || !hasChanges}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <i className="fas fa-spinner fa-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <i className="fas fa-save" />
                      Save Changes
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                onClick={onClose}
                className="w-full px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors cursor-pointer"
              >
                Close
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
