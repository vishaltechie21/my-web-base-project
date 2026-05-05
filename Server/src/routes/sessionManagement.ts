import { Router } from 'express'
import { SessionManagementController } from '../controllers/sessionManagementController.js'
import { authenticateJWT } from '../middleware/auth.js'

const router = Router()

// All routes require authentication
router.use(authenticateJWT)

// --- Session Management ---
// Get all sessions - Admin only
router.get('/sessions', SessionManagementController.getAllSessions)

// Get sessions for a specific user - Admin only
router.get('/sessions/user/:userId', SessionManagementController.getUserSessions)

// Get active session count
router.get('/sessions/active/count', SessionManagementController.getActiveSessionCount)

// Revoke a specific session - Admin only
router.post('/sessions/:sessionId/revoke', SessionManagementController.revokeSession)

// Revoke all sessions for a user - Admin only
router.post('/sessions/user/:userId/revoke-all', SessionManagementController.revokeAllUserSessions)

// --- Activity Logging ---
// All activity log read/write operations are now handled via WebSocket (see server.ts)

export default router