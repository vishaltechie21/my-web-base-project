import { supabase } from '../config/supabase';
import type { TimelineEvent } from '../types/timeline';

export class TimelineService {
    /**
     * Create a new timeline event
     */
    static async createEvent(event: Partial<TimelineEvent>): Promise<TimelineEvent> {
        try {
            const { data, error } = await supabase
                .from('timeline_events')
                .insert(event)
                .select()
                .single();

            if (error) {
                console.error('Error creating timeline event:', error);
                throw new Error(error.message);
            }

            return data;
        } catch (error) {
            console.error('Error in createEvent:', error);
            throw error;
        }
    }

    /**
     * Get timeline events for a lead
     */
    static async getEventsByLead(leadId: string): Promise<TimelineEvent[]> {
        try {
            const { data, error } = await supabase
                .from('timeline_events')
                .select('*')
                .eq('lead_id', leadId)
                .order('event_date', { ascending: false });

            if (error) {
                console.error('Error fetching timeline events:', error);
                throw new Error(error.message);
            }

            return data || [];
        } catch (error) {
            console.error('Error in getEventsByLead:', error);
            throw error;
        }
    }
}
