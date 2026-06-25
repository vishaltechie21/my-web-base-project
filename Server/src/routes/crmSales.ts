import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { CrmSalesController } from '../controllers/crmSalesController.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', authz.crmSales.manage, CrmSalesController.create)
router.get('/lead/:leadId', authz.crmSales.view, CrmSalesController.getByLead)
router.get('/:id', authz.crmSales.view, CrmSalesController.getById)
router.put('/:id', authz.crmSales.manage, CrmSalesController.update)

export default router
