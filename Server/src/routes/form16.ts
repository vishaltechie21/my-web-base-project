import { Router, type NextFunction, type Response } from 'express';
import { authenticateJWT, type CustomRequest } from '../middleware/auth.js';
import { authorizeAny } from '../authorization/middleware/authorize.js';
import { Form16Controller } from '../controllers/form16Controller.js';

/** Mount path: /api/form16 */
const router = Router();

/** The same people the payroll screens are open to: HR, or a payroll permission. */
function payroll(...actions: string[]) {
  const byPermission = authorizeAny(
    actions.map((action) => ({ module: 'hrms', action: `payroll.${action}` })),
    { alwaysEnforce: true }
  );
  return (req: CustomRequest, res: Response, next: NextFunction) =>
    ['administrator', 'organization', 'hr'].includes(req.userRole ?? '') ? next() : byPermission(req, res, next);
}
const canPrepare = payroll('manage', 'generate', 'approve');
const canView = payroll('view', 'manage', 'generate', 'approve', 'configure');

router.use(authenticateJWT);

// Self-service: only the caller's own, and only once issued.
router.get('/mine', Form16Controller.mine);

router.get('/employer', canView, Form16Controller.employer);
router.put('/employer', canPrepare, Form16Controller.saveEmployer);
router.get('/', canView, Form16Controller.register);
router.get('/:employeeId', canView, Form16Controller.detail);
router.put('/:employeeId', canPrepare, Form16Controller.save);
router.post('/:employeeId/withdraw', canPrepare, Form16Controller.withdraw);

export default router;
