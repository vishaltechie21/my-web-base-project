import { supabase } from '../config/database.js';
import { LeadsService } from './leadsService.js';

export class TimelineReadService {
  /**
   * Get all timeline events for a lead with notes and agent info
   */
  static async getLeadTimelineEvents(
    leadId: string,
    userId: string,
    userRole: string,
    organizationId: string | null
  ) {
    try {
      // Security check: Verify user has access to this lead
      await LeadsService.getLeadById(leadId, userRole, userId, organizationId);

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

      if (eventsError) throw eventsError;

      if (!events || events.length === 0) return [];

      // Get all notes for these events
      const eventIds = events.map(event => event.id);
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

      if (notesError) throw notesError;

      // Combine events with their notes
      return events.map(event => ({
        ...event,
        agent_name: (event.agent as any)?.name || 'Unknown',
        agent_email: (event.agent as any)?.email || 'Unknown',
        notes: (notes || [])
          .filter(note => note.event_id === event.id)
          .map(note => ({
            ...note,
            author: {
              id: (note.author as any)?.id || 'Unknown',
              name: (note.author as any)?.name || 'Unknown',
              email: (note.author as any)?.email || 'Unknown'
            }
          }))
      }));
    } catch (error) {
      console.error('Error fetching lead timeline events:', error);
      throw error;
    }
  }
}
