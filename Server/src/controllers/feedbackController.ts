import { Request, Response } from 'express';
import { FeedbackService } from '../services/feedbackService.js';
import { supabase } from '../config/database.js';

interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
}

export class FeedbackController {

  static async createFeedback(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as AuthRequest).userId;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Fetch organization_id from user
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('organization_id')
        .eq('id', userId)
        .maybeSingle();

      if (userError) {
        console.error('Database Error checking user:', userError);
      }

      let orgId = user?.organization_id;
      const userRole = (req as AuthRequest).userRole as string;

      // Fallback derivation for orgId
      if (!orgId) {
        if (userRole === 'organization') {
          orgId = userId;
        } else if (userRole === 'administrator') {
          const headerOrgId = req.headers['x-organization-id'] as string;
          if (headerOrgId && headerOrgId !== 'null' && headerOrgId !== 'undefined') {
            orgId = headerOrgId;
          }
        }
      }

      // If user not found and role not available from headers
      if (!user && !userRole) {
        res.status(401).json({ error: 'User context not found' });
        return;
      }

      // If administrator, allow overriding organization_id from headers
      if (userRole === 'administrator') {
        const headerOrgId = req.headers['x-organization-id'] as string;
        if (headerOrgId && headerOrgId !== 'null' && headerOrgId !== 'undefined') {
          orgId = headerOrgId;
        }
      }

      const feedback = await FeedbackService.createFeedback(userId, orgId, req.body);
      res.status(201).json({ data: feedback, message: 'Feedback submitted successfully' });
    } catch (error: unknown) {
      console.error('Create Feedback Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async getFeedbackList(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as AuthRequest).userId;
      const role = (req as AuthRequest).userRole as string;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Fetch organization_id from user
      const { data: user, error: userError } = await supabase
        .from('users')
        .select('organization_id, role')
        .eq('id', userId)
        .maybeSingle();

      if (userError) {
        console.error('Database Error checking user list:', userError);
      }

      let orgId = user?.organization_id;
      const userRole = (req as AuthRequest).userRole as string;

      // Fallback derivation
      if (!orgId) {
        if (userRole === 'organization') {
          orgId = userId;
        } else if (userRole === 'administrator') {
          const headerOrgId = req.headers['x-organization-id'] as string;
          if (headerOrgId && headerOrgId !== 'null' && headerOrgId !== 'undefined') {
            orgId = headerOrgId;
          }
        }
      }

      // If user not found and role not available from headers
      if (!user && !userRole) {
        res.status(401).json({ error: 'User context not found' });
        return;
      }

      const filters = {
        status: req.query.status as string,
        type: req.query.type as string,
        priority: req.query.priority as string
      };

      const feedbackList = await FeedbackService.getFeedbackList(userId, orgId, role, filters);
      res.status(200).json({ data: feedbackList });
    } catch (error: unknown) {
      console.error('Get Feedback List Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async getFeedbackDetails(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      if (!id) {
        res.status(400).json({ error: 'ID is required' });
        return;
      }
      const data = await FeedbackService.getFeedbackDetails(id);

      res.status(200).json({ data });
    } catch (error: unknown) {
      console.error('Get Feedback Details Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async sendMessage(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as AuthRequest).userId;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const message = await FeedbackService.sendMessage(userId, req.body);
      res.status(201).json({ data: message });
    } catch (error: unknown) {
      console.error('Send Message Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async updateStatus(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!id) {
        res.status(400).json({ error: 'ID is required' });
        return;
      }

      const role = (req as AuthRequest).userRole;
      if (!role || !['administrator', 'hr', 'manager', 'organization'].includes(role)) {
        res.status(403).json({ error: 'Permission denied' });
        return;
      }

      await FeedbackService.updateStatus(id, status);
      res.status(200).json({ message: 'Status updated successfully' });
    } catch (error: unknown) {
      console.error('Update Status Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }

  static async deleteFeedback(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      if (!id) {
        res.status(400).json({ error: 'ID is required' });
        return;
      }

      const role = (req as AuthRequest).userRole;
      if (!role || !['administrator', 'organization'].includes(role)) {
        res.status(403).json({ error: 'Permission denied. Only administrators or organizations can delete feedback.' });
        return;
      }

      await FeedbackService.deleteFeedback(id);
      res.status(200).json({ message: 'Feedback deleted successfully' });
    } catch (error: unknown) {
      console.error('Delete Feedback Error:', error);
      res.status(500).json({ error: error instanceof Error ? error.message : 'Unknown error' });
    }
  }
}
