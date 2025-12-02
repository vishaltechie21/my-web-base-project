import { Router } from 'express'
import { OffboardingController } from '../controllers/offboardingController.js'
import { extractUserFromHeaders } from '../middleware/auth.js'

const router = Router()

router.use(extractUserFromHeaders)

router.post('/create', OffboardingController.create)
router.post('/start', OffboardingController.start)
router.post('/complete-item', OffboardingController.completeChecklistItem)
router.post('/finalize', OffboardingController.finalize)
router.post('/reject', OffboardingController.reject)

router.get('/list', OffboardingController.list)
router.get('/my', OffboardingController.getMyOffboarding)
router.get('/:id', OffboardingController.getById)

export default router


