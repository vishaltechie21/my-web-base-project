import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom'
import { TaskService } from '../services/taskService'
import { useProfile } from '../hooks/useProfile'
import type { TaskType, TaskPriority, CreateTaskData } from '../types/timeline'
import Swal from 'sweetalert2'
import { useUnsavedChangesPrompt } from '../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../hooks/useNavigationGuard'

interface CreateTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onTaskCreated: () => void
  leadId: string
  asPage?: boolean
  initialTaskType?: TaskType
}

const TASK_SUBJECT_ALPHA_REGEX = /[A-Za-z]/

export default function CreateTaskModal({
  isOpen,
  onClose,
  onTaskCreated,
  leadId,
  asPage = false,
  initialTaskType
}: CreateTaskModalProps) {
  const { data: profile } = useProfile()
  const navigate = useNavigate()
  const [step, setStep] = useState<'type' | 'form'>('type')
  const [selectedTaskType, setSelectedTaskType] = useState<TaskType | null>(initialTaskType || null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const guardMessage = 'Please save or cancel the task before leaving this page.'

  const shouldGuardNavigation =
    Boolean(asPage && isOpen && profile?.role === 'agent' && step === 'form')

  const formRef = useRef<HTMLFormElement | null>(null)
  const pendingNavigationRef = useRef<{ to: To | number; options?: NavigateOptions } | null>(null)

  const releaseAndNavigate = useCallback(
    (target: To | number, options?: NavigateOptions) => {
      if (typeof target === 'number') {
        navigate(target)
      } else {
        navigate(target, options)
      }
    },
    [navigate]
  )

  const { attemptNavigation } = useNavigationGuard(guardMessage)

  // Prevent organization users from creating tasks
  useEffect(() => {
    if (profile?.role === 'organization') {
      // Redirect organization users away from task creation
      if (asPage) {
        navigate(-1)
      } else {
        onClose()
      }
    }
  }, [profile, asPage, onClose, navigate])

  // Sync step with URL/initialTaskType prop when in page mode
  useEffect(() => {
    if (asPage) {
      if (initialTaskType) {
        // We're on /activities/new/:taskType route - show form
        setStep('form')
        setSelectedTaskType(initialTaskType)
      } else {
        // We're on /activities/new route - show type selection
        setStep('type')
        setSelectedTaskType(null)
      }
    } else {
      // For modal mode, if initialTaskType is provided, start on form step
      if (initialTaskType) {
        setStep('form')
        setSelectedTaskType(initialTaskType)
      }
    }
  }, [initialTaskType, asPage])

  // Form data
  const [formData, setFormData] = useState({
    task_subject: '',
    description: '',
    task_priority: 'normal' as TaskPriority,
    meeting_date: '',
    meeting_time: '',
    due_date: '',
    due_time: ''
  })

  // Validation errors
  const [validationError, setValidationError] = useState<string | null>(null)
  const [taskSubjectError, setTaskSubjectError] = useState<string | null>(null)

  // Get today's date in YYYY-MM-DD format for min attribute
  const getTodayDate = () => {
    const today = new Date()
    const year = today.getFullYear()
    const month = String(today.getMonth() + 1).padStart(2, '0')
    const day = String(today.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  // Get current time in HH:MM format for min attribute when today is selected
  const getCurrentTime = () => {
    const now = new Date()
    const hours = String(now.getHours()).padStart(2, '0')
    const minutes = String(now.getMinutes()).padStart(2, '0')
    return `${hours}:${minutes}`
  }

  // Check if the selected due date is today
  const isTodaySelected = () => {
    if (!formData.due_date) return false
    const selectedDate = new Date(formData.due_date)
    const today = new Date()
    return (
      selectedDate.getFullYear() === today.getFullYear() &&
      selectedDate.getMonth() === today.getMonth() &&
      selectedDate.getDate() === today.getDate()
    )
  }

  // Check if the selected meeting date is today
  const isMeetingTodaySelected = () => {
    if (!formData.meeting_date) return false
    const selectedDate = new Date(formData.meeting_date)
    const today = new Date()
    return (
      selectedDate.getFullYear() === today.getFullYear() &&
      selectedDate.getMonth() === today.getMonth() &&
      selectedDate.getDate() === today.getDate()
    )
  }

  // Reset form when modal opens/closes (only for modal mode, not page mode)
  useEffect(() => {
    if (isOpen && !asPage) {
      setStep('type')
      setSelectedTaskType(null)
      setFormData({
        task_subject: '',
        description: '',
        task_priority: 'normal',
        meeting_date: '',
        meeting_time: '',
        due_date: '',
        due_time: ''
      })
      setValidationError(null)
      setTaskSubjectError(null)
    }
  }, [isOpen, asPage])

  useUnsavedChangesPrompt({
    active: shouldGuardNavigation,
    message: guardMessage,
    confirmText: 'Save Task',
    denyText: 'Discard Task',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      if (!formRef.current) {
        return false
      }
      pendingNavigationRef.current = { to, options }
      formRef.current.requestSubmit()
      return false
    },
    onDeny: async (to, options) => {
      pendingNavigationRef.current = null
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

  // Handle escape key (only for modal, not page)
  useEffect(() => {
    if (asPage) return

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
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
  }, [isOpen, onClose, asPage])

  const handleTimeFocus = (e: any) => {
    e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  const taskTypes = [
    {
      type: 'call' as TaskType,
      icon: 'fas fa-phone',
      title: 'Call Task',
      description: 'Schedule or track a phone call',
      color: 'bg-info hover:bg-info-dark'
    },
    {
      type: 'meeting' as TaskType,
      icon: 'fas fa-calendar-alt',
      title: 'Meeting Task',
      description: 'Schedule a meeting with date and time',
      color: 'bg-success hover:bg-success-dark'
    },
    {
      type: 'email' as TaskType,
      icon: 'fas fa-envelope',
      title: 'Email Task',
      description: 'Send or follow up on an email',
      color: 'bg-primary hover:bg-primary-dark'
    }
  ]

  const handleTaskTypeSelect = (taskType: TaskType) => {
    if (asPage) {
      // Navigate to the form route
      navigate(`/activities/new/${taskType}?leadId=${leadId}`, { replace: true })
    } else {
      setSelectedTaskType(taskType)
      setStep('form')
    }
  }

  const handleInputChange = (field: string, value: string) => {
    // Clear validation error when user changes input
    if (validationError) {
      setValidationError(null)
    }

    let sanitizedValue = value

    // Sanitize task_subject: allow alphanumeric, spaces, and common punctuation
    if (field === 'task_subject') {
      sanitizedValue = value.replace(/[^A-Za-z0-9\s\-_.,!?()]/g, '')
      if (!sanitizedValue.trim()) {
        setTaskSubjectError(null)
      } else if (!TASK_SUBJECT_ALPHA_REGEX.test(sanitizedValue)) {
        setTaskSubjectError('Task subject must include at least one alphabetic character.')
      } else {
        setTaskSubjectError(null)
      }
    }
    
    // Sanitize description: allow alphanumeric, spaces, and common punctuation
    if (field === 'description') {
      sanitizedValue = value.replace(/[^A-Za-z0-9\s\-_.,!?()\n]/g, '')
    }
    
    // Use sanitized value for updates
    const finalValue = field === 'task_subject' || field === 'description' ? sanitizedValue : value

    // Auto-sync due date/time with meeting date/time for meeting tasks
    if (selectedTaskType === 'meeting') {
      if (field === 'meeting_date') {
        // Validate meeting date first
        const selectedDate = new Date(finalValue)
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        selectedDate.setHours(0, 0, 0, 0)

        if (selectedDate < today) {
          setValidationError('Meeting date cannot be in the past. Please select today or a future date.')
          return
        }

        // If meeting_time is also set, validate the combined date and time
        if (formData.meeting_time) {
          const [hours, minutes] = formData.meeting_time.split(':').map(Number)
          const meetingDateTime = new Date(selectedDate)
          meetingDateTime.setHours(hours, minutes, 0, 0)
          const now = new Date()

          if (meetingDateTime < now) {
            setValidationError('Meeting date and time cannot be in the past. Please select a future date and time.')
            return
          }
        }

        // Auto-sync due date to match meeting date
        setFormData(prev => ({
          ...prev,
          meeting_date: finalValue,
          due_date: finalValue
        }))
        return
      }

      if (field === 'meeting_time') {
        const [hours, minutes] = finalValue.split(':').map(Number)
        const baseDate = formData.meeting_date ? new Date(formData.meeting_date) : new Date()
        const meetingDateTime = new Date(baseDate)
        meetingDateTime.setHours(hours, minutes, 0, 0)
        const now = new Date()

        const safeValue = meetingDateTime < now ? getCurrentTime() : finalValue

        setValidationError(null)

        setFormData(prev => ({
          ...prev,
          meeting_time: safeValue,
          due_time: safeValue
        }))
        return
      }
    }

    // Validate due date if being set (for non-meeting tasks)
    if (field === 'due_date' && finalValue) {
      const selectedDate = new Date(finalValue)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      selectedDate.setHours(0, 0, 0, 0)

      if (selectedDate < today) {
        setValidationError('Due date cannot be in the past. Please select today or a future date.')
        return
      }

      // If due_time is also set, validate the combined date and time
      if (formData.due_time) {
        const [hours, minutes] = formData.due_time.split(':').map(Number)
        const dueDateTime = new Date(selectedDate)
        dueDateTime.setHours(hours, minutes, 0, 0)
        const now = new Date()

        if (dueDateTime < now) {
          setValidationError('Due date and time cannot be in the past. Please select a future date and time.')
          return
        }
      }
    }

    if (field === 'due_time' && finalValue) {
      const [hours, minutes] = finalValue.split(':').map(Number)
      const baseDate = formData.due_date ? new Date(formData.due_date) : new Date()
      const dueDateTime = new Date(baseDate)
      dueDateTime.setHours(hours, minutes, 0, 0)
      const now = new Date()

      const safeValue = dueDateTime < now ? getCurrentTime() : finalValue

      setValidationError(null)

      setFormData(prev => ({
        ...prev,
        due_time: safeValue
      }))
      return
    }

    // Validate meeting date if being set (for meeting tasks - fallback validation)
    if (field === 'meeting_date' && finalValue) {
      const selectedDate = new Date(finalValue)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      selectedDate.setHours(0, 0, 0, 0)

      if (selectedDate < today) {
        setValidationError('Meeting date cannot be in the past. Please select today or a future date.')
        return
      }

      // If meeting_time is also set, validate the combined date and time
      if (formData.meeting_time) {
        const [hours, minutes] = formData.meeting_time.split(':').map(Number)
        const meetingDateTime = new Date(selectedDate)
        meetingDateTime.setHours(hours, minutes, 0, 0)
        const now = new Date()

        if (meetingDateTime < now) {
          setValidationError('Meeting date and time cannot be in the past. Please select a future date and time.')
          return
        }
      }
    }

    if (field === 'meeting_time' && finalValue) {
      const [hours, minutes] = finalValue.split(':').map(Number)
      const baseDate = formData.meeting_date ? new Date(formData.meeting_date) : new Date()
      const meetingDateTime = new Date(baseDate)
      meetingDateTime.setHours(hours, minutes, 0, 0)
      const now = new Date()

      if (meetingDateTime < now) {
        setValidationError(null)
        setFormData(prev => ({
          ...prev,
          meeting_time: getCurrentTime()
        }))
        return
      }
    }
    
    setFormData(prev => ({
      ...prev,
      [field]: finalValue
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedTaskType || !profile) return

    if (!TASK_SUBJECT_ALPHA_REGEX.test(formData.task_subject)) {
      setTaskSubjectError('Task subject must include at least one alphabetic character.')
      return
    }

    // Prevent organization users from creating tasks
    if (profile.role === 'organization') {
      alert('Organization users do not have permission to create tasks')
      return
    }

    // Validate meeting date and time is not in the past (for meeting tasks)
    if (selectedTaskType === 'meeting') {
      if (formData.meeting_date) {
        const meetingDate = new Date(formData.meeting_date)
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        meetingDate.setHours(0, 0, 0, 0)

        if (meetingDate < today) {
          setValidationError('Meeting date cannot be in the past. Please select today or a future date.')
          setIsSubmitting(false)
          return
        }

        // If meeting_time is also set, validate the combined date and time
        if (formData.meeting_time) {
          const [hours, minutes] = formData.meeting_time.split(':').map(Number)
          const meetingDateTime = new Date(meetingDate)
          meetingDateTime.setHours(hours, minutes, 0, 0)
          const now = new Date()

          if (meetingDateTime < now) {
            setValidationError('Meeting date and time cannot be in the past. Please select a future date and time.')
            setIsSubmitting(false)
            return
          }
        }
      }
    }

    // Validate due date/time is not in the past
    if (formData.due_date) {
      const dueDate = new Date(formData.due_date)
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      dueDate.setHours(0, 0, 0, 0)

      if (dueDate < today) {
        setValidationError('Due date cannot be in the past. Please select today or a future date.')
        setIsSubmitting(false)
        return
      }

      if (formData.due_time) {
        const [hours, minutes] = formData.due_time.split(':').map(Number)
        const dueDateTime = new Date(dueDate)
        dueDateTime.setHours(hours, minutes, 0, 0)
        const now = new Date()

        if (dueDateTime < now) {
          setValidationError('Due date and time cannot be in the past. Please select a future date and time.')
          setIsSubmitting(false)
          return
        }
      }
    } else if (formData.due_time) {
      const [hours, minutes] = formData.due_time.split(':').map(Number)
      const dueDateTime = new Date()
      dueDateTime.setHours(hours, minutes, 0, 0)
      const now = new Date()
      if (dueDateTime < now) {
        setValidationError('Due date and time cannot be in the past. Please select a future date and time.')
        setIsSubmitting(false)
        return
      }
    }

    setIsSubmitting(true)
    setValidationError(null)

    try {
      // For meeting tasks, ensure due_date and due_time are synced with meeting_date and meeting_time
      const finalDueDate = selectedTaskType === 'meeting' 
        ? (formData.meeting_date || formData.due_date || undefined)
        : (formData.due_date || undefined)
      
      const finalDueTime = selectedTaskType === 'meeting'
        ? (formData.meeting_time || formData.due_time || undefined)
        : (formData.due_time || undefined)

      const taskData: CreateTaskData = {
        lead_id: leadId,
        task_type: selectedTaskType,
        task_subject: formData.task_subject,
        description: formData.description,
        task_priority: formData.task_priority,
        meeting_date: formData.meeting_date || undefined,
        meeting_time: formData.meeting_time || undefined,
        due_date: finalDueDate,
        due_time: finalDueTime,
        agent_id: profile.id,
        organization_id: profile.organization_id || profile.id
      }

      await TaskService.createTask(taskData)
      onTaskCreated()
      if (asPage) {
        const pendingNavigation = pendingNavigationRef.current
        if (pendingNavigation) {
          pendingNavigationRef.current = null
          releaseAndNavigate(pendingNavigation.to, pendingNavigation.options)
        } else {
          releaseAndNavigate(`/leads/profile/${leadId}`)
        }
      } else {
        onClose()
      }
    } catch (error) {
      console.error('Error creating task:', error)
      alert('Failed to create task. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // New unified back/cancel handler
  const handleBackOrCancel = async () => {
    if (isSubmitting) {
      await Swal.fire({
        title: 'Please wait',
        text: 'We are still creating the task. This will only take a moment.',
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }

    if (asPage) {
      await attemptNavigation(-1)
      return
    }

    onClose()
  }

  if (!isOpen) return null

  // Render as page or modal based on asPage prop
  if (asPage) {
    // Get task type icon and color for header
    const getTaskTypeIcon = (type: TaskType | null) => {
      if (!type) return 'fas fa-tasks'
      return taskTypes.find(t => t.type === type)?.icon || 'fas fa-tasks'
    }

    const getTaskTypeColor = (type: TaskType | null) => {
      if (!type) return 'bg-primary'
      const taskType = taskTypes.find(t => t.type === type)
      if (taskType?.type === 'call') return 'bg-info'
      if (taskType?.type === 'meeting') return 'bg-success'
      if (taskType?.type === 'email') return 'bg-primary'
      return 'bg-primary'
    }

    return (
      <div className="bg-neutral-50">
        <div className="mx-auto w-full max-w-7xl">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <button
                  onClick={handleBackOrCancel}
                  className="mr-3 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                  title="Go back"
                >
                  <i className="fas fa-arrow-left text-xl"></i>
                </button>
                <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                  <i className={`${getTaskTypeIcon(selectedTaskType)} text-white text-xl`}></i>
                </div>
                <div>
                  <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                    {step === 'type' ? 'Create New Task' : `Create ${selectedTaskType?.charAt(0).toUpperCase()}${selectedTaskType?.slice(1)} Task`}
                  </h1>
                  <p className="text-neutral-600 text-lg">
                    {step === 'type' ? 'Choose the type of task to create' : 'Fill in the task details'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Content */}
          <div>
            {step === 'type' ? (
              // Step 1: Task Type Selection
              <div className="bg-background-secondary rounded-2xl shadow-lg border border-neutral-200">
                <div className="px-8 py-5 border-b border-neutral-200 bg-neutral-50">
                  <h2 className="text-lg font-bold text-neutral-900 flex items-center">
                    <i className="fas fa-list text-primary mr-3"></i>
                    Select Task Type
                  </h2>
                  <p className="text-sm text-neutral-600 mt-1 ml-8">Choose the type of task you want to create</p>
                </div>
                <div className="px-8 py-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {taskTypes.map((taskType) => (
                      <button
                        key={taskType.type}
                        onClick={() => handleTaskTypeSelect(taskType.type)}
                        className={`p-6 rounded-xl border-2 border-transparent ${taskType.color} text-white transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary shadow-lg hover:shadow-xl`}
                      >
                        <div className="flex flex-col items-center gap-4">
                          <div className="w-16 h-16 bg-background-secondary/20 rounded-full flex items-center justify-center border-2 border-background-secondary/30">
                            <i className={`${taskType.icon} text-2xl text-white`} />
                          </div>
                          <div className="text-center">
                            <h4 className="font-semibold text-xl mb-1">{taskType.title}</h4>
                            <p className="text-sm opacity-90">{taskType.description}</p>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              // Step 2: Task Form
              <form ref={formRef} onSubmit={handleSubmit} className="bg-background-secondary rounded-2xl shadow-lg border border-neutral-200">
                <div className="px-8 py-5 border-b border-neutral-200 bg-neutral-50">
                  <h2 className="text-lg font-bold text-neutral-900 flex items-center">
                    <i className={`${getTaskTypeIcon(selectedTaskType)} text-primary mr-3`}></i>
                    Task Information
                  </h2>
                  <p className="text-sm text-neutral-600 mt-1 ml-8">Fill in the details for your task</p>
                </div>

                <div className="px-8 py-6">
                  <div className="space-y-6">
                    {/* Task Subject */}
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Task Subject <span className="text-error">*</span>
                      </label>
                      <input
                        type="text"
                        value={formData.task_subject}
                        onChange={(e) => handleInputChange('task_subject', e.target.value)}
                        aria-invalid={taskSubjectError ? 'true' : 'false'}
                        className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${
                          taskSubjectError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                        }`}
                        placeholder="Enter task subject"
                        required
                      />
                      {taskSubjectError && (
                        <p className="mt-1 text-sm text-error">{taskSubjectError}</p>
                      )}
                    </div>

                    {/* Task Type and Priority Row */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Task Type (readonly) */}
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Task Type
                        </label>
                        <div className="flex items-center gap-3 px-4 py-2.5 bg-neutral-50 border border-neutral-300 rounded-lg">
                          <i className={`${taskTypes.find(t => t.type === selectedTaskType)?.icon} text-neutral-600`} />
                          <span className="capitalize font-medium text-neutral-700">
                            {selectedTaskType}
                          </span>
                        </div>
                      </div>

                      {/* Task Priority */}
                      <div>
                        <label className="block text-sm font-medium text-neutral-700 mb-2">
                          Task Priority
                        </label>
                        <select
                          value={formData.task_priority}
                          onChange={(e) => handleInputChange('task_priority', e.target.value)}
                          className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors cursor-pointer"
                        >
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                    </div>

                    {/* Meeting Date and Time (only for meeting tasks) */}
                    {selectedTaskType === 'meeting' && (
                      <>
                        <div className="my-6 border-t border-neutral-200"></div>
                        <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                          <i className="fas fa-calendar-alt text-primary mr-2"></i>
                          Meeting Details
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                              Meeting Date <span className="text-error">*</span>
                            </label>
                            <input
                              type="date"
                              value={formData.meeting_date}
                              onChange={(e) => handleInputChange('meeting_date', e.target.value)}
                              min={getTodayDate()}
                              className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                              required
                            />
                            {validationError && (
                              <p className="mt-1 text-sm text-red-600">{validationError}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                              Meeting Time <span className="text-error">*</span>
                            </label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                              <select
                                value={formData.meeting_time ? formData.meeting_time.split(':')[0] : (isMeetingTodaySelected() || !formData.meeting_date ? getCurrentTime().split(':')[0] : '00')}
                                onChange={(e) => {
                                  const h = e.target.value
                                  const now = new Date()
                                  const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : 0
                                  const minM = (!formData.meeting_date || isMeetingTodaySelected()) && Number(h) === minH ? now.getMinutes() : 0
                                  const m = formData.meeting_time ? formData.meeting_time.split(':')[1] : String(minM).padStart(2,'0')
                                  const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                                  handleInputChange('meeting_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                                required
                              >
                                {(() => {
                                  const now = new Date()
                                  const start = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : 0
                                  const arr:number[] = []
                                  for (let h = start; h < 24; h++) arr.push(h)
                                  return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                                })()}
                              </select>
                              <select
                                value={formData.meeting_time ? formData.meeting_time.split(':')[1] : (isMeetingTodaySelected() || !formData.meeting_date ? getCurrentTime().split(':')[1] : '00')}
                                onChange={(e) => {
                                  const m = e.target.value
                                  const now = new Date()
                                  const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : -1
                                  const curH = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                                  const start = ((!formData.meeting_date || isMeetingTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                                  const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                                  const h = formData.meeting_time ? formData.meeting_time.split(':')[0] : String(curH).padStart(2,'0')
                                  handleInputChange('meeting_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                                required
                              >
                                {(() => {
                                  const now = new Date()
                                  const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : -1
                                  const curH = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                                  const start = ((!formData.meeting_date || isMeetingTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                                  const arr:number[] = []
                                  for (let m = start; m < 60; m++) arr.push(m)
                                  return arr.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                                })()}
                              </select>
                            </div>
                            {validationError && (
                              <p className="mt-1 text-sm text-red-600">{validationError}</p>
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    {/* Due Date and Time - Hidden for meeting tasks (auto-synced from meeting date/time) */}
                    {selectedTaskType !== 'meeting' && (
                      <>
                        <div className="my-6 border-t border-neutral-200"></div>
                        <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                          <i className="fas fa-clock text-primary mr-2"></i>
                          Due Date & Time
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                              Due Date <span className="text-neutral-500 text-xs">(Optional)</span>
                            </label>
                            <input
                              type="date"
                              value={formData.due_date}
                              onChange={(e) => handleInputChange('due_date', e.target.value)}
                              min={getTodayDate()}
                              className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                            />
                            {validationError && (
                              <p className="mt-1 text-sm text-red-600">{validationError}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                              Due Time
                            </label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                              <select
                                value={formData.due_time ? formData.due_time.split(':')[0] : (isTodaySelected() || !formData.due_date ? getCurrentTime().split(':')[0] : '00')}
                                onChange={(e) => {
                                  const h = e.target.value
                                  const now = new Date()
                                  const minH = (!formData.due_date || isTodaySelected()) ? now.getHours() : 0
                                  const minM = (!formData.due_date || isTodaySelected()) && Number(h) === minH ? now.getMinutes() : 0
                                  const m = formData.due_time ? formData.due_time.split(':')[1] : String(minM).padStart(2,'0')
                                  const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                                  handleInputChange('due_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                              >
                                {(() => {
                                  const now = new Date()
                                  const start = (!formData.due_date || isTodaySelected()) ? now.getHours() : 0
                                  const arr:number[] = []
                                  for (let h = start; h < 24; h++) arr.push(h)
                                  return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                                })()}
                              </select>
                              <select
                                value={formData.due_time ? formData.due_time.split(':')[1] : (isTodaySelected() || !formData.due_date ? getCurrentTime().split(':')[1] : '00')}
                                onChange={(e) => {
                                  const m = e.target.value
                                  const now = new Date()
                                  const minH = (!formData.due_date || isTodaySelected()) ? now.getHours() : -1
                                  const curH = formData.due_time ? Number(formData.due_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                                  const start = ((!formData.due_date || isTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                                  const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                                  const h = formData.due_time ? formData.due_time.split(':')[0] : String(curH).padStart(2,'0')
                                  handleInputChange('due_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                              >
                                {(() => {
                                  const now = new Date()
                                  const minH = (!formData.due_date || isTodaySelected()) ? now.getHours() : -1
                                  const curH = formData.due_time ? Number(formData.due_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                                  const start = ((!formData.due_date || isTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                                  const arr:number[] = []
                                  for (let m = start; m < 60; m++) arr.push(m)
                                  return arr.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                                })()}
                              </select>
                            </div>
                            {validationError && (
                              <p className="mt-1 text-sm text-red-600">{validationError}</p>
                            )}
                          </div>
                        </div>
                      </>
                    )}

                    {/* Description */}
                    <div className="my-6 border-t border-neutral-200"></div>
                    <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                      <i className="fas fa-align-left text-primary mr-2"></i>
                      Description
                    </h3>
                    <div>
                      <textarea
                        value={formData.description}
                        onChange={(e) => handleInputChange('description', e.target.value)}
                        rows={4}
                        className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none"
                        placeholder="Enter task description..."
                      />
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 pt-6 border-t border-neutral-200">
                      <button
                        type="button"
                        onClick={handleBackOrCancel}
                        className="px-6 py-2.5 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting || !formData.task_subject.trim() || Boolean(taskSubjectError)}
                        className="ml-auto px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 font-medium"
                      >
                        {isSubmitting ? (
                          <>
                            <i className="fas fa-spinner fa-spin" />
                            Creating...
                          </>
                        ) : (
                          <>
                            <i className="fas fa-plus" />
                            Create Task
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}
          </div>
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
        onClick={handleBackOrCancel}
      />

      {/* Modal container */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-background-secondary rounded-xl shadow-2xl w-full max-w-md transform transition-all">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-neutral-200">
            <div className="flex items-center gap-3">
              {step === 'form' && (
                <button
                  onClick={handleBackOrCancel}
                  className="text-neutral-400 hover:text-neutral-600 transition-colors"
                >
                  <i className="fas fa-arrow-left text-lg" />
                </button>
              )}
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">
                  {step === 'type' ? 'Create New Task' : `Create ${selectedTaskType?.charAt(0).toUpperCase()}${selectedTaskType?.slice(1)} Task`}
                </h3>
                <p className="text-sm text-neutral-500 mt-1">
                  {step === 'type' ? 'Choose the type of task to create' : 'Fill in the task details'}
                </p>
              </div>
            </div>
            <button
              onClick={handleBackOrCancel}
              className="text-neutral-400 hover:text-neutral-600 transition-colors"
            >
              <i className="fas fa-times text-xl" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6">
            {step === 'type' ? (
              // Step 1: Task Type Selection
              <div className="space-y-3">
                {taskTypes.map((taskType) => (
                  <button
                    key={taskType.type}
                    onClick={() => handleTaskTypeSelect(taskType.type)}
                    className={`w-full p-4 rounded-lg border-2 border-transparent ${taskType.color} text-white transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center border-2 border-background-secondary">
                        <i className={`${taskType.icon} text-xl text-neutral-900`} />
                      </div>
                      <div className="text-left">
                        <h4 className="font-semibold text-lg">{taskType.title}</h4>
                        <p className="text-sm opacity-90">{taskType.description}</p>
                      </div>
                      <div className="ml-auto">
                        <i className="fas fa-chevron-right text-lg opacity-70" />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              // Step 2: Task Form
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Task Subject */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Task Subject <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.task_subject}
                    onChange={(e) => handleInputChange('task_subject', e.target.value)}
                    aria-invalid={taskSubjectError ? 'true' : 'false'}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                      taskSubjectError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                    }`}
                    placeholder="Enter task subject"
                    required
                  />
                  {taskSubjectError && (
                    <p className="mt-1 text-sm text-error">{taskSubjectError}</p>
                  )}
                </div>

                {/* Task Type (readonly) */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Task Type
                  </label>
                  <div className="flex items-center gap-3 px-3 py-2 bg-neutral-50 border border-neutral-300 rounded-lg">
                    <i className={taskTypes.find(t => t.type === selectedTaskType)?.icon + ' text-neutral-600'} />
                    <span className="capitalize font-medium text-neutral-700">
                      {selectedTaskType}
                    </span>
                  </div>
                </div>

                {/* Task Priority */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Task Priority
                  </label>
                  <select
                    value={formData.task_priority}
                    onChange={(e) => handleInputChange('task_priority', e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                {/* Meeting Date and Time (only for meeting tasks) */}
                {selectedTaskType === 'meeting' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Meeting Date <span className="text-error">*</span>
                      </label>
                      <input
                        type="date"
                        value={formData.meeting_date}
                        onChange={(e) => handleInputChange('meeting_date', e.target.value)}
                        min={getTodayDate()}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                        required
                      />
                      {validationError && (
                        <p className="mt-1 text-sm text-red-600">{validationError}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Meeting Time <span className="text-error">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={formData.meeting_time ? formData.meeting_time.split(':')[0] : (isMeetingTodaySelected() || !formData.meeting_date ? getCurrentTime().split(':')[0] : '00')}
                          onChange={(e) => {
                            const h = e.target.value
                            const now = new Date()
                            const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : 0
                            const minM = (!formData.meeting_date || isMeetingTodaySelected()) && Number(h) === minH ? now.getMinutes() : 0
                            const m = formData.meeting_time ? formData.meeting_time.split(':')[1] : String(minM).padStart(2,'0')
                            const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                            handleInputChange('meeting_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                          required
                        >
                          {(() => {
                            const now = new Date()
                            const start = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : 0
                            const arr:number[] = []
                            for (let h = start; h < 24; h++) arr.push(h)
                            return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                          })()}
                        </select>
                        <select
                          value={formData.meeting_time ? formData.meeting_time.split(':')[1] : (isMeetingTodaySelected() || !formData.meeting_date ? getCurrentTime().split(':')[1] : '00')}
                          onChange={(e) => {
                            const m = e.target.value
                            const now = new Date()
                            const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : -1
                            const curH = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                            const start = ((!formData.meeting_date || isMeetingTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                            const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                            const h = formData.meeting_time ? formData.meeting_time.split(':')[0] : String(curH).padStart(2,'0')
                            handleInputChange('meeting_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                          required
                        >
                          {(() => {
                            const now = new Date()
                            const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? now.getHours() : -1
                            const curH = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                            const start = ((!formData.meeting_date || isMeetingTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                            const arr:number[] = []
                            for (let m = start; m < 60; m++) arr.push(m)
                            return arr.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                          })()}
                        </select>
                      </div>
                      {validationError && (
                        <p className="mt-1 text-sm text-red-600">{validationError}</p>
                      )}
                    </div>
                  </>
                )}

                {/* Due Date and Time - Hidden for meeting tasks (auto-synced from meeting date/time) */}
                {selectedTaskType !== 'meeting' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Due Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={formData.due_date}
                        onChange={(e) => handleInputChange('due_date', e.target.value)}
                        min={getTodayDate()}
                        className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                      />
                      {validationError && (
                        <p className="mt-1 text-sm text-red-600">{validationError}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Due Time 
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={formData.due_time ? formData.due_time.split(':')[0] : (isTodaySelected() || !formData.due_date ? getCurrentTime().split(':')[0] : '00')}
                          onChange={(e) => {
                            const h = e.target.value
                            const now = new Date()
                            const minH = (!formData.due_date || isTodaySelected()) ? now.getHours() : 0
                            const minM = (!formData.due_date || isTodaySelected()) && Number(h) === minH ? now.getMinutes() : 0
                            const m = formData.due_time ? formData.due_time.split(':')[1] : String(minM).padStart(2,'0')
                            const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                            handleInputChange('due_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                        >
                          {(() => {
                            const now = new Date()
                            const start = (!formData.due_date || isTodaySelected()) ? now.getHours() : 0
                            const arr:number[] = []
                            for (let h = start; h < 24; h++) arr.push(h)
                            return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                          })()}
                        </select>
                        <select
                          value={formData.due_time ? formData.due_time.split(':')[1] : (isTodaySelected() || !formData.due_date ? getCurrentTime().split(':')[1] : '00')}
                          onChange={(e) => {
                            const m = e.target.value
                            const now = new Date()
                            const minH = (!formData.due_date || isTodaySelected()) ? now.getHours() : -1
                            const curH = formData.due_time ? Number(formData.due_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                            const start = ((!formData.due_date || isTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                            const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                            const h = formData.due_time ? formData.due_time.split(':')[0] : String(curH).padStart(2,'0')
                            handleInputChange('due_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent"
                        >
                          {(() => {
                            const now = new Date()
                            const minH = (!formData.due_date || isTodaySelected()) ? now.getHours() : -1
                            const curH = formData.due_time ? Number(formData.due_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                            const start = ((!formData.due_date || isTodaySelected()) && curH === minH) ? now.getMinutes() : 0
                            const arr:number[] = []
                            for (let m = start; m < 60; m++) arr.push(m)
                            return arr.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                          })()}
                        </select>
                      </div>
                      {validationError && (
                        <p className="mt-1 text-sm text-red-600">{validationError}</p>
                      )}
                    </div>
                  </>
                )}

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-transparent resize-none"
                    placeholder="Enter task description..."
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={handleBackOrCancel}
                    className="flex-1 px-4 py-2 border border-neutral-300 text-neutral-700 rounded-lg hover:bg-neutral-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !formData.task_subject.trim() || Boolean(taskSubjectError)}
                    className="flex-1 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <i className="fas fa-spinner fa-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <i className="fas fa-plus" />
                        Create Task
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
