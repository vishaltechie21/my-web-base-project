import { Router } from 'express';
import { PayrollController } from '../controllers/payrollController.js';

const router = Router();

// --- External Integration Routes ---
router.post('/api/payroll/sync', PayrollController.syncPayroll);
router.post('/api/payroll/test-connection', PayrollController.testConnection);
router.get('/api/payroll/sync-status/:organizationId', PayrollController.getSyncStatus);
router.get('/api/payroll/config/:organizationId', PayrollController.getPayrollConfig);
router.post('/api/payroll/config', PayrollController.configurePayroll);
router.get('/api/payroll/logs/:organizationId', PayrollController.getPayrollSyncLogs);

// --- Native Engine Routes ---
router.post('/api/payroll/native/generate', PayrollController.generateNativePayroll);
router.get('/api/payroll/native/records/:organization_id', PayrollController.getPayrollRecords);
router.patch('/api/payroll/native/approve/:id', PayrollController.approvePayroll);
router.patch('/api/payroll/native/working-days/:id', PayrollController.updatePayrollWorkingDays);
router.patch('/api/payroll/native/record/:id', PayrollController.updatePayrollRecord);
router.get('/api/payroll/native/structure/:userId', PayrollController.getSalaryStructure);
router.post('/api/payroll/native/structure/:userId', PayrollController.updateSalaryStructure);

export default router;
