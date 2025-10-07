import { Router } from 'express';
import { whatsappController } from '../controllers/whatsappController.js';

const router = Router();

// Send WhatsApp message
router.post('/send', whatsappController.sendMessage.bind(whatsappController));

// Get WhatsApp service status
router.get('/status', whatsappController.getStatus.bind(whatsappController));



export default router;
