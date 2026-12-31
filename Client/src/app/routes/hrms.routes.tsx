import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Loader from '@shared/components/Loader';
import { AuthorizedRoute } from './guards/AuthorizedRoute';
import { HrmsModuleGuard } from './guards/HrmsModuleGuard';

const HrmsReportsPage = lazy(() => import('@hrms/reports/HrmsReportsPage'));
const HrmsProfileSettings = lazy(() => import('@hrms/profile/pages/ProfileSettings'));
const HrmsTutorialsPage = lazy(() => import('@hrms/tutorials/pages/HrmsTutorialsPage'));
const HRMSDashboard = lazy(() => import('@hrms/dashboard/pages/DashboardRouter'));
const Employees = lazy(() => import('@hrms/employees/pages/Employees'));
const EmployeeProfile = lazy(() => import('@hrms/employees/pages/EmployeeProfile'));
const Attendance = lazy(() => import('@hrms/attendance/pages/Attendance'));
const Leaves = lazy(() => import('@hrms/leaves/pages/Leaves'));
const Performance = lazy(() => import('@hrms/performance/pages/Performance'));
const Documents = lazy(() => import('@hrms/documents/pages/EmployeeDocuments'));
const ManageDocuments = lazy(() => import('@hrms/documents/pages/ManageDocuments'));
const TeamDocuments = lazy(() => import('@hrms/documents/pages/TeamDocuments'));
const Tasks = lazy(() => import('@hrms/tasks/pages/Tasks'));
const Onboarding = lazy(() => import('@hrms/onboarding/pages/Onboarding'));
const CreateOnboarding = lazy(() => import('@hrms/onboarding/pages/CreateOnboarding'));
const OnboardingDetail = lazy(() => import('@hrms/onboarding/pages/OnboardingDetail'));
const OnboardingChecklists = lazy(() => import('@hrms/onboarding/pages/OnboardingChecklists'));
const Offboarding = lazy(() => import('@hrms/offboarding/pages/Offboarding'));
const CreateOffboarding = lazy(() => import('@hrms/offboarding/pages/CreateOffboarding'));
const OffboardingChecklists = lazy(() => import('@hrms/offboarding/pages/OffboardingChecklists'));
const JobApplicationsDashboard = lazy(() => import('@hrms/recruitment/pages/JobApplicationsDashboard'));
const JobApplicationDetail = lazy(() => import('@hrms/recruitment/pages/JobApplicationDetail'));
const RecruitmentDashboard = lazy(() => import('@hrms/recruitment/pages/RecruitmentDashboard'));
const RecruitmentDetail = lazy(() => import('@hrms/recruitment/pages/RecruitmentDetail'));
const CreateApplication = lazy(() => import('@hrms/recruitment/pages/CreateApplication'));
const OffboardingDetail = lazy(() => import('@hrms/offboarding/pages/OffboardingDetail'));
const MyOffboardingStatus = lazy(() => import('@hrms/offboarding/pages/MyOffboardingStatus'));
const BiometricIntegration = lazy(() => import('@hrms/attendance/pages/BiometricIntegration'));
const MyPerformance = lazy(() => import('@hrms/performance/pages/MyPerformance'));
const EmployeePerformancePage = lazy(() => import('@hrms/performance/pages/EmployeePerformancePage'));
const OrganizationAnalytics = lazy(() => import('@hrms/performance/pages/OrganizationAnalytics'));
const TeamPerformance = lazy(() => import('@hrms/performance/pages/TeamPerformance'));
const HrEmployees = lazy(() => import('@hrms/employees/pages/HrEmployees'));
const ManageNotices = lazy(() => import('@hrms/notices/pages/ManageNotices'));
const ManualAttendance = lazy(() => import('@hrms/attendance/pages/ManualAttendance'));
const WorkingShifts = lazy(() => import('@hrms/attendance/pages/WorkingShifts'));
const EmployeeAttendanceDetail = lazy(() => import('@hrms/attendance/pages/EmployeeAttendanceDetail'));
const TodayAttendanceManagement = lazy(() => import('@hrms/attendance/pages/TodayAttendanceManagement'));
const LeaveApply = lazy(() => import('@hrms/leaves/pages/LeaveApply'));
const LeaveBalance = lazy(() => import('@hrms/leaves/pages/LeaveBalance'));
const TeamLeaves = lazy(() => import('@hrms/leaves/pages/TeamLeaves'));
const LeaveCalendarPage = lazy(() => import('@hrms/leaves/pages/LeaveCalendarPage'));
const LeaveTypesPage = lazy(() => import('@hrms/leaves/pages/LeaveTypesPage'));
const HolidaysPage = lazy(() => import('@hrms/leaves/pages/HolidaysPage'));
const AppraisalDashboard = lazy(() => import('@hrms/performance/pages/AppraisalDashboard'));
const EmployeeAppraisalView = lazy(() => import('@hrms/performance/pages/EmployeeAppraisalView'));
const CreateNotice = lazy(() => import('@hrms/notices/pages/CreateNotice'));
const Departments = lazy(() => import('@hrms/departments/pages/Departments'));
const NativePayrollDashboard = lazy(() => import('@hrms/payroll/pages/NativePayrollDashboard'));
const PayrollMonthlyRunPage = lazy(() => import('@hrms/payroll/pages/PayrollMonthlyRunPage'));
const EmployeeSalaryPage = lazy(() => import('@hrms/payroll/pages/EmployeeSalaryPage'));
const PayrollPayslipsPage = lazy(() => import('@hrms/payroll/pages/PayrollPayslipsPage'));
const PayrollForm16Page = lazy(() => import('@hrms/payroll/pages/PayrollForm16Page'));
const PayrollReportsPage = lazy(() => import('@hrms/payroll/pages/PayrollReportsPage'));
const SalarySetupPage = lazy(() => import('@hrms/payroll/pages/SalarySetupPage'));
const PayrollSettingsPage = lazy(() => import('@hrms/payroll/pages/PayrollSettingsPage'));
const MySalary = lazy(() => import('@hrms/payroll/pages/MySalary'));

