import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { TaskService } from '../services/taskService'
import { useProfile } from '../hooks/useProfile'
import type { TaskType, TaskPriority, CreateTaskData } from '../types/timeline'

interface CreateTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onTaskCreated: () => void
  leadId: string
  asPage?: boolean
  initialTaskType?: TaskType
}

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
    }
  }, [isOpen, asPage])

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
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedTaskType || !profile) return

    // Prevent organization users from creating tasks
    if (profile.role === 'organization') {
      alert('Organization users do not have permission to create tasks')
      return
    }

    setIsSubmitting(true)

    try {
      const taskData: CreateTaskData = {
        lead_id: leadId,
        task_type: selectedTaskType,
        task_subject: formData.task_subject,
        description: formData.description,
        task_priority: formData.task_priority,
        meeting_date: formData.meeting_date || undefined,
        meeting_time: formData.meeting_time || undefined,
        due_date: formData.due_date || undefined,
        due_time: formData.due_time || undefined,
        agent_id: profile.id,
        organization_id: profile.organization_id || profile.id
      }

      await TaskService.createTask(taskData)
      onTaskCreated()
      if (asPage) {
        navigate(`/leads/profile/${leadId}`)
      }
      onClose()
    } catch (error) {
      console.error('Error creating task:', error)
      alert('Failed to create task. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // New unified back/cancel handler
  const handleBackOrCancel = () => {
    navigate(-1)
  }

  if (!isOpen) return null

  // Render as page or modal based on asPage prop
  if (asPage) {
    return (
      <div className="bg-white rounded-lg shadow-lg border border-neutral-200 w-full max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <button
              onClick={handleBackOrCancel}
              className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                {step === 'type' ? 'Create New Task' : `Create ${selectedTaskType?.charAt(0).toUpperCase()}${selectedTaskType?.slice(1)} Task`}
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                {step === 'type' ? 'Choose the type of task to create' : 'Fill in the task details'}
              </p>
            </div>
          </div>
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
                  className={`w-full p-4 rounded-lg border-2 border-transparent ${taskType.color} text-white transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500`}
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center border-2 border-white">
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
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Task Subject <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.task_subject}
                  onChange={(e) => handleInputChange('task_subject', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Enter task subject"
                  required
                />
              </div>

              {/* Task Type (readonly) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Task Type
                </label>
                <div className="flex items-center gap-3 px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg">
                  <i className={taskTypes.find(t => t.type === selectedTaskType)?.icon + ' text-gray-600'} />
                  <span className="capitalize font-medium text-gray-700">
                    {selectedTaskType}
                  </span>
                </div>
              </div>

              {/* Task Priority */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Task Priority
                </label>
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
              </div>

              {/* Meeting Date and Time (only for meeting tasks) */}
              {selectedTaskType === 'meeting' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Meeting Date <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={formData.meeting_date}
                      onChange={(e) => handleInputChange('meeting_date', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Meeting Time <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="time"
                      value={formData.meeting_time}
                      onChange={(e) => handleInputChange('meeting_time', e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      required
                    />
                  </div>
                </>
              )}

              {/* Due Date (optional for all tasks) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Due Date (Optional)
                </label>
                <input
                  type="date"
                  value={formData.due_date}
                  onChange={(e) => handleInputChange('due_date', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Due Time (optional for all tasks) */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Due Time
                </label>
                <input
                  type="time"
                  value={formData.due_time}
                  onChange={(e) => handleInputChange('due_time', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  placeholder="Enter task description..."
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={handleBackOrCancel}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !formData.task_subject.trim()}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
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
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-md transform transition-all">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <div className="flex items-center gap-3">
              {step === 'form' && (
                <button
                  onClick={handleBackOrCancel}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <i className="fas fa-arrow-left text-lg" />
                </button>
              )}
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {step === 'type' ? 'Create New Task' : `Create ${selectedTaskType?.charAt(0).toUpperCase()}${selectedTaskType?.slice(1)} Task`}
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {step === 'type' ? 'Choose the type of task to create' : 'Fill in the task details'}
                </p>
              </div>
            </div>
            <button
              onClick={handleBackOrCancel}
              className="text-gray-400 hover:text-gray-600 transition-colors"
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
                    className={`w-full p-4 rounded-lg border-2 border-transparent ${taskType.color} text-white transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-neutral-100 rounded-full flex items-center justify-center border-2 border-white">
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Task Subject <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.task_subject}
                    onChange={(e) => handleInputChange('task_subject', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="Enter task subject"
                    required
                  />
                </div>

                {/* Task Type (readonly) */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Task Type
                  </label>
                  <div className="flex items-center gap-3 px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg">
                    <i className={taskTypes.find(t => t.type === selectedTaskType)?.icon + ' text-gray-600'} />
                    <span className="capitalize font-medium text-gray-700">
                      {selectedTaskType}
                    </span>
                  </div>
                </div>

                {/* Task Priority */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Task Priority
                  </label>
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
                </div>

                {/* Meeting Date and Time (only for meeting tasks) */}
                {selectedTaskType === 'meeting' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Meeting Date <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={formData.meeting_date}
                        onChange={(e) => handleInputChange('meeting_date', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Meeting Time <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="time"
                        value={formData.meeting_time}
                        onChange={(e) => handleInputChange('meeting_time', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        required
                      />
                    </div>
                  </>
                )}

                {/* Due Date (optional for all tasks) */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Due Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={formData.due_date}
                    onChange={(e) => handleInputChange('due_date', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                {/* Due Time*/}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Due Time 
                  </label>
                  <input
                    type="time"
                    value={formData.due_time}
                    onChange={(e) => handleInputChange('due_time', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    rows={3}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                    placeholder="Enter task description..."
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={handleBackOrCancel}
                    className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !formData.task_subject.trim()}
                    className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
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