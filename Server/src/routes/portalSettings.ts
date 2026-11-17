import { Router } from 'express'
import { PortalSettingsController } from '../controllers/portalSettingsController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'

const router = Router()

router.use(extractUserFromHeaders)

// Public to organization members: Get all active portal settings
router.get('/', PortalSettingsController.getSettings)

// Admin / HR only: Update a configuration key
router.put('/:key', PortalSettingsController.updateSetting)

// Admin / HR only: View audit logs
router.get('/audit-logs', PortalSettingsController.getAuditLogs)

export default router
