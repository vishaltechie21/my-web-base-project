import { Router } from 'express';
import { AssignmentRuleController } from '../controllers/assignmentRuleController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);

router.get('/:organizationId', authz.leads.assignmentRulesManage, AssignmentRuleController.getOrganizationRules);
router.post('/', authz.leads.assignmentRulesManage, AssignmentRuleController.createCustomRule);
router.put('/:id', authz.leads.assignmentRulesManage, AssignmentRuleController.updateRule);
router.delete('/:id', authz.leads.assignmentRulesManage, AssignmentRuleController.deleteRule);
router.post('/add-agent', authz.leads.assignmentRulesManage, AssignmentRuleController.addAgentToRule);
router.post('/remove-agent', authz.leads.assignmentRulesManage, AssignmentRuleController.removeAgentFromRule);
router.post('/initialize', authz.leads.assignmentRulesManage, AssignmentRuleController.initializeDefaultRules);
router.get('/performance/:managerId', authz.leads.assignmentRulesManage, AssignmentRuleController.getManagerPerformance);

export default router;
