import { Router } from 'express';
import { emailController } from '../controllers/emailController.js';

const router = Router();

// Email routes
router.post('/send', emailController.sendEmail.bind(emailController));
router.post('/send-template', emailController.sendTemplateEmail.bind(emailController));
router.get('/status', emailController.getStatus.bind(emailController));
router.get('/test-connection', emailController.testConnection.bind(emailController));

export default router;



