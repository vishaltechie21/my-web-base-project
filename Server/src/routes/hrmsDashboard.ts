import { Router } from 'express';
import { HrmsDashboardController } from '../controllers/hrmsDashboardController.js';
import { extractUserFromHeaders } from '../middleware/auth.js';
import { authz } from '../authorization/routeAuthorizers.js';

const router = Router();

router.use(extractUserFromHeaders);
router.use(authz.hrmsDashboard.view);

router.get('/org', HrmsDashboardController.getOrganizationDashboard);
router.get('/hr', HrmsDashboardController.getHrDashboard);
router.get('/manager', HrmsDashboardController.getManagerDashboard);
router.get('/agent', HrmsDashboardController.getAgentDashboard);

router.get('/birthdays', HrmsDashboardController.getUpcomingBirthdays);
router.get('/employee-performance', HrmsDashboardController.getEmployeePerformance);
router.get('/attendance-summary', HrmsDashboardController.getAttendanceSummaryWidget);
router.get('/hr-assigned-employees', HrmsDashboardController.getHrAssignedEmployees);
router.get('/manager-team', HrmsDashboardController.getManagerTeam);
router.get('/workspace-summary', HrmsDashboardController.getWorkspaceSummary);

export default router;
