import { useState, useEffect, useMemo } from 'react'
import TimelineEventComponent from '@crm/activities/components/TimelineEvent'
import AddTimelineEvent from '@crm/activities/components/AddTimelineEvent'
import type { CreateTimelineEventData, TimelineEventSubtype, TimelineEventType, TimelineEventOutcome, TimelineNote } from '@crm/activities/types'
import type { CreateTimelineEventData as ServiceCreateTimelineEventData } from '@crm/activities/api/timelineService'
import type { Json } from '@shared/types/db'
import { useTimeline } from '@shared/hooks/useTimeline'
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
  const [showAbsoluteTime] = useState(true)
  const [activeTab, setActiveTab] = useState<TimelineTab>('history')
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null)
  const [isNoteEditing, setIsNoteEditing] = useState(false)
  const [noteGuardMessage, setNoteGuardMessage] = useState('Please save or cancel the timeline note before continuing.')

  const {
    events,
    loading,
    error,
    createEvent,
    refreshEvents
  } = useTimeline(leadId, entityType)

  useEffect(() => {
    const handleTimelineUpdate = (event: CustomEvent) => {
      if (event.detail.leadId === leadId) {
        refreshEvents()
      }
    }
    window.addEventListener('timelineEventCreated', handleTimelineUpdate as EventListener)
    return () => window.removeEventListener('timelineEventCreated', handleTimelineUpdate as EventListener)
  }, [leadId, refreshEvents])

  const handleSaveEvent = async (eventData: CreateTimelineEventData) => {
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

  const handleNoteAdded = async (_eventId: string, _noteData: Partial<TimelineNote>) => {
    await refreshEvents()
  }

  const handleViewInteraction = (eventId: string) => {
    setActiveTab('description-history')
    setHighlightedEventId(eventId)
    setTimeout(() => {
      setHighlightedEventId(null)
    }, 3000)
  }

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
    return () => window.removeEventListener('timeline-note-edit-state-change', handler as EventListener)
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

  const filteredEvents = useMemo(() => {
    if (activeTab === 'description-history') {
      return events.filter(event => {
        if (!event.metadata || typeof event.metadata !== 'object') return false
        const metadata = event.metadata as Record<string, unknown>
        const updatedFields = metadata.updated_fields
        if (Array.isArray(updatedFields)) {
          return updatedFields.includes('description')
        }
        if (event.description && typeof event.description === 'string') {
          return event.description.toLowerCase().includes('description was updated')
        }
        return false
      })
    }
    return events
  }, [events, activeTab])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24 bg-white rounded-[2.5rem] border border-neutral-100 shadow-sm">
        <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-4"></div>
        <p className="text-sm font-black text-emerald-900 uppercase tracking-widest">Loading Activity Feed...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white rounded-[2.5rem] border border-red-100 p-12 text-center shadow-sm">
        <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-6">
          <i className="fas fa-exclamation-triangle text-red-500 text-2xl"></i>
        </div>
        <h3 className="text-xl font-black text-neutral-900 mb-2">Sync Error</h3>
        <p className="text-neutral-500 font-bold mb-6">{error}</p>
        <button
          onClick={refreshEvents}
          className="px-8 py-3 bg-red-600 text-white rounded-xl text-xs font-black shadow-lg shadow-red-200 hover:bg-red-700 transition-all"
        >
          Retry Connection
        </button>
      </div>
    )
  }

  return (
    <div className={`space-y-10 ${className}`}>
      {/* Premium Navigation Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-neutral-900 flex items-center tracking-tighter">
            <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center mr-4 border border-emerald-100 shadow-sm">
              <i className="fas fa-bolt text-emerald-600"></i>
            </div>
            Engagement Timeline
          </h2>
          <p className="text-base font-bold text-neutral-400 mt-2 ml-16">
            Real-time feed of lead interactions and metadata shifts.
          </p>
        </div>

        <div className="flex bg-neutral-100/50 p-1.5 rounded-[1.25rem] border border-neutral-200/50 self-start">
          <button
            onClick={() => void handleTabSwitch('history')}
            className={`px-8 py-3 text-[10px] font-black uppercase tracking-[0.2em] rounded-[1rem] transition-all duration-500 ${activeTab === 'history'
              ? 'bg-emerald-600 text-white shadow-xl shadow-emerald-600/20'
              : 'text-neutral-400 hover:text-neutral-900'
              }`}
          >
            Stream
          </button>
          <button
            onClick={() => void handleTabSwitch('description-history')}
            className={`px-8 py-3 text-[10px] font-black uppercase tracking-[0.2em] rounded-[1rem] transition-all duration-500 ${activeTab === 'description-history'
              ? 'bg-emerald-600 text-white shadow-xl shadow-emerald-600/20'
              : 'text-neutral-400 hover:text-neutral-900'
              }`}
          >
            Metadata
          </button>
        </div>
      </div>

      {/* Main Timeline Stream */}
      <div className="relative pl-4">
        {filteredEvents.length === 0 ? (
          <div className="bg-white rounded-[2.5rem] border border-neutral-100 p-24 text-center">
            <div className="w-20 h-20 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <i className="fas fa-ghost text-neutral-200 text-3xl"></i>
            </div>
            <h3 className="text-xl font-black text-neutral-900 mb-2">The quiet before the storm.</h3>
            <p className="text-neutral-400 font-bold">No engagement logs found for this lead yet.</p>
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
                        Historical: {event.entity_type === 'job_application' ? 'Recruitment Phase' : 'Hiring Phase'}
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
