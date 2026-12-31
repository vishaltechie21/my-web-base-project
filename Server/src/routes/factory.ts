/**
 * Factory module. Mounted at /api/factory.
 *
 * `:kind` is a list or paper from `config/factoryKinds.ts`, so a new kind needs
 * no new route. Literal paths come before `/:id`.
 */

import { Router } from 'express';
import { FactoryController, documentGuard, masterGuard } from '../controllers/factoryController.js';
import { authenticateJWT } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();
const { view, store, orders, wages, manage } = authz.factory;

router.use(authenticateJWT);

router.get('/setup', view, FactoryController.setup);
router.put('/settings', manage, FactoryController.saveSettings);
router.post('/suppliers', store, FactoryController.createSupplier);
router.post('/customers', orders, FactoryController.createCustomer);

router.get('/board', view, FactoryController.board);
router.get('/stock', view, FactoryController.listStock);
router.get('/stock/place/:id', store, FactoryController.placeStock);
router.get('/stock/:id', view, FactoryController.itemLedger);

router.post('/masters/material/import', store, FactoryController.importMaterials);
router.get('/masters/:kind', masterGuard.known, view, FactoryController.listMasters);
router.post('/masters/:kind', masterGuard.known, masterGuard.maySave, FactoryController.createMaster);
router.put('/masters/:kind/:id', masterGuard.known, masterGuard.maySave, FactoryController.updateMaster);

router.get('/wages', wages, FactoryController.openWages);

router.get('/documents/:kind', documentGuard.known, documentGuard.mayView, FactoryController.listDocuments);
router.post('/documents/:kind', documentGuard.known, documentGuard.maySave, FactoryController.createDocument);
router.get('/documents/:kind/:id', documentGuard.known, documentGuard.mayView, FactoryController.getDocument);
router.put('/documents/:kind/:id', documentGuard.known, documentGuard.maySave, FactoryController.updateDocument);
router.post('/documents/:kind/:id/cancel', documentGuard.known, manage, FactoryController.cancelDocument);

export default router;
