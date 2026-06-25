import { Router } from 'express';
import { FeedbackController } from '../controllers/feedbackController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);
router.use(authz.feedback.access);

router.post('/', FeedbackController.createFeedback);
router.get('/', FeedbackController.getFeedbackList);
router.get('/:id', FeedbackController.getFeedbackDetails);
router.post('/message', FeedbackController.sendMessage);
router.patch('/:id/status', FeedbackController.updateStatus);
router.delete('/:id', FeedbackController.deleteFeedback);

export default router;
