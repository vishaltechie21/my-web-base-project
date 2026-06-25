import { supabase } from '../config/database.js';
import type { Database, Json } from '../types/database.js';

export type UnitTimelineEvent = Database['public']['Tables']['unit_timeline_events']['Row'];
export type UnitTimelineEventInsert = Database['public']['Tables']['unit_timeline_events']['Insert'];
export type UnitTimelineEventUpdate = Database['public']['Tables']['unit_timeline_events']['Update'];

export interface UnitTimelineEventWithCreator extends UnitTimelineEvent {
  creator: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface CreateUnitTimelineEventData {
  plot_id: string;
  event_type: string;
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

export class UnitTimelineService {
  /**
   * Get all timeline events for a unit with creator information
   */
  static async getUnitTimelineEvents(plotId: string, organizationId: string | null, userRole: string): Promise<UnitTimelineEventWithCreator[]> {
    try {
      // First, get the plot's details to ensure proper authorization and retrieve creation info
      const { data: plotData, error: plotError } = await supabase
        .from('plots')
        .select(`
          plot_number,
          created_at,
          project_id,
          projects!inner (
            organization_id
          )
        `)
        .eq('id', plotId)
        .single();

      if (plotError || !plotData) {
        throw new Error('Plot not found');
      }

      const projectsData = plotData.projects as unknown as { organization_id: string | null } | null;
      const plotOrgId = projectsData?.organization_id ?? null;

      // Authorization check: user must be administrator or belong to the same organization
      if (userRole !== 'administrator' && organizationId !== plotOrgId) {
        throw new Error('Unauthorized to view timeline for this plot');
      }

      let query = supabase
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

      // Filter by the plot's organization_id for data consistency
      if (plotOrgId) {
        query = query.eq('organization_id', plotOrgId);
      }

      const { data: events, error: eventsError } = await query;

      if (eventsError) {
        throw new Error(`Failed to fetch unit timeline events: ${eventsError.message}`);
      }

      const allEvents: UnitTimelineEventWithCreator[] = (events || []).map((event) => {
        const creatorData = event.creator as unknown as { id: string; name: string; email: string } | null;
        return {
          ...event,
          creator: creatorData || null
        };
      });

      // Check if unit_created event exists in the timeline
      const hasUnitCreated = allEvents.some((e) => e.event_type === 'unit_created');

      if (!hasUnitCreated && plotData) {
        const plotCreatedAt = plotData.created_at || new Date().toISOString();
        const synthesizedEvent: UnitTimelineEventWithCreator = {
          id: `synthesized-created-${plotId}`,
          plot_id: plotId,
          event_type: 'unit_created',
          event_subtype: null,
          title: 'Unit Created',
          description: `Unit ${plotData.plot_number || ''} was created`,
          notes: null,
          metadata: {},
          outcome: null,
          priority: 'normal',
          is_private: false,
          duration: null,
          event_date: plotCreatedAt,
          created_at: plotCreatedAt,
          updated_at: plotCreatedAt,
          created_by: null,
          organization_id: plotOrgId || '',
          creator: null
        };

        allEvents.push(synthesizedEvent);
        // Sort descending by event_date (or created_at if event_date is missing)
        allEvents.sort((a, b) => {
          const dateA = new Date(a.event_date || a.created_at || 0).getTime();
          const dateB = new Date(b.event_date || b.created_at || 0).getTime();
          return dateB - dateA;
        });
      }

      return allEvents;
    } catch (error) {
      console.error('Error fetching unit timeline events:', error);
      throw error;
    }
  }

  /**
   * Create a new unit timeline event
   */
  static async createUnitTimelineEvent(
    eventData: CreateUnitTimelineEventData,
    userId: string,
    userRole: string,
    orgId: string | null
  ): Promise<string> {
    try {
      // Get plot's project to find organization_id if not provided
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

      const plotOrgId = (plotData.projects as any)?.organization_id;

      // Permission check: must belong to the same organization or be administrator
      if (userRole !== 'administrator' && orgId !== plotOrgId) {
        throw new Error('Unauthorized to create timeline event for this plot');
      }

      const organizationId = plotOrgId || orgId;

      if (!organizationId) {
        throw new Error('Unable to determine organization for timeline event');
      }

      // Create the timeline event
      const timelineEventData: UnitTimelineEventInsert = {
        plot_id: eventData.plot_id,
        event_type: eventData.event_type as any,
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
  static async updateUnitTimelineEvent(
    eventId: string,
    updates: Partial<UnitTimelineEvent>,
    userId: string,
    userRole: string,
    orgId: string | null
  ): Promise<void> {
    try {
      // Fetch event first to check ownership
      const { data: event, error: fetchError } = await supabase
        .from('unit_timeline_events')
        .select('organization_id')
        .eq('id', eventId)
        .single();

      if (fetchError || !event) throw new Error('Event not found');

      if (userRole !== 'administrator' && orgId !== event.organization_id) {
        throw new Error('Unauthorized to update this timeline event');
      }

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
  static async deleteUnitTimelineEvent(
    eventId: string,
    userId: string,
    userRole: string,
    orgId: string | null
  ): Promise<void> {
    try {
      // Fetch event first to check ownership
      const { data: event, error: fetchError } = await supabase
        .from('unit_timeline_events')
        .select('organization_id')
        .eq('id', eventId)
        .single();

      if (fetchError || !event) throw new Error('Event not found');

      if (userRole !== 'administrator' && orgId !== event.organization_id) {
        throw new Error('Unauthorized to delete this timeline event');
      }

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
