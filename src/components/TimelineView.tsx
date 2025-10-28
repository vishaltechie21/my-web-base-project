import React, { useState, useEffect } from 'react'
import TimelineEventComponent from './TimelineEvent'
import AddTimelineEvent from './AddTimelineEvent'
import type { TimelineEvent, CreateTimelineEventData, TimelineEventSubtype, TimelineEventType, TimelineEventOutcome } from '../types/timeline'
import { useProfile } from '../hooks/useProfile'
import { useTimeline } from '../hooks/useTimeline'
import { clearTimelineEvents } from '../utils/timelineUtils'

interface TimelineViewProps {
  leadId: string
  className?: string
}

export default function TimelineView({ leadId, className = '' }: TimelineViewProps) {
  const { data: profile } = useProfile()
  const [showAddEvent, setShowAddEvent] = useState(false)
  const [selectedEventType, setSelectedEventType] = useState<TimelineEventType>('call')
  const [selectedEventSubtype, setSelectedEventSubtype] = useState<TimelineEventSubtype | undefined>('outbound_call')
  const [showAbsoluteTime, setShowAbsoluteTime] = useState(true) // Changed to true by default
  
  // Use the timeline hook for database operations
  const {
    events,
    loading,
    error,
    createEvent,
    addNote,
    refreshEvents
  } = useTimeline(leadId)

  // Listen for timeline updates
  useEffect(() => {
    const handleTimelineUpdate = (event: CustomEvent) => {
      // Only refresh if the event is for the current lead
      if (event.detail.leadId === leadId) {
        console.log('Timeline event created, refreshing...')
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
    const success = await createEvent({
      lead_id: leadId,
      event_type: eventData.event_type,
      event_subtype: eventData.event_subtype || 'outbound_call',
      title: eventData.title,
      description: eventData.description,
      metadata: eventData.metadata,
      outcome: eventData.outcome as any,
      priority: eventData.priority,
      is_private: eventData.is_private,
      duration: eventData.duration
    })
    if (success) {
      setShowAddEvent(false)
    }
  }

  // Handle adding note to an event
  const handleNoteAdded = async (eventId: string, noteData: any) => {
    // Note was already added via database function, just refresh the timeline
    await refreshEvents()
  }

  // Handle clearing timeline
  const handleClearTimeline = async () => {
    if (confirm('Are you sure you want to clear all timeline events for this lead?')) {
      const success = await clearTimelineEvents(leadId)
      if (success) {
        await refreshEvents()
      }
    }
  }

  // REMOVED: Apply filters to events - now just use events directly
  const filteredEvents = events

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
      {/* Timeline Header */}
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900 flex items-center">
              <i className="fas fa-history mr-3 text-primary"></i>
              Timeline
            </h2>
            {(profile?.role === 'manager' || profile?.role === 'administrator') && (
              <p className="text-sm text-gray-600 mt-1">
                {profile?.role === 'administrator' 
                  ? 'Real-time activity history from all organizations and users'
                  : 'Real-time activity history from all agents'
                }
              </p>
            )}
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
            
            <button
              onClick={() => setShowAbsoluteTime(!showAbsoluteTime)}
              className={`flex items-center px-3 py-2 text-sm rounded-md transition-colors ${
                !showAbsoluteTime 
                  ? 'bg-primary text-white hover:bg-primary-dark' 
                  : 'text-gray-600 hover:text-gray-800 hover:bg-gray-100'
              }`}
              title={showAbsoluteTime ? 'Show relative time (e.g., "2h ago")' : 'Show absolute time (e.g., "Thu, Oct 24, 2025, 10:00 AM")'}
            >
              <i className={`fas fa-${showAbsoluteTime ? 'history' : 'clock'} mr-2`}></i>
              {showAbsoluteTime ? 'Relative Time' : 'Real Time'}
            </button>
            
            {/* REMOVED: Filter button */}
            
            {(profile?.role === 'manager' || profile?.role === 'administrator') && (
              <button
                onClick={handleClearTimeline}
                className="flex items-center px-3 py-2 text-sm text-error hover:text-error-dark hover:bg-error-light rounded-md transition-colors"
                title="Clear all timeline events"
              >
                <i className="fas fa-trash mr-2"></i>
                Clear Timeline
              </button>
            )}
          </div>
        </div>

        {/* REMOVED: Filter Panel */}
      </div>

      {/* REMOVED: Quick Actions - Moved to Top */}

      {/* Timeline Content */}
      <div className="p-6">
        {filteredEvents.length === 0 ? (
          <div className="text-center py-12">
            <div className="mx-auto w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center mb-4">
              <i className="fas fa-history text-gray-400 text-2xl"></i>
            </div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No activities yet</h3>
            <p className="text-gray-600 mb-6">
              Start by calling, messaging, or emailing this lead to begin tracking real activities.
            </p>
            <button
              onClick={() => setShowAddEvent(true)}
              className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors font-medium"
            >
              <i className="fas fa-plus mr-2"></i>
              Add First Activity
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredEvents.map((event) => (
              <TimelineEventComponent
                key={event.id}
                event={{
                  ...event,
                  event_type: event.event_type as TimelineEventType,
                  event_subtype: event.event_subtype as TimelineEventSubtype,
                  description: event.description || undefined,
                  metadata: (event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata)) 
                    ? event.metadata as Record<string, unknown> 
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
              />
            ))}
          </div>
        )}
      </div>

      {/* Add Event Modal */}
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