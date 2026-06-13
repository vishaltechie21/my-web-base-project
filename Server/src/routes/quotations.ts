import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { authz } from '../authorization/routeAuthorizers.js'
import { QuotationsController } from '../controllers/quotationsController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', authz.quotations.manage, QuotationsController.create)
router.get('/lead/:leadId', authz.quotations.view, QuotationsController.listByLead)
router.get('/:id', authz.quotations.view, QuotationsController.getById)
router.put('/:id', authz.quotations.manage, QuotationsController.update)
router.delete('/:quotationId/items/plot/:plotId', authz.quotations.manage, QuotationsController.removeItem)
router.post('/:quotationId/items/remove-by-plots', authz.quotations.manage, QuotationsController.removeItemsByPlotIds)
router.post('/check-expiry/:leadId', authz.quotations.view, QuotationsController.checkExpiry)
router.post('/check-all-expiry', authz.quotations.manage, QuotationsController.checkAllExpiry)

export default router
