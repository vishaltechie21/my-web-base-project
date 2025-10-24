import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../supabase/lib/supabase'
import { TimelineService } from '../services/timelineService'
import type { 
  TimelineEvent, 
  TimelineEventWithNotes, 
  TimelineFilter,
  TimelineNote,
  CreateTimelineEventData,
  CreateTimelineNoteData
} from '../types/timeline'

interface UseTimelineOptions {
  leadId: string
  filter?: TimelineFilter
  enableRealtime?: boolean
}

interface UseTimelineReturn {
  events: TimelineEventWithNotes[]
  loading: boolean
  error: string | null
  createEvent: (eventData: CreateTimelineEventData) => Promise<boolean>
  updateEvent: (eventId: string, updates: Partial<CreateTimelineEventData>) => Promise<boolean>
  deleteEvent: (eventId: string) => Promise<boolean>
  addNote: (noteData: CreateTimelineNoteData) => Promise<boolean>
  updateNote: (noteId: string, content: string) => Promise<boolean>
  deleteNote: (noteId: string) => Promise<boolean>
  refreshEvents: () => Promise<void>
  isRefreshing: boolean
}

/**
 * Custom hook for timeline management with real-time updates
 */
export function useTimeline({ 
  leadId, 
  filter, 
  enableRealtime = true 
}: UseTimelineOptions): UseTimelineReturn {
  const [events, setEvents] = useState<TimelineEventWithNotes[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Load timeline events
  const loadEvents = useCallback(async () => {
    try {
      setError(null)
      const response = await TimelineService.getTimelineEvents(leadId, filter)
      
      if (response.error) {
        setError(response.error)
        setEvents([])
      } else {
        setEvents(response.data || [])
      }
    } catch (err) {
      console.error('Error loading timeline events:', err)
      setError('Failed to load timeline events')
      setEvents([])
    } finally {
      setLoading(false)
      setIsRefreshing(false)
    }
  }, [leadId, filter])

  // Create timeline event
  const createEvent = useCallback(async (eventData: CreateTimelineEventData): Promise<boolean> => {
    try {
      setError(null)
      const response = await TimelineService.createTimelineEvent(eventData)
      
      if (response.error) {
        setError(response.error)
        return false
      }
      
      // Refresh events to get the new event with notes
      await loadEvents()
      return true
    } catch (err) {
      console.error('Error creating timeline event:', err)
      setError('Failed to create timeline event')
      return false
    }
  }, [loadEvents])

  // Update timeline event
  const updateEvent = useCallback(async (
    eventId: string, 
    updates: Partial<CreateTimelineEventData>
  ): Promise<boolean> => {
    try {
      setError(null)
      const response = await TimelineService.updateTimelineEvent(eventId, updates)
      
      if (response.error) {
        setError(response.error)
        return false
      }
      
      // Update local state
      setEvents(prev => prev.map(event => 
        event.id === eventId ? { ...event, ...updates } : event
      ))
      return true
    } catch (err) {
      console.error('Error updating timeline event:', err)
      setError('Failed to update timeline event')
      return false
    }
  }, [])

  // Delete timeline event
  const deleteEvent = useCallback(async (eventId: string): Promise<boolean> => {
    try {
      setError(null)
      const response = await TimelineService.deleteTimelineEvent(eventId)
      
      if (response.error) {
        setError(response.error)
        return false
      }
      
      // Update local state
      setEvents(prev => prev.filter(event => event.id !== eventId))
      return true
    } catch (err) {
      console.error('Error deleting timeline event:', err)
      setError('Failed to delete timeline event')
      return false
    }
  }, [])

  // Add note to timeline event
  const addNote = useCallback(async (noteData: CreateTimelineNoteData): Promise<boolean> => {
    try {
      setError(null)
      const response = await TimelineService.addTimelineNote(noteData)
      
      if (response.error) {
        setError(response.error)
        return false
      }
      
      // Update local state
      setEvents(prev => prev.map(event => {
        if (event.id === noteData.event_id) {
          return {
            ...event,
            notes: [...(event.notes || []), response.data!]
          }
        }
        return event
      }))
      return true
    } catch (err) {
      console.error('Error adding timeline note:', err)
      setError('Failed to add timeline note')
      return false
    }
  }, [])

  // Update timeline note
  const updateNote = useCallback(async (noteId: string, content: string): Promise<boolean> => {
    try {
      setError(null)
      const response = await TimelineService.updateTimelineNote(noteId, content)
      
      if (response.error) {
        setError(response.error)
        return false
      }
      
      // Update local state
      setEvents(prev => prev.map(event => ({
        ...event,
        notes: event.notes?.map(note => 
          note.id === noteId ? { ...note, content } : note
        ) || []
      })))
      return true
    } catch (err) {
      console.error('Error updating timeline note:', err)
      setError('Failed to update timeline note')
      return false
    }
  }, [])

  // Delete timeline note
  const deleteNote = useCallback(async (noteId: string): Promise<boolean> => {
    try {
      setError(null)
      const response = await TimelineService.deleteTimelineNote(noteId)
      
      if (response.error) {
        setError(response.error)
        return false
      }
      
      // Update local state
      setEvents(prev => prev.map(event => ({
        ...event,
        notes: event.notes?.filter(note => note.id !== noteId) || []
      })))
      return true
    } catch (err) {
      console.error('Error deleting timeline note:', err)
      setError('Failed to delete timeline note')
      return false
    }
  }, [])

  // Refresh events manually
  const refreshEvents = useCallback(async () => {
    setIsRefreshing(true)
    await loadEvents()
  }, [loadEvents])

  // Initial load
  useEffect(() => {
    loadEvents()
  }, [loadEvents])

  // Real-time subscriptions
  useEffect(() => {
    if (!enableRealtime || !leadId) return

    // Subscribe to timeline_events changes
    const eventsSubscription = supabase
      .channel(`timeline_events_${leadId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'timeline_events',
          filter: `lead_id=eq.${leadId}`
        },
        (payload) => {
          console.log('Timeline event change:', payload)
          
          if (payload.eventType === 'INSERT') {
            // New event added - refresh to get full data with notes
            loadEvents()
          } else if (payload.eventType === 'UPDATE') {
            // Event updated - refresh to get updated data
            loadEvents()
          } else if (payload.eventType === 'DELETE') {
            // Event deleted - remove from local state
            setEvents(prev => prev.filter(event => event.id !== payload.old.id))
          }
        }
      )
      .subscribe()

    // Subscribe to timeline_notes changes
    const notesSubscription = supabase
      .channel(`timeline_notes_${leadId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'timeline_notes'
        },
        (payload) => {
          console.log('Timeline note change:', payload)
          
          // Always refresh when notes change - the loadEvents function will filter by leadId
          loadEvents()
        }
      )
      .subscribe()

    // Cleanup subscriptions
    return () => {
      eventsSubscription.unsubscribe()
      notesSubscription.unsubscribe()
    }
  }, [leadId, enableRealtime, loadEvents])

  return {
    events,
    loading,
    error,
    createEvent,
    updateEvent,
    deleteEvent,
    addNote,
    updateNote,
    deleteNote,
    refreshEvents,
    isRefreshing
  }
}
