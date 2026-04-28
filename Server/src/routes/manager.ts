import { Router } from 'express';
import { ManagerController } from '../controllers/managerController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/leads/assigned', ManagerController.getAssignedLeads);
router.get('/leads/unassigned', ManagerController.getUnassignedLeads);
router.post('/leads/assign', ManagerController.assignLeadToAgent);

router.get('/team/members', ManagerController.getTeamMembers);
router.get('/team/performance', ManagerController.getTeamPerformanceMetrics);
router.get('/agent/:agentId/performance', ManagerController.getAgentPerformance);
router.post('/agent/toggle-status', ManagerController.toggleAgentStatus);

export default router;
