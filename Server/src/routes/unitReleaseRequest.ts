import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { authz } from '../authorization/routeAuthorizers.js'
import { UnitReleaseRequestController } from '../controllers/unitReleaseRequestController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', authz.unitRelease.manage, UnitReleaseRequestController.createReleaseRequest)

router.get('/lead/:leadId', authz.unitRelease.view, UnitReleaseRequestController.getRequestsByLead)
router.get('/lead/:leadId/pending', authz.unitRelease.view, UnitReleaseRequestController.getPendingRequestsByLead)
router.post('/lead/:leadId/cancel-pending', authz.unitRelease.manage, UnitReleaseRequestController.cancelPendingRequestsForLead)

router.get('/unit-project/:plotId', authz.unitRelease.view, UnitReleaseRequestController.getUnitWithProjectInfo)

router.post('/decide', authz.unitRelease.manage, UnitReleaseRequestController.decideReleaseRequest)

router.post('/check-pending', authz.unitRelease.manage, UnitReleaseRequestController.checkPendingReleaseRequests)
router.get('/manager/:managerId/pending', authz.unitRelease.view, UnitReleaseRequestController.getManagerPendingRequests)
router.get('/manager/:managerId/recent-decisions', authz.unitRelease.view, UnitReleaseRequestController.getManagerRecentDecisions)
router.get('/agent/:agentId', authz.unitRelease.view, UnitReleaseRequestController.getAgentReleaseRequests)

export default router
