import { Router } from 'express';
import { createStaffController } from '../controllers/moduleStaffController.js';
import type { ModuleStaffService } from '../services/moduleStaffService.js';

/** Staff logins of one module. The caller puts sign-in and permission checks in front. */
export function createStaffRouter(service: ModuleStaffService): Router {
  const router = Router();
  const controller = createStaffController(service);

  router.get('/roles', controller.roles);
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.put('/:id', controller.update);
  router.post('/:id/password', controller.resetPassword);

  return router;
}
