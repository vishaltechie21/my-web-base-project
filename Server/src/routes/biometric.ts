import { Router } from 'express';
import { BiometricController } from '../controllers/biometricController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.post('/api/biometric/sync/:deviceId', authz.hrms.biometricConfigure, BiometricController.syncAttendance);
router.post('/api/biometric/sync-range/:deviceId', authz.hrms.biometricConfigure, BiometricController.syncByRange);
router.post('/api/biometric/test-connection/:deviceId', authz.hrms.biometricConfigure, BiometricController.testConnection);
router.get('/api/biometric/attendance/:deviceId', authz.hrms.attendanceManage, BiometricController.fetchAttendance);

router.get('/api/biometric/devices/:organizationId', authz.hrms.biometricConfigure, BiometricController.getDevices);
router.post('/api/biometric/devices', authz.hrms.biometricConfigure, BiometricController.registerDevice);
router.put('/api/biometric/devices/:id', authz.hrms.biometricConfigure, BiometricController.updateDevice);
router.delete('/api/biometric/devices/:id', authz.hrms.biometricConfigure, BiometricController.deleteDevice);
router.get('/api/biometric/sync-logs/:deviceId', authz.hrms.biometricConfigure, BiometricController.getSyncLogs);

export default router;
