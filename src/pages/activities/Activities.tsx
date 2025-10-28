import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../../hooks/useProfile'
import { TaskService } from '../../services/taskService'
import TaskDetailsModal from '../../components/TaskDetailsModal'
import type { TaskWithDetails, TaskType } from '../../types/timeline'

export default function Activities() {
  const { data: user } = useProfile()
  const navigate = useNavigate()
  const [tasks, setTasks] = useState<TaskWithDetails[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>('all')
  const [showTaskDetailsModal, setShowTaskDetailsModal] = useState(false)
  const [selectedTask, setSelectedTask] = useState<TaskWithDetails | null>(null)

  useEffect(() => {
    if (user) {
      loadTasks()
    }
  }, [user, filter])

  const loadTasks = async () => {
    if (!user) return

    try {
      setLoading(true)
      
      // Determine task type filter
      let taskType: TaskType | undefined
      if (filter === 'calls') taskType = 'call'
      else if (filter === 'emails') taskType = 'email'
      else if (filter === 'meetings') taskType = 'meeting'

      const taskData = await TaskService.getTasksForUser(
        user.id,
        user.role,
        user.organization_id || user.id,
        undefined, // no status filter - show all tasks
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
    setSelectedTask(task)
    setShowTaskDetailsModal(true)
  }

  const handleTaskUpdated = () => {
    loadTasks()
    setShowTaskDetailsModal(false)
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
    <div className="mx-auto w-full max-w-7xl">
      <div className="bg-white rounded-lg shadow-sm border border-neutral-200">
        <div className="p-6 border-b border-neutral-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center">
                <i className="fas fa-tasks text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-2xl font-bold text-neutral-900">Tasks</h1>
                <p className="text-neutral-600 mt-1">All task activities and management</p>
              </div>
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
          {tasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4">
                <i className="fas fa-tasks text-neutral-400 text-2xl"></i>
              </div>
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">No tasks found</h3>
              <p className="text-neutral-600">
                {filter === 'all' 
                  ? 'Tasks will appear here once they are created.' 
                  : `No ${filter} tasks found. Try selecting a different filter.`
                }
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {tasks.map((task) => (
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

      {/* Task Details Modal */}
      {showTaskDetailsModal && selectedTask && (
        <TaskDetailsModal
          isOpen={showTaskDetailsModal}
          onClose={() => setShowTaskDetailsModal(false)}
          onTaskUpdated={handleTaskUpdated}
          task={selectedTask}
        />
      )}
    </div>
  )
}