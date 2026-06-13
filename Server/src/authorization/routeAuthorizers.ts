import { authorize, authorizeAny } from './middleware/authorize.js';

/** Pre-built authorize middleware for Phase 2 route wiring. */
export const authz = {
  leads: {
    view: authorize('leads', 'view'),
    create: authorize('leads', 'create'),
    update: authorize('leads', 'update'),
    delete: authorize('leads', 'delete'),
    export: authorize('leads', 'export'),
    profileView: authorize('leads', 'profile.view'),
    assignmentRulesManage: authorize('leads', 'assignment_rules.manage'),
  },
  deals: {
    view: authorize('deals', 'view'),
    update: authorize('deals', 'update'),
    delete: authorize('deals', 'delete'),
    export: authorize('deals', 'export'),
  },
  tasks: {
    view: authorize('tasks', 'view'),
    create: authorize('tasks', 'create'),
    update: authorize('tasks', 'update'),
    delete: authorize('tasks', 'delete'),
    export: authorize('tasks', 'export'),
  },
  calling: {
    historyView: authorize('calling', 'history.view'),
    deskView: authorize('calling', 'desk.view'),
    export: authorize('calling', 'export'),
  },
  users: {
    addManagers: authorize('users', 'add_managers'),
    addAgents: authorize('users', 'add_agents'),
    create: authorize('users', 'create'),
    update: authorize('users', 'update'),
    view: authorize('users', 'view'),
    delete: authorize('users', 'delete'),
    transfer: authorize('users', 'transfer'),
  },
  hrms: {
    employeesCreate: authorize('hrms', 'employees.create'),
    employeesView: authorize('hrms', 'employees.view'),
    employeesEdit: authorize('hrms', 'employees.edit'),
    employeesDelete: authorize('hrms', 'employees.delete'),
    attendanceManage: authorize('hrms', 'attendance.manage'),
    leavesApprove: authorize('hrms', 'leaves.approve'),
    performanceManage: authorize('hrms', 'performance.manage'),
    documentsManage: authorize('hrms', 'documents.manage'),
    onboardingManage: authorize('hrms', 'onboarding.manage'),
    offboardingManage: authorize('hrms', 'offboarding.manage'),
    payrollConfigure: authorize('hrms', 'payroll.configure'),
    payrollManage: authorize('hrms', 'payroll.manage'),
    payrollView: authorize('hrms', 'payroll.view'),
    payrollGenerate: authorize('hrms', 'payroll.generate'),
    payrollApprove: authorize('hrms', 'payroll.approve'),
    recruitmentManage: authorize('hrms', 'recruitment.manage'),
    departmentsManage: authorize('hrms', 'departments.manage'),
    biometricConfigure: authorize('hrms', 'biometric.configure'),
    tasksManage: authorize('hrms', 'tasks.manage'),
  },
  units: {
    view: authorize('units', 'view'),
    edit: authorize('units', 'edit'),
    export: authorize('units', 'export'),
    timelineManage: authorize('units', 'timeline.manage'),
    addProjects: authorize('units', 'add_projects'),
  },
  crm: {
    dashboard: authorizeAny([
      { module: 'leads', action: 'view' },
      { module: 'deals', action: 'view' },
      { module: 'tasks', action: 'view' },
      { module: 'calling', action: 'history.view' },
      { module: 'units', action: 'view' },
    ]),
  },
  quotations: {
    view: authorizeAny([
      { module: 'deals', action: 'view' },
      { module: 'leads', action: 'view' },
    ]),
    manage: authorizeAny([
      { module: 'deals', action: 'update' },
      { module: 'leads', action: 'update' },
    ]),
  },
  filters: {
    view: authorizeAny([
      { module: 'leads', action: 'view' },
      { module: 'deals', action: 'view' },
    ]),
  },
  hrmsDashboard: {
    view: authorizeAny([
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'attendance.manage' },
    ]),
  },
  unitRelease: {
    view: authorize('deals', 'view'),
    manage: authorize('deals', 'update'),
  },
  orgLeadStatus: {
    view: authorize('leads', 'view'),
    manage: authorize('leads', 'update'),
  },
  upload: {
    file: authorizeAny([
      { module: 'hrms', action: 'documents.manage' },
      { module: 'leads', action: 'update' },
      { module: 'users', action: 'view' },
    ]),
  },
  payments: {
    authenticated: authorize('users', 'view'),
  },
  adminAnalytics: {
    view: authorizeAny([
      { module: 'leads', action: 'view' },
      { module: 'units', action: 'view' },
    ]),
  },
};
