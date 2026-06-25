import { Router } from 'express';
import { SupportTicketController } from '../controllers/supportTicketController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/eligible-recipients', SupportTicketController.getEligibleRecipients);
router.get('/my-tickets', SupportTicketController.getMyTickets);
router.get('/counts', SupportTicketController.getTicketCounts);
router.get('/:ticketId', SupportTicketController.getTicketById);
router.post('/', SupportTicketController.createTicket);
router.post('/:ticketId/messages', SupportTicketController.addMessage);
router.patch('/:ticketId/status', SupportTicketController.updateTicketStatus);

export default router;
