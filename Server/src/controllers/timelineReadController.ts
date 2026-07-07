import { Response } from 'express';
import { CustomRequest } from '../middleware/auth.js';
import { TimelineReadService } from '../services/timelineReadService.js';

export class TimelineReadController {
  /**
   * Get all timeline events for a lead
   */
  static async getLeadTimelineEvents(req: CustomRequest, res: Response) {
    try {
      const { leadId } = req.params;
      const { userId, userRole, organizationId } = req;

      if (!leadId) {
        return res.status(400).json({ success: false, error: 'leadId is required' });
      }

      const events = await TimelineReadService.getLeadTimelineEvents(
        leadId,
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(200).json({ success: true, data: events });
    } catch (error: unknown) {
      console.error('Error in getLeadTimelineEvents controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  /**
   * Get all timeline events for a job application
   */
  static async getJobApplicationTimelineEvents(req: CustomRequest, res: Response) {
    try {
      const { applicationId } = req.params;
      const { userId, userRole, organizationId } = req;

      if (!applicationId) {
        return res.status(400).json({ success: false, error: 'applicationId is required' });
      }

      const events = await TimelineReadService.getJobApplicationTimelineEvents(
        applicationId,
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(200).json({ success: true, data: events });
    } catch (error: unknown) {
      console.error('Error in getJobApplicationTimelineEvents controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }

  /**
   * Get all timeline events for a recruitment application
   */
  static async getRecruitmentTimelineEvents(req: CustomRequest, res: Response) {
    try {
      const { applicationId } = req.params;
      const { userId, userRole, organizationId } = req;

      if (!applicationId) {
        return res.status(400).json({ success: false, error: 'applicationId is required' });
      }

      const events = await TimelineReadService.getRecruitmentTimelineEvents(
        applicationId,
        userId || '',
        userRole || '',
        organizationId || null
      );

      return res.status(200).json({ success: true, data: events });
    } catch (error: unknown) {
      console.error('Error in getRecruitmentTimelineEvents controller:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.status(400).json({ success: false, error: message });
    }
  }
}
