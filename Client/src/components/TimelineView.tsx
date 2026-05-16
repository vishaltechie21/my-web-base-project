import { useState, useEffect, useMemo } from 'react'
import TimelineEventComponent from './TimelineEvent'
import AddTimelineEvent from './AddTimelineEvent'
import type { CreateTimelineEventData, TimelineEventSubtype, TimelineEventType, TimelineEventOutcome, TimelineNote } from '../types/timeline'
import type { CreateTimelineEventData as ServiceCreateTimelineEventData } from '../services/timelineService'
import type { Json } from '../types/db'
import { useTimeline } from '../hooks/useTimeline'
import Swal from 'sweetalert2'
import React from 'react'

interface TimelineViewProps {
  leadId: string
  className?: string
  entityType?: 'lead' | 'job_application' | 'recruitment'
}

type TimelineTab = 'history' | 'description-history'

export default function TimelineView({ leadId, className = '', entityType = 'lead' }: TimelineViewProps) {
  const [showAddEvent, setShowAddEvent] = useState(false)
  const [selectedEventType] = useState<TimelineEventType>('call')
  const [selectedEventSubtype] = useState<TimelineEventSubtype | undefined>('outbound_call')
  const [showAbsoluteTime] = useState(true) // Changed to true by default
  const [activeTab, setActiveTab] = useState<TimelineTab>('history')
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null)
  const [isNoteEditing, setIsNoteEditing] = useState(false)
  const [noteGuardMessage, setNoteGuardMessage] = useState('Please save or cancel the timeline note before continuing.')

  // Use the timeline hook for database operations
  const {
    events,
    loading,
    error,
    createEvent,
    refreshEvents
  } = useTimeline(leadId, entityType)

  // Listen for timeline updates
  useEffect(() => {
    const handleTimelineUpdate = (event: CustomEvent) => {
      // Only refresh if the event is for the current lead
      if (event.detail.leadId === leadId) {
        refreshEvents()
      }
    }

    window.addEventListener('timelineEventCreated', handleTimelineUpdate as EventListener)

    return () => {
      window.removeEventListener('timelineEventCreated', handleTimelineUpdate as EventListener)
    }
  }, [leadId, refreshEvents])

  // Handle saving new timeline event
  const handleSaveEvent = async (eventData: CreateTimelineEventData) => {
    // Extract only the fields needed by the service (no agent_id/organization_id)
    const serviceEventData: ServiceCreateTimelineEventData = {
      lead_id: leadId,
      event_type: eventData.event_type,
      event_subtype: eventData.event_subtype || 'outbound_call',
      title: eventData.title,
      description: eventData.description,
      metadata: eventData.metadata,
      outcome: eventData.outcome,
      priority: eventData.priority,
      is_private: eventData.is_private,
      duration: eventData.duration
    }
    const success = await createEvent(serviceEventData)
    if (success) {
      setShowAddEvent(false)
    }
  }

  // Handle adding note to an event
  const handleNoteAdded = async (_eventId: string, _noteData: Partial<TimelineNote>) => {
    // Note was already added via database function, just refresh the timeline
    await refreshEvents()
  }

  // Handle viewing interaction - switch to Interaction tab and highlight the event
  const handleViewInteraction = (eventId: string) => {
    setActiveTab('description-history')
    setHighlightedEventId(eventId)
    // Clear highlight after 3 seconds
    setTimeout(() => {
      setHighlightedEventId(null)
    }, 3000)
  }

  // Clear highlight when tab changes
  useEffect(() => {
    setHighlightedEventId(null)
  }, [activeTab])

  useEffect(() => {
    const handler = (event: Event) => {
      const customEvent = event as CustomEvent<{ disabled?: boolean; message?: string }>
      const disabled = Boolean(customEvent.detail?.disabled)
      const messageFromDetail = customEvent.detail?.message?.trim()
      setIsNoteEditing(disabled)
      if (messageFromDetail && messageFromDetail.length > 0) {
        setNoteGuardMessage(messageFromDetail)
      } else if (!disabled) {
        setNoteGuardMessage('Please save or cancel the timeline note before continuing.')
      }
    }

    window.addEventListener('timeline-note-edit-state-change', handler as EventListener)

    return () => {
      window.removeEventListener('timeline-note-edit-state-change', handler as EventListener)
    }
  }, [])

  const handleTabSwitch = async (tab: TimelineTab) => {
    if (isNoteEditing) {
      await Swal.fire({
        title: 'Finish Editing',
        text: noteGuardMessage,
        icon: 'info',
        confirmButtonText: 'OK'
      })
      return
    }
    setActiveTab(tab)
  }

  // Filter events based on active tab
  const filteredEvents = useMemo(() => {
    if (activeTab === 'description-history') {
      // Filter events where description field was updated
      return events.filter(event => {
        if (!event.metadata || typeof event.metadata !== 'object') return false
        const metadata = event.metadata as Record<string, unknown>
        const updatedFields = metadata.updated_fields
        if (Array.isArray(updatedFields)) {
          return updatedFields.includes('description')
        }
        // Also check if description text contains "Description was updated"
        if (event.description && typeof event.description === 'string') {
          return event.description.toLowerCase().includes('description was updated')
        }
        return false
      })
    }
    // History tab shows all events
    return events
  }, [events, activeTab])

  if (loading) {
    return (
      <div className={`bg-white rounded-lg shadow-sm border border-gray-200 p-6 ${className}`}>
        <div className="flex items-center justify-center py-12">
          <div className="flex items-center space-x-3">
            <i className="fas fa-spinner fa-spin text-primary text-xl"></i>
            <span className="text-gray-600">Loading timeline...</span>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={`bg-white rounded-lg shadow-sm border border-gray-200 p-6 ${className}`}>
        <div className="flex items-center justify-center py-12">
          <div className="text-center">
            <i className="fas fa-exclamation-triangle text-error text-3xl mb-4"></i>
            <h3 className="text-lg font-medium text-gray-900 mb-2">Error Loading Timeline</h3>
            <p className="text-gray-600 mb-4">{error}</p>
            <button
              onClick={refreshEvents}
              className="bg-primary text-white px-4 py-2 rounded-md hover:bg-primary-dark transition-colors"
            >
              <i className="fas fa-refresh mr-2"></i>
              Try Again
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`bg-white rounded-lg shadow-sm border border-gray-200 ${className}`}>
      
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 flex items-center">
              <i className="fas fa-history mr-3 text-primary"></i>
              Timeline
            </h2>

          </div>

          <div className="flex items-center space-x-3">
            <span className="text-sm text-gray-500">
              {filteredEvents.length} events
            </span>

            {loading && (
              <div className="flex items-center text-sm text-primary">
                <i className="fas fa-sync-alt fa-spin mr-2"></i>
                Updating...
              </div>
            )}
          </div>
        </div>

        
        <div className="flex space-x-1 border-b border-gray-200">
          <button
            onClick={() => void handleTabSwitch('history')}
            disabled={isNoteEditing}
            aria-disabled={isNoteEditing}
            className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'history'
                ? 'text-primary border-b-2 border-primary'
                : isNoteEditing
                  ? 'text-gray-400 cursor-not-allowed'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            title={isNoteEditing ? noteGuardMessage : undefined}
          >
            History
          </button>
          <button
            onClick={() => void handleTabSwitch('description-history')}
            disabled={isNoteEditing}
            aria-disabled={isNoteEditing}
            className={`px-4 py-2 text-sm font-medium transition-colors ${activeTab === 'description-history'
                ? 'text-primary border-b-2 border-primary'
                : isNoteEditing
                  ? 'text-gray-400 cursor-not-allowed'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            title={isNoteEditing ? noteGuardMessage : undefined}
          >
            Interaction
          </button>
        </div>

        
      </div>

      

      
      <div className="p-6 overflow-hidden">
        {filteredEvents.length === 0 ? (
          <div className="text-center py-12">
            <div className="mx-auto w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <i className="fas fa-history text-gray-400 text-2xl"></i>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No activities yet</h3>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEvents.map((event, index) => {
              const prevEvent = index > 0 ? filteredEvents[index - 1] : null;
              // Detect if the entity_type changed compared to the previous event in the list
              const isPhaseChange = prevEvent && event.entity_type !== prevEvent.entity_type;
              
              return (
                <React.Fragment key={event?.id}>
                  {isPhaseChange && (
                    <div className="flex items-center justify-center py-4 relative pl-[4.5rem]">
                      <div className="absolute w-full border-t-2 border-dashed border-gray-200 right-0"></div>
                      <span className="bg-white px-4 text-[10px] font-bold text-gray-400 uppercase tracking-widest relative z-10 rounded-full border border-gray-200 shadow-sm">
                        Historical: {event.entity_type === 'job_application' ? 'Job Application Phase' : 'Recruitment Phase'}
                      </span>
                    </div>
                  )}
                  <TimelineEventComponent
                    event={{
                      ...event,
                      event_type: event.event_type as TimelineEventType,
                      event_subtype: event.event_subtype as TimelineEventSubtype,
                      description: event.description || undefined,
                      metadata: (event.metadata && typeof event.metadata === 'object')
                        ? event.metadata as Json
                        : null,
                      event_date: event.event_date || new Date().toISOString(),
                      created_at: event.created_at || new Date().toISOString(),
                      duration: event.duration || undefined,
                      outcome: event.outcome as TimelineEventOutcome | undefined,
                      priority: (event.priority as 'low' | 'normal' | 'high' | 'urgent') || 'normal',
                      is_private: event.is_private || false,
                      notes: event.notes?.map(note => ({
                        ...note,
                        created_at: note.created_at || new Date().toISOString(),
                        updated_at: note.updated_at || undefined,
                        is_private: note.is_private || false
                      })),
                      visible_to_roles: ['agent', 'manager', 'organization', 'administrator']
                    }}
                    showAbsoluteTime={showAbsoluteTime}
                    onNoteAdded={handleNoteAdded}
                    allowAddNote={activeTab === 'history'}
                    showDescriptionDiff={activeTab === 'description-history'}
                    onViewInteraction={handleViewInteraction}
                    isHighlighted={event.id === highlightedEventId}
                  />
                </React.Fragment>
              )
            })}
          </div>
        )}
      </div>

      
      {showAddEvent && (
        <AddTimelineEvent
          leadId={leadId}
          eventType={selectedEventType}
          eventSubtype={selectedEventSubtype}
          onSave={handleSaveEvent}
          onCancel={() => setShowAddEvent(false)}
        />
      )}
    </div>
  )
}
