import { Router } from 'express';
import { PaymentController } from '../controllers/paymentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

// Checkout order creation may run before session is fully established
router.post('/create-order', PaymentController.createOrder);

router.post('/verify', extractUserFromHeaders, authz.payments.authenticated, PaymentController.verifyPayment);
router.get('/subscription/:userId', extractUserFromHeaders, authz.payments.authenticated, PaymentController.getActiveSubscription);
router.post('/change-plan', extractUserFromHeaders, authz.payments.authenticated, PaymentController.changePlan);

export default router;
