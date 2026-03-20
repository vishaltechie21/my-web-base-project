import { Router } from 'express';
import { whatsappController } from '../controllers/whatsappController.js';

const router = Router();

// Send WhatsApp message
router.post('/send', whatsappController.sendMessage.bind(whatsappController));

// Send WhatsApp template message
router.post('/send-template', whatsappController.sendTemplateMessage.bind(whatsappController));

// Get WhatsApp service status
router.get('/status', whatsappController.getStatus.bind(whatsappController));

// Business Management API endpoints
router.get('/business-account', whatsappController.getBusinessAccountInfo.bind(whatsappController));
router.get('/templates', whatsappController.getMessageTemplates.bind(whatsappController));
router.get('/phone-numbers', whatsappController.getPhoneNumbers.bind(whatsappController));
router.get('/data', whatsappController.getAllData.bind(whatsappController));


export default router;
