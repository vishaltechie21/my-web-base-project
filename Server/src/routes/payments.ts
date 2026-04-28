import { Router } from 'express';
import { PaymentController } from '../controllers/paymentController.js';

const router = Router();

// Create order for checkout
router.post('/create-order', PaymentController.createOrder);

// Verify payment after SDK callback
router.post('/verify', PaymentController.verifyPayment);

// Get user subscription info
router.get('/subscription/:userId', PaymentController.getActiveSubscription);

// Plan upgrade/downgrade logic
router.post('/change-plan', PaymentController.changePlan);

export default router;
