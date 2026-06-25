import { Router } from 'express';
import { PayrollController } from '../controllers/payrollController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/api/payroll/sync', authz.hrms.payrollConfigure, PayrollController.syncPayroll);
router.post('/api/payroll/test-connection', authz.hrms.payrollConfigure, PayrollController.testConnection);
router.get('/api/payroll/sync-status/:organizationId', authz.hrms.payrollView, PayrollController.getSyncStatus);
router.get('/api/payroll/config/:organizationId', authz.hrms.payrollView, PayrollController.getPayrollConfig);
router.post('/api/payroll/config', authz.hrms.payrollConfigure, PayrollController.configurePayroll);
router.get('/api/payroll/logs/:organizationId', authz.hrms.payrollView, PayrollController.getPayrollSyncLogs);

router.post('/api/payroll/native/generate', authz.hrms.payrollGenerate, PayrollController.generateNativePayroll);
router.get('/api/payroll/native/records/:organization_id', authz.hrms.payrollView, PayrollController.getPayrollRecords);
router.patch('/api/payroll/native/approve/:id', authz.hrms.payrollApprove, PayrollController.approvePayroll);
router.patch('/api/payroll/native/working-days/:id', authz.hrms.payrollManage, PayrollController.updatePayrollWorkingDays);
router.patch('/api/payroll/native/record/:id', authz.hrms.payrollManage, PayrollController.updatePayrollRecord);
router.get('/api/payroll/native/structure/:userId', authz.hrms.payrollView, PayrollController.getSalaryStructure);
router.post('/api/payroll/native/structure/:userId', authz.hrms.payrollManage, PayrollController.updateSalaryStructure);

export default router;
