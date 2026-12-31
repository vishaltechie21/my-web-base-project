/**
 * Factory module. Mounted at /api/factory.
 *
 * `:kind` is a list or paper from `config/factoryKinds.ts`, so a new kind needs
 * no new route. Literal paths come before `/:id`.
 */

import { Router } from 'express';
import { FactoryController, documentGuard, masterGuard, reportGuard } from '../controllers/factoryController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { FACTORY_STAFF } from '../authorization/factoryStaffRoles.js';
import { authz } from '../authorization/routeAuthorizers.js';
import { ModuleStaffService } from '../services/moduleStaffService.js';
import { createStaffRouter } from './moduleStaff.js';

const router = Router();
const { view, store, dispatch, wages, buying, selling, manage } = authz.factory;

router.use(authenticateJWT);

router.get('/setup', view, FactoryController.setup);
router.put('/settings', manage, FactoryController.saveSettings);
router.use('/staff', manage, createStaffRouter(new ModuleStaffService(FACTORY_STAFF)));
router.post('/suppliers', store, FactoryController.createSupplier);
router.put('/suppliers/:id', buying, FactoryController.updateSupplier);
router.post('/customers', selling, FactoryController.createCustomer);
router.put('/customers/:id', selling, FactoryController.updateCustomer);

router.get('/board', view, FactoryController.board);
router.get('/stock', view, FactoryController.listStock);
router.get('/stock/place/:id', view, FactoryController.placeStock);
router.get('/stock/:id', view, FactoryController.itemLedger);

router.post('/masters/material/import', store, FactoryController.importMaterials);
router.get('/masters/:kind', masterGuard.known, view, FactoryController.listMasters);
router.post('/masters/:kind', masterGuard.known, masterGuard.maySave, FactoryController.createMaster);
router.put('/masters/:kind/:id', masterGuard.known, masterGuard.maySave, FactoryController.updateMaster);

router.get('/wages', wages, FactoryController.openWages);
router.get('/reports/:kind', reportGuard.known, reportGuard.maySave, FactoryController.report);

router.get('/documents/:kind', documentGuard.known, documentGuard.mayView, FactoryController.listDocuments);
router.post('/documents/:kind', documentGuard.known, documentGuard.maySave, FactoryController.createDocument);
router.get('/documents/:kind/:id', documentGuard.known, documentGuard.mayView, FactoryController.getDocument);
router.put('/documents/:kind/:id', documentGuard.known, documentGuard.maySave, FactoryController.updateDocument);
router.post('/documents/:kind/:id/cancel', documentGuard.known, manage, FactoryController.cancelDocument);
router.get('/documents/:kind/:id/labels', documentGuard.known, documentGuard.mayView, FactoryController.labelDetails);
// A bill is a step after the goods have moved, with a permission of its own.
router.get('/documents/:kind/:id/bill', documentGuard.known, dispatch, FactoryController.previewBill);
router.post('/documents/:kind/:id/bill', documentGuard.known, dispatch, FactoryController.postBill);
router.post('/documents/:kind/:id/bill/cancel', documentGuard.known, manage, FactoryController.cancelBill);

export default router;
