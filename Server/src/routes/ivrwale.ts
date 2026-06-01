import { Router } from 'express';
import { IVRWaleController } from '../controllers/ivrwaleController.js';

const router = Router();

// Webhook endpoints (handles correct spelling 'webhook' and portal typo 'webhcok')
router.post('/api/ivrwale/webhook', IVRWaleController.handleWebhook);
router.get('/api/ivrwale/webhook', IVRWaleController.handleWebhook);
router.post('/api/ivrwale/webhook/:token', IVRWaleController.handleWebhook);
router.get('/api/ivrwale/webhook/:token', IVRWaleController.handleWebhook);

router.post('/api/ivrwale/webhcok', IVRWaleController.handleWebhook);
router.get('/api/ivrwale/webhcok', IVRWaleController.handleWebhook);
router.post('/api/ivrwale/webhcok/:token', IVRWaleController.handleWebhook);
router.get('/api/ivrwale/webhcok/:token', IVRWaleController.handleWebhook);

// Manual API sync endpoint
router.post('/api/ivrwale/sync', IVRWaleController.triggerSync);

// Temporary DB Debug route
router.get('/api/ivrwale/debug-db', IVRWaleController.debugDb);

// Test connection endpoint (used in API validation tests)
router.post('/api/ivrwale/test', IVRWaleController.testConnection);

export default router;
