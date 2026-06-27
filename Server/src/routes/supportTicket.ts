import { Router } from 'express';
import { SupportTicketController } from '../controllers/supportTicketController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

// Routes that don't require any special permission (all users can see their own tickets)
router.get('/my-tickets', SupportTicketController.getMyTickets);
router.get('/counts', SupportTicketController.getTicketCounts);
router.get('/:ticketId', SupportTicketController.getTicketById);
router.post('/:ticketId/messages', SupportTicketController.addMessage);

// Routes that require specific permissions
router.get('/eligible-recipients', authz.supportTickets.view, SupportTicketController.getEligibleRecipients);
router.post('/', authz.supportTickets.create, SupportTicketController.createTicket);
router.patch('/:ticketId/status', authz.supportTickets.resolve, SupportTicketController.updateTicketStatus);

export default router;
