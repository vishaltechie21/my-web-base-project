import { Router } from 'express';
import { ProjectAgentController } from '../controllers/projectAgentController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();
router.use(extractUserFromHeaders);

router.get('/project/:projectId', ProjectAgentController.getProjectAgents);
router.get('/project/:projectId/details', ProjectAgentController.getProjectAgentsWithDetails);
router.get('/agent/:agentId', ProjectAgentController.getAgentProjects);
router.get('/agent/:agentId/protected', ProjectAgentController.isAgentProtected);

router.post('/assign', ProjectAgentController.assignAgentToProject);
router.post('/assign-bulk', ProjectAgentController.assignAgentsToProject);
router.post('/remove', ProjectAgentController.removeAgentFromProject);
router.post('/sync-from-rule', ProjectAgentController.syncAgentsFromRule);

export default router;
