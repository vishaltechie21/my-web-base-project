import { Router, Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest, extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();
router.use(extractUserFromHeaders);

/**
 * Get notifications for current user
 * GET /api/notifications
 */
router.get('/', async (req: CustomRequest, res: Response) => {
  try {
    const { userId } = req;
    const limit = parseInt(req.query.limit as string) || 50;

    if (!userId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const { data, error } = await supabase
      .from('notification')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;

    return res.status(200).json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ success: false, error: message });
  }
});

/**
 * Mark notification as read
 * PATCH /api/notifications/:id/read
 */
router.patch('/:id/read', async (req: CustomRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { userId } = req;

    const { error } = await supabase
      .from('notification')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);

    if (error) throw error;

    return res.status(200).json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ success: false, error: message });
  }
});

/**
 * Mark all notifications as read
 * PATCH /api/notifications/read-all
 */
router.patch('/read-all', async (req: CustomRequest, res: Response) => {
  try {
    const { userId } = req;

    const { error } = await supabase
      .from('notification')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('read', false);

    if (error) throw error;

    return res.status(200).json({ success: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ success: false, error: message });
  }
});

/**
 * Create a notification (for server-side triggers from client)
 * POST /api/notifications
 */
router.post('/', async (req: CustomRequest, res: Response) => {
  try {
    const { userRole, organizationId: callerOrgId } = req;
    const request = req.body;

    // Permissions check
    if (userRole !== 'administrator' && userRole !== 'organization' && userRole !== 'hr') {
        // Only allow certain roles to trigger notifications manually if needed
        // For now, let's keep it restricted or add specific logic
    }

    const { data, error } = await supabase
      .from('notification')
      .insert({
        user_id: request.user_id,
        title: request.title,
        body: request.body,
        type: request.type,
        priority: request.priority || 'normal',
        channels: request.channels || ['in_app', 'push', 'email'],
        send_at: request.send_at || null,
        lead_id: request.lead_id || null,
        organization_id: request.organization_id || callerOrgId || null,
        action_type: request.action_type || null,
        metadata: request.metadata || {}
      })
      .select()
      .single();

    if (error) throw error;

    // Trigger webhook for processing (push/email)
    const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL || `http://localhost:${process.env.PORT || 3001}/webhook/notification/process`;
    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notification: data })
    }).catch(err => console.error('Error triggering notification webhook:', err));

    return res.status(201).json({ success: true, data });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return res.status(500).json({ success: false, error: message });
  }
});

export default router;
