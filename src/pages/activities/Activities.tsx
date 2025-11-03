import { useEffect, useState, useMemo } from 'react'
import { useNavigate, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { TaskService } from '../../services/taskService'
import TaskDetailsModal from '../../components/TaskDetailsModal'
import CreateTaskModal from '../../components/CreateTaskModal'
import { useDebounce } from '../../hooks/useDebounce'
import type { TaskWithDetails, TaskType, TaskStatus, TaskPriority } from '../../types/timeline'

interface TaskFilters {
  dateRange: {
    start: string
    end: string
  }
  priority: 'all' | TaskPriority
}

export default function Activities() {
  const { data: user } = useProfile()
  const navigate = useNavigate()
  const location = useLocation()
  const { taskId, taskType } = useParams<{ taskId?: string; taskType?: string }>()
  const [searchParams] = useSearchParams()
  const [tasks, setTasks] = useState<TaskWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>('all')
  const [selectedTask, setSelectedTask] = useState<TaskWithDetails | null>(null)
  const [taskLoading, setTaskLoading] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [searchInput, setSearchInput] = useState('')
  const [taskFilters, setTaskFilters] = useState<TaskFilters>({
    dateRange: {
      start: '',
      end: ''
    },
    priority: 'all'
  })

  // Debounce search input
  const debouncedSearchTerm = useDebounce(searchInput, 300)

  // Determine task status based on route
  const isClosedTasksPage = location.pathname === '/activities/closed'
  const taskStatus: TaskStatus = isClosedTasksPage ? 'closed' : 'open'
  
  // Check if we're viewing a single task
  const isTaskDetailPage = !!taskId
  
  // Check if we're creating a new task
  const isCreateTaskPage = location.pathname === '/activities/new' || location.pathname.startsWith('/activities/new/')
  const searchLeadId = searchParams.get('leadId') || ''
  const storedLeadId = useMemo(() => {
    if (searchLeadId) return ''
    try { return sessionStorage.getItem('activitiesLeadId') || '' } catch { return '' }
  }, [searchLeadId])
  const leadId = searchLeadId || storedLeadId

  // Unified back handler for task detail
  const handleBack = () => {
    navigate(-1)
  }

  // Persist leadId when present so sidebar navigation keeps filter
  useEffect(() => {
    if (searchLeadId) {
      try { sessionStorage.setItem('activitiesLeadId', searchLeadId) } catch {}
    }
  }, [searchLeadId])

  useEffect(() => {
    if (user) {
      if (taskId) {
        loadTask(taskId)
      } else if (!isCreateTaskPage) {
        loadTasks()
      }
    }
  }, [user, filter, taskStatus, taskId, isCreateTaskPage, leadId])
  
  // Load single task for detail view
  const loadTask = async (id: string) => {
    if (!user) return
    
    try {
      setTaskLoading(true)
      const taskData = await TaskService.getTasksForUser(
        user.id,
        user.role,
        user.organization_id || user.id,
        undefined, // Get both open and closed
        undefined
      )
      
      const task = taskData.find(t => t.id === id)
      if (task) {
        setSelectedTask(task)
      } else {
        // Task not found, navigate back
        navigate(location.pathname.includes('/closed') ? '/activities/closed' : '/activities')
      }
    } catch (error) {
      console.error('Error loading task:', error)
      navigate(location.pathname.includes('/closed') ? '/activities/closed' : '/activities')
    } finally {
      setTaskLoading(false)
    }
  }

  const loadTasks = async () => {
    if (!user) return

    try {
      setLoading(true)
      
      // Determine task type filter
      let taskType: TaskType | undefined
      if (filter === 'calls') taskType = 'call'
      else if (filter === 'emails') taskType = 'email'
      else if (filter === 'meetings') taskType = 'meeting'

      // If a leadId is provided in the query, filter tasks for that lead
      const taskData = leadId
        ? await TaskService.getTasksForLead(leadId, taskStatus, taskType)
        : await TaskService.getTasksForUser(
            user.id,
            user.role,
            user.organization_id || user.id,
            taskStatus, // Filter by open or closed based on route
            taskType
          )

      setTasks(taskData)
    } catch (error) {
      console.error('Error loading tasks:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleTaskClick = (task: TaskWithDetails) => {
    if (leadId) {
      navigate(`/activities/${task.id}?leadId=${leadId}`)
    } else {
      navigate(`/activities/${task.id}`)
    }
  }

  const handleTaskUpdated = () => {
    if (taskId) {
      // Reload the task
      loadTask(taskId)
      // Also reload the list in case we need to navigate back
      loadTasks()
    } else {
      loadTasks()
    }
  }
  
  const handleBackClick = () => {
    if (isCreateTaskPage) {
      // If there's a leadId, go back to lead profile, otherwise go to activities list
      if (leadId) {
        navigate(`/leads/profile/${leadId}`)
      } else {
        navigate(location.pathname.includes('/closed') ? '/activities/closed' : '/activities')
      }
    } else {
      // If there's a leadId, navigate back to lead profile, otherwise use browser back
      if (leadId) {
        navigate(`/leads/profile/${leadId}`)
      } else {
        // If no leadId, use browser back navigation
        navigate(-1)
      }
    }
  }
  
  const handleTaskCreated = () => {
    if (leadId) {
      navigate(`/leads/profile/${leadId}`)
    } else {
      navigate('/activities')
      loadTasks()
    }
  }

  // Filter tasks based on date range, priority, and search
  const filteredTasks = useMemo(() => {
    let result = [...tasks]

    // Filter by search term
    if (debouncedSearchTerm.trim()) {
      const searchLower = debouncedSearchTerm.toLowerCase().trim()
      result = result.filter(task => {
        const subjectMatch = task.task_metadata.task_subject?.toLowerCase().includes(searchLower)
        const descriptionMatch = task.description?.toLowerCase().includes(searchLower)
        const leadNameMatch = task.lead_name?.toLowerCase().includes(searchLower)
        const creatorNameMatch = task.creator_name?.toLowerCase().includes(searchLower)
        
        return subjectMatch || descriptionMatch || leadNameMatch || creatorNameMatch
      })
    }

    // Filter by priority
    if (taskFilters.priority !== 'all') {
      result = result.filter(task => 
        task.task_metadata.task_priority === taskFilters.priority
      )
    }

    // Filter by date range (using created_at)
    if (taskFilters.dateRange.start) {
      const startDate = new Date(taskFilters.dateRange.start)
      startDate.setHours(0, 0, 0, 0)
      result = result.filter(task => {
        const taskDate = new Date(task.created_at)
        taskDate.setHours(0, 0, 0, 0)
        return taskDate >= startDate
      })
    }

    if (taskFilters.dateRange.end) {
      const endDate = new Date(taskFilters.dateRange.end)
      endDate.setHours(23, 59, 59, 999)
      result = result.filter(task => {
        const taskDate = new Date(task.created_at)
        return taskDate <= endDate
      })
    }

    return result
  }, [tasks, taskFilters, debouncedSearchTerm])

  const handleFilterChange = (key: keyof TaskFilters, value: TaskFilters[keyof TaskFilters]) => {
    setTaskFilters(prev => ({
      ...prev,
      [key]: value
    }))
  }

  const clearFilters = () => {
    setTaskFilters({
      dateRange: {
        start: '',
        end: ''
      },
      priority: 'all'
    })
  }

  const activeFiltersCount = useMemo(() => {
    let count = 0
    if (taskFilters.dateRange.start) count++
    if (taskFilters.dateRange.end) count++
    if (taskFilters.priority !== 'all') count++
    return count
  }, [taskFilters])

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
        return 'text-blue-600 bg-blue-100 border-l-blue-500'
      case 'meeting':
        return 'text-green-600 bg-green-100 border-l-green-500'
      case 'email':
        return 'text-purple-600 bg-purple-100 border-l-purple-500'
      default:
        return 'text-gray-600 bg-gray-100 border-l-gray-500'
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
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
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

  // Render task creation page if on /activities/new route
  if (isCreateTaskPage) {
    if (!leadId) {
      // If no leadId, show error or redirect
      return (
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="bg-white rounded-lg shadow-lg border border-neutral-200 p-6">
            <p className="text-red-600">Lead ID is required to create a task.</p>
            <button
              onClick={handleBackClick}
              className="mt-4 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary-dark"
            >
              Go Back
            </button>
          </div>
        </div>
      )
    }

    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <CreateTaskModal
          isOpen={true}
          onClose={handleBackClick}
          onTaskCreated={handleTaskCreated}
          leadId={leadId}
          asPage={true}
          initialTaskType={taskType as TaskType | undefined}
        />
      </div>
    )
  }

  // Render task detail page if taskId exists
  if (isTaskDetailPage) {
    if (taskLoading || !selectedTask) {
      return (
        <div className="mx-auto w-full max-w-7xl">
          <div className="animate-pulse">
            <div className="mb-8">
              <div className="bg-neutral-200 rounded-lg p-6 h-24"></div>
            </div>
            <div className="space-y-4">
              <div className="h-24 bg-neutral-200 rounded"></div>
            </div>
          </div>
        </div>
      )
    }

    // Get task type display info
    const taskTypeDisplay = selectedTask.task_metadata.task_type.charAt(0).toUpperCase() + selectedTask.task_metadata.task_type.slice(1)
    const taskTypeIcon = getTaskTypeIcon(selectedTask.task_metadata.task_type)

    // Render TaskDetailsModal as page with proper header (with modified onClose to navigate)
    return (
      <div className="mx-auto w-full max-w-7xl">
        {/* Header Section - Matching Dashboard pattern */}
        <div className="mb-8">
          <div className="flex items-center mb-4">
            <button
              onClick={handleBack}
              className="mr-3 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
              title="Go back"
            >
              <i className="fas fa-arrow-left text-xl"></i>
            </button>
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className={`${taskTypeIcon} text-white text-xl`}></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">
                {selectedTask.task_metadata.task_subject}
              </h1>
              <p className="text-neutral-600 text-lg">
                {taskTypeDisplay} Task
              </p>
            </div>
          </div>
        </div>

        {/* Task Details Content */}
        <TaskDetailsModal
          isOpen={true}
          onClose={handleBack}
          onTaskUpdated={handleTaskUpdated}
          task={selectedTask}
          asPage={true}
          showBackButton={false}
        />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-6"></div>
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-24 bg-neutral-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Filter Sidebar */}
      {showFilters && (
        <div className="w-80 flex-shrink-0 overflow-hidden border-r border-neutral-200 shadow-lg bg-white">
          <div className="h-full flex flex-col">
            {/* Header */}
            <div className="p-4 border-b border-neutral-200">
              <h2 className="text-lg font-bold text-neutral-800 flex items-center mb-3">
                <i className="fas fa-filter text-primary mr-2"></i>
                Filter Tasks
              </h2>

              {/* Search Box */}
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <i className="fas fa-search text-neutral-400 text-sm"></i>
                </div>
                <input
                  type="text"
                  placeholder="Search filters..."
                  className="w-full pl-9 pr-4 py-2 text-sm border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all duration-200"
                />
              </div>
            </div>

            {/* Scrollable Filter Content */}
            <div className="flex-1 overflow-y-auto p-4">
              {/* Date Range Filter */}
              <div className="mb-6">
                <label className="flex items-center mb-3 pb-2 border-b border-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskFilters.dateRange.start !== '' || taskFilters.dateRange.end !== ''}
                    onChange={(e) => {
                      if (e.target.checked) {
                        // When checked, show inputs with today's date as default
                        const today = new Date().toISOString().split('T')[0]
                        handleFilterChange('dateRange', { start: today, end: '' })
                      } else {
                        handleFilterChange('dateRange', { start: '', end: '' })
                      }
                    }}
                    className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                  />
                  <span className="ml-3 text-sm font-medium text-neutral-700">Date Range</span>
                </label>
                {(taskFilters.dateRange.start !== '' || taskFilters.dateRange.end !== '') && (
                  <div className="mt-3 space-y-2">
                    <div>
                      <label className="block text-xs text-neutral-600 mb-1">Start Date</label>
                      <input
                        type="date"
                        value={taskFilters.dateRange.start}
                        onChange={(e) => handleFilterChange('dateRange', { ...taskFilters.dateRange, start: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-neutral-600 mb-1">End Date</label>
                      <input
                        type="date"
                        value={taskFilters.dateRange.end}
                        onChange={(e) => handleFilterChange('dateRange', { ...taskFilters.dateRange, end: e.target.value })}
                        className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Priority Filter */}
              <div>
                <label className="flex items-center mb-3 pb-2 border-b border-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taskFilters.priority !== 'all'}
                    onChange={(e) => {
                      if (e.target.checked) {
                        // When checked, set default to 'normal'
                        handleFilterChange('priority', 'normal')
                      } else {
                        handleFilterChange('priority', 'all')
                      }
                    }}
                    className="w-4 h-4 text-primary border-neutral-300 rounded focus:ring-primary"
                  />
                  <span className="ml-3 text-sm font-medium text-neutral-700">Priority</span>
                </label>
                {taskFilters.priority !== 'all' && (
                  <div className="mt-3">
                    <select
                      value={taskFilters.priority}
                      onChange={(e) => handleFilterChange('priority', e.target.value as 'all' | TaskPriority)}
                      className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                    >
                      <option value="low">Low</option>
                      <option value="normal">Normal</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Clear Filters Button */}
              {activeFiltersCount > 0 && (
                <div className="mt-6 pt-4 border-t border-neutral-200">
                  <button
                    onClick={clearFilters}
                    className="w-full px-4 py-2 text-sm font-medium text-primary border border-primary rounded-lg hover:bg-primary/10 transition-colors"
                  >
                    <i className="fas fa-times-circle mr-2"></i>
                    Clear All Filters
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl p-6">
          <div className="bg-white rounded-lg shadow-sm border border-neutral-200">
            <div className="p-6 border-b border-neutral-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {leadId && (
                    <button
                      onClick={handleBackClick}
                      className="mr-1 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
                    >
                      <i className="fas fa-arrow-left text-xl"></i>
                    </button>
                  )}
                  <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                    <i className="fas fa-tasks text-white text-xl"></i>
                  </div>
                  <div>
                    <h1 className="text-2xl font-bold text-neutral-900">
                      {isClosedTasksPage ? 'Closed Tasks' : 'Open Tasks'}
                    </h1>
                    <p className="text-neutral-600 mt-1">
                      {isClosedTasksPage 
                        ? 'View and manage completed tasks' 
                        : 'View and manage open task activities'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {/* Search Bar */}
                  <div className="relative flex-1 max-w-md">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <i className="fas fa-search text-neutral-400"></i>
                    </div>
                    <input
                      type="text"
                      placeholder="Search tasks by subject, description, lead, or creator..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="block w-full pl-10 pr-3 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all duration-200 text-sm"
                    />
                    {searchInput && (
                      <button
                        onClick={() => setSearchInput('')}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
                      >
                        <i className="fas fa-times"></i>
                      </button>
                    )}
                  </div>
                  
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`inline-flex items-center px-4 py-2.5 text-sm font-semibold rounded-lg transition-all duration-200 ${
                      showFilters
                        ? 'bg-primary text-white shadow-lg'
                        : 'bg-white text-primary border-2 border-primary hover:bg-primary-50'
                    }`}
                  >
                    <i className={`fas fa-filter mr-2 ${showFilters ? 'text-white' : 'text-primary'}`}></i>
                    {showFilters ? 'Hide' : 'Show'} Filters
                    {activeFiltersCount > 0 && (
                      <span className={`ml-2 text-xs px-2 py-1 rounded-full font-bold ${
                        showFilters ? 'bg-white text-primary' : 'bg-primary text-white'
                      }`}>
                        {activeFiltersCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="px-6 py-4 border-b border-neutral-200">
              <div className="flex gap-2 overflow-x-auto">
                {[
                  { key: 'all', label: 'All Tasks', icon: 'fas fa-tasks' },
                  { key: 'calls', label: 'Calls', icon: 'fas fa-phone' },
                  { key: 'emails', label: 'Emails', icon: 'fas fa-envelope' },
                  { key: 'meetings', label: 'Meetings', icon: 'fas fa-calendar-alt' }
                ].map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setFilter(tab.key)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap flex items-center gap-2 ${
                      filter === tab.key
                        ? 'bg-primary text-white'
                        : 'text-neutral-600 hover:bg-neutral-100'
                    }`}
                  >
                    <i className={tab.icon}></i>
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tasks List */}
            <div className="p-6">
              {filteredTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                    <i className="fas fa-tasks text-neutral-400 text-2xl"></i>
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-900 mb-2">No tasks found</h3>
                  <p className="text-neutral-600">
                    {tasks.length === 0
                      ? 'Tasks will appear here once they are created.'
                      : debouncedSearchTerm.trim() || activeFiltersCount > 0
                        ? 'No tasks match your search or filter criteria. Try adjusting your search terms or filters.'
                        : filter === 'all' 
                          ? 'Tasks will appear here once they are created.' 
                          : `No ${filter} tasks found. Try selecting a different filter.`
                    }
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredTasks.map((task) => (
                    <div
                      key={task.id}
                      className={`p-4 border-l-4 bg-neutral-50 rounded-r-lg hover:bg-neutral-100 transition-colors cursor-pointer ${getTaskTypeColor(task.task_metadata.task_type).split(' ').pop()}`}
                      onClick={() => handleTaskClick(task)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-3 flex-1">
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${getTaskTypeColor(task.task_metadata.task_type)}`}>
                            <i className={`${getTaskTypeIcon(task.task_metadata.task_type)} text-sm`}></i>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold text-neutral-900 truncate">
                                {task.task_metadata.task_subject}
                              </h4>
                              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(task.task_metadata.task_priority)}`}>
                                {task.task_metadata.task_priority.toUpperCase()}
                              </span>
                              <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(task.task_metadata.task_status)}`}>
                                {task.task_metadata.task_status.toUpperCase()}
                              </span>
                            </div>
                            
                            {task.description && (
                              <p className="text-sm text-neutral-600 mb-2 line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            {/* Meeting Details */}
                            {task.task_metadata.task_type === 'meeting' && task.task_metadata.meeting_date && (
                              <div className="flex items-center gap-2 text-sm text-green-600 mb-2">
                                <i className="fas fa-calendar text-xs"></i>
                                <span>
                                  {new Date(task.task_metadata.meeting_date).toLocaleDateString()}
                                  {task.task_metadata.meeting_time && ` at ${task.task_metadata.meeting_time}`}
                                </span>
                              </div>
                            )}

                            {/* Due Date */}
                            {task.task_metadata.due_date && (
                              <div className="flex items-center gap-2 text-sm text-orange-600 mb-2">
                                <i className="fas fa-clock text-xs"></i>
                                <span>Due: {new Date(task.task_metadata.due_date).toLocaleDateString()}</span>
                              </div>
                            )}

                            <div className="flex items-center gap-4 text-xs text-neutral-500">
                              {task.lead_name && (
                                <span className="flex items-center gap-1">
                                  <i className="fas fa-user"></i>
                                  {task.lead_name}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <i className="fas fa-user-tie"></i>
                                {task.creator_name} ({task.creator_role.charAt(0).toUpperCase() + task.creator_role.slice(1)})
                              </span>
                              <span className="flex items-center gap-1">
                                <i className="fas fa-clock"></i>
                                {formatDate(task.created_at)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="ml-4">
                          <i className="fas fa-chevron-right text-neutral-400"></i>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}