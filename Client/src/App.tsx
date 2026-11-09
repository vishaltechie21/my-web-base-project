import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { lazy, Suspense, type ReactNode } from "react";
import { AuthProvider } from "./components/layout/AuthProvider";
import { AuthorizationProvider } from "./components/layout/AuthorizationProvider";
import { PermissionProvider } from "./components/layout/PermissionProvider";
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
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SocketProvider } from "./components/layout/SocketProvider";
import { CallProvider } from "./context/CallContext";
import AppLayout from "./components/layout/AppLayout";
import SubscriptionGuard from "./components/layout/SubscriptionGuard";
import TeamPageRouter from "./components/layout/TeamPageRouter";
import UnitReleaseRequestsRouter from "./components/layout/UnitReleaseRequestsRouter";
import { useProfile } from "./hooks/useProfile";
import { usePermissions } from "./components/layout/permissions-context";
import { useFeatures } from "./hooks/useFeatures";
import { useAuthorizationAccess } from "./components/layout/authorization-context";
import { useAuth } from "./components/layout/auth-context";
import { RoleBasedRedirect } from "./components/layout/RoleBasedRedirect";
import { resolveHomeRoute, resolveDashboardRoute } from "./utils/resolveHomeRoute";
import { getCanonicalRoute } from "./utils/canonicalRoutes";
import Loader from "./components/Loader";
import { ThemeProvider } from './context/ThemeContext';
import type { CrmRole } from "./types/user";
import { Toaster } from "sonner";
import "./App.css";

