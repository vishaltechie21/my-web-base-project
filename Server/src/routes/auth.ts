import { Router } from 'express'
import { AuthController } from '../controllers/authController.js'
import { authenticateJWT } from '../middleware/auth.js'

const router = Router()

// Public login endpoint
router.post('/login', AuthController.login)

// Protected session info
router.get('/session', authenticateJWT, AuthController.getSession)

// Logout endpoint
router.post('/logout', authenticateJWT, AuthController.logout)

// Update activity timestamp
router.post('/activity', authenticateJWT, AuthController.updateActivity)

export default router
