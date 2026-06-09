import { Router } from 'express';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { TimelineReadController } from '../controllers/timelineReadController.js';
import { TimelineWriteController } from '../controllers/timelineWriteController.js';

const router = Router();
router.use(extractUserFromHeaders);

// Read routes
router.get('/leads/:leadId', TimelineReadController.getLeadTimelineEvents);
router.get('/job-applications/:applicationId', TimelineReadController.getJobApplicationTimelineEvents);
router.get('/recruitment/:applicationId', TimelineReadController.getRecruitmentTimelineEvents);
// Write routes (Event management)
router.post('/events', TimelineWriteController.createEvent);
router.post('/auto-create', TimelineWriteController.autoCreateEvent);
router.patch('/events/:eventId', TimelineWriteController.updateEvent);
router.delete('/events/:eventId', TimelineWriteController.deleteEvent);
router.post('/leads/:leadId/expire-reopen-requests', TimelineWriteController.expireLeadReopenRequests);

// Note management
router.post('/events/:eventId/notes', TimelineWriteController.addNote);
router.patch('/notes/:noteId', TimelineWriteController.updateNote);
router.delete('/notes/:noteId', TimelineWriteController.deleteNote);

export default router;
