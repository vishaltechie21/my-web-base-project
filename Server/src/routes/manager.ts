import { Router } from 'express';
import { ManagerController } from '../controllers/managerController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/leads/assigned', authz.managerTeam.leadsView, ManagerController.getAssignedLeads);
router.get('/leads/unassigned', authz.managerTeam.leadsView, ManagerController.getUnassignedLeads);
router.post('/leads/assign', authz.managerTeam.leadsAssign, ManagerController.assignLeadToAgent);

router.get('/team/members', authz.managerTeam.teamView, ManagerController.getTeamMembers);
router.get('/team/performance', authz.managerTeam.teamView, ManagerController.getTeamPerformanceMetrics);
router.get('/agent/:agentId/performance', authz.managerTeam.teamView, ManagerController.getAgentPerformance);
router.post('/agent/toggle-status', authz.users.update, ManagerController.toggleAgentStatus);

export default router;
