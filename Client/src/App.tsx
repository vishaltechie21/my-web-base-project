import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense, type ReactNode } from "react";
import { AuthProvider } from "@core/auth/AuthProvider";
import { AuthorizationProvider } from "@core/auth/AuthorizationProvider";
import { PermissionProvider } from "@core/auth/PermissionProvider";
import { FeatureProvider } from "./components/layout/FeatureProvider";
import { ModuleProvider } from "./components/layout/ModuleProvider";
import { FormProvider } from "./components/layout/FormContext";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { AuthorizedRoute } from "./components/layout/AuthorizedRoute";
import { CRMLeadGuard } from "./components/layout/CRMLeadGuard";
import { CRMTaskGuard } from "./components/layout/CRMTaskGuard";
import { CRMCallGuard } from "./components/layout/CRMCallGuard";
import { CRMDealGuard } from "./components/layout/CRMDealGuard";
import { HrmsModuleGuard } from "./components/layout/HrmsModuleGuard";
import { ErrorBoundary } from "@shared/components/ErrorBoundary";
import { SocketProvider } from "@core/realtime/SocketProvider";
import { CallProvider } from "./context/CallContext";
import AppLayout from "./components/layout/AppLayout";
import SubscriptionGuard from "./components/layout/SubscriptionGuard";
import TeamPageRouter from "./components/layout/TeamPageRouter";
import UnitReleaseRequestsRouter from "./components/layout/UnitReleaseRequestsRouter";
import { useProfile } from "@shared/hooks/useProfile";
import { usePermissions } from "@core/auth/permissions-context";
import { useFeatures } from "@shared/hooks/useFeatures";
import { useAuthorizationAccess } from "@core/auth/authorization-context";
import { useAuth } from "@core/auth/auth-context";
import { RoleBasedRedirect } from "./components/layout/RoleBasedRedirect";
import { resolveHomeRoute, resolveDashboardRoute } from "@shared/utils/resolveHomeRoute";
import { getCanonicalRoute } from "@shared/utils/canonicalRoutes";
import Loader from "@shared/components/Loader";
import { ThemeProvider } from './context/ThemeContext';
import type { CrmRole } from "@shared/types/user";
import { Toaster } from "sonner";
import "./App.css";

