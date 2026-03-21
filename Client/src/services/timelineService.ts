import { supabase } from '../../supabase/lib/supabase';
import type { Database, Json } from '../../supabase/types/database.types';
import { API_BASE_URL, getAuthHeaders } from '../api';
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
      const res = await fetch(`${API_BASE_URL}/api/timeline/events`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          lead_id: eventData.lead_id,
          event_type: eventData.event_type,
          event_subtype: eventData.event_subtype,
          title: eventData.title,
          description: eventData.description ?? null,
          metadata: eventData.metadata ?? {},
          outcome: eventData.outcome ?? null,
          priority: eventData.priority ?? 'normal',
          is_private: eventData.is_private ?? false,
          duration: eventData.duration ?? null
        })
      });
      const body = (await res.json()) as { success?: boolean; id?: string; error?: string };
      if (!res.ok || !body.success || !body.id) {
        throw new Error(body.error || res.statusText || 'Failed to create timeline event');
      }
      return body.id;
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
      const res = await fetch(
        `${API_BASE_URL}/api/timeline/events/${encodeURIComponent(noteData.event_id)}/notes`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            content: noteData.content,
            is_private: noteData.is_private ?? false
          })
        }
      );
      const body = (await res.json()) as { success?: boolean; id?: string; error?: string };
      if (!res.ok || !body.success || !body.id) {
        throw new Error(body.error || res.statusText || 'Failed to add timeline note');
      }
      return body.id;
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
      const body: Record<string, unknown> = {};
      if (updates.metadata !== undefined) body.metadata = updates.metadata;
      if (updates.description !== undefined) body.description = updates.description;
      if (updates.title !== undefined) body.title = updates.title;

      const res = await fetch(`${API_BASE_URL}/api/timeline/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify(body)
      });
      const json = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !json.success) {
        throw new Error(json.error || res.statusText || 'Failed to update timeline event');
      }
    } catch (error) {
      console.error('Error updating timeline event:', error);
      throw error;
    }
  }

  async expirePendingReopenRequestsForLead(leadId: string, expiredReason: string): Promise<void> {
    const res = await fetch(
      `${API_BASE_URL}/api/timeline/leads/${encodeURIComponent(leadId)}/expire-reopen-requests`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ expired_reason: expiredReason })
      }
    );
    const json = (await res.json()) as { success?: boolean; error?: string };
    if (!res.ok || !json.success) {
      throw new Error(json.error || res.statusText || 'Failed to expire reopen requests');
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