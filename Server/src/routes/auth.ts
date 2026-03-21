import { Router } from 'express'
import { AuthController } from '../controllers/authController.js'
import { authenticateJWT } from '../middleware/auth.js'

const router = Router()

// Public login endpoint
router.post('/login', AuthController.login)

// Protected session info
router.get('/session', authenticateJWT, AuthController.getSession)

export default router
