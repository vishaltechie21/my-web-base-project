import { Router } from 'express';
import { BiometricController } from '../controllers/biometricController.js';

const router = Router();

// Biometric API routes
router.post('/api/biometric/sync/:deviceId', BiometricController.syncAttendance);
router.post('/api/biometric/sync-range/:deviceId', BiometricController.syncByRange);
router.post('/api/biometric/test-connection/:deviceId', BiometricController.testConnection);
router.get('/api/biometric/attendance/:deviceId', BiometricController.fetchAttendance);

export default router;

