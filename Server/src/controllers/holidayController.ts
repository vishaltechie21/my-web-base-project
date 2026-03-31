import { Response } from 'express';
import { HolidayService } from '../services/holidayService.js';
import { CustomRequest } from '../middleware/auth.js';

export class HolidayController {
  /**
   * Get holidays
   * GET /api/holidays
   */
  static async getHolidays(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const organizationId = req.query.organizationId as string;
      const startDate = req.query.startDate as string | undefined;
      const endDate = req.query.endDate as string | undefined;

      if (!organizationId) {
        res.status(400).json({ success: false, error: 'organizationId is required' });
        return;
      }

      // Authorization: org can only see their own, admin can see all
      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const data = await HolidayService.getHolidays(organizationId, startDate, endDate);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Create holiday
   * POST /api/holidays
   */
  static async createHoliday(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const organizationId = req.body.organizationId || userId;
      const data = await HolidayService.createHoliday(organizationId, userId, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Update holiday
   * PUT /api/holidays/:id
   */
  static async updateHoliday(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const { id } = req.params;
      if (!id) {
        res.status(400).json({ success: false, error: 'Holiday ID is required' });
        return;
      }

      // Verify the holiday belongs to user's organization
      const existing = await HolidayService.getHolidayById(id);
      if (!existing) {
        res.status(404).json({ success: false, error: 'Holiday not found' });
        return;
      }

      // Org/HR can only manage their own holidays
      if ((userRole === 'organization' || userRole === 'hr') && existing.organization_id !== userId) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const data = await HolidayService.updateHoliday(id, req.body);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }

  /**
   * Delete holiday
   * DELETE /api/holidays/:id
   */
  static async deleteHoliday(req: CustomRequest, res: Response): Promise<void> {
    try {
      const userId = req.userId;
      const userRole = req.userRole;

      if (!userId || !userRole) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      const { id } = req.params as { id: string };
      if (!id) {
        res.status(400).json({ success: false, error: 'Holiday ID is required' });
        return;
      }

      // Verify the holiday belongs to user's organization
      const existing = await HolidayService.getHolidayById(id);
      if (!existing) {
        res.status(404).json({ success: false, error: 'Holiday not found' });
        return;
      }

      // Org/HR can only manage their own holidays
      if ((userRole === 'organization' || userRole === 'hr') && existing.organization_id !== userId) {
        res.status(403).json({ success: false, error: 'Permission denied' });
        return;
      }

      await HolidayService.deleteHoliday(id);
      res.json({ success: true, message: 'Holiday deleted successfully' });
    } catch (error) {
      res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Internal server error' });
    }
  }
}