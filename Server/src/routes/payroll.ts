import { Router } from 'express';
import { PayrollController } from '../controllers/payrollController.js';

const router = Router();

// Payroll API routes
router.post('/api/payroll/sync', PayrollController.syncPayroll);
router.post('/api/payroll/test-connection', PayrollController.testConnection);
router.get('/api/payroll/sync-status/:organizationId', PayrollController.getSyncStatus);
router.get('/api/payroll/config/:organizationId', PayrollController.getPayrollConfig);
router.post('/api/payroll/config', PayrollController.configurePayroll);
router.get('/api/payroll/logs/:organizationId', PayrollController.getPayrollSyncLogs);

export default router;

