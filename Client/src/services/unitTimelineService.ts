import { API_BASE_URL, getAuthHeaders } from '../api';
import type { Database, Json } from '../../supabase/types/database.types';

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
  private getHeaders() {
    return getAuthHeaders();
  }

  /**
   * Get all timeline events for a unit with creator information
   */
  async getUnitTimelineEvents(plotId: string): Promise<UnitTimelineEventWithCreator[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/api/unit-timeline?plotId=${plotId}`, {
        headers: this.getHeaders()
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to fetch unit timeline events');
      }

      const result = await response.json();
      return result.data || [];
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
      const response = await fetch(`${API_BASE_URL}/api/unit-timeline`, {
        method: 'POST',
        headers: {
          ...this.getHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(eventData)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create unit timeline event');
      }

      const result = await response.json();
      return result.id;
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
      const response = await fetch(`${API_BASE_URL}/api/unit-timeline/${eventId}`, {
        method: 'PATCH',
        headers: {
          ...this.getHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update unit timeline event');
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
      const response = await fetch(`${API_BASE_URL}/api/unit-timeline/${eventId}`, {
        method: 'DELETE',
        headers: this.getHeaders()
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete unit timeline event');
      }
    } catch (error) {
      console.error('Error deleting unit timeline event:', error);
      throw error;
    }
  }
}

export const unitTimelineService = new UnitTimelineService();
