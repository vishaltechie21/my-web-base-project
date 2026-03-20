import { supabase } from '../../../supabase/lib/supabase';
import type { Database, Json } from '../../../supabase/types/database.types';

export type UnitTimelineEvent = Database['public']['Tables']['unit_timeline_events']['Row'];
export type UnitTimelineEventInsert = Database['public']['Tables']['unit_timeline_events']['Insert'];
export type UnitTimelineEventUpdate = Database['public']['Tables']['unit_timeline_events']['Update'];

export type UnitTimelineEventType =
  | 'unit_created'
  | 'status_change'
  | 'hold_assigned'
  | 'hold_released'
  | 'hold_expired'
  | 'sold'
  | 'price_updated'
  | 'details_updated'
  | 'assignment'
  | 'note'
  | 'release_requested'
  | 'release_approved'
  | 'release_rejected'
  | 'hold_extended'
  | 'extension_rejected';

export interface UnitTimelineEventWithCreator extends UnitTimelineEvent {
  creator: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface CreateUnitTimelineEventData {
  plot_id: string;
  event_type: UnitTimelineEventType;
  event_subtype?: string;
  title: string;
  description?: string;
  metadata?: Json;
  outcome?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  is_private?: boolean;
  duration?: number;
  event_date?: string;
}

class UnitTimelineService {
  /**
   * Get all timeline events for a unit with creator information
   */
  async getUnitTimelineEvents(plotId: string): Promise<UnitTimelineEventWithCreator[]> {
    try {
      // Get timeline events with creator information
      const { data: events, error: eventsError } = await supabase
        .from('unit_timeline_events')
        .select(`
          *,
          creator:users!unit_timeline_events_created_by_fkey (
            id,
            name,
            email
          )
        `)
        .eq('plot_id', plotId)
        .order('event_date', { ascending: false });

      if (eventsError) {
        throw new Error(`Failed to fetch unit timeline events: ${eventsError.message}`);
      }

      if (!events || events.length === 0) {
        return [];
      }

      return events.map((event: UnitTimelineEventWithCreator) => ({
        ...event,
        creator: event.creator || null
      }));
    } catch (error) {
      console.error('Error fetching unit timeline events:', error);
      throw error;
    }
  }

  /**
   * Create a new unit timeline event
   */
  async createUnitTimelineEvent(eventData: CreateUnitTimelineEventData): Promise<string> {
    try {
      // Get current user from localStorage session
      const savedSession = localStorage.getItem('user_session');
      if (!savedSession) {
        throw new Error('User not authenticated');
      }

      let userId: string | null = null;
      try {
        const parsed = JSON.parse(savedSession);
        userId = parsed.user_id;
      } catch (e) {
        console.error('Error parsing session:', e);
        throw new Error('Invalid session');
      }

      if (!userId) {
        throw new Error('User ID not found in session');
      }

      // Get plot's project to find organization_id
      const { data: plotData, error: plotError } = await supabase
        .from('plots')
        .select(`
          project_id,
          projects!inner (
            organization_id
          )
        `)
        .eq('id', eventData.plot_id)
        .single();

      if (plotError || !plotData) {
        throw new Error('Plot not found');
      }

      // Handle projects relation - it might be an array or single object
      const projects = plotData.projects as { organization_id: string } | { organization_id: string }[] | null;
      const organizationId = Array.isArray(projects)
        ? projects[0]?.organization_id
        : projects?.organization_id;

      if (!organizationId) {
        throw new Error('Unable to determine organization for timeline event');
      }

      // Create the timeline event
      const timelineEventData: UnitTimelineEventInsert = {
        plot_id: eventData.plot_id,
        event_type: eventData.event_type,
        event_subtype: eventData.event_subtype || null,
        title: eventData.title,
        description: eventData.description || null,
        metadata: (eventData.metadata || {}) as Json,
        outcome: eventData.outcome || null,
        priority: eventData.priority || 'normal',
        is_private: eventData.is_private || false,
        duration: eventData.duration || null,
        event_date: eventData.event_date || new Date().toISOString(),
        created_by: userId,
        organization_id: organizationId
      };

      const { data, error } = await supabase
        .from('unit_timeline_events')
        .insert(timelineEventData)
        .select('id')
        .single();

      if (error) {
        throw new Error(`Failed to create unit timeline event: ${error.message}`);
      }

      return data.id;
    } catch (error) {
      console.error('Error creating unit timeline event:', error);
      throw error;
    }
  }

  /**
   * Update a unit timeline event
   */
  async updateUnitTimelineEvent(eventId: string, updates: Partial<UnitTimelineEvent>): Promise<void> {
    try {
      const { error } = await supabase
        .from('unit_timeline_events')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', eventId);

      if (error) {
        throw new Error(`Failed to update unit timeline event: ${error.message}`);
      }
    } catch (error) {
      console.error('Error updating unit timeline event:', error);
      throw error;
    }
  }

  /**
   * Delete a unit timeline event
   */
  async deleteUnitTimelineEvent(eventId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('unit_timeline_events')
        .delete()
        .eq('id', eventId);

      if (error) {
        throw new Error(`Failed to delete unit timeline event: ${error.message}`);
      }
    } catch (error) {
      console.error('Error deleting unit timeline event:', error);
      throw error;
    }
  }
}

export const unitTimelineService = new UnitTimelineService();

