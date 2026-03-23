/**
 * HRMS (Human Resource Management System) Domain
 * Employee management, payroll, biometrics, performance
 */

import { Router } from 'express';
import payrollRouter from '../payroll.js';
import biometricRouter from '../biometric.js';
import hrRouter from '../hr.js';
import hrmsDashboardRouter from '../hrmsDashboard.js';
import performanceRouter from '../performance.js';
import onboardingRouter from '../onboarding.js';
import offboardingRouter from '../offboarding.js';

const router = Router();

// HR Management
router.use('/employees', hrRouter);
router.use('/payroll', payrollRouter);
router.use('/biometric', biometricRouter);
router.use('/performance', performanceRouter);

// Employee Lifecycle
router.use('/onboarding', onboardingRouter);
router.use('/offboarding', offboardingRouter);

// Dashboards & Analytics
router.use('/dashboard', hrmsDashboardRouter);

export default router;
