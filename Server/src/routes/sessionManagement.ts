import { Router } from 'express'
import { SessionManagementController } from '../controllers/sessionManagementController.js'
import { authenticateJWT } from '../middleware/auth.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()

router.use(authenticateJWT)
router.use(authz.sessions.manage)

router.get('/sessions', SessionManagementController.getAllSessions)
router.get('/sessions/user/:userId', SessionManagementController.getUserSessions)
router.get('/sessions/active/count', SessionManagementController.getActiveSessionCount)
router.post('/sessions/:sessionId/revoke', SessionManagementController.revokeSession)
router.post('/sessions/user/:userId/revoke-all', SessionManagementController.revokeAllUserSessions)

export default router
