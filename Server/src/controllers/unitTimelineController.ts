import { Response } from 'express';
import { CustomRequest } from '../middleware/auth.js';
import { UnitTimelineService } from '../services/unitTimelineService.js';

export class UnitTimelineController {
  /**
   * Get all timeline events for a unit
   */
  static async getUnitTimelineEvents(req: CustomRequest, res: Response) {
    try {
      const { plotId } = req.query;
      const { organizationId, userRole } = req;

      if (!plotId) {
        return res.status(400).json({ success: false, error: 'plotId is required' });
      }

      const events = await UnitTimelineService.getUnitTimelineEvents(
        plotId as string,
        organizationId || null,
        userRole || ''
      );

      return res.status(200).json({ success: true, data: events });
    } catch (error: unknown) {
      console.error('Error in getUnitTimelineEvents controller:', error);
      return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  /**
   * Create a new unit timeline event
   */
  static async createUnitTimelineEvent(req: CustomRequest, res: Response) {
    try {
      const { userId, userRole, organizationId } = req;
      const eventData = req.body;

      if (!eventData.plot_id || !eventData.event_type || !eventData.title) {
        return res.status(400).json({ success: false, error: 'plot_id, event_type, and title are required' });
      }

      const id = await UnitTimelineService.createUnitTimelineEvent(
        eventData,
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(201).json({ success: true, id });
    } catch (error: unknown) {
      console.error('Error in createUnitTimelineEvent controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      const status = message.includes('Unauthorized') ? 403 : 500;
      return res.status(status).json({ success: false, error: message });
    }
  }

  /**
   * Update a unit timeline event
   */
  static async updateUnitTimelineEvent(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { userId, userRole, organizationId } = req;
      const updates = req.body;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Event ID is required' });
      }

      await UnitTimelineService.updateUnitTimelineEvent(
        id,
        updates,
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in updateUnitTimelineEvent controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      const status = message.includes('Unauthorized') ? 403 : 500;
      return res.status(status).json({ success: false, error: message });
    }
  }

  /**
   * Delete a unit timeline event
   */
  static async deleteUnitTimelineEvent(req: CustomRequest, res: Response) {
    try {
      const { id } = req.params;
      const { userId, userRole, organizationId } = req;

      if (!id) {
        return res.status(400).json({ success: false, error: 'Event ID is required' });
      }

      await UnitTimelineService.deleteUnitTimelineEvent(
        id,
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(200).json({ success: true });
    } catch (error: unknown) {
      console.error('Error in deleteUnitTimelineEvent controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      const status = message.includes('Unauthorized') ? 403 : 500;
      return res.status(status).json({ success: false, error: message });
    }
  }
}
