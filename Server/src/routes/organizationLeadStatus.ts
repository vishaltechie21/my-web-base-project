import { Router } from 'express'
import { OrganizationLeadStatusController } from '../controllers/organizationLeadStatusController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()
router.use(extractUserFromHeaders)
router.get('/:organizationId', authz.orgLeadStatus.view, OrganizationLeadStatusController.get)
router.put('/:organizationId', authz.orgLeadStatus.manage, OrganizationLeadStatusController.put)

export default router
