import { Router } from 'express'
import { FilterOptionsController } from '../controllers/filterOptionsController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'

const router = Router()
router.use(extractUserFromHeaders)
router.get('/', FilterOptionsController.getAll)

export default router