// Lazy-loaded routes for code splitting and instant page load
const Login = lazy(() => import("./pages/auth/Login"));
const Dashboard = lazy(() => import("@crm/dashboard/pages/Dashboard"));
const PermissionsPage = lazy(() => import("@admin/permissions/pages/PermissionsPage"));
const Leads = lazy(() => import("@crm/leads/pages/Leads"));
const LeadProfile = lazy(() => import("@crm/lead-profile/pages/lead_profile"));
const LeadWhatsapp = lazy(() => import("@crm/lead-profile/pages/lead_whatsapp"));
const Deals = lazy(() => import("@crm/deals/pages/Deals"));
const AgentUnitReleaseRequests = lazy(() => import("@crm/deals/pages/AgentUnitReleaseRequests"));
const AddOrganization = lazy(() => import("@admin/organizations/pages/AddOrganization"));
const Organizations = lazy(() => import("@admin/organizations/pages/Organizations"));
const OrganizationDetails = lazy(() => import("@admin/organizations/pages/OrganizationDetails"));
const OrganizationTokens = lazy(() => import("@admin/organizations/pages/OrganizationTokens"));
const MyOrganization = lazy(() => import("@admin/organizations/pages/MyOrganization"));
const CreateUser = lazy(() => import("@admin/organizations/pages/CreateUser"));
const UsersList = lazy(() => import("@admin/users/pages/UsersList"));
const ManageChannelPartners = lazy(() => import("@admin/users/pages/ManageChannelPartners"));
const ManageIndependentTeam = lazy(() => import("@admin/users/pages/ManageIndependentTeam"));
const LeadManagement = lazy(() => import("@crm/lead-management/pages/LeadManagement"));
const CreateAssignmentRule = lazy(() => import("@crm/lead-management/pages/CreateAssignmentRule"));
const LeadForm = lazy(() => import("@crm/leads/pages/CreateLeads"));
const ImportLeads = lazy(() => import("@crm/leads/pages/ImportLeads"));
const CreateSampleFilePage = lazy(() => import("@crm/leads/pages/CreateSampleFilePage"));
const ProfileSettings = lazy(() => import("@admin/profile/pages/ProfileSettings"));
const DatabaseStudio = lazy(() => import("@admin/database-studio/pages/DatabaseStudio"));
const ManageInventory = lazy(() => import("@admin/manager/pages/ManageInventory"));
const HrmsProfileSettings = lazy(() => import("@hrms/profile/pages/ProfileSettings"));
const GoogleAdsCallback = lazy(() => import("@crm/integrations/pages/GoogleAdsCallback"));
const GoogleAdsDashboard = lazy(() => import("@crm/google-ads/pages/Dashboard"));
const GoogleAdsCampaigns = lazy(() => import("@crm/google-ads/pages/Campaigns"));
const GoogleAdsCampaignDetails = lazy(() => import("@crm/google-ads/pages/CampaignDetails"));
const GoogleAdsAdGroups = lazy(() => import("@crm/google-ads/pages/AdGroups"));
const GoogleAdsAdGroupDetails = lazy(() => import("@crm/google-ads/pages/AdGroupDetails"));
const GoogleAdsKeywords = lazy(() => import("@crm/google-ads/pages/Keywords"));
const GoogleAdsKeywordDetails = lazy(() => import("@crm/google-ads/pages/KeywordDetails"));
const GoogleAdsAds = lazy(() => import("@crm/google-ads/pages/Ads"));
const GoogleAdsAdDetails = lazy(() => import("@crm/google-ads/pages/AdDetails"));
const GoogleAdsReports = lazy(() => import("@crm/google-ads/pages/Reports"));
const GoogleAdsConversions = lazy(() => import("@crm/google-ads/pages/Conversions"));
const GoogleAdsConversionDetails = lazy(() => import("@crm/google-ads/pages/ConversionDetails"));
const GoogleAdsAudiences = lazy(() => import("@crm/google-ads/pages/Audiences"));
const GoogleAdsBiddingStrategies = lazy(() => import("@crm/google-ads/pages/BiddingStrategies"));
const GoogleAdsSearchTerms = lazy(() => import("@crm/google-ads/pages/SearchTerms"));
const GoogleAdsOptimization = lazy(() => import("@crm/google-ads/pages/Optimization"));
const MetaAdsCallback = lazy(() => import("@crm/integrations/pages/MetaAdsCallback"));
const LinkedInAdsCallback = lazy(() => import("@crm/integrations/pages/LinkedInAdsCallback"));
const XAdsCallback = lazy(() => import("@crm/integrations/pages/XAdsCallback"));
const TataTeleConfig = lazy(() => import("@crm/integrations/pages/TataTeleConfig"));
const CallerDeskConfig = lazy(() => import("@crm/integrations/pages/Callerdeskconfig"));
const IvrWaleConfig = lazy(() => import("@crm/integrations/pages/IvrWaleConfig"));
const MetaWebhookConfig = lazy(() => import("@crm/integrations/pages/MetaWebhookConfig"));
const CallingPlatforms = lazy(() => import("@crm/integrations/pages/CallingPlatforms"));
const AdPlatforms = lazy(() => import("@crm/integrations/pages/AdPlatforms"));
const MetaManualLinkPage = lazy(() => import("@crm/integrations/pages/MetaManualLinkPage"));
const WebsiteIntegrations = lazy(() => import("@crm/integrations/pages/WebsiteIntegrations"));
const WebhookIntegrations = lazy(() => import("@crm/integrations/pages/WebhookIntegrations"));
const WhatsAppTemplates = lazy(() => import("@crm/integrations/pages/WhatsAppTemplates"));
const WhatsAppConversations = lazy(() => import("@crm/integrations/pages/WhatsAppConversations"));
const WhatsAppHistory = lazy(() => import("@crm/integrations/pages/WhatsAppHistory"));
const WhatsAppWorkflow = lazy(() => import("@crm/integrations/pages/WhatsAppWorkflow"));
const WhatsAppWorkflowBuilder = lazy(() => import("@crm/integrations/pages/WhatsAppWorkflowBuilder"));
const WhatsAppDemoChat = lazy(() => import("@crm/integrations/pages/WhatsAppDemoChat"));
const LiveMessages = lazy(() => import("@crm/messages/pages/LiveMessages"));
const CallDetails = lazy(() => import("@crm/calls/pages/CallDetails"));
const MissedCalls = lazy(() => import("@crm/calls/pages/MissedCalls"));
const CompletedCalls = lazy(() => import("@crm/calls/pages/CompletedCalls"));
const TataTelePage = lazy(() => import("@crm/calls/pages/TataTele"));
const CallerDeskPage = lazy(() => import("@crm/calls/pages/CallerDesk"));
const IvrWalePage = lazy(() => import("@crm/calls/pages/IvrWale"));
const CallHistoryPage = lazy(() => import("@crm/calls/pages/CallHistory"));
const CallerLivePage = lazy(() => import("@crm/calls/pages/CallerLive"));
const Activities = lazy(() => import("@crm/activities/pages/Activities"));
const PrivacyPolicy = lazy(() => import("./pages/auth/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/auth/TermsOfService"));
const Support = lazy(() => import("./pages/auth/Support"));
const SupportTickets = lazy(() => import("@crm/support/pages/SupportTickets"));
const SupportTicketDetail = lazy(() => import("@crm/support/pages/SupportTicketDetail"));
const Projects = lazy(() => import("@crm/projects/pages/Projects"));
const CreateProject = lazy(() => import("@crm/projects/pages/CreateProject"));
const EditProject = lazy(() => import("@crm/projects/pages/EditProject"));
const ProjectDetail = lazy(() => import("@crm/projects/pages/ProjectDetail"));
const OverdueUnits = lazy(() => import("@crm/inventory/pages/OverdueUnits"));
const OverduePriceUnits = lazy(() => import("@crm/inventory/pages/OverduePriceUnits"));
const InventoryDashboard = lazy(() => import("@crm/inventory/pages/InventoryDashboard"));
const InventoryStatusDetails = lazy(() => import("@crm/inventory/pages/InventoryStatusDetails"));
const HRMSDashboard = lazy(() => import("@hrms/dashboard/pages/Dashboard"));
const Employees = lazy(() => import("@hrms/employees/pages/Employees"));
const EmployeeProfile = lazy(() => import("@hrms/employees/pages/EmployeeProfile"));
const Attendance = lazy(() => import("@hrms/attendance/pages/Attendance"));
const Leaves = lazy(() => import("@hrms/leaves/pages/Leaves"));
const Performance = lazy(() => import("@hrms/performance/pages/Performance"));
const Documents = lazy(() => import("@hrms/documents/pages/EmployeeDocuments"));
const ManageDocuments = lazy(() => import("@hrms/documents/pages/ManageDocuments"));
const TeamDocuments = lazy(() => import("@hrms/documents/pages/TeamDocuments"));
const Tasks = lazy(() => import("@hrms/tasks/pages/Tasks"));
const Onboarding = lazy(() => import("@hrms/onboarding/pages/Onboarding"));
const CreateOnboarding = lazy(() => import("@hrms/onboarding/pages/CreateOnboarding"));
const OnboardingDetail = lazy(() => import("@hrms/onboarding/pages/OnboardingDetail"));
const OnboardingChecklists = lazy(() => import("@hrms/onboarding/pages/OnboardingChecklists"));
const Offboarding = lazy(() => import("@hrms/offboarding/pages/Offboarding"));
const CreateOffboarding = lazy(() => import("@hrms/offboarding/pages/CreateOffboarding"));
const OffboardingChecklists = lazy(() => import("@hrms/offboarding/pages/OffboardingChecklists"));
const JobApplicationsDashboard = lazy(() => import('@hrms/recruitment/pages/JobApplicationsDashboard'));
const JobApplicationDetail = lazy(() => import('@hrms/recruitment/pages/JobApplicationDetail'));
const RecruitmentDashboard = lazy(() => import('@hrms/recruitment/pages/RecruitmentDashboard'));
const RecruitmentDetail = lazy(() => import('@hrms/recruitment/pages/RecruitmentDetail'));
const CreateApplication = lazy(() => import('@hrms/recruitment/pages/CreateApplication'));
const OffboardingDetail = lazy(() => import("@hrms/offboarding/pages/OffboardingDetail"));
const MyOffboardingStatus = lazy(() => import("@hrms/offboarding/pages/MyOffboardingStatus"));
const NativePayrollDashboard = lazy(() => import("./pages/hrms/NativePayrollDashboard"));

