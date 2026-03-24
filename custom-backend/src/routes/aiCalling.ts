import express from 'express';
import { aiCallingController } from '../controllers/aiCallingController.js';

const router = express.Router();

router.get('/test', (_req, res) => {
  console.log('[aiCalling] Test endpoint hit');
  res.json({ success: true, message: 'AI Calling route is working (CallerDesk SIP)' });
});

router.post('/initiate', async (req, res, next) => {
  try {
    await aiCallingController.initiateCall(req, res);
  } catch (error) {
    next(error);
  }
});

router.get('/status/:callSid', aiCallingController.getCallStatus);
router.post('/end/:callSid', aiCallingController.endCall);

// ---------------------------------------------------------------------------
// VOBIZ Webhooks
// ---------------------------------------------------------------------------
router.post('/webhook/inbound', aiCallingController.handleInboundCall);
router.post('/webhook/inbound/:organizationToken', aiCallingController.handleInboundCall);
router.post('/webhook/inbound/:organizationToken/:agentId', aiCallingController.handleInboundCall);
router.post('/webhook/outbound', aiCallingController.handleOutboundCall);
router.post('/webhook', aiCallingController.handleGather);
router.post('/webhook/status', aiCallingController.handleCallStatus);

export default router;
