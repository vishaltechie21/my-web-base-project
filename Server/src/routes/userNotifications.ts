import { Router, Response } from 'express';
import { supabase } from '../config/database.js';
import { CustomRequest, extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/', authz.notifications.self, async (req: CustomRequest, res: Response) => {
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

router.patch('/:id/read', authz.notifications.self, async (req: CustomRequest, res: Response) => {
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

router.patch('/read-all', authz.notifications.self, async (req: CustomRequest, res: Response) => {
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

router.post('/', authz.notifications.send, async (req: CustomRequest, res: Response) => {
  try {
    const { userId: callerId, organizationId: callerOrgId, userRole: callerRole } = req;
    const request = req.body;

    if (!callerId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const recipientId = request.user_id;
    if (!recipientId) {
      return res.status(400).json({ success: false, error: 'Recipient user_id is required' });
    }

    // Enforce organization scoping
    if (callerRole !== 'administrator') {
      const { data: recipientUser, error: recipientError } = await supabase
        .from('users')
        .select('organization_id, role')
        .eq('id', recipientId)
        .single();

      if (recipientError || !recipientUser) {
        // Fallback: Check if they are notifying their own organization directly (where recipientId is the organization ID)
        const isNotifyingOwnOrg = callerOrgId && recipientId === callerOrgId;
        if (!isNotifyingOwnOrg) {
          return res.status(403).json({ success: false, error: 'Forbidden: Recipient not found or access denied' });
        }
      } else {
        const isSameOrg = callerOrgId && (callerOrgId === recipientUser.organization_id || recipientId === callerOrgId);
        const isSelf = callerId === recipientId;
        if (!isSameOrg && !isSelf) {
          return res.status(403).json({ success: false, error: 'Forbidden: Recipient is in a different organization' });
        }
      }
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

    const webhookUrl = process.env.NOTIFICATION_WEBHOOK_URL || `http://localhost:${process.env.PORT || 3002}/webhook/notification/process`;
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