// Lazy-loaded routes for code splitting and instant page load
const Login = lazy(() => import("./pages/auth/Login"));
const Dashboard = lazy(() => import("./pages/crm/dashboard/Dashboard"));
const PermissionsPage = lazy(() => import("./components/PermissionsPage"));
const Leads = lazy(() => import("./pages/crm/leads/Leads"));
const LeadProfile = lazy(() => import("./pages/crm/lead_profile/lead_profile"));
const LeadWhatsapp = lazy(() => import("./pages/crm/lead_profile/lead_whatsapp"));
const Deals = lazy(() => import("./pages/crm/deals/Deals"));
const AgentUnitReleaseRequests = lazy(() => import("./pages/crm/deals/AgentUnitReleaseRequests"));
const AddOrganization = lazy(() => import("./pages/organizations/AddOrganization"));
const Organizations = lazy(() => import("./pages/organizations/Organizations"));
const OrganizationDetails = lazy(() => import("./pages/organizations/OrganizationDetails"));
const OrganizationTokens = lazy(() => import("./pages/organizations/OrganizationTokens"));
const MyOrganization = lazy(() => import("./pages/organizations/MyOrganization"));
const CreateUser = lazy(() => import("./pages/organizations/CreateUser"));
const UsersList = lazy(() => import("./pages/users/UsersList"));
const ManageChannelPartners = lazy(() => import("./pages/users/ManageChannelPartners"));
const ManageIndependentTeam = lazy(() => import("./pages/users/ManageIndependentTeam"));
const LeadManagement = lazy(() => import("./pages/crm/lead-management/LeadManagement"));
const CreateAssignmentRule = lazy(() => import("./pages/crm/lead-management/CreateAssignmentRule"));
const LeadForm = lazy(() => import("./pages/crm/leads/CreateLeads"));
const ImportLeads = lazy(() => import("./pages/crm/leads/ImportLeads"));
const CreateSampleFilePage = lazy(() => import("./pages/crm/leads/CreateSampleFilePage"));
const ProfileSettings = lazy(() => import("./pages/profile/ProfileSettings"));
const DatabaseStudio = lazy(() => import("./pages/admin/DatabaseStudio"));
const ManageInventory = lazy(() => import("./pages/manager/ManageInventory"));
const HrmsProfileSettings = lazy(() => import("./pages/hrms/ProfileSettings"));
const GoogleAdsCallback = lazy(() => import("./pages/crm/integrations/GoogleAdsCallback"));
const GoogleAdsDashboard = lazy(() => import("./pages/crm/google-ads/Dashboard"));
const GoogleAdsCampaigns = lazy(() => import("./pages/crm/google-ads/Campaigns"));
const GoogleAdsCampaignDetails = lazy(() => import("./pages/crm/google-ads/CampaignDetails"));
const GoogleAdsAdGroups = lazy(() => import("./pages/crm/google-ads/AdGroups"));
const GoogleAdsAdGroupDetails = lazy(() => import("./pages/crm/google-ads/AdGroupDetails"));
const GoogleAdsKeywords = lazy(() => import("./pages/crm/google-ads/Keywords"));
const GoogleAdsKeywordDetails = lazy(() => import("./pages/crm/google-ads/KeywordDetails"));
const GoogleAdsAds = lazy(() => import("./pages/crm/google-ads/Ads"));
const GoogleAdsAdDetails = lazy(() => import("./pages/crm/google-ads/AdDetails"));
const GoogleAdsReports = lazy(() => import("./pages/crm/google-ads/Reports"));
const GoogleAdsConversions = lazy(() => import("./pages/crm/google-ads/Conversions"));
const GoogleAdsConversionDetails = lazy(() => import("./pages/crm/google-ads/ConversionDetails"));
const GoogleAdsAudiences = lazy(() => import("./pages/crm/google-ads/Audiences"));
const GoogleAdsBiddingStrategies = lazy(() => import("./pages/crm/google-ads/BiddingStrategies"));
const GoogleAdsSearchTerms = lazy(() => import("./pages/crm/google-ads/SearchTerms"));
const GoogleAdsOptimization = lazy(() => import("./pages/crm/google-ads/Optimization"));
const MetaAdsCallback = lazy(() => import("./pages/crm/integrations/MetaAdsCallback"));
const LinkedInAdsCallback = lazy(() => import("./pages/crm/integrations/LinkedInAdsCallback"));
const XAdsCallback = lazy(() => import("./pages/crm/integrations/XAdsCallback"));
const TataTeleConfig = lazy(() => import("./pages/crm/integrations/TataTeleConfig"));
const CallerDeskConfig = lazy(() => import("./pages/crm/integrations/Callerdeskconfig"));
const IvrWaleConfig = lazy(() => import("./pages/crm/integrations/IvrWaleConfig"));
const MetaWebhookConfig = lazy(() => import("./pages/crm/integrations/MetaWebhookConfig"));
const CallingPlatforms = lazy(() => import("./pages/crm/integrations/CallingPlatforms"));
const AdPlatforms = lazy(() => import("./pages/crm/integrations/AdPlatforms"));
const MetaManualLinkPage = lazy(() => import("./pages/crm/integrations/MetaManualLinkPage"));
const WebsiteIntegrations = lazy(() => import("./pages/crm/integrations/WebsiteIntegrations"));
const WebhookIntegrations = lazy(() => import("./pages/crm/integrations/WebhookIntegrations"));
const WhatsAppTemplates = lazy(() => import("./pages/crm/integrations/WhatsAppTemplates"));
const WhatsAppConversations = lazy(() => import("./pages/crm/integrations/WhatsAppConversations"));
const WhatsAppHistory = lazy(() => import("./pages/crm/integrations/WhatsAppHistory"));
const WhatsAppWorkflow = lazy(() => import("./pages/crm/integrations/WhatsAppWorkflow"));
const WhatsAppWorkflowBuilder = lazy(() => import("./pages/crm/integrations/WhatsAppWorkflowBuilder"));
const WhatsAppDemoChat = lazy(() => import("./pages/crm/integrations/WhatsAppDemoChat"));
const LiveMessages = lazy(() => import("./pages/crm/messages/LiveMessages"));
const CallDetails = lazy(() => import("./pages/crm/calls/CallDetails"));
const MissedCalls = lazy(() => import("./pages/crm/calls/MissedCalls"));
const CompletedCalls = lazy(() => import("./pages/crm/calls/CompletedCalls"));
const TataTelePage = lazy(() => import("./pages/crm/calls/TataTele"));
const CallerDeskPage = lazy(() => import("./pages/crm/calls/CallerDesk"));
const IvrWalePage = lazy(() => import("./pages/crm/calls/IvrWale"));
const CallHistoryPage = lazy(() => import("./pages/crm/calls/CallHistory"));
const CallerLivePage = lazy(() => import("./pages/crm/calls/CallerLive"));
const Activities = lazy(() => import("./pages/crm/activities/Activities"));
const PrivacyPolicy = lazy(() => import("./pages/auth/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/auth/TermsOfService"));
const Support = lazy(() => import("./pages/auth/Support"));
const SupportTickets = lazy(() => import("./pages/crm/SupportTickets"));
const SupportTicketDetail = lazy(() => import("./pages/crm/SupportTicketDetail"));
const Projects = lazy(() => import("./pages/crm/projects/Projects"));
const CreateProject = lazy(() => import("./pages/crm/projects/CreateProject"));
const EditProject = lazy(() => import("./pages/crm/projects/EditProject"));
const ProjectDetail = lazy(() => import("./pages/crm/projects/ProjectDetail"));
const OverdueUnits = lazy(() => import("./pages/crm/inventory/OverdueUnits"));
const OverduePriceUnits = lazy(() => import("./pages/crm/inventory/OverduePriceUnits"));
const InventoryDashboard = lazy(() => import("./pages/crm/inventory/InventoryDashboard"));
const InventoryStatusDetails = lazy(() => import("./pages/crm/inventory/InventoryStatusDetails"));
const HRMSDashboard = lazy(() => import("./pages/hrms/Dashboard"));
const Employees = lazy(() => import("./pages/hrms/Employees"));
const EmployeeProfile = lazy(() => import("./pages/hrms/EmployeeProfile"));
const Attendance = lazy(() => import("./pages/hrms/Attendance"));
const Leaves = lazy(() => import("./pages/hrms/Leaves"));
const Performance = lazy(() => import("./pages/hrms/Performance"));
const Documents = lazy(() => import("./pages/hrms/EmployeeDocuments"));
const ManageDocuments = lazy(() => import("./pages/hrms/ManageDocuments"));
const TeamDocuments = lazy(() => import("./pages/hrms/TeamDocuments"));
const Tasks = lazy(() => import("./pages/hrms/Tasks"));
const Onboarding = lazy(() => import("./pages/hrms/Onboarding"));
const CreateOnboarding = lazy(() => import("./pages/hrms/onboarding/CreateOnboarding"));
const OnboardingDetail = lazy(() => import("./pages/hrms/onboarding/OnboardingDetail"));
const OnboardingChecklists = lazy(() => import("./pages/hrms/onboarding/OnboardingChecklists"));
const Offboarding = lazy(() => import("./pages/hrms/Offboarding"));
const CreateOffboarding = lazy(() => import("./pages/hrms/offboarding/CreateOffboarding"));
const OffboardingChecklists = lazy(() => import("./pages/hrms/offboarding/OffboardingChecklists"));
const JobApplicationsDashboard = lazy(() => import('./pages/hrms/recruitment/JobApplicationsDashboard'));
const JobApplicationDetail = lazy(() => import('./pages/hrms/recruitment/JobApplicationDetail'));
const RecruitmentDashboard = lazy(() => import('./pages/hrms/recruitment/RecruitmentDashboard'));
const RecruitmentDetail = lazy(() => import('./pages/hrms/recruitment/RecruitmentDetail'));
const CreateApplication = lazy(() => import('./pages/hrms/recruitment/CreateApplication'));
const OffboardingDetail = lazy(() => import("./pages/hrms/offboarding/OffboardingDetail"));
const MyOffboardingStatus = lazy(() => import("./pages/hrms/offboarding/MyOffboardingStatus"));
const NativePayrollDashboard = lazy(() => import("./pages/hrms/NativePayrollDashboard"));

