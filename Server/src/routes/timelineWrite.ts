import { Router } from 'express'
import { extractUserFromHeaders } from '../middleware/auth.js'
import { TimelineWriteController } from '../controllers/timelineWriteController.js'

const router = Router()
router.use(extractUserFromHeaders)

router.post('/events', TimelineWriteController.createEvent)
router.patch('/events/:eventId', TimelineWriteController.updateEvent)
router.post('/leads/:leadId/expire-reopen-requests', TimelineWriteController.expireLeadReopenRequests)
router.post('/events/:eventId/notes', TimelineWriteController.addNote)

export default router
