import { Router, type Response } from 'express';
import { authenticateJWT, type CustomRequest } from '../middleware/auth.js';
import { WhatsAppWebManager } from '../services/whatsappWebManager.js';

const router = Router();
router.use(authenticateJWT);

function resolveOrgId(req: CustomRequest): string {
  return req.organizationId || req.userId || 'default';
}

router.get('/status', (req: CustomRequest, res: Response) => {
  const data = WhatsAppWebManager.getStatus(resolveOrgId(req));
  res.json({ success: true, data });
});

router.post('/connect', async (req: CustomRequest, res: Response) => {
  try {
    const data = await WhatsAppWebManager.connect(resolveOrgId(req));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to connect WhatsApp Web',
    });
  }
});

router.post('/logout', async (req: CustomRequest, res: Response) => {
  try {
    const data = await WhatsAppWebManager.logout(resolveOrgId(req));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to disconnect WhatsApp Web',
    });
  }
});

router.get('/chats', async (req: CustomRequest, res: Response) => {
  try {
    const data = await WhatsAppWebManager.getChats(resolveOrgId(req));
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to load chats',
    });
  }
});

router.get('/messages', (req: CustomRequest, res: Response) => {
  const chatId =
    (typeof req.query['chatId'] === 'string' && req.query['chatId']) ||
    (typeof req.query['phone'] === 'string' && req.query['phone']) ||
    '';
  if (!chatId.trim()) {
    res.status(400).json({ success: false, error: 'chatId or phone is required' });
    return;
  }
  const data = WhatsAppWebManager.getMessages(resolveOrgId(req), chatId.trim());
  res.json({ success: true, data });
});

router.post('/send', async (req: CustomRequest, res: Response) => {
  try {
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const contactName =
      typeof req.body?.contactName === 'string' ? req.body.contactName.trim() : undefined;

    if (!phone || !message) {
      res.status(400).json({ success: false, error: 'phone and message are required' });
      return;
    }

    const data = await WhatsAppWebManager.sendMessage(
      resolveOrgId(req),
      phone,
      message,
      contactName,
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({
      success: false,
      error: err instanceof Error ? err.message : 'Failed to send WhatsApp message',
    });
  }
});

export default router;