const MySalary = lazy(() => import("./pages/hrms/MySalary"));
const BiometricIntegration = lazy(() => import("./pages/hrms/BiometricIntegration"));
const MyPerformance = lazy(() => import("./pages/hrms/performance/MyPerformance"));
const EmployeePerformancePage = lazy(() => import("./pages/hrms/performance/EmployeePerformancePage"));
const OrganizationAnalytics = lazy(() => import("./pages/hrms/performance/OrganizationAnalytics"));
const TeamPerformance = lazy(() => import("./pages/hrms/TeamPerformance"));
const OrganizationAnalyticsCRM = lazy(() => import("./pages/organizations/Analytics"));
const OrganizationHrList = lazy(() => import("./pages/organizations/hr/HrList"));
const CreateHr = lazy(() => import("./pages/organizations/hr/CreateHr"));
const AssignHr = lazy(() => import("./pages/organizations/hr/AssignHr"));
const HrEmployees = lazy(() => import("./pages/hrms/HrEmployees"));
const HrLeaves = lazy(() => import("./pages/hrms/HrLeaves"));
const ManageNotices = lazy(() => import("./pages/hrms/notices/ManageNotices"));
const ManualAttendance = lazy(() => import("./pages/hrms/ManualAttendance"));
const WorkingShifts = lazy(() => import("./pages/hrms/WorkingShifts"));
const EmployeeAttendanceDetail = lazy(() => import("./pages/hrms/EmployeeAttendanceDetail"));
const TodayAttendanceManagement = lazy(() => import("./pages/hrms/TodayAttendanceManagement"));
const LeavePolicy = lazy(() => import("./pages/hrms/leaves/LeavePolicy"));
const LeaveApprovals = lazy(() => import("./pages/hrms/leaves/LeaveApprovals"));
const LeaveApply = lazy(() => import("./pages/hrms/leaves/LeaveApply"));
const LeaveBalance = lazy(() => import("./pages/hrms/leaves/LeaveBalance"));
const TeamLeaves = lazy(() => import("./pages/hrms/leaves/TeamLeaves"));
const FeedbackList = lazy(() => import("./pages/feedback/FeedbackList"));
const CreateFeedback = lazy(() => import("./pages/feedback/CreateFeedback"));
const FeedbackDetail = lazy(() => import("./pages/feedback/FeedbackDetail"));
const PlanManagement = lazy(() => import("./pages/subscriptions/PlanManagement"));
const ClientSubscriptions = lazy(() => import("./pages/subscriptions/ClientSubscriptions"));
const CreateSubscription = lazy(() => import("./pages/subscriptions/CreateSubscription"));
const SubscriptionRequests = lazy(() => import("./pages/subscriptions/SubscriptionRequests"));
const MySubscription = lazy(() => import("./pages/subscriptions/MySubscription"));
const PropertyAnalyticsDetail = lazy(() => import("./pages/organizations/PropertyAnalyticsDetail"));
const AnalyticsMetricDetail = lazy(() => import("./pages/organizations/AnalyticsMetricDetail"));
const AppraisalDashboard = lazy(() => import("./pages/hrms/AppraisalDashboard"));
const EmployeeAppraisalView = lazy(() => import("./pages/hrms/EmployeeAppraisalView"));
const PerformanceDashboard = lazy(() => import("./pages/performance/PerformanceDashboard"));
const AgentPerformanceReport = lazy(() => import("./pages/performance/AgentPerformanceReport"));
const CommunicationsTest = lazy(() => import("./pages/tools/CommunicationsTest"));
const CreateNotice = lazy(() => import("./pages/hrms/notices/CreateNotice"));
const ActiveSessions = lazy(() => import('./pages/sessions/ActiveSessions'));
const ActivityLogs = lazy(() => import('./pages/sessions/ActivityLogs'));
const ReportsPage = lazy(() => import('./pages/sessions/Reports'));
const Departments = lazy(() => import("./pages/hrms/department/Departments"));
const NoAccess = lazy(() => import("./pages/NoAccess"));
const AccountsDashboard = lazy(() => import("./modules/accounts/pages/AccountsDashboard"));
const VoucherListPage = lazy(() => import("./modules/accounts/pages/VoucherListPage"));
const MastersListPage = lazy(() => import("./modules/accounts/pages/MastersListPage"));
const AccountsReportsPage = lazy(() => import("./modules/accounts/pages/ReportsPage"));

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


