import { Router } from 'express';
import { WorkingDayPlanController } from '../controllers/workingDayPlanController.js';

const router = Router();

router.get('/api/working-day-plans/:organizationId', WorkingDayPlanController.getPlans);
router.get('/api/working-day-plans/plan/:id', WorkingDayPlanController.getPlanById);
router.post('/api/working-day-plans', WorkingDayPlanController.createPlan);
router.put('/api/working-day-plans/:id', WorkingDayPlanController.updatePlan);
router.delete('/api/working-day-plans/:id', WorkingDayPlanController.deletePlan);
router.post('/api/working-day-plans/assign', WorkingDayPlanController.assignPlan);
router.get('/api/working-day-plans/count/:id', WorkingDayPlanController.getEmployeeCount);

export default router;