const MySalary = lazy(() => import("./pages/hrms/MySalary"));
const BiometricIntegration = lazy(() => import("@hrms/attendance/pages/BiometricIntegration"));
const MyPerformance = lazy(() => import("@hrms/performance/pages/MyPerformance"));
const EmployeePerformancePage = lazy(() => import("@hrms/performance/pages/EmployeePerformancePage"));
const OrganizationAnalytics = lazy(() => import("@hrms/performance/pages/OrganizationAnalytics"));
const TeamPerformance = lazy(() => import("@hrms/performance/pages/TeamPerformance"));
const OrganizationAnalyticsCRM = lazy(() => import("@admin/analytics/pages/Analytics"));
const OrganizationHrList = lazy(() => import("@admin/organizations/pages/hr/HrList"));
const CreateHr = lazy(() => import("@admin/organizations/pages/hr/CreateHr"));
const AssignHr = lazy(() => import("@admin/organizations/pages/hr/AssignHr"));
const HrEmployees = lazy(() => import("@hrms/employees/pages/HrEmployees"));
const HrLeaves = lazy(() => import("@hrms/leaves/pages/HrLeaves"));
const ManageNotices = lazy(() => import("@hrms/notices/pages/ManageNotices"));
const ManualAttendance = lazy(() => import("@hrms/attendance/pages/ManualAttendance"));
const WorkingShifts = lazy(() => import("@hrms/attendance/pages/WorkingShifts"));
const EmployeeAttendanceDetail = lazy(() => import("@hrms/attendance/pages/EmployeeAttendanceDetail"));
const TodayAttendanceManagement = lazy(() => import("@hrms/attendance/pages/TodayAttendanceManagement"));
const LeavePolicy = lazy(() => import("@hrms/leaves/pages/LeavePolicy"));
const LeaveApprovals = lazy(() => import("@hrms/leaves/pages/LeaveApprovals"));
const LeaveApply = lazy(() => import("@hrms/leaves/pages/LeaveApply"));
const LeaveBalance = lazy(() => import("@hrms/leaves/pages/LeaveBalance"));
const TeamLeaves = lazy(() => import("@hrms/leaves/pages/TeamLeaves"));
const FeedbackList = lazy(() => import("@admin/feedback/pages/FeedbackList"));
const CreateFeedback = lazy(() => import("@admin/feedback/pages/CreateFeedback"));
const FeedbackDetail = lazy(() => import("@admin/feedback/pages/FeedbackDetail"));
const PlanManagement = lazy(() => import("@admin/subscriptions/pages/PlanManagement"));
const ClientSubscriptions = lazy(() => import("@admin/subscriptions/pages/ClientSubscriptions"));
const CreateSubscription = lazy(() => import("@admin/subscriptions/pages/CreateSubscription"));
const SubscriptionRequests = lazy(() => import("@admin/subscriptions/pages/SubscriptionRequests"));
const MySubscription = lazy(() => import("@admin/subscriptions/pages/MySubscription"));
const PropertyAnalyticsDetail = lazy(() => import("@admin/analytics/pages/PropertyAnalyticsDetail"));
const AnalyticsMetricDetail = lazy(() => import("@admin/analytics/pages/AnalyticsMetricDetail"));
const AppraisalDashboard = lazy(() => import("@hrms/performance/pages/AppraisalDashboard"));
const EmployeeAppraisalView = lazy(() => import("@hrms/performance/pages/EmployeeAppraisalView"));
const PerformanceDashboard = lazy(() => import("@crm/dashboard/pages/PerformanceDashboard"));
const AgentPerformanceReport = lazy(() => import("@crm/dashboard/pages/AgentPerformanceReport"));
const CommunicationsTest = lazy(() => import("@admin/tools/pages/CommunicationsTest"));
const CreateNotice = lazy(() => import("@hrms/notices/pages/CreateNotice"));
const ActiveSessions = lazy(() => import('@admin/sessions/pages/ActiveSessions'));
const ActivityLogs = lazy(() => import('@admin/sessions/pages/ActivityLogs'));
const ReportsPage = lazy(() => import('@admin/sessions/pages/Reports'));
const Departments = lazy(() => import("@hrms/departments/pages/Departments"));
const NoAccess = lazy(() => import("./pages/NoAccess"));
const AccountsDashboard = lazy(() => import("@accounts/dashboard/pages/AccountsDashboard"));
const VoucherListPage = lazy(() => import("@accounts/vouchers/pages/VoucherListPage"));
const MastersListPage = lazy(() => import("@accounts/masters/pages/MastersListPage"));
const AccountsReportsPage = lazy(() => import("@accounts/reports/pages/ReportsPage"));

