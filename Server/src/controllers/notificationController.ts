import { Response, type Request } from 'express';
import { supabase } from '../config/database.js';

type NotificationRequest = Request & {
  userId?: string;
};

export class NotificationController {
  /**
   * Get notifications for the current user
   */
  static async listNotifications(req: NotificationRequest, res: Response): Promise<void> {
    try {
      const { userId } = req;
      const { limit = 50 } = req.query;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { data, error } = await supabase
        .from('notification')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(Number(limit));

      if (error) {
        throw error;
      }

      res.status(200).json({
        success: true,
        data
      });
    } catch (error) {
      console.error('List notifications error:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }

  /**
   * Mark notification as read
   */
  static async markAsRead(req: NotificationRequest, res: Response): Promise<void> {
    try {
      const { userId } = req;
      const { id } = req.params;

      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { error } = await supabase
        .from('notification')
        .update({ 
          read: true, 
          read_at: new Date().toISOString() 
        })
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        throw error;
      }

      res.status(200).json({
        success: true,
        message: 'Notification marked as read'
      });
    } catch (error) {
      console.error('Mark as read error:', error);
      res.status(500).json({ success: false, error: 'Internal server error' });
    }
  }
}
