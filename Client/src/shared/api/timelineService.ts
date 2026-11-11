import type { Database, Json } from '@shared/types/db';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type { TimelineEventType, TimelineEventSubtype, TimelineEventOutcome } from '@shared/types/activities';

type TimelineEvent = Database['public']['Tables']['timeline_events']['Row'];
type TimelineNote = Database['public']['Tables']['timeline_notes']['Row'];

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
      const response = await fetch(`${API_BASE_URL}/api/timeline/leads/${leadId}`, {
        headers: getAuthHeaders()
      });

      if (!response.ok) {
        throw new Error('Failed to fetch timeline events');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error fetching lead timeline events:', error);
      throw error;
    }
  }

  /**
   * Get all timeline events for a job application with notes
   */
  async getJobApplicationTimelineEvents(applicationId: string): Promise<TimelineEventWithNotes[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/timeline/job-applications/${applicationId}`, {
        headers: getAuthHeaders()
      });

      if (!response.ok) {
        throw new Error('Failed to fetch job application timeline events');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error fetching job application timeline events:', error);
      throw error;
    }
  }

  /**
   * Get all timeline events for a recruitment application with notes
   */
  async getRecruitmentTimelineEvents(applicationId: string): Promise<TimelineEventWithNotes[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/timeline/recruitment/${applicationId}`, {
        headers: getAuthHeaders()
      });

      if (!response.ok) {
        throw new Error('Failed to fetch recruitment timeline events');
      }

      const result = await response.json();
      return result.data || [];
    } catch (error) {
      console.error('Error fetching recruitment timeline events:', error);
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
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(eventData)
      });
      const body = await res.json();
      if (!res.ok || !body.success || !body.id) {
        throw new Error(body.error || 'Failed to create timeline event');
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
          headers: {
            ...getAuthHeaders(),
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            content: noteData.content,
            is_private: noteData.is_private ?? false
          })
        }
      );
      const body = await res.json();
      if (!res.ok || !body.success || !body.id) {
        throw new Error(body.error || 'Failed to add timeline note');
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
      const res = await fetch(`${API_BASE_URL}/api/timeline/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update timeline event');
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
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ expired_reason: expiredReason })
      }
    );
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.error || 'Failed to expire reopen requests');
    }
  }

  /**
   * Update a timeline note
   */
  async updateTimelineNote(noteId: string, updates: Partial<TimelineNote>): Promise<void> {
    try {
      const res = await fetch(`${API_BASE_URL}/api/timeline/notes/${encodeURIComponent(noteId)}`, {
        method: 'PATCH',
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to update timeline note');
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
      const res = await fetch(`${API_BASE_URL}/api/timeline/events/${encodeURIComponent(eventId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to delete timeline event');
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
      const res = await fetch(`${API_BASE_URL}/api/timeline/notes/${encodeURIComponent(noteId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to delete timeline note');
      }
    } catch (error) {
      console.error('Error deleting timeline note:', error);
      throw error;
    }
  }
}

export const timelineService = new TimelineService();
