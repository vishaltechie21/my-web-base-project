/**
 * Hospital Management (HMS) -- Billing routes.
 * Mounted at /api/hospital/billing.
 *
 * /invoices/outstanding is registered before /invoices/:id so the literal path
 * is not swallowed by the parameterised route.
 */

import { Router } from 'express';
import { HospitalBillingController } from '../controllers/hospitalBillingController.js';
import { HospitalCounterController } from '../controllers/hospitalCounterController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(authenticateJWT);

// --- Revenue summary -------------------------------------------------------
router.get('/summary', authz.hospital.billingView, HospitalBillingController.getSummary);
router.get('/reports/sales', authz.hospital.billingView, HospitalCounterController.salesReport);

// --- Invoices --------------------------------------------------------------
router.get('/invoices/outstanding', authz.hospital.billingView, HospitalBillingController.listOutstandingInvoices);
router.get('/invoices', authz.hospital.billingView, HospitalBillingController.listInvoices);
router.post('/invoices', authz.hospital.billingCreate, HospitalBillingController.createInvoice);
router.get('/invoices/:id', authz.hospital.billingView, HospitalBillingController.getInvoiceById);
router.put('/invoices/:id', authz.hospital.billingUpdate, HospitalBillingController.updateInvoice);
router.post('/invoices/:id/cancel', authz.hospital.billingCancel, HospitalBillingController.cancelInvoice);

// --- Payments --------------------------------------------------------------
router.post('/invoices/:id/payments', authz.hospital.billingCollectPayment, HospitalBillingController.recordPayment);
router.post('/invoices/:id/refund', authz.hospital.billingRefund, HospitalBillingController.recordRefund);

export default router;