export default function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <BrowserRouter>
          <AuthProvider>
            <SocketProvider>
              <CallProvider>
                <AuthorizationProvider>
                <PermissionProvider>
                  <FeatureProvider>
                    <FormProvider>
                      <ModuleProvider>
                        <Suspense fallback={<Loader fullScreen />}>
                          <Routes>
                          <Route path="/" element={<RootRedirect />} />
                          <Route path="/login" element={<Login />} />
                          <Route path="/privacy" element={<PrivacyPolicy />} />
                          <Route path="/terms" element={<TermsOfService />} />
                          <Route path="/support" element={<Support />} />
                          <Route
                            element={
                              <ProtectedRoute>
                                <SubscriptionGuard>
                                  <AppLayout />
                                </SubscriptionGuard>
                              </ProtectedRoute>
                            }
                          >
                            <Route
                              path="/dashboard"
                              element={<DashboardRoute />}
                            />
                            <Route
                              path="/no-access"
                              element={<NoAccess />}
                            />
                            <Route
                              path="/permission"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                  permissionBypass={["module_access_team"]}
                                  permissionExemptRoles={[
                                    "organization",
                                    "administrator",
                                    "other",
                                  ]}
                                >
                                  <PermissionsPage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/leads"
                              element={
                                <CRMLeadGuard>
                                  <Leads />
                                </CRMLeadGuard>
                              }
                            />
                            <Route
                              path="/leads/agent/:agentId"
                              element={
                                <CRMLeadGuard>
                                  <Leads />
                                </CRMLeadGuard>
                              }
                            />
                            <Route
                              path="/leads/profile/:id"
                              element={
                                <CRMLeadGuard requireProfile={true}>
                                  <LeadProfile />
                                </CRMLeadGuard>
                              }
                            />
                            <Route
                              path="/lead_whatsapp/:phoneNumber"
                              element={
                                <CRMLeadGuard>
                                  <LeadWhatsapp />
                                </CRMLeadGuard>
                              }
                            />
                            <Route
                              path="/live-messages"
                              element={
                                <AuthorizedRoute
                                  feature="live_messages"
                                >
                                  <LiveMessages />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/deals"
                              element={
                                <CRMDealGuard type="all">
                                  <Deals />
                                </CRMDealGuard>
                              }
                            />
                            <Route
                              path="/deals/profile/:id"
                              element={
                                <CRMDealGuard type="all">
                                  <LeadProfile />
                                </CRMDealGuard>
                              }
                            />
                            <Route
                              path="/deals/won"
                              element={
                                <CRMDealGuard type="won">
                                  <Deals />
                                </CRMDealGuard>
                              }
                            />
                            <Route
                              path="/deals/lost"
                              element={
                                <CRMDealGuard type="lost">
                                  <Deals />
                                </CRMDealGuard>
                              }
                            />
                            <Route
                              path="/deals/reopen"
                              element={
                                <CRMDealGuard type="reopen">
                                  <Deals />
                                </CRMDealGuard>
                              }
                            />
                            <Route
                              path="/deals/unit-release-requests"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <UnitReleaseRequestsRouter />
                                </AuthorizedRoute>
                              }
                            />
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
                              path="/performance"
                              element={
                                <CRMTaskGuard type="performance">
                                  <PerformanceDashboard />
                                </CRMTaskGuard>
                              }
                            />

                            <Route
                              path="/performance/agent/:agentId"
                              element={
                                <CRMTaskGuard type="performance">
                                  <AgentPerformanceReport />
                                </CRMTaskGuard>
                              }
                            />

                            <Route
                              path="/my-team"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                  permissionBypass={["module_access_team"]}
                                >
                                  <TeamPageRouter />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/team/create"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                  permissionBypass={[
                                    "add_agents",
                                    "add_managers",
                                    "create_employees",
                                  ]}
                                >
                                  <CreateUser />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverdueUnits />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/inventory/overdue-price-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverduePriceUnits />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/tools/notification"
                              element={
                                <AuthorizedRoute
                                  permissionExemptRoles={["administrator"]}
                                >
                                  <CommunicationsTest />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/organizations"
                              element={<Organizations />}
                            />
                            <Route
                              path="/organizations/updateAdmin"
                              element={<AddOrganization />}
                            />
                            <Route
                              path="/organizations/:id"
                              element={<OrganizationDetails />}
                            />
                            <Route
                              path="/organizations/tokens"
                              element={<OrganizationTokens />}
                            />
                            <Route
                              path="/my-organization"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                >
                                  <MyOrganization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/my-organization/:id"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                >
                                  <MyOrganization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organizations/:id/team"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                >
                                  <MyOrganization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/team/create"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                  permissionBypass={[
                                    "add_agents",
                                    "add_managers",
                                    "create_employees",
                                  ]}
                                >
                                  <CreateUser />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/lead-management"
                              element={
                                <AuthorizedRoute
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/lead-management/create"
                              element={
                                <AuthorizedRoute
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/lead-management/edit/:ruleId"
                              element={
                                <AuthorizedRoute
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/leads/new"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/leads/create-leads"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                  permissionBypass={["access_leads"]}
                                >
                                  <LeadForm />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/leads/import"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                  permissionBypass={["export_leads"]}
                                >
                                  <ImportLeads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/leads/import/create-sample"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                  permissionBypass={["export_leads"]}
                                >
                                  <CreateSampleFilePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <AdPlatforms />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/google-ads/callback"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <GoogleAdsCallback />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/meta-ads/callback"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <MetaAdsCallback />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/linkedin-ads/callback"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <LinkedInAdsCallback />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/x-ads/callback"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <XAdsCallback />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/tata-tele"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <TataTeleConfig />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/caller-desk"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <CallerDeskConfig />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/ivr-wale"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <IvrWaleConfig />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/meta-webhook-config"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <MetaWebhookConfig />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/integrations/setup/ad-platforms"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <AdPlatforms />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/meta-ads/manual"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <MetaManualLinkPage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/setup/calling"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <CallingPlatforms />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/setup/website"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WebsiteIntegrations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/setup/webhook"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WebhookIntegrations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/whatsapp/templates"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_whatsapp"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <WhatsAppTemplates />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/whatsapp/conversations"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_whatsapp"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <WhatsAppConversations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/whatsapp/data"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_whatsapp"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <WhatsAppHistory />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/whatsapp/workflow"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_whatsapp"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <WhatsAppWorkflow />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/whatsapp/workflow/:id"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_whatsapp"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <WhatsAppWorkflowBuilder />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/integrations/whatsapp/demo-chat"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_whatsapp"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <WhatsAppDemoChat />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/google-ads/dashboard"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsDashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/campaigns"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsCampaigns />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/campaigns/:campaignId"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsCampaignDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/ad-groups"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsAdGroups />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/ad-groups/:adGroupId"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsAdGroupDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/keywords"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsKeywords />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/keywords/:criterionId"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsKeywordDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/ads"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsAds />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/ads/:adId"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsAdDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/reports"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsReports />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/conversions"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsConversions />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/conversions/:conversionId"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsConversionDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/audiences"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsAudiences />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/bidding"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsBiddingStrategies />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/optimization"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsOptimization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/google-ads/search-terms"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                  permissions="access_google_ads"
                                  permissionExemptRoles={["organization"]}
                                >
                                  <GoogleAdsSearchTerms />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/calls"
                              element={
                                <CRMCallGuard type="ivrwale">
                                  <IvrWalePage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/history"
                              element={
                                <CRMCallGuard type="history">
                                  <CallHistoryPage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/live"
                              element={
                                <CRMCallGuard type="live">
                                  <CallerLivePage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/:callId"
                              element={
                                <CRMCallGuard type="history">
                                  <CallDetails />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/missed"
                              element={
                                <CRMCallGuard type="history">
                                  <MissedCalls />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/completed"
                              element={
                                <CRMCallGuard type="history">
                                  <CompletedCalls />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/caller-desk"
                              element={
                                <CRMCallGuard type="caller-desk">
                                  <CallerDeskPage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/calls/ivr-wale"
                              element={
                                <CRMCallGuard type="ivrwale">
                                  <IvrWalePage />
                                </CRMCallGuard>
                              }
                            />

                            <Route
                              path="/organization/calls/tata-tele"
                              element={
                                <CRMCallGuard type="history">
                                  <TataTelePage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/organization/calls/history"
                              element={
                                <CRMCallGuard type="history">
                                  <CallHistoryPage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/organization/calls/caller-desk"
                              element={
                                <CRMCallGuard type="caller-desk">
                                  <CallerDeskPage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/organization/calls/ivr-wale"
                              element={
                                <CRMCallGuard type="ivrwale">
                                  <IvrWalePage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/organization/calls/live"
                              element={
                                <CRMCallGuard type="live">
                                  <CallerLivePage />
                                </CRMCallGuard>
                              }
                            />
                            <Route
                              path="/activities"
                              element={
                                <CRMTaskGuard type="open">
                                  <Activities />
                                </CRMTaskGuard>
                              }
                            />
                            <Route
                              path="/activities/closed"
                              element={
                                <CRMTaskGuard type="closed">
                                  <Activities />
                                </CRMTaskGuard>
                              }
                            />
                            <Route
                              path="/activities/:taskId"
                              element={
                                <CRMTaskGuard type="open">
                                  <Activities />
                                </CRMTaskGuard>
                              }
                            />
                            <Route
                              path="/activities/new"
                              element={
                                <CRMTaskGuard type="open">
                                  <Activities />
                                </CRMTaskGuard>
                              }
                            />
                            <Route
                              path="/activities/new/:taskType"
                              element={
                                <CRMTaskGuard type="open">
                                  <Activities />
                                </CRMTaskGuard>
                              }
                            />
                            <Route
                              path="/support-tickets"
                              element={
                                <AuthorizedRoute
                                  feature="support_tickets"
                                >
                                  <SupportTickets />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/support-tickets/view/:ticketId"
                              element={
                                <AuthorizedRoute
                                  feature="support_tickets"
                                >
                                  <SupportTicketDetail />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/inventory/dashboard"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                  permissions="access_inventory_dashboard"
                                  permissionExemptRoles={['organization', 'administrator']}
                                  module="units"
                                  action="dashboard"
                                >
                                  <InventoryDashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/inventory/details"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <InventoryStatusDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/projects"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <Projects />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manage-inventory"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <ManageInventory />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/projects/new"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                  permissions="can_add_projects"
                                >
                                  <CreateProject />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/projects/:id"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <ProjectDetail />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/projects/:id/edit"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                  permissions="can_edit_projects"
                                >
                                  <EditProject />
                                </AuthorizedRoute>
                              }
                            />
                            {/* Subscription Management */}
                            <Route
                              path="/subscriptions/plans"
                              element={
                                <RoleOnlyRoute roles={["administrator"]}>
                                  <PlanManagement />
                                </RoleOnlyRoute>
                              }
                            />
                            <Route
                              path="/subscriptions/active"
                              element={
                                <RoleOnlyRoute roles={["administrator"]}>
                                  <ClientSubscriptions />
                                </RoleOnlyRoute>
                              }
                            />
                            <Route
                              path="/subscriptions/create"
                              element={
                                <RoleOnlyRoute roles={["administrator"]}>
                                  <CreateSubscription />
                                </RoleOnlyRoute>
                              }
                            />
                            <Route
                              path="/subscriptions/requests"
                              element={
                                <RoleOnlyRoute roles={["administrator"]}>
                                  <SubscriptionRequests />
                                </RoleOnlyRoute>
                              }
                            />
                            <Route
                              path="/my-subscription"
                              element={
                                <RoleOnlyRoute roles={["organization"]}>
                                  <MySubscription />
                                </RoleOnlyRoute>
                              }
                            />

                            <Route
                              path="/profile"
                              element={<ProfileSettings />}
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
                              element={
                                <AuthorizedRoute
                                  feature="hrms_attendance"
                                >
                                  <TodayAttendanceManagement />
                                </AuthorizedRoute>
                              }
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
                                  <LeavePolicy />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/leaves/approvals"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_leaves"
                                >
                                  <LeaveApprovals />
                                </AuthorizedRoute>
                              }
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
                              path="/hrms/payroll"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_payroll"
                                  permissionBypass={["manage_payroll_management", "view_payroll"]}
                                >
                                  <NativePayrollDashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/my-salary"
                              element={<MySalary />}
                            />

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
                              path="/org/hr/list"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_employees"
                                >
                                  <OrganizationHrList />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/org/hr/create"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_employees"
                                >
                                  <CreateHr />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/org/hr/assign"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_employees"
                                >
                                  <AssignHr />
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
                              element={
                                <AuthorizedRoute
                                  feature="hrms_leaves"
                                >
                                  <HrLeaves />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hr/attendance"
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

                            {/* Feedback Routes */}
                            <Route path="/feedback" element={<FeedbackList />} />
                            <Route
                              path="/feedback/create"
                              element={<CreateFeedback />}
                            />
                            <Route
                              path="/feedback/:id"
                              element={<FeedbackDetail />}
                            />

                            <Route
                              path="/channel-partner/dashboard"
                              element={
                                <AuthorizedRoute
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/leads"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <Leads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/leads/create"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <LeadForm />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/deals"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/deals/won"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/deals/lost"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/deals/reopen-requests"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/deals/unit-release-requests"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <AgentUnitReleaseRequests />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverdueUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/inventory/overdue-price-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverduePriceUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/calls/history"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <IvrWalePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/calls/completed"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <CompletedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/calls/missed"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <MissedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/tasks/open"
                              element={
                                <AuthorizedRoute
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/tasks/closed"
                              element={
                                <AuthorizedRoute
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />



                            <Route
                              path="/organization/dashboard"
                              element={
                                <AuthorizedRoute
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/leads"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <Leads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/leads/create"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <LeadForm />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/leads/import"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <ImportLeads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/leads/import/create-sample"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <CreateSampleFilePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/deals"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/deals/won"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/deals/lost"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/deals/reopen"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/calls"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <IvrWalePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/calls/completed"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <CompletedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/calls/missed"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <MissedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/calls/:callId"
                              element={
                                <AuthorizedRoute
                                  feature="calling"
                                >
                                  <CallDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/tasks/open"
                              element={
                                <AuthorizedRoute
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/tasks/closed"
                              element={
                                <AuthorizedRoute
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/ad-platforms"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <AdPlatforms />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/calling"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <CallingPlatforms />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/website"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WebsiteIntegrations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/webhook"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WebhookIntegrations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/whatsapp/templates"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WhatsAppTemplates />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/whatsapp/conversations"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WhatsAppConversations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/whatsapp/workflow"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WhatsAppWorkflow />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/whatsapp/demo-chat"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WhatsAppDemoChat />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/integrations/whatsapp/data"
                              element={
                                <AuthorizedRoute
                                  feature="integrations"
                                >
                                  <WhatsAppHistory />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/rules/lead"
                              element={
                                <AuthorizedRoute
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/rules/lead/create"
                              element={
                                <AuthorizedRoute
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/rules/lead/edit/:ruleId"
                              element={
                                <AuthorizedRoute
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/team"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                >
                                  <MyOrganization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/team/create"
                              element={
                                <AuthorizedRoute
                                  feature="team_management"
                                  permissionBypass={[
                                    "add_agents",
                                    "add_managers",
                                    "create_employees",
                                  ]}
                                >
                                  <CreateUser />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/projects"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <Projects />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverdueUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/inventory/overdue-price-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverduePriceUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/analytics"
                              element={
                                <AuthorizedRoute
                                  feature="analytics"
                                >
                                  <OrganizationAnalyticsCRM />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/analytics/property/:id"
                              element={
                                <AuthorizedRoute
                                  feature="analytics"
                                >
                                  <PropertyAnalyticsDetail />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/analytics/metric/:type"
                              element={
                                <AuthorizedRoute
                                  feature="analytics"
                                >
                                  <AnalyticsMetricDetail />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/superadmin/dashboard"
                              element={
                                <AuthorizedRoute
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/leads"
                              element={
                                <AuthorizedRoute
                                  feature="leads"
                                >
                                  <Leads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/deals"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/deals/won"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/deals/lost"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/deals/reopen"
                              element={
                                <AuthorizedRoute
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/organizations"
                              element={
                                <AuthorizedRoute
                                >
                                  <Organizations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/organizations/alsdmlaiwwo4gdfogoenereo"
                              element={
                                <AuthorizedRoute
                                >
                                  <AddOrganization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/organizations/tokens"
                              element={
                                <AuthorizedRoute
                                >
                                  <OrganizationTokens />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/users"
                              element={
                                <AuthorizedRoute
                                >
                                  <UsersList />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/channel-partners"
                              element={
                                <AuthorizedRoute
                                >
                                  <ManageChannelPartners />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/independent-team"
                              element={
                                <AuthorizedRoute
                                >
                                  <ManageIndependentTeam />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/channel-partners"
                              element={
                                <AuthorizedRoute
                                >
                                  <ManageChannelPartners />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/independent-team"
                              element={
                                <AuthorizedRoute
                                >
                                  <ManageIndependentTeam />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverdueUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/inventory/overdue-price-units"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <OverduePriceUnits />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/superadmin/analytics"
                              element={
                                <AuthorizedRoute
                                  feature="analytics"
                                >
                                  <OrganizationAnalyticsCRM />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/superadmin/inventory/dashboard"
                              element={
                                <AuthorizedRoute
                                  feature="units"
                                >
                                  <InventoryDashboard />
                                </AuthorizedRoute>
                              }
                            />

                            <Route path="/active-sessions" element={
                              <AuthorizedRoute
                                permissions="access_team_sessions"
                                permissionExemptRoles={['organization', 'administrator']}
                                module="sessions"
                                action="view"
                              >
                                <ActiveSessions />
                              </AuthorizedRoute>
                            } />
                            <Route path="/performance-reports" element={
                              <AuthorizedRoute
                                permissions="access_performance_reports"
                                permissionExemptRoles={['organization', 'administrator']}
                                module="sessions"
                                action="reports"
                              >
                                <ReportsPage />
                              </AuthorizedRoute>
                            } />
                            <Route path="/settings/database-studio" element={
                              <RoleOnlyRoute roles={['administrator']}>
                                <DatabaseStudio />
                              </RoleOnlyRoute>
                            } />
                            <Route path="/activity-logs" element={
                              <AuthorizedRoute
                              >
                                <ActivityLogs />
                              </AuthorizedRoute>
                            } />

                            {/* ACCOUNTS MODULE ROUTES */}
                            <Route path="/accounts" element={<Navigate to="/accounts/dashboard" replace />} />
                            <Route path="/accounts/dashboard" element={<AccountsDashboard />} />
                            <Route path="/accounts/vouchers/:type" element={<VoucherListPage />} />
                            <Route path="/accounts/sales/:type" element={<VoucherListPage />} />
                            <Route path="/accounts/purchase/:type" element={<VoucherListPage />} />
                            <Route path="/accounts/automation/:type" element={<VoucherListPage />} />
                            <Route path="/accounts/banking/:subpage" element={<VoucherListPage />} />
                            <Route path="/accounts/gst/:subpage" element={<VoucherListPage />} />
                            <Route path="/accounts/budgets/:subpage" element={<VoucherListPage />} />
                            <Route path="/accounts/period-close/:subpage" element={<VoucherListPage />} />
                            <Route path="/accounts/audit/:subpage" element={<VoucherListPage />} />
                            <Route path="/accounts/controls/:subpage" element={<VoucherListPage />} />
                            <Route path="/accounts/approvals/:type" element={<VoucherListPage />} />
                            <Route path="/accounts/masters/:entity" element={<MastersListPage />} />
                            <Route path="/accounts/reports/:reportId" element={<AccountsReportsPage />} />
                            <Route path="/accounts/settings/:subpage" element={<MastersListPage />} />


                            {/* Phase 3: legacy role-prefixed bookmarks â†’ canonical tree */}
                            <Route
                              path="/agent/*"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/manager/*"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/other/*"
                              element={<RoleBasedRedirect />}
                            />

                          </Route>
                          <Route path="*" element={<RoleBasedRedirect />} />
                        </Routes>
                        </Suspense>
                      </ModuleProvider>
                    </FormProvider>
                  </FeatureProvider>
                </PermissionProvider>
                </AuthorizationProvider>
                <Toaster
                  position="top-right"
                  richColors
                  closeButton
                  expand={false}
                  offset={80}
                />
              </CallProvider>
            </SocketProvider>
        </AuthProvider>
      </BrowserRouter>
      </ErrorBoundary>
    </ThemeProvider>
  )
}

function RoleOnlyRoute({ roles, children }: { roles: CrmRole[]; children: ReactNode }) {
  const { data: profile, loading: profileLoading } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  if (profileLoading || permissionsLoading || featuresLoading || authzLoading) {
    return <Loader label="Loading access..." fullScreen />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (!roles.includes(profile.role)) {
    return <Navigate to={resolveDashboardRoute(profile, hasPermission, hasFeature, can)} replace />;
  }

  return <>{children}</>;
}
function RootRedirect() {
  const { isAuthenticated, loading: sessionLoading } = useAuth();
  const { data: profile, loading: profileLoading } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  if (sessionLoading || profileLoading || permissionsLoading || featuresLoading || authzLoading) {
    return <Loader label="Loading..." fullScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  const home = resolveHomeRoute(profile, hasPermission, hasFeature, can);
  return <Navigate to={home} replace />;
}

function DashboardRoute() {
  const { data: profile, loading: profileLoading } = useProfile();
  const { hasPermission, isLoading: permissionsLoading } = usePermissions();
  const { hasFeature, isLoading: featuresLoading } = useFeatures();
  const { can, isLoading: authzLoading } = useAuthorizationAccess();

  if (profileLoading || permissionsLoading || featuresLoading || authzLoading) {
    return <Loader label="..." fullScreen />;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  const dashboardPath = getCanonicalRoute("/dashboard", profile.role);
  const home = resolveDashboardRoute(profile, hasPermission, hasFeature, can);

  if (home !== dashboardPath) {
    return <Navigate to={home} replace />;
  }

  return <Dashboard />;
}


