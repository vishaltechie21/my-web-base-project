import { Router } from 'express';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { TimelineReadController } from '../controllers/timelineReadController.js';
import { TimelineWriteController } from '../controllers/timelineWriteController.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
router.use(extractUserFromHeaders);

const readTimeline = authz.timeline.read;
const writeTimeline = authz.timeline.write;

// Read routes
router.get('/leads/:leadId', readTimeline, TimelineReadController.getLeadTimelineEvents);
router.get('/job-applications/:applicationId', authz.hrms.recruitmentManage, TimelineReadController.getJobApplicationTimelineEvents);
router.get('/recruitment/:applicationId', authz.hrms.recruitmentManage, TimelineReadController.getRecruitmentTimelineEvents);

// Write routes (Event management)
router.post('/events', writeTimeline, TimelineWriteController.createEvent);
router.post('/auto-create', writeTimeline, TimelineWriteController.autoCreateEvent);
router.patch('/events/:eventId', writeTimeline, TimelineWriteController.updateEvent);
router.delete('/events/:eventId', writeTimeline, TimelineWriteController.deleteEvent);
router.post('/leads/:leadId/expire-reopen-requests', writeTimeline, TimelineWriteController.expireLeadReopenRequests);

// Note management
router.post('/events/:eventId/notes', writeTimeline, TimelineWriteController.addNote);
router.patch('/notes/:noteId', writeTimeline, TimelineWriteController.updateNote);
router.delete('/notes/:noteId', writeTimeline, TimelineWriteController.deleteNote);

export default router;
