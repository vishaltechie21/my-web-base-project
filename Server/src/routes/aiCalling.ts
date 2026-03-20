import express from 'express';
import { aiCallingController } from '../controllers/aiCallingController.js';

const router = express.Router();

// Test endpoint to verify route is working
router.get('/test', (req, res) => {
  console.log('✅ [aiCalling] Test endpoint hit!');
  res.json({ success: true, message: 'AI Calling route is working' });
});

// Initiate AI call
router.post('/initiate', async (req, res, next) => {
  try {
    await aiCallingController.initiateCall(req, res);
  } catch (error) {
    next(error);
  }
});

// Get call status
router.get('/status/:callSid', aiCallingController.getCallStatus);

// Twilio webhook endpoints
router.post('/webhook/outbound', aiCallingController.handleOutboundCall);
router.post('/webhook/gather', aiCallingController.handleGather);
router.post('/webhook/status', aiCallingController.handleCallStatus);

export default router;
