/**
 * CRM Domain Routes
 * Core sales and lead management
 */

import { Router } from 'express';
import usersRouter from '../users.js';
import websiteLeadRouter from '../websiteLead.js';
import websiteManagementRouter from '../websiteManagement.js';
import propertiesRouter from '../properties.js';
import housingRouter from '../housing.js';
import feedbackRouter from '../feedback.js';
import leadsRouter from '../leads.js';


const router = Router();

// Mount domain routes
router.use('/users', usersRouter);
router.use('/website-leads', websiteLeadRouter);
router.use('/websites', websiteManagementRouter);
router.use('/properties', propertiesRouter);
router.use('/housing', housingRouter);
router.use('/feedback', feedbackRouter);
router.use('/leads', leadsRouter);


export default router;
