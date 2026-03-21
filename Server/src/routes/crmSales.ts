import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { CrmSalesController } from '../controllers/crmSalesController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', CrmSalesController.create)
router.get('/lead/:leadId', CrmSalesController.getByLead)
router.get('/:id', CrmSalesController.getById)
router.put('/:id', CrmSalesController.update)

export default router
