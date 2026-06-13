import { Router } from 'express';
import { ProjectAgentController } from '../controllers/projectAgentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/project/:projectId', authz.projectAgents.view, ProjectAgentController.getProjectAgents);
router.get('/project/:projectId/details', authz.projectAgents.view, ProjectAgentController.getProjectAgentsWithDetails);
router.get('/agent/:agentId', authz.projectAgents.view, ProjectAgentController.getAgentProjects);
router.get('/agent/:agentId/protected', authz.projectAgents.view, ProjectAgentController.isAgentProtected);

router.post('/assign', authz.projectAgents.manage, ProjectAgentController.assignAgentToProject);
router.post('/assign-bulk', authz.projectAgents.manage, ProjectAgentController.assignAgentsToProject);
router.post('/remove', authz.projectAgents.manage, ProjectAgentController.removeAgentFromProject);
router.post('/sync-from-rule', authz.projectAgents.manage, ProjectAgentController.syncAgentsFromRule);

export default router;
