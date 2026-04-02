import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { UnitReleaseRequestController } from '../controllers/unitReleaseRequestController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', UnitReleaseRequestController.createReleaseRequest)


router.get('/lead/:leadId', UnitReleaseRequestController.getRequestsByLead)
router.get('/lead/:leadId/pending', UnitReleaseRequestController.getPendingRequestsByLead)
router.post('/lead/:leadId/cancel-pending', UnitReleaseRequestController.cancelPendingRequestsForLead)

router.get('/unit-project/:plotId', UnitReleaseRequestController.getUnitWithProjectInfo)


router.post('/decide', UnitReleaseRequestController.decideReleaseRequest)

router.post('/check-pending', UnitReleaseRequestController.checkPendingReleaseRequests)
router.get('/manager/:managerId/pending', UnitReleaseRequestController.getManagerPendingRequests)
router.get('/manager/:managerId/recent-decisions', UnitReleaseRequestController.getManagerRecentDecisions)
router.get('/agent/:agentId', UnitReleaseRequestController.getAgentReleaseRequests)

export default router
