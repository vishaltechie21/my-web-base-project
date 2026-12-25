import { useState, useEffect, useCallback, useRef, type MouseEvent as ReactMouseEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { TaskService } from '@shared/api/taskService'
import type { TaskWithDetails, TaskStatus } from '@shared/types/activities'
import type { CrmUserProfile } from '@shared/types/user'
import { formatDate } from '@shared/utils/dateFormat'
import { 
  canUserViewOpenTasks, 
  canUserViewClosedTasks 
} from '@shared/utils/crmAccess'
import { useFeatures } from '@shared/hooks/useFeatures'
import { useVisibleInterval } from '@shared/hooks/useVisibleInterval'
import { usePermissions } from '@core/auth/permissions-context'

interface TaskWidgetProps {
  user: CrmUserProfile | null
}

export default function TaskWidget({ user }: TaskWidgetProps) {
  const navigate = useNavigate()
  const { hasFeature } = useFeatures()
  const { hasPermission } = usePermissions()

  const showOpenTasks = canUserViewOpenTasks(user, hasPermission, hasFeature)
  const showClosedTasks = canUserViewClosedTasks(user, hasPermission, hasFeature)

  const [isOpen, setIsOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<TaskStatus>('open')
  const [tasks, setTasks] = useState<TaskWithDetails[]>([])
  const [openTasksCount, setOpenTasksCount] = useState<number>(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [position, setPosition] = useState({ bottom: 24, right: 24 })
  const widgetRef = useRef<HTMLDivElement>(null)
  const dragStateRef = useRef<{ startX: number; startY: number; startBottom: number; startRight: number } | null>(null)
  const didDragRef = useRef(false)

  const loadTasks = useCallback(async (status: TaskStatus = activeTab) => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const organizationId = user.role === 'organization' ? user.id : user.organization_id
      const data = await TaskService.getTasksForUser(
        user.id,
        user.role,
        organizationId || undefined,
        status
      )
      setTasks(data)
      if (status === 'open') {
        setOpenTasksCount(data.length)
      }
    } catch (err) {
      console.error('Error loading tasks:', err)
      setError('Failed to load tasks')
    } finally {
      setLoading(false)
    }
  }, [user, activeTab])

  // Fetch count on mount and every 2 minutes
  const fetchCount = useCallback(async () => {
    if (!user) return
    try {
      const organizationId = user.role === 'organization' ? user.id : user.organization_id
      // One row per page: only the total is shown here.
      const result = await TaskService.getTasksForUserPaginated(
        user.id,
        user.role,
        organizationId || undefined,
        { status: 'open', page: 1, limit: 1 }
      )
      setOpenTasksCount(result.total)
    } catch (err) {
      console.error('Error fetching task count:', err)
    }
  }, [user])

  useEffect(() => {
    void fetchCount()
  }, [fetchCount])
  useVisibleInterval(() => void fetchCount(), 120000)

  useEffect(() => {
    if (isOpen) {
      if (!showOpenTasks && showClosedTasks && activeTab === 'open') {
        setActiveTab('closed')
      }
      loadTasks()
    }
  }, [isOpen, loadTasks, showOpenTasks, showClosedTasks, activeTab])

  // Handle click outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (widgetRef.current && !widgetRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const clampPosition = useCallback((nextBottom: number, nextRight: number) => {
    const width = widgetRef.current?.offsetWidth ?? 0
    const height = widgetRef.current?.offsetHeight ?? 0
    const maxRight = Math.max(24, window.innerWidth - width - 24)
    const maxBottom = Math.max(24, window.innerHeight - height - 24)
    return {
      bottom: Math.min(Math.max(nextBottom, 24), maxBottom),
      right: Math.min(Math.max(nextRight, 24), maxRight)
    }
  }, [])

  useEffect(() => {
    const handleResize = () => {
      setPosition((current) => clampPosition(current.bottom, current.right))
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [clampPosition])

  const updateDragPosition = useCallback((clientX: number, clientY: number) => {
    if (!dragStateRef.current) return
    const deltaX = clientX - dragStateRef.current.startX
    const deltaY = clientY - dragStateRef.current.startY
    if (Math.abs(deltaX) > 4 || Math.abs(deltaY) > 4) {
      didDragRef.current = true
    }
    setPosition(clampPosition(dragStateRef.current.startBottom - deltaY, dragStateRef.current.startRight - deltaX))
  }, [clampPosition])

  const handleMouseMove = useCallback((event: MouseEvent) => {
    updateDragPosition(event.clientX, event.clientY)
  }, [updateDragPosition])

  const endDrag = useCallback(() => {
    dragStateRef.current = null
    document.body.style.userSelect = ''
    window.removeEventListener('mousemove', handleMouseMove)
    window.removeEventListener('mouseup', endDrag)
  }, [handleMouseMove])

  useEffect(() => () => endDrag(), [endDrag])

  const handleDragStart = useCallback((event: ReactMouseEvent<HTMLButtonElement>) => {
    dragStateRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startBottom: position.bottom,
      startRight: position.right
    }
    didDragRef.current = false
    document.body.style.userSelect = 'none'
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', endDrag)
  }, [endDrag, handleMouseMove, position.bottom, position.right])

  if (!user || (!showOpenTasks && !showClosedTasks)) return null


  const getTaskTypeIcon = (type: string) => {
    switch (type) {
      case 'call': return 'fas fa-phone'
      case 'meeting': return 'fas fa-calendar-alt'
      case 'email': return 'fas fa-envelope'
      default: return 'fas fa-tasks'
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'text-error bg-error-light'
      case 'high': return 'text-warning-dark bg-warning-light'
      case 'normal': return 'text-info-dark bg-info-light'
      case 'low': return 'text-neutral-500 bg-neutral-100'
      default: return 'text-neutral-500 bg-neutral-100'
    }
  }

  return (
    <div
      className="fixed z-9999 flex flex-col items-end"
      ref={widgetRef}
      style={{ bottom: `${position.bottom}px`, right: `${position.right}px` }}
    >
      {/* Task Box */}
      {isOpen && (
        <div className="bg-background-secondary w-80 sm:w-96 rounded-2xl shadow-2xl border mb-4 overflow-hidden flex flex-col max-h-[500px] animate-in slide-in-from-bottom-4 duration-300">
          {/* Header */}
          <div className="bg-primary p-4 flex items-center justify-between shadow-md">
            <div>
              <h3 className="text-white font-bold flex items-center">
                <i className="fas fa-calendar-check mr-2"></i>
                My Tasks
              </h3>
              <p className="text-white/70 text-[10px] uppercase tracking-wider font-semibold">
                {openTasksCount} Open Tasks for {user.role}
              </p>
            </div>
            <button 
              onClick={() => setIsOpen(false)}
              className="w-8 h-8 rounded-full bg-white/10 text-white hover:bg-white/20 transition-all flex items-center justify-center"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>

          {/* Tabs */}
          <div className="flex border-b bg-neutral-50/50">
            {showOpenTasks && (
              <button
                onClick={() => setActiveTab('open')}
                className={`flex-1 py-3 text-sm font-bold transition-all duration-200 flex items-center justify-center gap-2 ${
                  activeTab === 'open' 
                    ? 'text-primary border-b-2 border-primary bg-primary/5' 
                    : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                Open
                {activeTab === 'open' && openTasksCount > 0 && (
                  <span className="bg-primary text-white text-[10px] px-1.5 py-0.5 rounded-full">
                    {openTasksCount}
                  </span>
                )}
              </button>
            )}
            {showClosedTasks && (
              <button
                onClick={() => setActiveTab('closed')}
                className={`flex-1 py-3 text-sm font-bold transition-all duration-200 ${
                  activeTab === 'closed' 
                    ? 'text-primary border-b-2 border-primary bg-primary/5' 
                    : 'text-neutral-500 hover:text-neutral-700 hover:bg-neutral-50'
                }`}
              >
                Closed
              </button>
            )}
          </div>

          {/* Task List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50/30">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-12">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-3"></div>
                <p className="text-neutral-500 text-sm italic font-medium">Fetching tasks...</p>
              </div>
            ) : error ? (
              <div className="text-center py-8 px-4 bg-white rounded-xl border border-error-light m-2">
                <i className="fas fa-exclamation-triangle text-error text-3xl mb-2"></i>
                <p className="text-neutral-700 font-bold mb-1">{error}</p>
                <p className="text-xs text-neutral-500 mb-3">Something went wrong while connecting to the server.</p>
                <button 
                  onClick={() => loadTasks()}
                  className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-lg hover:bg-primary-dark transition-colors shadow-sm"
                >
                  Try Again
                </button>
              </div>
            ) : tasks.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl border border-dashed border-neutral-200 m-2">
                <div className="w-16 h-16 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-neutral-100">
                  <i className={`fas ${activeTab === 'open' ? 'fa-clipboard-check' : 'fa-clipboard-list'} text-neutral-300 text-2xl`}></i>
                </div>
                <p className="text-neutral-600 font-bold">No {activeTab} tasks</p>
                <p className="text-neutral-400 text-[10px] mt-1 px-8">
                  {activeTab === 'open' ? "Stay productive! All your open tasks will appear here." : "Your completed tasks history is empty."}
                </p>
              </div>
            ) : (
              tasks.map((task) => (
                <div 
                  key={task.id}
                  onClick={() => {
                    setIsOpen(false)
                    navigate(task.lead_id ? `/activities/${task.id}?leadId=${task.lead_id}` : `/activities/${task.id}`)
                  }}
                  className="p-3 bg-background-secondary rounded-xl border border-neutral-100 shadow-sm hover:shadow-lg hover:border-primary/20 hover:-translate-y-0.5 transition-all duration-200 group cursor-pointer"
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm ${
                      task.task_metadata.task_type === 'call' ? 'bg-info/10 text-info' :
                      task.task_metadata.task_type === 'meeting' ? 'bg-success/10 text-success' :
                      'bg-warning/10 text-warning-dark'
                    }`}>
                      <i className={`${getTaskTypeIcon(task.task_metadata.task_type)} text-sm`}></i>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h4 className="text-sm font-bold text-neutral-800 truncate group-hover:text-primary transition-colors">
                          {task.task_metadata.task_subject}
                        </h4>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-tight ${getPriorityColor(task.task_metadata.task_priority)}`}>
                          {task.task_metadata.task_priority}
                        </span>
                      </div>
                      {task.lead_name && (
                        <p className="text-xs text-neutral-600 flex items-center mb-1 font-medium bg-neutral-100/50 w-fit px-2 py-0.5 rounded-md">
                          <i className="fas fa-user-tag mr-1.5 text-neutral-400"></i>
                          {task.lead_name}
                        </p>
                      )}
                      <div className="flex items-center justify-between mt-2 pt-2 border-t border-neutral-50">
                        <p className="text-[10px] text-neutral-500 flex items-center font-bold">
                          <i className="far fa-calendar-alt mr-1 text-primary"></i>
                          {task.task_metadata.due_date ? formatDate(task.task_metadata.due_date) : formatDate(task.created_at)}
                        </p>
                        {user.role !== 'agent' && (
                          <div className="flex items-center bg-primary/5 rounded-full px-2 py-0.5">
                            <i className="fas fa-at text-[8px] text-primary mr-1"></i>
                            <span className="text-[10px] text-primary font-bold">
                              {task.creator_name.split(' ')[0]}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
          
          {/* Footer */}
          <div className="p-3 bg-neutral-50 border-t flex items-center justify-between">
            <span className="text-[9px] text-neutral-400 font-bold uppercase tracking-wider">
              Recent Activity
            </span>
            <button 
              onClick={() => navigate(activeTab === 'open' ? '/activities' : '/activities/closed')}
              className="text-[10px] text-primary font-bold hover:underline flex items-center gap-1"
            >
              View All <i className="fas fa-arrow-right text-[8px]"></i>
            </button>
          </div>
        </div>
      )}

      {/* Main Pill Button */}
      <button
        onMouseDown={handleDragStart}
        onClick={() => {
          if (didDragRef.current) {
            didDragRef.current = false
            return
          }
          setIsOpen(!isOpen)
        }}
        className={`flex items-center gap-3 px-6 h-14 rounded-full shadow-2xl transition-all duration-300 transform hover:scale-105 active:scale-95 group cursor-grab active:cursor-grabbing ${
          isOpen ? 'bg-white text-primary border-2 border-primary' : 'bg-primary text-white'
        }`}
      >
        <div className="relative">
          <i className={`fas ${isOpen ? 'fa-times' : 'fa-calendar-check'} text-xl group-hover:rotate-12 transition-transform`}></i>
          {!isOpen && openTasksCount > 0 && (
            <span className="absolute -top-3 -right-3 bg-error text-white text-[10px] font-black w-6 h-6 rounded-full flex items-center justify-center border-2 border-white shadow-lg animate-bounce">
              {openTasksCount}
            </span>
          )}
        </div>
        <span className="font-bold text-sm tracking-wide hidden sm:inline">
          {isOpen ? 'Close Panel' : 'Due Tasks'}
        </span>
        {!isOpen && (
          <div className="flex flex-col items-start leading-none sm:hidden">
             <span className="text-[10px] font-black">{openTasksCount}</span>
             <span className="text-[8px] opacity-70">DUE</span>
          </div>
        )}
      </button>
    </div>
  )
}
