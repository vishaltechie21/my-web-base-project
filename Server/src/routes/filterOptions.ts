import { Router } from 'express'
import { FilterOptionsController } from '../controllers/filterOptionsController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()
router.use(extractUserFromHeaders)
router.get('/', authz.filters.view, FilterOptionsController.getAll)

export default router
