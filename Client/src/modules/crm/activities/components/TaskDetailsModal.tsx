import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom'
import { TaskService } from '@crm/activities/api/taskService'
import { useProfile } from '@shared/hooks/useProfile'
import type { TaskWithDetails, TaskStatus, TaskPriority, TaskMetadata } from '@crm/activities/types'
import Swal from 'sweetalert2'
import { useUnsavedChangesPrompt } from '@shared/hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '@shared/hooks/useNavigationGuard'
import { validateInputLength, MAX_GENERAL_TEXT_LENGTH } from '@shared/utils/inputSanitizers'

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
  const navigate = useNavigate()
  const [isEditing, setIsEditing] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState({
    description: '',
    task_status: 'open' as TaskStatus,
    task_priority: 'normal' as TaskPriority,
    due_date: '',
    due_time: ''
  })
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const guardMessage = 'Please save or cancel your changes before leaving the task.'
  const shouldGuardNavigation = Boolean(isOpen && isEditing && profile?.role === 'agent')

  const navigationTargetTimeoutRef = useRef<number | null>(null)

  const releaseAndNavigate = useCallback(
    (target: To | number, options?: NavigateOptions) => {
      if (!asPage) {
        onClose()
        if (navigationTargetTimeoutRef.current) {
          window.clearTimeout(navigationTargetTimeoutRef.current)
        }
        navigationTargetTimeoutRef.current = window.setTimeout(() => {
          if (typeof target === 'number') {
            navigate(target)
          } else {
            navigate(target, options)
          }
        }, 80)
        return
      }

      if (typeof target === 'number') {
        navigate(target)
      } else {
        navigate(target, options)
      }
    },
    [asPage, navigate, onClose]
  )

  const { attemptNavigation } = useNavigationGuard(guardMessage)

  // Check if user can edit (organization cannot edit, and closed tasks are immutable)
  const canEditTask = profile?.role !== 'organization' && task?.task_metadata.task_status !== 'closed'

  // Helper function to format due_date for input (YYYY-MM-DD format)
  const formatDueDateForInput = (dateString: string | null | undefined): string => {
    if (!dateString) return ''
    try {
      const date = new Date(dateString)
      if (!isNaN(date.getTime())) {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
      }
    } catch (e) {
      console.error('Error parsing due_date:', e)
    }
    return ''
  }

  const handleCancelEdit = useCallback(() => {
    if (task) {
      setFormData({
        description: (task.description || '').trim(),
        task_status: task.task_metadata.task_status,
        task_priority: task.task_metadata.task_priority,
        due_date: formatDueDateForInput(task.task_metadata.due_date),
        due_time: task.task_metadata.due_time || ''
      })
    }
    setDescriptionError(null)
    setIsEditing(false)
  }, [task])

  // Initialize form data when task changes
  useEffect(() => {
    if (task) {
      setFormData({
        description: (task.description || '').trim(),
        task_status: task.task_metadata.task_status,
        task_priority: task.task_metadata.task_priority,
        due_date: formatDueDateForInput(task.task_metadata.due_date),
        due_time: task.task_metadata.due_time || ''
      })
      setDescriptionError(null)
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
  }, [isOpen, isEditing, onClose, asPage, handleCancelEdit])

  useEffect(() => {
    return () => {
      if (navigationTargetTimeoutRef.current) {
        window.clearTimeout(navigationTargetTimeoutRef.current)
      }
    }
  }, [])

  const handleInputChange = (field: string, value: string) => {
    // Clear validation errors when user changes input
    if (field === 'description' && descriptionError) {
      setDescriptionError(null)
    }

    let sanitizedValue = value

    // Sanitize description: allow alphanumeric, spaces, and common punctuation
    if (field === 'description') {
      sanitizedValue = value.replace(/[^A-Za-z0-9\s\-_.,!?()\n]/g, '')
      // Limit to max length
      if (sanitizedValue.length > MAX_GENERAL_TEXT_LENGTH) {
        sanitizedValue = sanitizedValue.slice(0, MAX_GENERAL_TEXT_LENGTH)
      }

      // Validate character limit
      const lengthError = validateInputLength(sanitizedValue, 'text', MAX_GENERAL_TEXT_LENGTH)
      setDescriptionError(lengthError)
    }

    // Use sanitized value for description, original value for other fields
    const finalValue = field === 'description' ? sanitizedValue : value

    setFormData(prev => ({
      ...prev,
      [field]: finalValue
    }))
  }

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!task) {
      return false
    }

    if (profile?.role === 'organization') {
      alert('Organization users do not have permission to update tasks')
      return false
    }

    // Clear description error first
    setDescriptionError(null)

    // Validate description character limits
    const descriptionLengthError = validateInputLength(formData.description, 'text', MAX_GENERAL_TEXT_LENGTH)
    if (descriptionLengthError) {
      setDescriptionError(descriptionLengthError)
      return false
    }

    if (formData.due_date) {
      const selectedDate = new Date(formData.due_date)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      selectedDate.setHours(0, 0, 0, 0)

      if (selectedDate < today) {
        await Swal.fire({
          title: 'Invalid Date',
          text: 'Due date cannot be in the past.',
          icon: 'error',
          confirmButtonColor: '#1F2937',
        })
        return false
      }

      if (formData.due_time) {
        const [hours, minutes] = formData.due_time.split(':').map(Number)
        const dueDateTime = new Date(selectedDate)
        dueDateTime.setHours(hours, minutes, 0, 0)
        const now = new Date()
        
        if (dueDateTime < now) {
          await Swal.fire({
            title: 'Invalid Time',
            text: 'Due time cannot be in the past.',
            icon: 'error',
            confirmButtonColor: '#1F2937',
          })
          return false
        }
      }
    }

    setIsSubmitting(true)

    try {
      const updates: Partial<TaskMetadata> = {}

      if (formData.task_status !== task.task_metadata.task_status) {
        updates.task_status = formData.task_status
      }

      if (formData.task_priority !== task.task_metadata.task_priority) {
        updates.task_priority = formData.task_priority
      }

      // Handle due_date update
      const currentDueDate = task.task_metadata.due_date || ''
      const newDueDate = formData.due_date.trim()
      if (newDueDate !== currentDueDate) {
        updates.due_date = newDueDate || undefined
      }

      // Handle due_time update
      const currentDueTime = task.task_metadata.due_time || ''
      const newDueTime = formData.due_time.trim()
      if (newDueTime !== currentDueTime) {
        updates.due_time = newDueTime || undefined
      }

      const trimmedDescription = formData.description.trim()
      const currentDescription = (task.description || '').trim()
      const descriptionChanged = trimmedDescription !== currentDescription

      await TaskService.updateTask(
        task.id,
        updates,
        descriptionChanged ? (trimmedDescription || undefined) : undefined,
        profile?.id
      )

      onTaskUpdated()
      setIsEditing(false)
      return true
    } catch (error) {
      console.error('Error updating task:', error)
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to update task. Please try again.'

      await Swal.fire({
        title: 'Update Failed',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'Got it',
        confirmButtonColor: '#1F2937',
        didOpen: () => {
          const container = document.querySelector('.swal2-container') as HTMLElement
          if (container) {
            container.style.zIndex = '10010'
          }
          const backdrop = document.querySelector('.swal2-backdrop-show') as HTMLElement
          if (backdrop) {
            backdrop.style.zIndex = '10009'
          }
        }
      })
      return false
    } finally {
      setIsSubmitting(false)
    }
  }, [task, profile?.role, formData.task_status, formData.task_priority, formData.description, formData.due_date, formData.due_time, onTaskUpdated, profile?.id])

  useUnsavedChangesPrompt({
    active: shouldGuardNavigation,
    message: guardMessage,
    confirmText: 'Save Changes',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      const success = await handleSave()
      if (!success) {
        return false
      }
      releaseAndNavigate(to, options)
      return false
    },
    onDeny: async (to, options) => {
      handleCancelEdit()
      releaseAndNavigate(to, options)
      return false
    }
  })

  useEffect(() => {
    const detail = shouldGuardNavigation
      ? { disabled: true, message: guardMessage }
      : { disabled: false }

    window.dispatchEvent(
      new CustomEvent('lead-profile-edit-state-change', {
        detail
      })
    )

    return () => {
      window.dispatchEvent(
        new CustomEvent('lead-profile-edit-state-change', {
          detail: { disabled: false }
        })
      )
    }
  }, [shouldGuardNavigation, guardMessage])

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

  const formatRoleLabel = (role?: string | null) => {
    if (!role) return ''
    return role.charAt(0).toUpperCase() + role.slice(1)
  }

  const formatNameWithRole = (name?: string | null, role?: string | null) => {
    if (!name || !name.trim()) return ''
    const roleLabel = formatRoleLabel(role)
    return roleLabel ? `${name} (${roleLabel})` : name
  }

  const renderDetailItem = (
    label: string,
    value: string,
    action?: { label: string; onClick: () => void }
  ) => (
    <div className="space-y-1">
      <span className="text-neutral-600 text-xs uppercase tracking-wide">{label}</span>
      <div className="flex items-center gap-3">
        <div className="font-medium text-neutral-900 text-base">{value}</div>
        {action && (
          <button
            type="button"
            onClick={action.onClick}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-primary border border-primary rounded-lg hover:bg-primary/10 transition-colors duration-200"
          >
            <i className="fas fa-external-link-alt text-[10px]"></i>
            {action.label}
          </button>
        )}
      </div>
    </div>
  )

  const handleViewLead = (leadId: string | null) => {
    if (!leadId) {
      return
    }

    const target = `/leads/profile/${leadId}`
    if (shouldGuardNavigation) {
      void attemptNavigation(target)
      return
    }

    releaseAndNavigate(target)
  }

  const handleBackClick = () => {
    if (shouldGuardNavigation) {
      void attemptNavigation(-1)
      return
    }

    if (asPage) {
      navigate(-1)
    } else {
      onClose()
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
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

  const renderLeadAssignmentSection = () => {
    const assignedAgentDisplay =
      formatNameWithRole(task.assigned_agent_name, task.assigned_agent_role) ||
      (task.assigned_agent_id ? 'Assigned agent details unavailable' : 'Not assigned yet')

    const leadDisplay =
      task.lead_name && task.lead_name.trim().length > 0 ? task.lead_name : 'Lead unavailable'
    const createdByDisplay = formatNameWithRole(task.creator_name, task.creator_role) || 'Unknown'
    const createdOnDisplay = formatDateTime(task.created_at)
    const closedByDisplay =
      task.task_metadata.task_status === 'closed'
        ? formatNameWithRole(task.task_metadata.completed_by_name ?? null, task.task_metadata.completed_by_role ?? null) ||
        'Agent details unavailable'
        : 'Task not closed yet'

    return (
      <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-5">
        <h4 className="text-sm font-semibold text-neutral-900 mb-4 flex items-center gap-2">
          <i className="fas fa-id-badge text-neutral-600"></i>
          Lead & Assignment
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          {renderDetailItem(
            'Lead',
            leadDisplay,
            task.lead_id
              ? {
                label: 'View Lead',
                onClick: () => handleViewLead(task.lead_id)
              }
              : undefined
          )}
          {renderDetailItem('Lead Owner', assignedAgentDisplay)}
          {renderDetailItem('Created on', createdOnDisplay)}
          {renderDetailItem('Created by', createdByDisplay)}
          {renderDetailItem('Closed by', closedByDisplay)}
        </div>
      </div>
    )
  }

  const renderTaskInformationSection = () => {
    if (task.task_metadata.task_status !== 'closed') {
      return null
    }

    const closedByDisplay =
      formatNameWithRole(task.task_metadata.completed_by_name ?? null, task.task_metadata.completed_by_role ?? null) ||
      'Agent details unavailable'
    const completionDate = task.task_metadata.completed_at
      ? formatDateTime(task.task_metadata.completed_at)
      : 'Completion date unavailable'

    return (
      <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-5">
        <h4 className="text-sm font-semibold text-neutral-900 mb-4 flex items-center gap-2">
          <i className="fas fa-info-circle text-neutral-600"></i>
          Task Information
        </h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          {renderDetailItem('Completed on', completionDate)}
          {renderDetailItem('Closed by', closedByDisplay)}
        </div>
      </div>
    )
  }

  const hasChanges =
    formData.description.trim() !== (task.description || '').trim() ||
    formData.task_status !== task.task_metadata.task_status ||
    formData.task_priority !== task.task_metadata.task_priority ||
    formData.due_date !== formatDueDateForInput(task.task_metadata.due_date) ||
    formData.due_time !== (task.task_metadata.due_time || '')

  // Render as page or modal based on asPage prop
  if (asPage) {
    return (
      <div className="bg-background-secondary rounded-lg shadow-lg border w-full mx-auto">
        
        {showBackButton && (
          <div className="flex items-center justify-between p-6 border-b border-neutral-200 flex-shrink-0">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <button
                onClick={handleBackClick}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              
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

        
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          
          <div className={`grid gap-6 ${(task.task_metadata.due_date || (isEditing && canEditTask)) ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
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

            
            {(task.task_metadata.due_date || (isEditing && canEditTask)) && (
              <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
                <label className="block text-sm font-semibold text-neutral-700 mb-3">
                  Due Date & Time
                </label>
                {isEditing && canEditTask ? (
                  <div className="space-y-3">
                    <div>
                      <input
                        type="date"
                        value={formData.due_date}
                        onChange={(e) => handleInputChange('due_date', e.target.value)}
                        min={(() => {
                          const today = new Date()
                          const year = today.getFullYear()
                          const month = String(today.getMonth() + 1).padStart(2, '0')
                          const day = String(today.getDate()).padStart(2, '0')
                          return `${year}-${month}-${day}`
                        })()}
                        className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-neutral-600 mb-1">
                        Time (24-hour format)
                      </label>
                      <input
                        type="time"
                        value={formData.due_time}
                        onChange={(e) => handleInputChange('due_time', e.target.value)}
                        min={(() => {
                           if (!formData.due_date) return undefined;
                           const today = new Date();
                           const selectedDate = new Date(formData.due_date);
                           if (selectedDate.getFullYear() === today.getFullYear() &&
                               selectedDate.getMonth() === today.getMonth() &&
                               selectedDate.getDate() === today.getDate()) {
                             const hours = String(today.getHours()).padStart(2, '0');
                             const minutes = String(today.getMinutes()).padStart(2, '0');
                             return `${hours}:${minutes}`;
                           }
                           return undefined;
                        })()}
                        className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      />
                      <p className="text-xs text-neutral-500 mt-1">
                        Leave time empty if not needed
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 text-neutral-700">
                    <div className="w-8 h-8 bg-warning/10 rounded-lg flex items-center justify-center">
                      <i className="fas fa-clock text-warning text-sm"></i>
                    </div>
                    <span className="font-medium">
                      {task.task_metadata.due_date ? (
                        <>
                          {formatDate(task.task_metadata.due_date)}
                          {task.task_metadata.due_time && ` at ${task.task_metadata.due_time}`}
                        </>
                      ) : (
                        'Not set'
                      )}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          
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

          {renderLeadAssignmentSection()}

          
          <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
            <label className="block text-sm font-semibold text-neutral-700 mb-3">
              Description
            </label>
            {isEditing && canEditTask ? (
              <>
                <textarea
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  rows={5}
                  maxLength={MAX_GENERAL_TEXT_LENGTH}
                  aria-invalid={descriptionError ? 'true' : 'false'}
                  className={`w-full px-4 py-3 bg-white border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all resize-none break-words overflow-wrap-anywhere whitespace-pre-wrap ${descriptionError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                    }`}
                  placeholder="Enter task description..."
                  style={{ wordBreak: 'break-word', overflowWrap: 'break-word' }}
                />
                {descriptionError && (
                  <p className="mt-1 text-sm text-error">{descriptionError}</p>
                )}
              </>
            ) : (
              <div className="p-4 bg-white border border-neutral-200 rounded-lg min-h-[120px]">
                {task.description && task.description.trim() ? (
                  <p className="text-neutral-700 whitespace-pre-wrap leading-relaxed break-words">{task.description.trim()}</p>
                ) : (
                  <p className="text-neutral-400 italic">No description provided</p>
                )}
              </div>
            )}
          </div>

          {renderTaskInformationSection()}
        </div>

        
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
                onClick={() => { void handleSave() }}
                disabled={isSubmitting || !hasChanges || Boolean(descriptionError)}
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
                    onClick={handleBackClick}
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
      
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-md transition-all duration-300"
        onClick={isEditing ? undefined : onClose}
      />

      
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col transform transition-all">
          
          <div className="flex items-center justify-between p-6 border-b border-gray-200 flex-shrink-0">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              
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

          
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            
            <div className={`grid gap-6 ${(task.task_metadata.due_date || (isEditing && canEditTask)) ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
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

              
              {(task.task_metadata.due_date || (isEditing && canEditTask)) && (
                <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
                  <label className="block text-sm font-semibold text-neutral-700 mb-3">
                    Due Date & Time
                  </label>
                  {isEditing && canEditTask ? (
                    <div className="space-y-3">
                      <div>
                        <input
                          type="date"
                          value={formData.due_date}
                          onChange={(e) => handleInputChange('due_date', e.target.value)}
                          min={(() => {
                            const today = new Date()
                            const year = today.getFullYear()
                            const month = String(today.getMonth() + 1).padStart(2, '0')
                            const day = String(today.getDate()).padStart(2, '0')
                            return `${year}-${month}-${day}`
                          })()}
                          className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-neutral-600 mb-1">
                          Time (24-hour format)
                        </label>
                        <input
                          type="time"
                          value={formData.due_time}
                          onChange={(e) => handleInputChange('due_time', e.target.value)}
                          className="w-full px-4 py-2.5 bg-white border border-neutral-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                        />
                        <p className="text-xs text-neutral-500 mt-1">
                          Leave time empty if not needed
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-neutral-700">
                      <div className="w-8 h-8 bg-warning/10 rounded-lg flex items-center justify-center">
                        <i className="fas fa-clock text-warning text-sm"></i>
                      </div>
                      <span className="font-medium">
                        {task.task_metadata.due_date ? (
                          <>
                            {formatDate(task.task_metadata.due_date)}
                            {task.task_metadata.due_time && ` at ${task.task_metadata.due_time}`}
                          </>
                        ) : (
                          'Not set'
                        )}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            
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

            {renderLeadAssignmentSection()}

            
            <div className="bg-neutral-50 rounded-lg p-4 border border-neutral-200">
              <label className="block text-sm font-semibold text-neutral-700 mb-3">
                Description
              </label>
              {isEditing && canEditTask ? (
                <>
                  <textarea
                    value={formData.description}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    rows={5}
                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                    aria-invalid={descriptionError ? 'true' : 'false'}
                    className={`w-full px-4 py-3 bg-white border rounded-lg text-sm focus:outline-none focus:ring-2 transition-all resize-none break-words overflow-wrap-anywhere whitespace-pre-wrap ${descriptionError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                      }`}
                    placeholder="Enter task description..."
                    style={{ wordBreak: 'break-word', overflowWrap: 'break-word' }}
                  />
                  {descriptionError && (
                    <p className="mt-1 text-sm text-error">{descriptionError}</p>
                  )}
                </>
              ) : (
                <div className="p-4 bg-white border border-neutral-200 rounded-lg min-h-[120px]">
                  {task.description && task.description.trim() ? (
                    <p className="text-neutral-700 whitespace-pre-wrap leading-relaxed break-words">{task.description.trim()}</p>
                  ) : (
                    <p className="text-neutral-400 italic">No description provided</p>
                  )}
                </div>
              )}
            </div>

            {renderTaskInformationSection()}
          </div>

          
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
                  onClick={() => { void handleSave() }}
                  disabled={isSubmitting || !hasChanges || Boolean(descriptionError)}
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
