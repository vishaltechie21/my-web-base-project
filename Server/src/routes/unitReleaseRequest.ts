import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { UnitReleaseRequestController } from '../controllers/unitReleaseRequestController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/', UnitReleaseRequestController.createReleaseRequest)

export default router
