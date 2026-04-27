import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { QuotationsController } from '../controllers/quotationsController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', QuotationsController.create)
router.get('/lead/:leadId', QuotationsController.listByLead)
router.get('/:id', QuotationsController.getById)
router.put('/:id', QuotationsController.update)
router.delete('/:quotationId/items/plot/:plotId', QuotationsController.removeItem)
router.post('/:quotationId/items/remove-by-plots', QuotationsController.removeItemsByPlotIds)
router.post('/check-expiry/:leadId', QuotationsController.checkExpiry)
router.post('/check-all-expiry', QuotationsController.checkAllExpiry)

export default router
