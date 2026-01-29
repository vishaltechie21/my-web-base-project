import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom'
import { TaskService } from '../services/taskService'
import { useProfile } from '../hooks/useProfile'
import type { TaskType, TaskPriority, CreateTaskData } from '../types/timeline'
import Swal from 'sweetalert2'
import { useUnsavedChangesPrompt } from '../hooks/useUnsavedChangesPrompt'
import { useNavigationGuard } from '../hooks/useNavigationGuard'
import { validateInputLength, MAX_TITLE_LENGTH, MAX_GENERAL_TEXT_LENGTH } from '../utils/inputSanitizers'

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
    task_priority: '' as TaskPriority,
    meeting_date: '',
    meeting_time: '',
    due_date: '',
    due_time: ''
  })

  // Validation errors
  const [validationError, setValidationError] = useState<string | null>(null)
  const [taskSubjectError, setTaskSubjectError] = useState<string | null>(null)
  const [descriptionError, setDescriptionError] = useState<string | null>(null)
  const [meetingDateError, setMeetingDateError] = useState<string | null>(null)
  const [meetingTimeError, setMeetingTimeError] = useState<string | null>(null)
  const [dueDateError, setDueDateError] = useState<string | null>(null)
  const [dueTimeError, setDueTimeError] = useState<string | null>(null)
  const [taskPriorityError, setTaskPriorityError] = useState<string | null>(null)
  
  // Real-time current time state that updates every minute to keep time options fresh
  const [currentTime, setCurrentTime] = useState(new Date())

  // Update current time every minute to keep time options fresh
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(new Date())
    }, 60000) // Update every minute

    return () => clearInterval(interval)
  }, [])

  // Check if form has any input data
  const hasFormData = Boolean(
    formData.task_subject.trim() ||
    formData.description.trim() ||
    formData.meeting_date ||
    formData.meeting_time ||
    formData.due_date ||
    formData.due_time
  )

  const shouldGuardNavigation =
    Boolean(asPage && isOpen && step === 'form' && hasFormData && !isSubmitting)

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

  // Get minimum time (current time + 32 minutes) in HH:MM format
  // Uses currentTime state to ensure real-time updates
  const getMinimumTime = () => {
    const now = currentTime
    const minTime = new Date(now.getTime() + 32 * 60 * 1000) // Add 32 minutes
    const hours = String(minTime.getHours()).padStart(2, '0')
    const minutes = String(minTime.getMinutes()).padStart(2, '0')
    return { hours: minTime.getHours(), minutes: minTime.getMinutes(), timeString: `${hours}:${minutes}` }
  }
  
  // Get valid minutes for a given hour - shows minutes starting from 32 minutes from now
  // Uses currentTime state for real-time updates
  // The first option (32 minutes) will be accepted by validation
  const getValidMinutes = (selectedHour: number, isToday: boolean, dateStr?: string) => {
    // If it's not today (future date), all minutes are valid
    if (!isToday) {
      return Array.from({ length: 60 }, (_, i) => i)
    }
    
    // For today (or when no date is selected, assume today), apply 32-minute minimum
    const now = currentTime
    const minTime32 = new Date(now.getTime() + 32 * 60 * 1000) // 32 minutes from now
    const minHour = minTime32.getHours()
    const minMinute = minTime32.getMinutes()
    
    // If selected hour is before minimum hour, no valid minutes
    if (selectedHour < minHour) {
      return []
    }
    
    // If selected hour is after minimum hour, all minutes are valid
    if (selectedHour > minHour) {
      return Array.from({ length: 60 }, (_, i) => i)
    }
    
    // If selected hour equals minimum hour, show minutes >= minMinute (32 minutes from now)
    // This ensures the first option shown is always valid and accepted
    return Array.from({ length: 60 - minMinute }, (_, i) => i + minMinute)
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
        task_priority: '' as TaskPriority,
        meeting_date: '',
        meeting_time: '',
        due_date: '',
        due_time: ''
      })
      setValidationError(null)
      setTaskSubjectError(null)
      setDescriptionError(null)
      setMeetingDateError(null)
      setMeetingTimeError(null)
      setDueDateError(null)
      setDueTimeError(null)
    }
  }, [isOpen, asPage])

  useUnsavedChangesPrompt({
    active: shouldGuardNavigation,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Task',
    denyText: 'Discard Changes',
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
      // Reset form
      setFormData({
        task_subject: '',
        description: '',
        task_priority: '' as TaskPriority,
        meeting_date: '',
        meeting_time: '',
        due_date: '',
        due_time: ''
      })
      setTaskSubjectError(null)
      setDescriptionError(null)
      setValidationError(null)
      setMeetingDateError(null)
      setMeetingTimeError(null)
      setDueDateError(null)
      setDueTimeError(null)
      setTaskPriorityError(null)
      pendingNavigationRef.current = null
      
      //  Navigate to task type selection page (2 steps back from form)
      // User wants both browser back and page back to go 2 steps back (same place)
      const targetPath = `/activities/new?leadId=${leadId}`
     
      // Navigate to task type page and replace current history entry
      navigate(targetPath, { replace: true, ...options })



      // so window.history.back() stays at task type page.
      if (to === -1) {
        // Use setTimeout to ensure navigation completes first
        setTimeout(() => {
          // Push task type page again so window.history.back() from here stays at task type page
          window.history.pushState({ fromDiscard: true }, '', targetPath)
        }, 50)
      }

      return false
    },
    beforeUnload: true
  })

  // Remove this useEffect - useUnsavedChangesPrompt handles the event dispatching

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

  const handleTimeFocus = (e: React.FocusEvent<HTMLSelectElement>) => {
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
    // Clear validation errors when user changes input
    if (validationError) {
      setValidationError(null)
    }
    // Clear field-specific errors when user changes input
    if (field === 'task_subject' && taskSubjectError) {
      setTaskSubjectError(null)
    }
    if (field === 'description' && descriptionError) {
      setDescriptionError(null)
    }
    if (field === 'meeting_date' && meetingDateError) {
      setMeetingDateError(null)
    }
    if (field === 'meeting_time' && meetingTimeError) {
      setMeetingTimeError(null)
    }
    if (field === 'due_date' && dueDateError) {
      setDueDateError(null)
    }
    if (field === 'due_time' && dueTimeError) {
      setDueTimeError(null)
    }
    if (field === 'task_priority' && taskPriorityError) {
      setTaskPriorityError(null)
    }

    let sanitizedValue = value

    // Sanitize task_subject: allow alphanumeric, spaces, and common punctuation
    if (field === 'task_subject') {
      sanitizedValue = value.replace(/[^A-Za-z0-9\s\-_.,!?()]/g, '')
      // Limit to max length
      if (sanitizedValue.length > MAX_TITLE_LENGTH) {
        sanitizedValue = sanitizedValue.slice(0, MAX_TITLE_LENGTH)
      }
      
      // Validate
      if (!sanitizedValue.trim()) {
        setTaskSubjectError(null)
      } else if (!TASK_SUBJECT_ALPHA_REGEX.test(sanitizedValue)) {
        setTaskSubjectError('Task subject must include at least one alphabetic character.')
      } else {
        // Check character limit
        const lengthError = validateInputLength(sanitizedValue, 'title', MAX_TITLE_LENGTH)
        setTaskSubjectError(lengthError)
      }
    }
    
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
          
          // Only apply 32-minute minimum if the selected date is today
          const isToday = isMeetingTodaySelected()
          if (isToday) {
            const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
            // Round to nearest minute to avoid millisecond precision issues
            minTime.setSeconds(0, 0)
            meetingDateTime.setSeconds(0, 0)

            if (meetingDateTime < minTime) {
              setMeetingTimeError('Meeting time must be at least 30 minutes from now.')
              setValidationError('Meeting time must be at least 30 minutes from now.')
              return
            }
          } else {
            // For future dates, just check it's not in the past
            if (meetingDateTime < now) {
              setMeetingTimeError('Meeting time cannot be in the past.')
              setValidationError('Meeting time cannot be in the past.')
              return
            }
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
        
        // Only apply 32-minute minimum if the selected date is today
        const isToday = isMeetingTodaySelected() || (!formData.meeting_date)
        if (isToday) {
          const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
          // Round to nearest minute to avoid millisecond precision issues
          minTime.setSeconds(0, 0)
          meetingDateTime.setSeconds(0, 0)

          // Check if selected time is at least 32 minutes in the future
          if (meetingDateTime < minTime) {
            const minTimeObj = getMinimumTime()
            const safeValue = minTimeObj.timeString
            setMeetingTimeError('Meeting time must be at least 30 minutes from now.')
            setValidationError(null)
            setFormData(prev => ({
              ...prev,
              meeting_time: safeValue,
              due_time: safeValue
            }))
            return
          }
        } else {
          // For future dates, just check it's not in the past
          if (meetingDateTime < now) {
            const minTimeObj = getMinimumTime()
            const safeValue = minTimeObj.timeString
            setMeetingTimeError('Meeting time cannot be in the past.')
            setValidationError(null)
            setFormData(prev => ({
              ...prev,
              meeting_time: safeValue,
              due_time: safeValue
            }))
            return
          }
        }

        setMeetingTimeError(null)
        setValidationError(null)

        setFormData(prev => ({
          ...prev,
          meeting_time: finalValue,
          due_time: finalValue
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
      
      // Properly create date object from date string (YYYY-MM-DD format)
      let dueDateTime: Date
      if (formData.due_date) {
        // Parse the date string properly to avoid timezone issues
        const [year, month, day] = formData.due_date.split('-').map(Number)
        dueDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0)
      } else {
        // If no date selected, use today
        const now = new Date()
        dueDateTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0)
      }
      
      // Only apply 32-minute minimum if the selected date is today
      const isToday = isTodaySelected() || (!formData.due_date)
      if (isToday) {
        const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
        // Round to nearest minute to avoid millisecond precision issues
        minTime.setSeconds(0, 0)
        dueDateTime.setSeconds(0, 0)

        // Check if selected time is at least 32 minutes in the future (>= 32 minutes)
        if (dueDateTime < minTime) {
          const minTimeObj = getMinimumTime()
          const safeValue = minTimeObj.timeString
          setDueTimeError('Due time must be at least 30 minutes from now.')
          setFormData(prev => ({
            ...prev,
            due_time: safeValue
          }))
          return
        }
      } else {
        // For future dates, just check it's not in the past
        if (dueDateTime < currentTime) {
          const minTimeObj = getMinimumTime()
          const safeValue = minTimeObj.timeString
          setDueTimeError('Due time cannot be in the past.')
          setFormData(prev => ({
            ...prev,
            due_time: safeValue
          }))
          return
        }
      }

      setDueTimeError(null)
      setValidationError(null)

      setFormData(prev => ({
        ...prev,
        due_time: finalValue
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
      const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
      // Round to nearest minute to avoid millisecond precision issues
      minTime.setSeconds(0, 0)
      meetingDateTime.setSeconds(0, 0)

      if (meetingDateTime < minTime) {
        const minTimeObj = getMinimumTime()
        setMeetingTimeError('Meeting time must be at least 30 minutes from now.')
        setValidationError(null)
        setFormData(prev => ({
          ...prev,
          meeting_time: minTimeObj.timeString
        }))
        return
      }

      setMeetingTimeError(null)
      setValidationError(null)
    }
    
    setFormData(prev => ({
      ...prev,
      [field]: finalValue
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedTaskType || !profile) return

    // Clear all errors first
    setTaskSubjectError(null)
    setDescriptionError(null)
    setMeetingDateError(null)
    setMeetingTimeError(null)
    setDueDateError(null)
    setDueTimeError(null)
    setValidationError(null)

    // Validate required fields
    let hasErrors = false

    // Validate task subject (required)
    if (!formData.task_subject.trim()) {
      setTaskSubjectError('Task subject is required.')
      hasErrors = true
    } else if (!TASK_SUBJECT_ALPHA_REGEX.test(formData.task_subject)) {
      setTaskSubjectError('Task subject must include at least one alphabetic character.')
      hasErrors = true
    } else {
      // Validate character limits
      const subjectLengthError = validateInputLength(formData.task_subject, 'title', MAX_TITLE_LENGTH)
      if (subjectLengthError) {
        setTaskSubjectError(subjectLengthError)
        hasErrors = true
      }
    }

    // Validate description character limits
    const descriptionLengthError = validateInputLength(formData.description, 'text', MAX_GENERAL_TEXT_LENGTH)
    if (descriptionLengthError) {
      setDescriptionError(descriptionLengthError)
      hasErrors = true
    }

    // Validate meeting date and time (required for meeting tasks)
    if (selectedTaskType === 'meeting') {
      if (!formData.meeting_date) {
        setMeetingDateError('Meeting date is required.')
        hasErrors = true
      }
      if (!formData.meeting_time) {
        setMeetingTimeError('Meeting time is required.')
        hasErrors = true
      }
    }

    // Validate due date and time (required for non-meeting tasks)
    if (selectedTaskType !== 'meeting') {
      if (!formData.due_date) {
        setDueDateError('Due date is required.')
        hasErrors = true
      }
      if (!formData.due_time) {
        setDueTimeError('Due time is required.')
        hasErrors = true
      }
    }

    // Validate task priority (required)
    if (!formData.task_priority || formData.task_priority.trim() === '') {
      setTaskPriorityError('Task priority is required.')
      hasErrors = true
    }

    if (hasErrors) {
      setIsSubmitting(false)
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
          setMeetingDateError('Meeting date cannot be in the past. Please select today or a future date.')
          setIsSubmitting(false)
          return
        }

        // If meeting_time is also set, validate the combined date and time
        if (formData.meeting_time) {
          const [hours, minutes] = formData.meeting_time.split(':').map(Number)
          const meetingDateTime = new Date(meetingDate)
          meetingDateTime.setHours(hours, minutes, 0, 0)
          const now = new Date()
          
          // Only apply 32-minute minimum if the selected date is today
          const isToday = isMeetingTodaySelected()
          if (isToday) {
            const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
            // Round to nearest minute to avoid millisecond precision issues
            minTime.setSeconds(0, 0)
            meetingDateTime.setSeconds(0, 0)

            if (meetingDateTime < minTime) {
              setMeetingTimeError('Meeting time must be at least 30 minutes from now.')
              setIsSubmitting(false)
              return
            }
          } else {
            // For future dates, just check it's not in the past
            if (meetingDateTime < now) {
              setMeetingTimeError('Meeting time cannot be in the past.')
              setIsSubmitting(false)
              return
            }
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
        setDueDateError('Due date cannot be in the past. Please select today or a future date.')
        setIsSubmitting(false)
        return
      }

      if (formData.due_time) {
        const [hours, minutes] = formData.due_time.split(':').map(Number)
        const dueDateTime = new Date(dueDate)
        dueDateTime.setHours(hours, minutes, 0, 0)
        const now = new Date()
        
        // Only apply 32-minute minimum if the selected date is today
        const isToday = isTodaySelected()
        if (isToday) {
          const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
          // Round to nearest minute to avoid millisecond precision issues
          minTime.setSeconds(0, 0)
          dueDateTime.setSeconds(0, 0)

          if (dueDateTime < minTime) {
            setDueTimeError('Due time must be at least 30 minutes from now.')
            setIsSubmitting(false)
            return
          }
        } else {
          // For future dates, just check it's not in the past
          if (dueDateTime < now) {
            setDueTimeError('Due time cannot be in the past.')
            setIsSubmitting(false)
            return
          }
        }
      }
    } else if (formData.due_time) {
      const [hours, minutes] = formData.due_time.split(':').map(Number)
      // Properly create date object - use today's date with selected time
      const now = new Date()
      const dueDateTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hours, minutes, 0, 0)
      const minTime = new Date(currentTime.getTime() + 32 * 60 * 1000) // Current time + 32 minutes
      // Round to nearest minute to avoid millisecond precision issues
      minTime.setSeconds(0, 0)
      dueDateTime.setSeconds(0, 0)
      
      // Check if selected time is at least 32 minutes in the future
      if (dueDateTime < minTime) {
        setDueTimeError('Due time must be at least 30 minutes from now.')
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
      const errorMessage = error instanceof Error ? error.message : 'Failed to create task. Please try again.'
      await Swal.fire({
        title: 'Error Creating Task',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      })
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
      // Use attemptNavigation to trigger the guard if there are unsaved changes
      await attemptNavigation(`/leads/profile/${leadId}`)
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
                        maxLength={MAX_TITLE_LENGTH}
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
                          Task Priority <span className="text-error">*</span>
                        </label>
                        <select
                          value={formData.task_priority}
                          onChange={(e) => handleInputChange('task_priority', e.target.value)}
                          aria-invalid={taskPriorityError ? 'true' : 'false'}
                          className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 transition-colors cursor-pointer ${
                            taskPriorityError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                          }`}
                          required
                        >
                          <option value="">Select priority</option>
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                        {taskPriorityError && (
                          <p className="mt-1 text-sm text-error">{taskPriorityError}</p>
                        )}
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
                              aria-invalid={meetingDateError ? 'true' : 'false'}
                              className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 transition-colors ${
                                meetingDateError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                              }`}
                              required
                            />
                            {meetingDateError && (
                              <p className="mt-1 text-sm text-error">{meetingDateError}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                              Meeting Time <span className="text-error">*</span>
                            </label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                              <select
                                value={formData.meeting_time ? formData.meeting_time.split(':')[0] : (isMeetingTodaySelected() || !formData.meeting_date ? String(getMinimumTime().hours).padStart(2, '0') : '00')}
                                onChange={(e) => {
                                  const h = e.target.value
                                  const minTime = getMinimumTime()
                                  const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? minTime.hours : 0
                                  const minM = (!formData.meeting_date || isMeetingTodaySelected()) && Number(h) === minH ? minTime.minutes : 0
                                  const m = formData.meeting_time ? formData.meeting_time.split(':')[1] : String(minM).padStart(2,'0')
                                  const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                                  handleInputChange('meeting_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                                required
                              >
                                {(() => {
                                  const minTime = getMinimumTime()
                                  const start = (!formData.meeting_date || isMeetingTodaySelected()) ? minTime.hours : 0
                                  const arr:number[] = []
                                  for (let h = start; h < 24; h++) arr.push(h)
                                  return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                                })()}
                              </select>
                              <select
                                value={formData.meeting_time ? formData.meeting_time.split(':')[1] : (isMeetingTodaySelected() || !formData.meeting_date ? String(getMinimumTime().minutes).padStart(2, '0') : '00')}
                                onChange={(e) => {
                                  const m = e.target.value
                                  const minTime = getMinimumTime()
                                  const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? minTime.hours : -1
                                  const curH = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                                  const start = ((!formData.meeting_date || isMeetingTodaySelected()) && curH === minH) ? minTime.minutes : 0
                                  const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                                  const h = formData.meeting_time ? formData.meeting_time.split(':')[0] : String(curH).padStart(2,'0')
                                  handleInputChange('meeting_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className="w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                                required
                              >
                                {(() => {
                                  const isToday = isMeetingTodaySelected() || !formData.meeting_date
                                  const selectedHour = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (isToday ? getMinimumTime().hours : 0)
                                  const validMinutes = getValidMinutes(selectedHour, isToday, formData.meeting_date)
                                  return validMinutes.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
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
                              Due Date <span className="text-error">*</span>
                            </label>
                            <input
                              type="date"
                              value={formData.due_date}
                              onChange={(e) => handleInputChange('due_date', e.target.value)}
                              min={getTodayDate()}
                              aria-invalid={dueDateError ? 'true' : 'false'}
                              className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 transition-colors ${
                                dueDateError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                              }`}
                              required
                            />
                            {dueDateError && (
                              <p className="mt-1 text-sm text-error">{dueDateError}</p>
                            )}
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-2">
                              Due Time
                            </label>
                            <div className="mt-1 grid grid-cols-2 gap-2">
                              <select
                                value={formData.due_time ? formData.due_time.split(':')[0] : (isTodaySelected() || !formData.due_date ? String(getMinimumTime().hours).padStart(2, '0') : '00')}
                                onChange={(e) => {
                                  const h = e.target.value
                                  const minTime = getMinimumTime()
                                  const minH = (!formData.due_date || isTodaySelected()) ? minTime.hours : 0
                                  const minM = (!formData.due_date || isTodaySelected()) && Number(h) === minH ? minTime.minutes : 0
                                  const m = formData.due_time ? formData.due_time.split(':')[1] : String(minM).padStart(2,'0')
                                  const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                                  handleInputChange('due_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className={`w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 transition-colors ${
                                  dueTimeError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                                }`}
                              >
                                {(() => {
                                  const minTime = getMinimumTime()
                                  const start = (!formData.due_date || isTodaySelected()) ? minTime.hours : 0
                                  const arr:number[] = []
                                  for (let h = start; h < 24; h++) arr.push(h)
                                  return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                                })()}
                              </select>
                              <select
                                value={formData.due_time ? formData.due_time.split(':')[1] : (isTodaySelected() || !formData.due_date ? String(getMinimumTime().minutes).padStart(2, '0') : '00')}
                                onChange={(e) => {
                                  const m = e.target.value
                                  const minTime = getMinimumTime()
                                  const minH = (!formData.due_date || isTodaySelected()) ? minTime.hours : -1
                                  const curH = formData.due_time ? Number(formData.due_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                                  const start = ((!formData.due_date || isTodaySelected()) && curH === minH) ? minTime.minutes : 0
                                  const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                                  const h = formData.due_time ? formData.due_time.split(':')[0] : String(curH).padStart(2,'0')
                                  handleInputChange('due_time', `${h}:${adjM}`)
                                }}
                                onFocus={handleTimeFocus}
                                className={`w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 focus:outline-none focus:ring-2 transition-colors ${
                                  dueTimeError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                                }`}
                              >
                                {(() => {
                                  const isToday = isTodaySelected() || !formData.due_date
                                  const selectedHour = formData.due_time ? Number(formData.due_time.split(':')[0]) : (isToday ? getMinimumTime().hours : 0)
                                  const validMinutes = getValidMinutes(selectedHour, isToday, formData.due_date)
                                  return validMinutes.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                                })()}
                              </select>
                            </div>
                            {dueTimeError && (
                              <p className="mt-1 text-sm text-error">{dueTimeError}</p>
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
                        maxLength={MAX_GENERAL_TEXT_LENGTH}
                        className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-background-secondary text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors resize-none break-words overflow-wrap-anywhere whitespace-pre-wrap ${
                          descriptionError ? 'border-error focus:ring-error/40 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                        }`}
                        placeholder="Enter task description..."
                        style={{ wordBreak: 'break-word', overflowWrap: 'break-word' }}
                      />
                      {descriptionError &&   (
                        <p className="mt-1 text-sm text-error">{descriptionError}</p>
                      
                      )}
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
                        disabled={
                          isSubmitting ||
                          !formData.task_subject.trim() ||
                          Boolean(taskSubjectError) ||
                          Boolean(descriptionError) ||
                          (selectedTaskType === 'meeting' && (!formData.meeting_date || !formData.meeting_time)) ||
                          (selectedTaskType !== 'meeting' && (!formData.due_date || !formData.due_time)) ||
                          !formData.task_priority ||
                          Boolean(meetingDateError) ||
                          Boolean(meetingTimeError) ||
                          Boolean(dueDateError) ||
                          Boolean(dueTimeError) ||
                          Boolean(taskPriorityError)
                        }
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
                    maxLength={MAX_TITLE_LENGTH}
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
                    Task Priority <span className="text-error">*</span>
                  </label>
                  <select
                    value={formData.task_priority}
                    onChange={(e) => handleInputChange('task_priority', e.target.value)}
                    aria-invalid={taskPriorityError ? 'true' : 'false'}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                      taskPriorityError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                    }`}
                    required
                  >
                    <option value="">Select priority</option>
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  {taskPriorityError && (
                    <p className="mt-1 text-sm text-error">{taskPriorityError}</p>
                  )}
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
                      {meetingDateError && (
                        <p className="mt-1 text-sm text-error">{meetingDateError}</p>
                      )}
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Meeting Time <span className="text-error">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={formData.meeting_time ? formData.meeting_time.split(':')[0] : (isMeetingTodaySelected() || !formData.meeting_date ? String(getMinimumTime().hours).padStart(2, '0') : '00')}
                          onChange={(e) => {
                            const h = e.target.value
                            const minTime = getMinimumTime()
                            const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? minTime.hours : 0
                            const minM = (!formData.meeting_date || isMeetingTodaySelected()) && Number(h) === minH ? minTime.minutes : 0
                            const m = formData.meeting_time ? formData.meeting_time.split(':')[1] : String(minM).padStart(2,'0')
                            const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                            handleInputChange('meeting_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                            meetingTimeError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                          }`}
                          required
                        >
                          {(() => {
                            const minTime = getMinimumTime()
                            const start = (!formData.meeting_date || isMeetingTodaySelected()) ? minTime.hours : 0
                            const arr:number[] = []
                            for (let h = start; h < 24; h++) arr.push(h)
                            return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                          })()}
                        </select>
                        <select
                          value={formData.meeting_time ? formData.meeting_time.split(':')[1] : (isMeetingTodaySelected() || !formData.meeting_date ? String(getMinimumTime().minutes).padStart(2, '0') : '00')}
                          onChange={(e) => {
                            const m = e.target.value
                            const minTime = getMinimumTime()
                            const minH = (!formData.meeting_date || isMeetingTodaySelected()) ? minTime.hours : -1
                            const curH = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                            const start = ((!formData.meeting_date || isMeetingTodaySelected()) && curH === minH) ? minTime.minutes : 0
                            const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                            const h = formData.meeting_time ? formData.meeting_time.split(':')[0] : String(curH).padStart(2,'0')
                            handleInputChange('meeting_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                            meetingTimeError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                          }`}
                          required
                        >
                          {(() => {
                            const isToday = isMeetingTodaySelected() || !formData.meeting_date
                            const selectedHour = formData.meeting_time ? Number(formData.meeting_time.split(':')[0]) : (isToday ? getMinimumTime().hours : 0)
                            const validMinutes = getValidMinutes(selectedHour, isToday, formData.meeting_date)
                            return validMinutes.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                          })()}
                        </select>
                      </div>
                      {meetingTimeError && (
                        <p className="mt-1 text-sm text-error">{meetingTimeError}</p>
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
                        aria-invalid={dueDateError ? 'true' : 'false'}
                        className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                          dueDateError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                        }`}
                      />
                      {dueDateError && (
                        <p className="mt-1 text-sm text-error">{dueDateError}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-neutral-700 mb-2">
                        Due Time <span className="text-error">*</span>
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={formData.due_time ? formData.due_time.split(':')[0] : (isTodaySelected() || !formData.due_date ? String(getMinimumTime().hours).padStart(2, '0') : '00')}
                          onChange={(e) => {
                            const h = e.target.value
                            const minTime = getMinimumTime()
                            const minH = (!formData.due_date || isTodaySelected()) ? minTime.hours : 0
                            const minM = (!formData.due_date || isTodaySelected()) && Number(h) === minH ? minTime.minutes : 0
                            const m = formData.due_time ? formData.due_time.split(':')[1] : String(minM).padStart(2,'0')
                            const adjM = Number(m) < minM ? String(minM).padStart(2,'0') : m
                            handleInputChange('due_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                            dueTimeError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                          }`}
                        >
                          {(() => {
                            const minTime = getMinimumTime()
                            const start = (!formData.due_date || isTodaySelected()) ? minTime.hours : 0
                            const arr:number[] = []
                            for (let h = start; h < 24; h++) arr.push(h)
                            return arr.map(h => <option key={h} value={String(h).padStart(2,'0')}>{String(h).padStart(2,'0')}</option>)
                          })()}
                        </select>
                        <select
                          value={formData.due_time ? formData.due_time.split(':')[1] : (isTodaySelected() || !formData.due_date ? String(getMinimumTime().minutes).padStart(2, '0') : '00')}
                          onChange={(e) => {
                            const m = e.target.value
                            const minTime = getMinimumTime()
                            const minH = (!formData.due_date || isTodaySelected()) ? minTime.hours : -1
                            const curH = formData.due_time ? Number(formData.due_time.split(':')[0]) : (minH >= 0 ? minH : 0)
                            const start = ((!formData.due_date || isTodaySelected()) && curH === minH) ? minTime.minutes : 0
                            const adjM = Number(m) < start ? String(start).padStart(2,'0') : m
                            const h = formData.due_time ? formData.due_time.split(':')[0] : String(curH).padStart(2,'0')
                            handleInputChange('due_time', `${h}:${adjM}`)
                          }}
                          onFocus={handleTimeFocus}
                          className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors ${
                            dueTimeError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                          }`}
                        >
                          {(() => {
                            const isToday = isTodaySelected() || !formData.due_date
                            const selectedHour = formData.due_time ? Number(formData.due_time.split(':')[0]) : (isToday ? getMinimumTime().hours : 0)
                            const validMinutes = getValidMinutes(selectedHour, isToday, formData.due_date)
                            return validMinutes.map(m => <option key={m} value={String(m).padStart(2,'0')}>{String(m).padStart(2,'0')}</option>)
                          })()}
                        </select>
                      </div>
                      {dueTimeError && (
                        <p className="mt-1 text-sm text-error">{dueTimeError}</p>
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
                    maxLength={MAX_GENERAL_TEXT_LENGTH}
                    className={`w-full px-3 py-2 border rounded-lg focus:ring-2 transition-colors resize-none break-words overflow-wrap-anywhere whitespace-pre-wrap ${
                      descriptionError ? 'border-error focus:ring-error focus:border-error' : 'border-neutral-300 focus:ring-primary focus:border-transparent'
                    }`}
                    placeholder="Enter task description..."
                    style={{ wordBreak: 'break-word', overflowWrap: 'break-word' }}
                  />
                  {descriptionError && (
                    <p className="mt-1 text-sm text-error">{descriptionError}</p>
                  )}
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
                    disabled={isSubmitting || !formData.task_subject.trim() || Boolean(taskSubjectError) || Boolean(descriptionError)}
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
