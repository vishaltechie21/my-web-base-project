import { Router } from 'express';
import { whatsappController } from '../controllers/whatsappController.js';

const router = Router();

// Send WhatsApp message
router.post('/send', whatsappController.sendMessage.bind(whatsappController));

// Send WhatsApp template message
router.post('/send-template', whatsappController.sendTemplateMessage.bind(whatsappController));

// Get WhatsApp service status
router.get('/status', whatsappController.getStatus.bind(whatsappController));

import { extractUserFromHeaders, authenticateJWT } from '../middleware/auth.js';

// Authenticated, org-scoped inbox & thread history (reused across CRM & other modules)
router.get('/conversations', authenticateJWT, whatsappController.getConversations.bind(whatsappController));
router.get('/messages', authenticateJWT, whatsappController.getMessages.bind(whatsappController));

// AI Assistant sandbox endpoint
router.post('/ai-assistant', whatsappController.generateAiAssistantReply.bind(whatsappController));

// Business Management API endpoints
router.get('/business-account', whatsappController.getBusinessAccountInfo.bind(whatsappController));
router.get('/templates', whatsappController.getMessageTemplates.bind(whatsappController));
router.get('/phone-numbers', whatsappController.getPhoneNumbers.bind(whatsappController));
router.get('/data', whatsappController.getAllData.bind(whatsappController));

// Workflows
router.get('/workflows', extractUserFromHeaders, whatsappController.getWorkflows.bind(whatsappController));
router.get('/workflows/:id', extractUserFromHeaders, whatsappController.getWorkflowById.bind(whatsappController));
router.post('/workflows', extractUserFromHeaders, whatsappController.createWorkflow.bind(whatsappController));
router.put('/workflows/:id', extractUserFromHeaders, whatsappController.updateWorkflow.bind(whatsappController));
router.delete('/workflows/:id', extractUserFromHeaders, whatsappController.deleteWorkflow.bind(whatsappController));

// Workflow Steps
router.get('/workflows/:workflowId/steps', extractUserFromHeaders, whatsappController.getWorkflowSteps.bind(whatsappController));
router.post('/workflows/:workflowId/steps', extractUserFromHeaders, whatsappController.saveWorkflowSteps.bind(whatsappController));

export default router;
