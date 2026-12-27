import { useState, useEffect, useRef, useCallback } from 'react'
import { useProfile } from '@shared/hooks/useProfile'
import EmployeeTimelineService from '@shared/api/employeeTimelineService'
import EmployeeTimelineEvent from './EmployeeTimelineEvent'
import { createEmployeeTimelineEvent } from '@shared/utils/employeeTimelineUtils'

import { EmployeeService } from '@shared/api/employeeService'
import type { Database, Json } from '@shared/types/db'

type EmployeeTimelineEventRow = Database['public']['Tables']['employee_timeline_events']['Row']

interface EmployeeTimelineViewProps {
  employeeId: string
}

export default function EmployeeTimelineView({
  employeeId
}: EmployeeTimelineViewProps) {
  const { data: profile } = useProfile()
  const [showAbsoluteTime] = useState(true)
  const [events, setEvents] = useState<EmployeeTimelineEventRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const hasSyncedInitialEventsRef = useRef(false)

  useEffect(() => {
    hasSyncedInitialEventsRef.current = false
  }, [employeeId])

  const syncInitialEvents = useCallback(async () => {
    if (!profile || !employeeId || hasSyncedInitialEventsRef.current) return

    try {
      // Check if employee created event exists via the timeline service
      const service = new EmployeeTimelineService(profile)
      const existingEvents = await service.getEmployeeTimelineEvents(employeeId)
      const hasCreatedEvent = existingEvents.some(e => e.event_type === 'employee_created')

      if (hasCreatedEvent) {
        hasSyncedInitialEventsRef.current = true
        return
      }

      if (!hasCreatedEvent) {
        // Get employee data to create initial event
        const employeeService = new EmployeeService(profile)
        const employee = await employeeService.getEmployeeById(employeeId)

        if (employee && employee.created_at) {
          // Create employee created event
          await createEmployeeTimelineEvent(profile, {
            employee_id: employeeId,
            event_type: 'employee_created',
            title: 'Employee Created',
            description: `Employee "${employee.name}" was added to the system`,
            event_date: employee.created_at,
            metadata: {
              email: employee.email,
              role: employee.role
            }
          })
        }

        hasSyncedInitialEventsRef.current = true
      }
    } catch (error) {
      console.error('Error syncing initial events:', error)
      // Don't throw - sync failures shouldn't break the UI
    }
  }, [profile, employeeId])

  const loadEvents = useCallback(async () => {
    if (!profile || !employeeId) {
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      setError(null)

      // Sync initial events if needed (one-time sync)
      await syncInitialEvents()

      const service = new EmployeeTimelineService(profile)
      const timelineEvents = await service.getEmployeeTimelineEvents(employeeId)
      setEvents(timelineEvents.map(event => ({
        ...event,
        metadata: event.metadata as Json,
        updated_at: event.created_at ?? null
      }) as unknown as EmployeeTimelineEventRow))
    } catch (err) {
      console.error('Error loading timeline events:', err)
      setError(err instanceof Error ? err.message : 'Failed to load timeline events')
    } finally {
      setLoading(false)
    }
  }, [profile, employeeId, syncInitialEvents])

  useEffect(() => {
    void loadEvents()
  }, [employeeId, profile, loadEvents])

  // Listen for timeline updates
  useEffect(() => {
    const handleTimelineUpdate = (event: CustomEvent) => {
      if (event.detail.employeeId === employeeId) {
        void loadEvents()
      }
    }

    window.addEventListener('employee-timeline-event-created', handleTimelineUpdate as EventListener)

    return () => {
      window.removeEventListener('employee-timeline-event-created', handleTimelineUpdate as EventListener)
    }
  }, [employeeId, loadEvents])

  const mapEventType = (event: EmployeeTimelineEventRow): 'created' | 'joined' | 'attendance' | 'leave' | 'kpi' | 'appraisal' | 'document' | 'task_assigned' | 'task_completed' => {
    const eventType = event.event_type
    if (eventType.startsWith('attendance_')) return 'attendance'
    if (eventType.startsWith('leave_')) return 'leave'
    if (eventType.startsWith('kpi_')) return 'kpi'
    if (eventType.startsWith('appraisal_')) return 'appraisal'
    if (eventType.startsWith('document_')) return 'document'
    if (eventType === 'employee_created') return 'created'
    if (eventType === 'employee_joined') return 'joined'
    if (eventType === 'task_assigned') return 'task_assigned'
    if (eventType === 'task_completed') return 'task_completed'
    if (eventType === 'status_change' && event.event_subtype === 'task_completed') return 'task_completed'
    if (eventType === 'assignment') {
      if (event.title.toLowerCase().includes('completed')) return 'task_completed'
      return 'task_assigned'
    }
    return 'created'
  }

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary/10 rounded-full mb-4">
            <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
          </div>
          <p className="text-neutral-600 text-lg">Loading timeline...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white rounded-xl shadow-2xs border border-neutral-200/80">
        <div className="p-4 sm:p-6">
          <div className="flex items-center justify-center py-8 sm:py-12">
            <div className="text-center">
              <i className="fas fa-exclamation-triangle text-error text-3xl mb-4"></i>
              <h3 className="text-base sm:text-lg font-medium text-neutral-900 mb-2">Error Loading Timeline</h3>
              <p className="text-neutral-600 mb-4 text-xs sm:text-sm">{error}</p>
              <button
                onClick={() => void loadEvents()}
                className="bg-primary text-white px-4 py-2 text-xs sm:text-sm rounded-lg hover:bg-primary-dark transition-colors cursor-pointer"
              >
                <i className="fas fa-refresh mr-2"></i>
                Try Again
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl shadow-2xs border border-neutral-200/80">
      <div className="p-4 sm:p-5 border-b border-neutral-100">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-semibold text-neutral-900 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary-700">
              <i className="fas fa-history text-sm"></i>
            </span>
            <span>Timeline</span>
          </h2>

          <div className="flex items-center space-x-3">
            <span className="text-xs sm:text-sm text-neutral-500">
              {events.length} events
            </span>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 overflow-hidden">
        {events.length === 0 ? (
          <div className="text-center py-8 sm:py-12">
            <div className="mx-auto w-16 h-16 sm:w-20 sm:h-20 bg-neutral-100 rounded-full flex items-center justify-center mb-3">
              <i className="fas fa-history text-neutral-400 text-xl sm:text-2xl"></i>
            </div>
            <h3 className="text-sm sm:text-base font-medium text-neutral-900 mb-1">No activities yet</h3>
            <p className="text-xs text-neutral-500">Activity and events will appear here as they occur.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {events.map((event) => (
              <EmployeeTimelineEvent
                key={event.id}
                event={{
                  id: event.id,
                  type: mapEventType(event),
                  title: event.title,
                  description: event.description || '',
                  date: event.event_date || event.created_at || new Date().toISOString(),
                  metadata: (event.metadata as Record<string, unknown>) || {}
                }}
                showAbsoluteTime={showAbsoluteTime}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

