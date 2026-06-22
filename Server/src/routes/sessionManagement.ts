import { Router } from 'express'
import { SessionManagementController } from '../controllers/sessionManagementController.js'
import { authenticateJWT } from '../middleware/auth.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()

router.use(authenticateJWT)

router.get('/sessions', authz.sessions.view, SessionManagementController.getAllSessions)
router.get('/sessions/user/:userId', authz.sessions.view, SessionManagementController.getUserSessions)
router.get('/sessions/active/count', authz.sessions.view, SessionManagementController.getActiveSessionCount)
router.post('/sessions/:sessionId/revoke', authz.sessions.revoke, SessionManagementController.revokeSession)
router.post('/sessions/user/:userId/revoke-all', authz.sessions.revoke, SessionManagementController.revokeAllUserSessions)

export default router
