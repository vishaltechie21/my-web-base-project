import { Router } from 'express';
import { TataTeleController } from '../controllers/tataTeleController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Tata Tele webhook routes
router.post('/webhook/tata-tele', TataTeleController.handleWebhookByToken);
router.post('/webhook/tata-tele/:organizationToken', TataTeleController.handleWebhookByToken);
router.post('/webhook/tata-tele/test', TataTeleController.testWebhook);

// Tata Tele API routes
router.post('/api/tata-tele/initiate-call', TataTeleController.initiateCall);
router.get('/api/tata-tele/call-logs/:organizationToken', extractUserFromHeaders, TataTeleController.getCallLogs);
router.put('/api/tata-tele/call-outcome/:callId', TataTeleController.updateCallOutcome);
router.get('/api/tata-tele/available-agents/:organizationToken', TataTeleController.getAvailableAgents);
router.put('/api/tata-tele/agent-availability/:organizationToken', TataTeleController.updateAgentAvailability);
router.post('/api/tata-tele/call-routing/:organizationToken', TataTeleController.handleCallRouting);
router.post('/api/tata-tele/test-connection', TataTeleController.testConnection);

export default router;
