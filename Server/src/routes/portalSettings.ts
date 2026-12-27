import { Router } from 'express'
import { PortalSettingsController } from '../controllers/portalSettingsController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'

const router = Router()

router.use(extractUserFromHeaders)

// Static routes MUST be registered before dynamic /:key routes
router.get('/audit-logs', PortalSettingsController.getAuditLogs)

// Policies backed by existing hrms_documents + policy_acknowledgements tables
router.get('/policies', PortalSettingsController.getPolicies)
router.post('/policies', PortalSettingsController.createPolicy)
router.post('/policies/:id/acknowledge', PortalSettingsController.acknowledgePolicy)
router.delete('/policies/:id', PortalSettingsController.deletePolicy)

// Public to organization members: Get all active portal settings
router.get('/', PortalSettingsController.getSettings)

// Admin / HR only: Update a configuration key
router.put('/:key', PortalSettingsController.updateSetting)

export default router