// Admin Portal Setup Area
const PortalSetupLayout = lazy(() => import('@hrms/portal/components/PortalSetupLayout'));
const PortalAdminGuard = lazy(() => import('@hrms/portal/guards/PortalAdminGuard'));
const PortalGeneralBranding = lazy(() => import('@hrms/portal/pages/PortalGeneralBranding'));
const PortalModulesAccess = lazy(() => import('@hrms/portal/pages/PortalModulesAccess'));
const PortalProfileWorkflows = lazy(() => import('@hrms/portal/pages/PortalProfileWorkflows'));
const PortalAnnouncementsPolicies = lazy(() => import('@hrms/portal/pages/PortalAnnouncementsPolicies'));
const PortalHelpdeskNotifications = lazy(() => import('@hrms/portal/pages/PortalHelpdeskNotifications'));
const PortalDashboardCalendar = lazy(() => import('@hrms/portal/pages/PortalDashboardCalendar'));
const PortalAuditLog = lazy(() => import('@hrms/portal/pages/PortalAuditLog'));

// Employee Self-Service Area
const SelfServiceLayout = lazy(() => import('@hrms/self-service/components/SelfServiceLayout'));
const MyHome = lazy(() => import('@hrms/self-service/pages/MyHome'));
const MyProfile = lazy(() => import('@hrms/self-service/pages/MyProfile'));
const MyAttendance = lazy(() => import('@hrms/self-service/pages/MyAttendance'));
const MyLeaves = lazy(() => import('@hrms/self-service/pages/MyLeaves'));
const MyDocuments = lazy(() => import('@hrms/self-service/pages/MyDocuments'));
const MyRequests = lazy(() => import('@hrms/self-service/pages/MyRequests'));
const MyHelpdesk = lazy(() => import('@hrms/self-service/pages/MyHelpdesk'));
const MyDirectory = lazy(() => import('@hrms/self-service/pages/MyDirectory'));
const MyPolicies = lazy(() => import('@hrms/self-service/pages/MyPolicies'));
const MySettings = lazy(() => import('@hrms/self-service/pages/MySettings'));
const MyPay = lazy(() => import('@hrms/self-service/pages/MyPay'));
const MyResignation = lazy(() => import('@hrms/self-service/pages/MyResignation'));
const MyAssets = lazy(() => import('@hrms/self-service/pages/MyAssets'));
const MyTeam = lazy(() => import('@hrms/self-service/pages/MyTeam'));
const MyApprovals = lazy(() => import('@hrms/self-service/pages/MyApprovals'));
const EssModuleGuard = lazy(() => import('@hrms/self-service/guards/EssModuleGuard'));
const AssetsGuard = lazy(() => import('@hrms/assets/guards/AssetsGuard'));
const AssetsHubPage = lazy(() => import('@hrms/assets/pages/AssetsHubPage'));
const AssetDetailPage = lazy(() => import('@hrms/assets/pages/AssetDetailPage'));

