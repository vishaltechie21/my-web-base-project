import { Router } from 'express'
import { OrganizationLeadStatusController } from '../controllers/organizationLeadStatusController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'

const router = Router()
router.use(extractUserFromHeaders)
router.get('/:organizationId', OrganizationLeadStatusController.get)
router.put('/:organizationId', OrganizationLeadStatusController.put)

export default router
