import { authorize, authorizeAny, authorizeProfileUpdate, authorizeTimelineCreate } from './middleware/authorize.js';

/** Patient data is never open to every signed-in user, whatever the auth mode. */
const hospital = (action: string) => authorize('hospital', action, { alwaysEnforce: true });
const hospitalAny = (...actions: string[]) =>
  authorizeAny(
    actions.map((action) => ({ module: 'hospital', action })),
    { alwaysEnforce: true }
  );

/** Stock, rates and wages are never open to every signed-in user either. */
const factory = (action: string) => authorize('factory', action, { alwaysEnforce: true });

/** Pre-built authorize middleware for Phase 2 route wiring. */
export const authz = {
  factory: {
    view: factory('view'),
    store: factory('store'),
    produce: factory('produce'),
    orders: factory('orders'),
    dispatch: factory('dispatch'),
    buying: factory('buying'),
    selling: factory('selling'),
    wages: factory('wages'),
    workers: factory('workers'),
    manage: factory('manage'),
  },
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
    updateProfile: authorizeProfileUpdate(),
    view: authorize('users', 'view'),
    delete: authorize('users', 'delete'),
    transfer: authorize('users', 'transfer'),
  },
  hrms: {
    employeesCreate: authorize('hrms', 'employees.create'),
    employeesView: authorize('hrms', 'employees.view'),
    employeesEdit: authorize('hrms', 'employees.edit'),
    createTimeline: authorizeTimelineCreate(),
    employeesDelete: authorize('hrms', 'employees.delete'),
    attendanceManage: authorize('hrms', 'attendance.manage'),
    leavesApprove: authorizeAny([
      { module: 'hrms', action: 'leaves.approve' },
      { module: 'hrms', action: 'leaves.receive_leave' },
      { module: 'hrms', action: 'leaves.accept' },
    ]),
    performanceManage: authorize('hrms', 'performance.manage'),
    documentsManage: authorize('hrms', 'documents.manage'),
    documentsView: authorizeAny([
      { module: 'hrms', action: 'documents.manage' },
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'attendance.manage' },
      { module: 'hrms', action: 'module' },
    ]),
    documentsCreate: authorizeAny([
      { module: 'hrms', action: 'documents.manage' },
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'attendance.manage' },
      { module: 'hrms', action: 'module' },
    ]),
    onboardingManage: authorize('hrms', 'onboarding.manage'),
    offboardingManage: authorize('hrms', 'offboarding.manage'),
    assetsView: authorizeAny([
      { module: 'hrms', action: 'assets.view' },
      { module: 'hrms', action: 'assets.manage' },
      { module: 'hrms', action: 'assets.assign' },
      { module: 'hrms', action: 'assets.reports.view' },
      { module: 'hrms', action: 'assets.configure' },
      { module: 'hrms', action: 'offboarding.manage' },
    ]),
    assetsManage: authorize('hrms', 'assets.manage'),
    assetsAssign: authorize('hrms', 'assets.assign'),
    assetsRequestsApprove: authorizeAny([
      { module: 'hrms', action: 'assets.requests.approve' },
      { module: 'hrms', action: 'assets.manage' },
    ]),
    assetsMaintenanceManage: authorizeAny([
      { module: 'hrms', action: 'assets.maintenance.manage' },
      { module: 'hrms', action: 'assets.manage' },
    ]),
    assetsAuditsManage: authorizeAny([
      { module: 'hrms', action: 'assets.audits.manage' },
      { module: 'hrms', action: 'assets.manage' },
    ]),
    assetsRecoveryManage: authorizeAny([
      { module: 'hrms', action: 'assets.recovery.manage' },
      { module: 'hrms', action: 'assets.manage' },
    ]),
    assetsReportsView: authorizeAny([
      { module: 'hrms', action: 'assets.reports.view' },
      { module: 'hrms', action: 'assets.view' },
      { module: 'hrms', action: 'assets.manage' },
    ]),
    assetsConfigure: authorize('hrms', 'assets.configure'),
    assetsDelete: authorize('hrms', 'assets.delete'),
    payrollConfigure: authorize('hrms', 'payroll.configure'),
    payrollManage: authorize('hrms', 'payroll.manage'),
    payrollView: authorize('hrms', 'payroll.view'),
    payrollGenerate: authorize('hrms', 'payroll.generate'),
    payrollApprove: authorize('hrms', 'payroll.approve'),
    recruitmentManage: authorize('hrms', 'recruitment.manage'),
    departmentsManage: authorize('hrms', 'departments.manage'),
    departmentsView: authorizeAny([
      { module: 'hrms', action: 'departments.manage' },
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'onboarding.manage' },
      { module: 'hrms', action: 'module' },
    ]),
    biometricConfigure: authorize('hrms', 'biometric.configure'),
    tasksManage: authorize('hrms', 'tasks.manage'),
    changeTeamPassword: authorizeAny([
      { module: 'hrms', action: 'onboarding.manage' },
      { module: 'hrms', action: 'employees.change_password' },
    ]),
  },
  units: {
    view: authorize('units', 'view'),
    dashboard: authorize('units', 'dashboard'),
    edit: authorize('units', 'edit'),
    export: authorize('units', 'export'),
    timelineManage: authorize('units', 'timeline.manage'),
    addProjects: authorize('units', 'add_projects'),
    editProjects: authorize('units', 'edit_projects'),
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
  subscriptions: {
    adminManage: authorize('users', 'view'),
    orgView: authorize('users', 'view'),
  },
  adminAnalytics: {
    view: authorizeAny([
      { module: 'leads', action: 'view' },
      { module: 'units', action: 'view' },
    ]),
  },
  timeline: {
    read: authorizeAny([
      { module: 'leads', action: 'view' },
      { module: 'deals', action: 'view' },
    ]),
    write: authorizeAny([
      { module: 'leads', action: 'update' },
      { module: 'deals', action: 'update' },
    ]),
  },
  projectAgents: {
    view: authorize('units', 'view'),
    manage: authorizeAny([
      { module: 'units', action: 'edit' },
      { module: 'users', action: 'transfer' },
    ]),
  },
  managerTeam: {
    leadsView: authorize('leads', 'view'),
    leadsAssign: authorize('leads', 'update'),
    teamView: authorizeAny([
      { module: 'users', action: 'view' },
      { module: 'users', action: 'team.module' },
    ]),
  },
  dealInventory: {
    read: authorizeAny([
      { module: 'deals', action: 'view' },
      { module: 'units', action: 'view' },
    ]),
  },
  /** Deal-stage project/unit reads: inventory users or anyone with deals access */
  dealStageInventory: {
    read: authorizeAny([
      { module: 'deals', action: 'view' },
      { module: 'units', action: 'view' },
    ]),
    /** Hold / sold / release during deal stages — deals or leads update, or inventory edit */
    write: authorizeAny([
      { module: 'deals', action: 'update' },
      { module: 'leads', action: 'update' },
      { module: 'units', action: 'edit' },
    ]),
  },
  crmSales: {
    view: authorize('deals', 'view'),
    manage: authorize('deals', 'update'),
  },
  hrmsEmployee: {
    /** Self-service + employee visibility (check-in, leave request, own profile widgets). */
    access: authorizeAny([
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'attendance.manage' },
      { module: 'hrms', action: 'module' },
    ]),
  },
  sessions: {
    view: authorize('sessions', 'view'),
    revoke: authorize('sessions', 'revoke'),
    reports: authorize('sessions', 'reports'),
  },
  integrations: {
    googleAdsView: authorize('integrations', 'google_ads.view'),
    googleAdsManage: authorize('integrations', 'google_ads.manage'),
    metaView: authorize('integrations', 'meta.view'),
    metaManage: authorize('integrations', 'meta.manage'),
    facebookView: authorize('integrations', 'facebook.view'),
    facebookManage: authorize('integrations', 'facebook.manage'),
  },
  notices: {
    view: authorizeAny([
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'attendance.manage' },
      { module: 'hrms', action: 'module' },
    ]),
    manage: authorize('hrms', 'performance.manage'),
  },
  supportTickets: {
    module: authorize('support_tickets', 'module'),
    view: authorize('support_tickets', 'view'),
    create: authorize('support_tickets', 'create'),
    resolve: authorize('support_tickets', 'resolve'),
  },
  feedback: {
    access: authorizeAny([
      { module: 'users', action: 'view' },
      { module: 'hrms', action: 'employees.view' },
      { module: 'hrms', action: 'module' },
    ]),
  },
  notifications: {
    self: authorize('users', 'view'),
    send: authorizeAny([
      { module: 'users', action: 'update' },
      { module: 'hrms', action: 'employees.edit' },
    ]),
  },
  hospital: {
    module: hospital('module'),
    dashboardView: hospital('dashboard.view'),

    patientsView: hospital('patients.view'),
    patientsCreate: hospital('patients.create'),
    patientsUpdate: hospital('patients.update'),
    patientsDelete: hospital('patients.delete'),
    patientsExport: hospital('patients.export'),
    // Any one of these opens the record; the controller then returns only the
    // sections the caller may see.
    patientsMedicalHistory: hospitalAny('patients.medical_history', 'patients.view'),

    appointmentsView: hospital('appointments.view'),
    appointmentsCreate: hospital('appointments.create'),
    appointmentsUpdate: hospital('appointments.update'),
    appointmentsCancel: hospital('appointments.cancel'),
    appointmentsExport: hospital('appointments.export'),

    doctorsView: hospital('doctors.view'),
    doctorsManage: hospital('doctors.manage'),
    doctorsSchedule: hospital('doctors.schedule'),

    staffManage: hospital('staff.manage'),

    departmentsView: hospital('departments.view'),
    departmentsManage: hospital('departments.manage'),

    prescriptionsView: hospital('prescriptions.view'),
    prescriptionsCreate: hospital('prescriptions.create'),
    prescriptionsUpdate: hospital('prescriptions.update'),

    labView: hospital('lab.view'),
    labOrder: hospital('lab.order'),
    labResult: hospital('lab.result'),
    labCatalog: hospital('lab.catalog'),
    labApprove: hospital('lab.approve'),

    pharmacyView: hospital('pharmacy.view'),
    // Names and stock only, for whoever writes the prescription.
    medicinesView: hospitalAny('pharmacy.view', 'prescriptions.create'),
    pharmacyCatalog: hospitalAny('pharmacy.view', 'pharmacy.dispense'),
    pharmacyManage: hospital('pharmacy.manage'),
    pharmacyDispense: hospital('pharmacy.dispense'),
    pharmacyStockAdjust: hospital('pharmacy.stock_adjust'),

    ipdView: hospital('ipd.view'),
    ipdManage: hospital('ipd.manage'),
    ipdAdmit: hospital('ipd.admit'),
    ipdTransfer: hospital('ipd.transfer'),
    ipdDischarge: hospital('ipd.discharge'),

    billingView: hospital('billing.view'),
    billingCreate: hospital('billing.create'),
    billingUpdate: hospital('billing.update'),
    billingCancel: hospital('billing.cancel'),
    billingCollectPayment: hospital('billing.collect_payment'),
    billingRefund: hospital('billing.refund'),
    billingExport: hospital('billing.export'),
  },
  accounts: {
    module: authorize('accounts', 'module'),
    dashboardView: authorize('accounts', 'dashboard.view'),
    ledgersView: authorize('accounts', 'ledgers.view'),
    ledgersManage: authorize('accounts', 'ledgers.manage'),
    vouchersView: authorize('accounts', 'vouchers.view'),
    vouchersCreate: authorize('accounts', 'vouchers.create'),
    vouchersCancel: authorize('accounts', 'vouchers.cancel'),
    reportsView: authorize('accounts', 'reports.view'),
    integrationsView: authorize('accounts', 'integrations.view'),
    integrationsManage: authorize('accounts', 'integrations.manage'),
  },
};

