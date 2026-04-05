import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { DealInventoryReadController } from '../controllers/dealInventoryReadController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/plots/by-ids', DealInventoryReadController.plotsByIds)
router.post('/release-requests/pending', DealInventoryReadController.pendingReleaseRequests)
router.get('/leads/my-plot-ids', DealInventoryReadController.myLeadPlotIds)
router.get('/leads/linked-to-plot', DealInventoryReadController.linkedToPlot)
router.get('/project/:projectId/name', DealInventoryReadController.projectName)
router.get('/block/:blockId/name', DealInventoryReadController.blockName)

export default router
