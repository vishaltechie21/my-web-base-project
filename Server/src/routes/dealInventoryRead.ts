import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { DealInventoryReadController } from '../controllers/dealInventoryReadController.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/plots/by-ids', authz.dealInventory.read, DealInventoryReadController.plotsByIds)
router.post('/release-requests/pending', authz.dealInventory.read, DealInventoryReadController.pendingReleaseRequests)
router.get('/leads/my-plot-ids', authz.dealInventory.read, DealInventoryReadController.myLeadPlotIds)
router.get('/leads/linked-to-plot', authz.dealInventory.read, DealInventoryReadController.linkedToPlot)
router.get('/project/:projectId/name', authz.dealInventory.read, DealInventoryReadController.projectName)
router.get('/block/:blockId/name', authz.dealInventory.read, DealInventoryReadController.blockName)

export default router
