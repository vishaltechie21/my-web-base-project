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

// Checklist routes
router.get('/checklists/:organizationId', OffboardingController.getChecklists);
router.post('/checklists', OffboardingController.createChecklist);
router.put('/checklists/:id', OffboardingController.updateChecklist);
router.delete('/checklists/:id', OffboardingController.deleteChecklist);
router.patch('/checklists/:id/default', OffboardingController.setDefaultChecklist);

export default router

