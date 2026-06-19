import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { CallingReadController } from '../controllers/callingReadController.js'
import { authz } from '../authorization/routeAuthorizers.js'

const router = Router()
router.use(extractUserFromHeaders)

router.get(
  '/platforms',
  authz.dealStageInventory.read,
  CallingReadController.getActivePlatforms
)

export default router
