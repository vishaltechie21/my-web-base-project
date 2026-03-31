import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { UnitReleaseRequestController } from '../controllers/unitReleaseRequestController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', UnitReleaseRequestController.createReleaseRequest)
router.get('/lead/:leadId', UnitReleaseRequestController.getRequestsByLead)
router.post('/check-pending', UnitReleaseRequestController.checkPendingReleaseRequests)
router.post('/manager/:managerId/pending', UnitReleaseRequestController.getManagerPendingRequests)
router.post('/manager/:managerId/recent-decisions', UnitReleaseRequestController.getManagerRecentDecisions)

export default router
