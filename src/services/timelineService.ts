import { supabase } from '../../supabase/lib/supabase'
import type { 
  TimelineEvent, 
  CreateTimelineEventData, 
  TimelineNote, 
  CreateTimelineNoteData,
  TimelineFilter 
} from '../types/timeline'

export interface TimelineEventWithNotes extends TimelineEvent {
  notes: TimelineNote[]
}

export interface TimelineServiceResponse<T> {
  data: T | null
  error: string | null
}

/**
 * Timeline Service - Handles all timeline-related database operations
 */
export class TimelineService {
  
  /**
   * Get timeline events for a specific lead
   */
  static async getTimelineEvents(
    leadId: string, 
    filter?: TimelineFilter
  ): Promise<TimelineServiceResponse<TimelineEventWithNotes[]>> {
    try {
      let query = supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, email),
          notes:timeline_notes(
            id,
            content,
            created_by,
            created_at,
            updated_at,
            is_private,
            author:users!timeline_notes_created_by_fkey(id, name, email)
          )
        `)
        .eq('lead_id', leadId)
        .order('event_date', { ascending: false })

      // Apply filters
      if (filter) {
        if (filter.event_types && filter.event_types.length > 0) {
          query = query.in('event_type', filter.event_types)
        }
        
        if (filter.outcome) {
          query = query.eq('outcome', filter.outcome)
        }
        
        if (filter.priority) {
          query = query.eq('priority', filter.priority)
        }
        
        if (filter.agent_id) {
          query = query.eq('agent_id', filter.agent_id)
        }
        
        if (filter.date_range) {
          if (filter.date_range.start) {
            query = query.gte('event_date', filter.date_range.start)
          }
          if (filter.date_range.end) {
            query = query.lte('event_date', filter.date_range.end)
          }
        }
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching timeline events:', error)
        return { data: null, error: error.message }
      }

      return { data: data as TimelineEventWithNotes[], error: null }
    } catch (error) {
      console.error('Error in getTimelineEvents:', error)
      return { data: null, error: 'Failed to fetch timeline events' }
    }
  }

  /**
   * Create a new timeline event
   */
  static async createTimelineEvent(
    eventData: CreateTimelineEventData
  ): Promise<TimelineServiceResponse<TimelineEvent>> {
    try {
      const { data, error } = await supabase
        .from('timeline_events')
        .insert([eventData])
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error creating timeline event:', error)
        return { data: null, error: error.message }
      }

      return { data: data as TimelineEvent, error: null }
    } catch (error) {
      console.error('Error in createTimelineEvent:', error)
      return { data: null, error: 'Failed to create timeline event' }
    }
  }

  /**
   * Update a timeline event
   */
  static async updateTimelineEvent(
    eventId: string,
    updates: Partial<CreateTimelineEventData>
  ): Promise<TimelineServiceResponse<TimelineEvent>> {
    try {
      const { data, error } = await supabase
        .from('timeline_events')
        .update(updates)
        .eq('id', eventId)
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey(id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error updating timeline event:', error)
        return { data: null, error: error.message }
      }

      return { data: data as TimelineEvent, error: null }
    } catch (error) {
      console.error('Error in updateTimelineEvent:', error)
      return { data: null, error: 'Failed to update timeline event' }
    }
  }

  /**
   * Delete a timeline event
   */
  static async deleteTimelineEvent(
    eventId: string
  ): Promise<TimelineServiceResponse<boolean>> {
    try {
      const { error } = await supabase
        .from('timeline_events')
        .delete()
        .eq('id', eventId)

      if (error) {
        console.error('Error deleting timeline event:', error)
        return { data: null, error: error.message }
      }

      return { data: true, error: null }
    } catch (error) {
      console.error('Error in deleteTimelineEvent:', error)
      return { data: null, error: 'Failed to delete timeline event' }
    }
  }

  /**
   * Add a note to a timeline event
   */
  static async addTimelineNote(
    noteData: CreateTimelineNoteData
  ): Promise<TimelineServiceResponse<TimelineNote>> {
    try {
      const { data, error } = await supabase
        .from('timeline_notes')
        .insert([noteData])
        .select(`
          *,
          author:users!timeline_notes_created_by_fkey(id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error adding timeline note:', error)
        return { data: null, error: error.message }
      }

      return { data: data as TimelineNote, error: null }
    } catch (error) {
      console.error('Error in addTimelineNote:', error)
      return { data: null, error: 'Failed to add timeline note' }
    }
  }

  /**
   * Update a timeline note
   */
  static async updateTimelineNote(
    noteId: string,
    content: string
  ): Promise<TimelineServiceResponse<TimelineNote>> {
    try {
      const { data, error } = await supabase
        .from('timeline_notes')
        .update({ content })
        .eq('id', noteId)
        .select(`
          *,
          author:users!timeline_notes_created_by_fkey(id, name, email)
        `)
        .single()

      if (error) {
        console.error('Error updating timeline note:', error)
        return { data: null, error: error.message }
      }

      return { data: data as TimelineNote, error: null }
    } catch (error) {
      console.error('Error in updateTimelineNote:', error)
      return { data: null, error: 'Failed to update timeline note' }
    }
  }

  /**
   * Delete a timeline note
   */
  static async deleteTimelineNote(
    noteId: string
  ): Promise<TimelineServiceResponse<boolean>> {
    try {
      const { error } = await supabase
        .from('timeline_notes')
        .delete()
        .eq('id', noteId)

      if (error) {
        console.error('Error deleting timeline note:', error)
        return { data: null, error: error.message }
      }

      return { data: true, error: null }
    } catch (error) {
      console.error('Error in deleteTimelineNote:', error)
      return { data: null, error: 'Failed to delete timeline note' }
    }
  }

  /**
   * Get timeline events using the database function (alternative method)
   */
  static async getTimelineEventsWithFunction(
    leadId: string
  ): Promise<TimelineServiceResponse<any[]>> {
    try {
      const { data, error } = await supabase
        .rpc('get_lead_timeline_events', { lead_uuid: leadId })

      if (error) {
        console.error('Error fetching timeline events with function:', error)
        return { data: null, error: error.message }
      }

      return { data, error: null }
    } catch (error) {
      console.error('Error in getTimelineEventsWithFunction:', error)
      return { data: null, error: 'Failed to fetch timeline events' }
    }
  }

  /**
   * Create timeline event using database function (alternative method)
   */
  static async createTimelineEventWithFunction(
    leadId: string,
    eventType: string,
    eventSubtype: string,
    title: string,
    description?: string,
    metadata?: Record<string, any>,
    outcome?: string,
    priority?: string,
    isPrivate?: boolean,
    duration?: number
  ): Promise<TimelineServiceResponse<string>> {
    try {
      const { data, error } = await supabase
        .rpc('create_timeline_event', {
          p_lead_id: leadId,
          p_event_type: eventType,
          p_event_subtype: eventSubtype,
          p_title: title,
          p_description: description,
          p_metadata: metadata || {},
          p_outcome: outcome,
          p_priority: priority || 'normal',
          p_is_private: isPrivate || false,
          p_duration: duration
        })

      if (error) {
        console.error('Error creating timeline event with function:', error)
        return { data: null, error: error.message }
      }

      return { data, error: null }
    } catch (error) {
      console.error('Error in createTimelineEventWithFunction:', error)
      return { data: null, error: 'Failed to create timeline event' }
    }
  }

  /**
   * Add timeline note using direct insert with user ID from session
   */
  static async addTimelineNoteWithFunction(
    eventId: string,
    content: string,
    isPrivate?: boolean
  ): Promise<TimelineServiceResponse<string>> {
    try {
      // Get current user ID from localStorage session
      const savedSession = localStorage.getItem('user_session')
      if (!savedSession) {
        return { data: null, error: 'User session not found' }
      }

      let userId: string | null = null
      try {
        const parsed = JSON.parse(savedSession)
        userId = parsed.user_id
      } catch (e) {
        console.error('Error parsing session:', e)
        return { data: null, error: 'Invalid user session' }
      }

      if (!userId) {
        return { data: null, error: 'User ID not found in session' }
      }

      // Insert note directly with user ID
      const { data, error } = await supabase
        .from('timeline_notes')
        .insert([{
          event_id: eventId,
          content: content,
          created_by: userId,
          is_private: isPrivate || false
        }])
        .select('id')
        .single()

      if (error) {
        console.error('Error adding timeline note:', error)
        return { data: null, error: error.message }
      }

      return { data: data.id, error: null }
    } catch (error) {
      console.error('Error in addTimelineNoteWithFunction:', error)
      return { data: null, error: 'Failed to add timeline note' }
    }
  }
}
