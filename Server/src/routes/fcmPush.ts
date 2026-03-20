import express from 'express';
import { sendFCMNotification } from '../config/firebase.js';

const router = express.Router();

/**
 * Send FCM push notification
 */
router.post('/send', async (req, res) => {
  try {
    const { tokens, title, body, data } = req.body;

    if (!tokens || !Array.isArray(tokens) || tokens.length === 0) {
      res.status(400).json({ error: 'Tokens array is required' });
      return;
    }

    if (!title || !body) {
      res.status(400).json({ error: 'Title and body are required' });
      return;
    }

    console.log('Sending FCM notification to:', tokens.length, 'tokens');

    const result = await sendFCMNotification(tokens, {
      title,
      body,
      data: data || {}
    });

    console.log('FCM notification result:', result);

    res.json({
      success: true,
      successCount: result.successCount,
      failureCount: result.failureCount,
      failedTokens: result.failedTokens
    });

  } catch (error) {
    console.error('FCM notification error:', error);
    res.status(500).json({ 
      error: 'Failed to send FCM notification',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

/**
 * Health check for FCM service
 */
router.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    service: 'FCM Push Notifications',
    timestamp: new Date().toISOString()
  });
});

export default router;
