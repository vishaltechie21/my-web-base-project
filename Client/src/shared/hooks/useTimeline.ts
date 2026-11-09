import { useState, useEffect, useCallback } from 'react';
import { timelineService, type TimelineEventWithNotes, type CreateTimelineEventData, type AddTimelineNoteData } from '@crm/activities/api/timelineService';

interface UseTimelineResult {
  events: TimelineEventWithNotes[];
  loading: boolean;
  error: string | null;
  createEvent: (eventData: CreateTimelineEventData) => Promise<string>;
  addNote: (noteData: AddTimelineNoteData) => Promise<string>;
  updateEvent: (eventId: string, updates: Partial<TimelineEventWithNotes>) => Promise<void>;
  updateNote: (noteId: string, updates: Partial<TimelineEventWithNotes['notes'][0]>) => Promise<void>;
  deleteEvent: (eventId: string) => Promise<void>;
  deleteNote: (noteId: string) => Promise<void>;
  refreshEvents: () => Promise<void>;
}

export function useTimeline(leadId: string, entityType: 'lead' | 'job_application' | 'recruitment' = 'lead'): UseTimelineResult {
  const [events, setEvents] = useState<TimelineEventWithNotes[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    if (!leadId) return;

    setLoading(true);
    setError(null);

    try {
      let timelineEvents;
      if (entityType === 'job_application') {
        timelineEvents = await timelineService.getJobApplicationTimelineEvents(leadId);
      } else if (entityType === 'recruitment') {
        timelineEvents = await timelineService.getRecruitmentTimelineEvents(leadId);
      } else {
        timelineEvents = await timelineService.getLeadTimelineEvents(leadId);
      }
      setEvents(timelineEvents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch timeline events');
    } finally {
      setLoading(false);
    }
  }, [leadId, entityType]);

  const createEvent = useCallback(async (eventData: CreateTimelineEventData): Promise<string> => {
    try {
      const eventId = await timelineService.createTimelineEvent(eventData);
      await fetchEvents(); // Refresh the events list
      return eventId;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create timeline event');
      throw err;
    }
  }, [fetchEvents]);

  const addNote = useCallback(async (noteData: AddTimelineNoteData): Promise<string> => {
    try {
      const noteId = await timelineService.addTimelineNote(noteData);
      await fetchEvents(); // Refresh the events list
      return noteId;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add timeline note');
      throw err;
    }
  }, [fetchEvents]);

  const updateEvent = useCallback(async (eventId: string, updates: Partial<TimelineEventWithNotes>): Promise<void> => {
    try {
      await timelineService.updateTimelineEvent(eventId, updates);
      await fetchEvents(); // Refresh the events list
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update timeline event');
      throw err;
    }
  }, [fetchEvents]);

  const updateNote = useCallback(async (noteId: string, updates: Partial<TimelineEventWithNotes['notes'][0]>): Promise<void> => {
    try {
      await timelineService.updateTimelineNote(noteId, updates);
      await fetchEvents(); // Refresh the events list
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update timeline note');
      throw err;
    }
  }, [fetchEvents]);

  const deleteEvent = useCallback(async (eventId: string): Promise<void> => {
    try {
      await timelineService.deleteTimelineEvent(eventId);
      await fetchEvents(); // Refresh the events list
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete timeline event');
      throw err;
    }
  }, [fetchEvents]);

  const deleteNote = useCallback(async (noteId: string): Promise<void> => {
    try {
      await timelineService.deleteTimelineNote(noteId);
      await fetchEvents(); // Refresh the events list
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete timeline note');
      throw err;
    }
  }, [fetchEvents]);

  const refreshEvents = useCallback(async (): Promise<void> => {
    await fetchEvents();
  }, [fetchEvents]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  return {
    events,
    loading,
    error,
    createEvent,
    addNote,
    updateEvent,
    updateNote,
    deleteEvent,
    deleteNote,
    refreshEvents
  };
}

export type { TimelineEventWithNotes };
