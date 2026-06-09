import { Router } from 'express';
import { LeadsController } from '../controllers/leadsController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authorize } from '../authorization/middleware/authorize.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

const viewLeads = authorize('leads', 'view');
const createLead = authorize('leads', 'create');
const updateLead = authorize('leads', 'update');
const deleteLead = authorize('leads', 'delete');
const exportLeads = authorize('leads', 'export');

// Special routes first to avoid catching :id
router.post('/import', viewLeads, LeadsController.importLeads);
router.post('/import/assign-rule', viewLeads, LeadsController.importAssignRule);
router.get('/lead-source-stats', viewLeads, LeadsController.getLeadStats);
router.get('/deal-source-stats', viewLeads, LeadsController.getDealStats);

router.get('/page-list', viewLeads, LeadsController.getPageList);
router.get('/metrics/total-count', viewLeads, LeadsController.getTotalLeadCount);
router.get('/metrics/status-counts', viewLeads, LeadsController.getStatusCounts);
router.get('/metrics/filtered-count', viewLeads, LeadsController.getFilteredCount);
router.get('/assignable-users', viewLeads, LeadsController.getAssignableUsersForLeads);
router.get('/context/agent', viewLeads, LeadsController.getAgentForLeadsView);
router.get('/context/manager-agent-ids', viewLeads, LeadsController.getManagerAgentIds);
router.get('/context/user-for-assignment', viewLeads, LeadsController.getUserForAssignment);
router.post('/check-duplicate-phones', viewLeads, LeadsController.checkDuplicatePhones);
router.post('/bulk-assign', updateLead, LeadsController.bulkAssign);
router.post('/bulk-delete', deleteLead, LeadsController.bulkDelete);
router.post('/assignment/assign-to-rule', updateLead, LeadsController.assignLeadToRule);
router.get('/assignment/has-rules', viewLeads, LeadsController.hasAssignmentRules);

router.post('/:id/convert-to-sale', updateLead, LeadsController.convertToSale);
router.get('/:id/plots', viewLeads, LeadsController.getLeadPlots);
router.put('/:id/release-hold', updateLead, LeadsController.releaseLeadHold);

// Export routes
router.get('/export/leads/:organizationId', exportLeads, LeadsController.getLeadsForExport);
router.get('/export/deals/:organizationId', exportLeads, LeadsController.getDealsForExport);
router.get('/export/has-leads/:organizationId', viewLeads, LeadsController.hasLeadsData);
router.get('/export/has-deals/:organizationId', viewLeads, LeadsController.hasDealsData);

// Standard CRUD
router.get('/', viewLeads, LeadsController.getLeads);
router.get('/:id', viewLeads, LeadsController.getLeadById);
router.post('/', createLead, LeadsController.createLead);
router.put('/:id', updateLead, LeadsController.updateLead);
router.delete('/:id', deleteLead, LeadsController.deleteLead);

export default router;
