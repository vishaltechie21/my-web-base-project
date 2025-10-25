import React, { useState, useEffect } from 'react'
import TimelineEventComponent from './TimelineEvent'
import QuickActions from './QuickActions'
import AddTimelineEvent from './AddTimelineEvent'
import type { TimelineEvent, CreateTimelineEventData, TimelineFilter, TimelineEventSubtype, TimelineEventType, TimelineEventOutcome } from '../types/timeline'
import { useProfile } from '../hooks/useProfile'
import { useTimeline } from '../hooks/useTimeline'
import { clearTimelineEvents } from '../utils/timelineUtils'

interface TimelineViewProps {
  leadId: string
  className?: string
}

export default function TimelineView({ leadId, className = '' }: TimelineViewProps) {
  const { data: profile } = useProfile()
  const [showFilters, setShowFilters] = useState(false)
  const [showAddEvent, setShowAddEvent] = useState(false)
  const [selectedEventType, setSelectedEventType] = useState<TimelineEventType>('call')
  const [selectedEventSubtype, setSelectedEventSubtype] = useState<TimelineEventSubtype | undefined>('outbound_call')
  const [showAbsoluteTime, setShowAbsoluteTime] = useState(true) // Changed to true by default
  
  // Timeline filter state
  const [filter, setFilter] = useState<TimelineFilter>({
    event_types: undefined,
    outcome: undefined,
    priority: undefined,
    date_range: undefined,
    agent_id: undefined
  })

  // Use the timeline hook for database operations
  const {
    events,
    loading,
    error,
    createEvent,
    addNote,
    refreshEvents
  } = useTimeline(leadId)

  // Handle action clicks from QuickActions
  const handleActionClick = (eventType: TimelineEventType, subtype?: TimelineEventSubtype) => {
    setSelectedEventType(eventType)
    setSelectedEventSubtype(subtype)
    setShowAddEvent(true)
  }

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

  // Apply filters to events
  const filteredEvents = events.filter(event => {
    if (filter.event_types && filter.event_types.length > 0) {
      if (filter.event_types && !filter.event_types.includes(event.event_type as any)) return false
    }
    
    if (filter.outcome && event.outcome !== filter.outcome) return false
    
    if (filter.priority && event.priority !== filter.priority) return false
    
    if (filter.agent_id && event.agent_id !== filter.agent_id) return false
    
    if (filter.date_range) {
      const eventDate = event.event_date ? new Date(event.event_date) : new Date()
      if (filter.date_range.start && eventDate < new Date(filter.date_range.start)) return false
      if (filter.date_range.end && eventDate > new Date(filter.date_range.end)) return false
    }
    
    return true
  })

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
            
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="flex items-center px-3 py-2 text-sm text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-md transition-colors"
            >
              <i className="fas fa-filter mr-2"></i>
              Filter
              <i className={`fas fa-chevron-${showFilters ? 'up' : 'down'} ml-2 text-xs`}></i>
            </button>
            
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

        {/* Filter Panel */}
        {showFilters && (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Event Type Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Event Type
                </label>
                <select
                  value={filter.event_types?.[0] || ''}
                  onChange={(e) => setFilter(prev => ({ 
                    ...prev, 
                    event_types: e.target.value ? [e.target.value as any] : undefined 
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">All Types</option>
                  <option value="call">Call</option>
                  <option value="email">Email</option>
                  <option value="meeting">Meeting</option>
                  <option value="status_change">Status Change</option>
                  <option value="task">Task</option>
                  <option value="document">Document</option>
                  <option value="assignment">Assignment</option>
                </select>
              </div>

              {/* Outcome Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Outcome
                </label>
                <select
                  value={filter.outcome || ''}
                  onChange={(e) => setFilter(prev => ({ 
                    ...prev, 
                    outcome: e.target.value as any || undefined 
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">All Outcomes</option>
                  <option value="successful">Successful</option>
                  <option value="unsuccessful">Unsuccessful</option>
                  <option value="no_answer">No Answer</option>
                  <option value="busy">Busy</option>
                  <option value="voicemail">Voicemail</option>
                  <option value="callback_requested">Callback Requested</option>
                  <option value="not_interested">Not Interested</option>
                  <option value="interested">Interested</option>
                  <option value="follow_up_required">Follow Up Required</option>
                </select>
              </div>

              {/* Priority Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Priority
                </label>
                <select
                  value={filter.priority || ''}
                  onChange={(e) => setFilter(prev => ({ 
                    ...prev, 
                    priority: e.target.value as any || undefined 
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                >
                  <option value="">All Priorities</option>
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              {/* Date Range Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Date Range
                </label>
                <div className="flex space-x-2">
                  <input
                    type="date"
                    value={filter.date_range?.start || ''}
                    onChange={(e) => setFilter(prev => ({ 
                      ...prev, 
                      date_range: { 
                        ...prev.date_range, 
                        start: e.target.value 
                      } 
                    }))}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                  <input
                    type="date"
                    value={filter.date_range?.end || ''}
                    onChange={(e) => setFilter(prev => ({ 
                      ...prev, 
                      date_range: { 
                        ...prev.date_range, 
                        end: e.target.value 
                      } 
                    }))}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              </div>
            </div>

            {/* Agent Filter for Managers/Administrators */}
            {(profile?.role === 'manager' || profile?.role === 'administrator') && (
              <div className="mt-4 pt-4 border-t border-gray-200">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Filter by {profile?.role === 'administrator' ? 'User' : 'Agent'}
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setFilter(prev => ({ ...prev, agent_id: undefined }))}
                    className={`px-3 py-1 text-sm rounded-md transition-colors ${
                      !filter.agent_id 
                        ? 'bg-primary text-white' 
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    All {profile?.role === 'administrator' ? 'Users' : 'Agents'}
                  </button>
                  {/* TODO: Load actual agents from database */}
                  <button
                    onClick={() => setFilter(prev => ({ ...prev, agent_id: 'agent-123' }))}
                    className={`px-3 py-1 text-sm rounded-md transition-colors ${
                      filter.agent_id === 'agent-123' 
                        ? 'bg-primary text-white' 
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    Sarah Wilson (Agent)
                  </button>
                  <button
                    onClick={() => setFilter(prev => ({ ...prev, agent_id: 'agent-456' }))}
                    className={`px-3 py-1 text-sm rounded-md transition-colors ${
                      filter.agent_id === 'agent-456' 
                        ? 'bg-primary text-white' 
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    Manager Smith
                  </button>
                  {profile?.role === 'administrator' && (
                    <button
                      onClick={() => setFilter(prev => ({ ...prev, agent_id: 'admin-789' }))}
                      className={`px-3 py-1 text-sm rounded-md transition-colors ${
                        filter.agent_id === 'admin-789' 
                          ? 'bg-primary text-white' 
                          : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                      }`}
                    >
                      Admin Johnson
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Clear Filters */}
            <div className="mt-4 flex justify-end">
              <button
                onClick={() => setFilter({})}
                className="text-sm text-gray-600 hover:text-gray-800 underline"
              >
                Clear All Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Quick Actions - Moved to Top */}
      <div className="p-6 border-b border-gray-200 bg-gray-50">
        <QuickActions leadId={leadId} onActionClick={handleActionClick} />
      </div>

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