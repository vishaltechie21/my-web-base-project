import { supabase } from '../../../supabase/lib/supabase';
import type { Database, Json } from '../../../supabase/types/database.types';
import type { TimelineEventType, TimelineEventSubtype, TimelineEventOutcome } from '../types/timeline';

type TimelineEvent = Database['public']['Tables']['timeline_events']['Row'];
type TimelineNote = Database['public']['Tables']['timeline_notes']['Row'];
type TimelineEventInsert = Database['public']['Tables']['timeline_events']['Insert'];
type TimelineNoteInsert = Database['public']['Tables']['timeline_notes']['Insert'];

export interface TimelineEventWithNotes extends TimelineEvent {
  agent_name: string;
  agent_email: string;
  notes: TimelineNoteWithAuthor[];
}

export interface TimelineNoteWithAuthor extends TimelineNote {
  author: {
    id: string;
    name: string;
    email: string;
  };
}

interface TimelineEventWithAgent extends TimelineEvent {
  agent: {
    id: string;
    name: string;
    email: string;
  } | null;
}

interface TimelineNoteWithAuthorData extends TimelineNote {
  author: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface CreateTimelineEventData {
  lead_id: string;
  event_type: TimelineEventType;
  event_subtype: TimelineEventSubtype;
  title: string;
  description?: string;
  metadata?: Json;
  outcome?: TimelineEventOutcome;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  is_private?: boolean;
  duration?: number;
}

export interface AddTimelineNoteData {
  event_id: string;
  content: string;
  is_private?: boolean;
}

class TimelineService {
  /**
   * Get all timeline events for a lead with notes
   */
  async getLeadTimelineEvents(leadId: string): Promise<TimelineEventWithNotes[]> {
    try {
      // Get timeline events with agent information
      const { data: events, error: eventsError } = await supabase
        .from('timeline_events')
        .select(`
          *,
          agent:users!timeline_events_agent_id_fkey (
            id,
            name,
            email
          )
        `)
        .eq('lead_id', leadId)
        .order('event_date', { ascending: false });

      if (eventsError) {
        throw new Error(`Failed to fetch timeline events: ${eventsError.message}`);
      }

      if (!events || events.length === 0) {
        return [];
      }

      // Get all notes for these events
      const eventIds = events.map((event: TimelineEventWithAgent) => event.id);
      const { data: notes, error: notesError } = await supabase
        .from('timeline_notes')
        .select(`
          *,
          author:users!timeline_notes_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .in('event_id', eventIds)
        .order('created_at', { ascending: true });

      if (notesError) {
        throw new Error(`Failed to fetch timeline notes: ${notesError.message}`);
      }

      // Combine events with their notes
      const eventsWithNotes: TimelineEventWithNotes[] = events.map((event: TimelineEventWithAgent) => ({
        ...event,
        agent_name: event.agent?.name || 'Unknown',
        agent_email: event.agent?.email || 'Unknown',
        notes: (notes || [])
          .filter((note: TimelineNoteWithAuthorData) => note.event_id === event.id)
          .map((note: TimelineNoteWithAuthorData) => ({
            ...note,
            author: {
              id: note.author?.id || 'Unknown',
              name: note.author?.name || 'Unknown',
              email: note.author?.email || 'Unknown'
            }
          }))
      }));

      return eventsWithNotes;
    } catch (error) {
      console.error('Error fetching lead timeline events:', error);
      throw error;
    }
  }

  /**
   * Create a new timeline event
   */
  async createTimelineEvent(eventData: CreateTimelineEventData): Promise<string> {
    try {
      // Get current user from localStorage session (this app uses custom auth, not Supabase Auth)
      // Fallback to Supabase auth if localStorage is missing
      let userId: string | null = null;
      const savedSession = localStorage.getItem('user_session');

      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession);
          userId = parsed.user_id;
        } catch (e) {
          console.error('Error parsing session:', e);
        }
      }

      // If no valid session in localStorage, try Supabase auth
      if (!userId) {
        const { data: { user } } = await supabase.auth.getUser();
        userId = user?.id || null;
      }

      if (!userId) {
        throw new Error('User not authenticated');
      }

      if (!userId) {
        throw new Error('User ID not found in session');
      }

      // Get user's organization_id
      const { data: userProfile, error: userError } = await supabase
        .from('users')
        .select('organization_id')
        .eq('id', userId)
        .single();

      if (userError || !userProfile) {
        throw new Error('User profile not found');
      }

      // Determine organization for the timeline event
      let organizationId = userProfile.organization_id;

      if (!organizationId) {
        const { data: leadRecord, error: leadError } = await supabase
          .from('leads')
          .select('organization_id')
          .eq('id', eventData.lead_id)
          .single();

        if (leadError) {
          console.error('Failed to fetch lead organization for timeline event:', leadError);
        }

        organizationId = leadRecord?.organization_id || userId;
      }

      if (!organizationId) {
        throw new Error('Unable to determine organization for timeline event');
      }

      // Create the timeline event
      const timelineEventData: TimelineEventInsert = {
        lead_id: eventData.lead_id,
        event_type: eventData.event_type,
        event_subtype: eventData.event_subtype,
        title: eventData.title,
        description: eventData.description || null,
        metadata: (eventData.metadata || {}) as Json,
        outcome: eventData.outcome || null,
        priority: eventData.priority || 'normal',
        is_private: eventData.is_private || false,
        duration: eventData.duration || null,
        event_date: new Date().toISOString(),
        agent_id: userId,
        organization_id: organizationId
      };

      const { data, error } = await supabase
        .from('timeline_events')
        .insert(timelineEventData)
        .select('id')
        .single();

      if (error) {
        throw new Error(`Failed to create timeline event: ${error.message}`);
      }

      return data.id;
    } catch (error) {
      console.error('Error creating timeline event:', error);
      throw error;
    }
  }

  /**
   * Add a note to a timeline event
   */
  async addTimelineNote(noteData: AddTimelineNoteData): Promise<string> {
    try {
      // Get current user from localStorage session (this app uses custom auth, not Supabase Auth)
      // Fallback to Supabase auth if localStorage is missing
      let userId: string | null = null;
      const savedSession = localStorage.getItem('user_session');

      if (savedSession) {
        try {
          const parsed = JSON.parse(savedSession);
          userId = parsed.user_id;
        } catch (e) {
          console.error('Error parsing session:', e);
        }
      }

      // If no valid session in localStorage, try Supabase auth
      if (!userId) {
        const { data: { user } } = await supabase.auth.getUser();
        userId = user?.id || null;
      }

      if (!userId) {
        throw new Error('User ID not found in session');
      }

      // Create the timeline note
      const timelineNoteData: TimelineNoteInsert = {
        event_id: noteData.event_id,
        content: noteData.content,
        created_by: userId,
        is_private: noteData.is_private || false
      };

      const { data, error } = await supabase
        .from('timeline_notes')
        .insert(timelineNoteData)
        .select('id')
        .single();

      if (error) {
        throw new Error(`Failed to add timeline note: ${error.message}`);
      }

      return data.id;
    } catch (error) {
      console.error('Error adding timeline note:', error);
      throw error;
    }
  }

  /**
   * Update a timeline event
   */
  async updateTimelineEvent(eventId: string, updates: Partial<TimelineEvent>): Promise<void> {
    try {
      const { error } = await supabase
        .from('timeline_events')
        .update(updates)
        .eq('id', eventId);

      if (error) {
        throw new Error(`Failed to update timeline event: ${error.message}`);
      }
    } catch (error) {
      console.error('Error updating timeline event:', error);
      throw error;
    }
  }

  /**
   * Update a timeline note
   */
  async updateTimelineNote(noteId: string, updates: Partial<TimelineNote>): Promise<void> {
    try {
      const { error } = await supabase
        .from('timeline_notes')
        .update(updates)
        .eq('id', noteId);

      if (error) {
        throw new Error(`Failed to update timeline note: ${error.message}`);
      }
    } catch (error) {
      console.error('Error updating timeline note:', error);
      throw error;
    }
  }

  /**
   * Delete a timeline event (and its notes)
   */
  async deleteTimelineEvent(eventId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('timeline_events')
        .delete()
        .eq('id', eventId);

      if (error) {
        throw new Error(`Failed to delete timeline event: ${error.message}`);
      }
    } catch (error) {
      console.error('Error deleting timeline event:', error);
      throw error;
    }
  }

  /**
   * Delete a timeline note
   */
  async deleteTimelineNote(noteId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('timeline_notes')
        .delete()
        .eq('id', noteId);

      if (error) {
        throw new Error(`Failed to delete timeline note: ${error.message}`);
      }
    } catch (error) {
      console.error('Error deleting timeline note:', error);
      throw error;
    }
  }
}

export const timelineService = new TimelineService();