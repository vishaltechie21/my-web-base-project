import { Router } from 'express';
import { LeadsController } from '../controllers/leadsController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

// Special routes first to avoid catching :id
router.post('/import', LeadsController.importLeads);
router.post('/import/assign-rule', LeadsController.importAssignRule);
router.get('/lead-source-stats', LeadsController.getLeadStats);
router.get('/deal-source-stats', LeadsController.getDealStats);

router.get('/page-list', LeadsController.getPageList);
router.get('/metrics/total-count', LeadsController.getTotalLeadCount);
router.get('/metrics/status-counts', LeadsController.getStatusCounts);
router.get('/metrics/filtered-count', LeadsController.getFilteredCount);
router.get('/assignable-users', LeadsController.getAssignableUsersForLeads);
router.get('/context/agent', LeadsController.getAgentForLeadsView);
router.get('/context/manager-agent-ids', LeadsController.getManagerAgentIds);
router.get('/context/user-for-assignment', LeadsController.getUserForAssignment);
router.post('/check-duplicate-phones', LeadsController.checkDuplicatePhones);
router.post('/bulk-assign', LeadsController.bulkAssign);
router.post('/bulk-delete', LeadsController.bulkDelete);
router.post('/assignment/assign-to-rule', LeadsController.assignLeadToRule);
router.get('/assignment/has-rules', LeadsController.hasAssignmentRules);

router.post('/:id/convert-to-sale', LeadsController.convertToSale);
router.get('/:id/plots', LeadsController.getLeadPlots);
router.put('/:id/release-hold', LeadsController.releaseLeadHold);

// Export routes
router.get('/export/leads/:organizationId', extractUserFromHeaders, LeadsController.getLeadsForExport);
router.get('/export/deals/:organizationId', extractUserFromHeaders, LeadsController.getDealsForExport);
router.get('/export/has-leads/:organizationId', extractUserFromHeaders, LeadsController.hasLeadsData);
router.get('/export/has-deals/:organizationId', extractUserFromHeaders, LeadsController.hasDealsData);

// Standard CRUD
router.get('/', LeadsController.getLeads);
router.get('/:id', LeadsController.getLeadById);
router.post('/', LeadsController.createLead);
router.put('/:id', LeadsController.updateLead);
router.delete('/:id', LeadsController.deleteLead);

export default router;
