import { Router } from 'express';
import { AssignmentRuleController } from '../controllers/assignmentRuleController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/:organizationId', AssignmentRuleController.getOrganizationRules);
router.post('/', AssignmentRuleController.createCustomRule);
router.put('/:id', AssignmentRuleController.updateRule);
router.delete('/:id', AssignmentRuleController.deleteRule);
router.post('/add-agent', AssignmentRuleController.addAgentToRule);
router.post('/remove-agent', AssignmentRuleController.removeAgentFromRule);
router.post('/initialize', AssignmentRuleController.initializeDefaultRules);
router.get('/performance/:managerId', AssignmentRuleController.getManagerPerformance);

export default router;