export default function HrmsRoutes() {
  return (
    <Suspense fallback={<Loader embedded />}>
      <Routes>
      <Route
        path="/hrms/performance"
        element={
          <AuthorizedRoute
            feature="hrms"
          >
            <MyPerformance />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/team-performance"
        element={
          <AuthorizedRoute
            feature="hrms"
          >
            <TeamPerformance />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/performance/employee/:employeeId"
        element={
          <AuthorizedRoute
            feature="hrms"
          >
            <EmployeePerformancePage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/performance/analytics"
        element={
          <AuthorizedRoute
            feature="hrms"
          >
            <OrganizationAnalytics />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms"
        element={
          <HrmsModuleGuard>
            <HRMSDashboard />
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/employees"
        element={
          <AuthorizedRoute
            feature="hrms_employees"
          >
            <Employees />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/employees/:id"
        element={
          <AuthorizedRoute
            feature="hrms_employees"
          >
            <EmployeeProfile />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/attendance"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
            permissions="manage_attendance"
          >
            <Attendance />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/attendance/manual"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
            permissions="manage_manual_attendance"
          >
            <ManualAttendance />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/shifts"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <WorkingShifts />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/attendance/employee/:employeeId"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <EmployeeAttendanceDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/attendance/today"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <TodayAttendanceManagement />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/today-attendance"
        element={<Navigate to="/hrms/attendance/today" replace />}
      />
      <Route
        path="/hrms/leaves"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <Leaves />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/policy"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <Navigate to="/hrms/leaves/types" replace />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/approvals"
        element={<Navigate to="/hrms/leaves/team" replace />}
      />
      <Route
        path="/hrms/leaves/apply"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <LeaveApply />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/balance"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <LeaveBalance />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/team"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <TeamLeaves />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/calendar"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <LeaveCalendarPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/holidays"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <HolidaysPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/leaves/types"
        element={
          <AuthorizedRoute
            feature="hrms_leaves"
          >
            <LeaveTypesPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/performance-management"
        element={
          <AuthorizedRoute
            feature="hrms_performance"
          >
            <Performance />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/documents"
        element={
          <AuthorizedRoute
            feature="hrms_documents"
          >
            <Documents />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/ManageDocuments"
        element={
          <AuthorizedRoute
            feature="hrms_documents"
          >
            <ManageDocuments />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/team-documents"
        element={
          <AuthorizedRoute
            feature="hrms_documents"
          >
            <TeamDocuments />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/tasks"
        element={
          <AuthorizedRoute
            feature="hrms_tasks"
          >
            <Tasks />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/appraisal"
        element={
          <AuthorizedRoute
            feature="hrms_appraisal"
          >
            <AppraisalDashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/appraisal/:id"
        element={
          <AuthorizedRoute
            feature="hrms_appraisal"
          >
            <EmployeeAppraisalView />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/profile"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <HrmsProfileSettings />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/onboarding"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <Onboarding />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/onboarding/create"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <CreateOnboarding />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/onboarding/checklists"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <OnboardingChecklists />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/onboarding/:id"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <OnboardingDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/offboarding"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <Offboarding />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/offboarding/create"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <CreateOffboarding />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/offboarding/checklists"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <OffboardingChecklists />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/offboarding/:id"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <OffboardingDetail />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/offboarding/my"
        element={
          <AuthorizedRoute
            feature="hrms_onboarding"
          >
            <MyOffboardingStatus />
          </AuthorizedRoute>
        }
      />
      <Route path="/hrms/job-applications" element={
        <AuthorizedRoute
          feature="hrms_recruitment"
        >
          <JobApplicationsDashboard />
        </AuthorizedRoute>
      } />
      <Route path="/hrms/job-applications/:id" element={
        <AuthorizedRoute
          feature="hrms_recruitment"
        >
          <JobApplicationDetail />
        </AuthorizedRoute>
      } />
      <Route path="/hrms/recruitment/create-application" element={
        <AuthorizedRoute
          feature="hrms_recruitment"
        >
          <CreateApplication />
        </AuthorizedRoute>
      } />
      <Route path="/hrms/recruitment" element={
        <AuthorizedRoute
          feature="hrms_recruitment"
        >
          <RecruitmentDashboard />
        </AuthorizedRoute>
      } />
      <Route path="/hrms/recruitment/:id" element={
        <AuthorizedRoute
          feature="hrms_recruitment"
        >
          <RecruitmentDetail />
        </AuthorizedRoute>
      } />
      <Route
        path="/hrms/biometric"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <BiometricIntegration />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hr/employees"
        element={
          <AuthorizedRoute
            feature="hrms_employees"
          >
            <HrEmployees />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hr/leaves"
        element={<Navigate to="/hrms/leaves/team" replace />}
      />
      <Route
        path="/hr/attendance"
        element={<Navigate to="/hrms/attendance" replace />}
      />
      <Route
        path="/hr/notices"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <ManageNotices />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hr/notices/create"
        element={
          <AuthorizedRoute
            feature="hrms_attendance"
          >
            <CreateNotice />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/department"
        element={
          <AuthorizedRoute
            feature="hrms_departments"
          >
            <Departments />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <NativePayrollDashboard />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/dashboard"
        element={<Navigate to="/hrms/payroll" replace />}
      />
      <Route
        path="/hrms/payroll/monthly-run"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <PayrollMonthlyRunPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/employee-salary"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <EmployeeSalaryPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/payslips"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <PayrollPayslipsPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/form-16"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <PayrollForm16Page />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/reports"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <PayrollReportsPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/masters"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <Navigate to="/hrms/payroll/masters/salary-setup" replace />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/masters/salary-setup"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <SalarySetupPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/payroll/masters/settings"
        element={
          <AuthorizedRoute
            feature="hrms_payroll"
          >
            <PayrollSettingsPage />
          </AuthorizedRoute>
        }
      />
      <Route
        path="/hrms/my-salary"
        element={
          <HrmsModuleGuard>
            <MySalary />
          </HrmsModuleGuard>
        }
      />

      {/* Admin: Employee Portal Setup Area */}
      <Route
        path="/hrms/portal"
        element={
          <PortalAdminGuard>
            <Navigate to="/hrms/portal/general" replace />
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/general"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalGeneralBranding />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/modules"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalModulesAccess />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/workflows"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalProfileWorkflows />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/announcements"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalAnnouncementsPolicies />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/helpdesk"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalHelpdeskNotifications />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/dashboard"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalDashboardCalendar />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />
      <Route
        path="/hrms/portal/audit"
        element={
          <PortalAdminGuard>
            <PortalSetupLayout>
              <PortalAuditLog />
            </PortalSetupLayout>
          </PortalAdminGuard>
        }
      />

      <Route path="/hrms/tutorials" element={<HrmsModuleGuard><HrmsTutorialsPage /></HrmsModuleGuard>} />

      {/* Employee: Self Service Area */}
      <Route
        path="/hrms/me"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <MyHome />
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/profile"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <MyProfile />
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/attendance"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="attendance">
                <MyAttendance />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/leaves"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="leaves">
                <MyLeaves />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/documents"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="documents">
                <MyDocuments />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/requests"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="requests">
                <MyRequests />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/helpdesk"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="helpdesk">
                <MyHelpdesk />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/directory"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="directory">
                <MyDirectory />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/policies"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="policies">
                <MyPolicies />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/settings"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <MySettings />
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/pay"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="payslips">
                <MyPay />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/resignation"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="resignation">
                <MyResignation />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/team"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="team">
                <MyTeam />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/approvals"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="approvals">
                <MyApprovals />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route
        path="/hrms/me/assets"
        element={
          <HrmsModuleGuard>
            <SelfServiceLayout>
              <EssModuleGuard module="assets">
                <MyAssets />
              </EssModuleGuard>
            </SelfServiceLayout>
          </HrmsModuleGuard>
        }
      />
      <Route path="/hrms/assets" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/list" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/assignments" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/requests" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/maintenance" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/audits" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/reports" element={<HrmsModuleGuard><HrmsReportsPage /></HrmsModuleGuard>} />
      <Route path="/hrms/reports/:reportId" element={<HrmsModuleGuard><HrmsReportsPage /></HrmsModuleGuard>} />
      <Route path="/hrms/assets/reports" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/setup" element={<HrmsModuleGuard><AssetsGuard><AssetsHubPage /></AssetsGuard></HrmsModuleGuard>} />
      <Route path="/hrms/assets/:id" element={<HrmsModuleGuard><AssetsGuard><AssetDetailPage /></AssetsGuard></HrmsModuleGuard>} />
      </Routes>
    </Suspense>
  );
}
