import { Router } from 'express';
import { BiometricController } from '../controllers/biometricController.js';

const router = Router();

// Biometric API routes
router.post('/api/biometric/sync/:deviceId', BiometricController.syncAttendance);
router.post('/api/biometric/sync-range/:deviceId', BiometricController.syncByRange);
router.post('/api/biometric/test-connection/:deviceId', BiometricController.testConnection);
router.get('/api/biometric/attendance/:deviceId', BiometricController.fetchAttendance);

// CRUD routes
router.get('/api/biometric/devices/:organizationId', BiometricController.getDevices);
router.post('/api/biometric/devices', BiometricController.registerDevice);
router.put('/api/biometric/devices/:id', BiometricController.updateDevice);
router.delete('/api/biometric/devices/:id', BiometricController.deleteDevice);
router.get('/api/biometric/sync-logs/:deviceId', BiometricController.getSyncLogs);

export default router;

