import { Router } from 'express';
import { LeadsController } from '../controllers/leadsController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';

const router = Router();

// Apply auth middleware to all routes
router.use(extractUserFromHeaders);

// Special routes first to avoid catching :id
router.post('/import', LeadsController.importLeads);
router.get('/lead-source-stats', LeadsController.getLeadStats);
router.get('/deal-source-stats', LeadsController.getDealStats);
router.post('/:id/convert-to-sale', LeadsController.convertToSale);

// Standard CRUD
router.get('/', LeadsController.getLeads);
router.get('/:id', LeadsController.getLeadById);
router.post('/', LeadsController.createLead);
router.put('/:id', LeadsController.updateLead);
router.delete('/:id', LeadsController.deleteLead);

export default router;
