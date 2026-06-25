import { Router } from 'express';
import { CallerDeskController } from '../controllers/callerdeskController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// CallerDesk webhook routes
// Route for webhook with integration key (must come before general /webhooks/callerdesk route)
router.post('/webhooks/callerdesk/:integrationKey', CallerDeskController.handleWebhookByIntegrationKey);
// Route for webhook without organization token (matches /webhooks/callerdes pattern)
router.post('/webhooks/callerdes', CallerDeskController.handleWebhook);
router.post('/webhooks/callerdesk', CallerDeskController.handleWebhook);
router.get('/webhooks/callerdesk-response', CallerDeskController.handleGetWebhook);
// Route for webhook with organization token (preferred method)
router.post('/webhook/callerdesk/:organizationToken', CallerDeskController.handleWebhookByToken);

// CallerDesk API routes
router.post('/api/callerdesk/initiate-call', CallerDeskController.initiateCall);
router.post('/api/callerdesk/test-connection', CallerDeskController.testConnection);
router.get('/api/callerdesk/call-logs/:organizationToken', extractUserFromHeaders, CallerDeskController.getCallLogs);
router.get('/api/callerdesk/available-agents/:organizationToken', CallerDeskController.getAvailableAgents);
router.put('/api/callerdesk/agent-availability/:organizationToken', CallerDeskController.updateAgentAvailability);
router.post('/api/callerdesk/call-routing/:organizationToken', CallerDeskController.handleCallRouting);
router.put('/api/callerdesk/call-outcome/:callId', CallerDeskController.updateCallOutcome);

export default router;

