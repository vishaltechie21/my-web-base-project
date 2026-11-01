import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import type { ReactNode } from "react";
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
import Login from "./pages/auth/Login";
import Dashboard from "./pages/dashboard/Dashboard";
import PermissionsPage from "./components/PermissionsPage";
import Leads from "./pages/leads/Leads";
import LeadProfile from "./pages/lead_profile/lead_profile";
import LeadWhatsapp from "./pages/lead_profile/lead_whatsapp";
import Deals from "./pages/deals/Deals";
import AgentUnitReleaseRequests from "./pages/deals/AgentUnitReleaseRequests";
import AddOrganization from "./pages/organizations/AddOrganization";
import Organizations from "./pages/organizations/Organizations";
import OrganizationDetails from "./pages/organizations/OrganizationDetails";
import OrganizationTokens from "./pages/organizations/OrganizationTokens";
import MyOrganization from "./pages/organizations/MyOrganization";
import CreateUser from "./pages/organizations/CreateUser";
import UsersList from "./pages/users/UsersList";
import ManageChannelPartners from "./pages/users/ManageChannelPartners";
import ManageIndependentTeam from "./pages/users/ManageIndependentTeam";
import LeadManagement from "./pages/lead-management/LeadManagement";
import CreateAssignmentRule from "./pages/lead-management/CreateAssignmentRule";

import "./App.css";
import { Toaster } from "sonner";
import LeadForm from "./pages/leads/CreateLeads";
import ImportLeads from "./pages/leads/ImportLeads";
import CreateSampleFilePage from "./pages/leads/CreateSampleFilePage";
import TeamPageRouter from "./components/layout/TeamPageRouter";
import UnitReleaseRequestsRouter from "./components/layout/UnitReleaseRequestsRouter";
import ProfileSettings from "./pages/profile/ProfileSettings";
import DatabaseStudio from "./pages/admin/DatabaseStudio";
import ManageInventory from "./pages/manager/ManageInventory";
import HrmsProfileSettings from "./pages/hrms/ProfileSettings";
import GoogleAdsCallback from "./pages/integrations/GoogleAdsCallback";
import GoogleAdsDashboard from "./pages/google-ads/Dashboard";
import GoogleAdsCampaigns from "./pages/google-ads/Campaigns";
import GoogleAdsCampaignDetails from "./pages/google-ads/CampaignDetails";
import GoogleAdsAdGroups from "./pages/google-ads/AdGroups";
import GoogleAdsAdGroupDetails from "./pages/google-ads/AdGroupDetails";
import GoogleAdsKeywords from "./pages/google-ads/Keywords";
import GoogleAdsKeywordDetails from "./pages/google-ads/KeywordDetails";
import GoogleAdsAds from "./pages/google-ads/Ads";
import GoogleAdsAdDetails from "./pages/google-ads/AdDetails";
import GoogleAdsReports from "./pages/google-ads/Reports";
import GoogleAdsConversions from "./pages/google-ads/Conversions";
import GoogleAdsConversionDetails from "./pages/google-ads/ConversionDetails";
import GoogleAdsAudiences from "./pages/google-ads/Audiences";
import GoogleAdsBiddingStrategies from "./pages/google-ads/BiddingStrategies";
import GoogleAdsSearchTerms from "./pages/google-ads/SearchTerms";
import GoogleAdsOptimization from "./pages/google-ads/Optimization";
import MetaAdsCallback from "./pages/integrations/MetaAdsCallback";
import LinkedInAdsCallback from "./pages/integrations/LinkedInAdsCallback";
import XAdsCallback from "./pages/integrations/XAdsCallback";
import TataTeleConfig from "./pages/integrations/TataTeleConfig";
import CallerDeskConfig from "./pages/integrations/Callerdeskconfig";
import IvrWaleConfig from "./pages/integrations/IvrWaleConfig";
import MetaWebhookConfig from "./pages/integrations/MetaWebhookConfig";
import CallingPlatforms from "./pages/integrations/CallingPlatforms";
import AdPlatforms from "./pages/integrations/AdPlatforms";
import MetaManualLinkPage from "./pages/integrations/MetaManualLinkPage";
import WebsiteIntegrations from "./pages/integrations/WebsiteIntegrations";
import WebhookIntegrations from "./pages/integrations/WebhookIntegrations";
import WhatsAppTemplates from "./pages/integrations/WhatsAppTemplates";
import WhatsAppConversations from "./pages/integrations/WhatsAppConversations";
import WhatsAppHistory from "./pages/integrations/WhatsAppHistory";
import WhatsAppWorkflow from "./pages/integrations/WhatsAppWorkflow";
import WhatsAppWorkflowBuilder from "./pages/integrations/WhatsAppWorkflowBuilder";
import WhatsAppDemoChat from "./pages/integrations/WhatsAppDemoChat";
import LiveMessages from "./pages/messages/LiveMessages";

// Removed CallManagementPage in favor of IvrWalePage
import CallDetails from "./pages/calls/CallDetails";
import MissedCalls from "./pages/calls/MissedCalls";
import CompletedCalls from "./pages/calls/CompletedCalls";
import TataTelePage from "./pages/calls/TataTele";
import CallerDeskPage from "./pages/calls/CallerDesk";
import IvrWalePage from "./pages/calls/IvrWale";
import CallHistoryPage from "./pages/calls/CallHistory";
import CallerLivePage from "./pages/calls/CallerLive";
import Activities from "./pages/activities/Activities";
import PrivacyPolicy from "./pages/auth/PrivacyPolicy";
import TermsOfService from "./pages/auth/TermsOfService";
import Support from "./pages/auth/Support";
import SupportTickets from "./pages/SupportTickets";
import SupportTicketDetail from "./pages/SupportTicketDetail";
import Projects from "./pages/projects/Projects";
import CreateProject from "./pages/projects/CreateProject";
import EditProject from "./pages/projects/EditProject";
import ProjectDetail from "./pages/projects/ProjectDetail";
import OverdueUnits from "./pages/inventory/OverdueUnits";
import OverduePriceUnits from "./pages/inventory/OverduePriceUnits";
import InventoryDashboard from "./pages/inventory/InventoryDashboard";
import InventoryStatusDetails from "./pages/inventory/InventoryStatusDetails";
import HRMSDashboard from "./pages/hrms/Dashboard";
import Employees from "./pages/hrms/Employees";
import EmployeeProfile from "./pages/hrms/EmployeeProfile";
import Attendance from "./pages/hrms/Attendance";
import Leaves from "./pages/hrms/Leaves";
import Performance from "./pages/hrms/Performance";
import Documents from "./pages/hrms/EmployeeDocuments";
import ManageDocuments from "./pages/hrms/ManageDocuments";
import TeamDocuments from "./pages/hrms/TeamDocuments";
import Tasks from "./pages/hrms/Tasks";
import Onboarding from "./pages/hrms/Onboarding";
import CreateOnboarding from "./pages/hrms/onboarding/CreateOnboarding";
import OnboardingDetail from "./pages/hrms/onboarding/OnboardingDetail";
import OnboardingChecklists from "./pages/hrms/onboarding/OnboardingChecklists";
import Offboarding from "./pages/hrms/Offboarding";
import CreateOffboarding from "./pages/hrms/offboarding/CreateOffboarding";
import OffboardingChecklists from "./pages/hrms/offboarding/OffboardingChecklists";
import JobApplicationsDashboard from './pages/hrms/recruitment/JobApplicationsDashboard'
import JobApplicationDetail from './pages/hrms/recruitment/JobApplicationDetail'
import RecruitmentDashboard from './pages/hrms/recruitment/RecruitmentDashboard'
import RecruitmentDetail from './pages/hrms/recruitment/RecruitmentDetail'
import CreateApplication from './pages/hrms/recruitment/CreateApplication'
import OffboardingDetail from "./pages/hrms/offboarding/OffboardingDetail";
import MyOffboardingStatus from "./pages/hrms/offboarding/MyOffboardingStatus";
import NativePayrollDashboard from "./pages/hrms/NativePayrollDashboard";
import PayrollIntegration from "./pages/hrms/PayrollIntegration";
import MySalary from "./pages/hrms/MySalary";
import BiometricIntegration from "./pages/hrms/BiometricIntegration";
import MyPerformance from "./pages/hrms/performance/MyPerformance";
import EmployeePerformancePage from "./pages/hrms/performance/EmployeePerformancePage";
import OrganizationAnalytics from "./pages/hrms/performance/OrganizationAnalytics";
import TeamPerformance from "./pages/hrms/TeamPerformance";
import OrganizationAnalyticsCRM from "./pages/organizations/Analytics";
import OrganizationHrList from "./pages/organizations/hr/HrList";
import CreateHr from "./pages/organizations/hr/CreateHr";
import AssignHr from "./pages/organizations/hr/AssignHr";
import HrEmployees from "./pages/hr/HrEmployees";
import HrLeaves from "./pages/hr/HrLeaves";
import ManageNotices from "./pages/hr/ManageNotices";
import ManualAttendance from "./pages/hrms/ManualAttendance";
import WorkingShifts from "./pages/hrms/WorkingShifts";
import EmployeeAttendanceDetail from "./pages/hrms/EmployeeAttendanceDetail";
import TodayAttendanceManagement from "./pages/hrms/TodayAttendanceManagement";
import LeavePolicy from "./pages/hrms/leaves/LeavePolicy";
import LeaveApprovals from "./pages/hrms/leaves/LeaveApprovals";
import LeaveApply from "./pages/hrms/leaves/LeaveApply";
import LeaveBalance from "./pages/hrms/leaves/LeaveBalance";
import TeamLeaves from "./pages/hrms/leaves/TeamLeaves";
import FeedbackList from "./pages/feedback/FeedbackList";
import AccountsDashboard from "./modules/accounts/pages/AccountsDashboard";
import VoucherListPage from "./modules/accounts/pages/VoucherListPage";
import MastersListPage from "./modules/accounts/pages/MastersListPage";
import AccountsReportsPage from "./modules/accounts/pages/ReportsPage";
import CreateFeedback from "./pages/feedback/CreateFeedback";
import FeedbackDetail from "./pages/feedback/FeedbackDetail";
import PlanManagement from "./pages/subscriptions/PlanManagement";
import ClientSubscriptions from "./pages/subscriptions/ClientSubscriptions";
import CreateSubscription from "./pages/subscriptions/CreateSubscription";
import SubscriptionRequests from "./pages/subscriptions/SubscriptionRequests";
import MySubscription from "./pages/subscriptions/MySubscription";
import PropertyAnalyticsDetail from "./pages/organizations/PropertyAnalyticsDetail";
import AnalyticsMetricDetail from "./pages/organizations/AnalyticsMetricDetail";
import AppraisalDashboard from "./pages/hrms/AppraisalDashboard";
import EmployeeAppraisalView from "./pages/hrms/EmployeeAppraisalView";
import PerformanceDashboard from "./pages/performance/PerformanceDashboard";
import AgentPerformanceReport from "./pages/performance/AgentPerformanceReport";
import CommunicationsTest from "./pages/tools/CommunicationsTest";
import CreateNotice from "./pages/hr/CreateNotice";
import ActiveSessions from './pages/sessions/ActiveSessions'
import ActivityLogs from './pages/sessions/ActivityLogs'
import ReportsPage from './pages/sessions/Reports'
import { useProfile } from "./hooks/useProfile";
import { usePermissions } from "./components/layout/permissions-context";
import { useFeatures } from "./hooks/useFeatures";
import { useAuthorizationAccess } from "./components/layout/authorization-context";
import { useAuth } from "./components/layout/auth-context";
import { RoleBasedRedirect } from "./components/layout/RoleBasedRedirect";
import { resolveHomeRoute, resolveDashboardRoute } from "./utils/resolveHomeRoute";
import { getCanonicalRoute } from "./utils/canonicalRoutes";
import NoAccess from "./pages/NoAccess";
import Loader from "./components/Loader";

import Departments from "./pages/hrms/department/Departments";

import { ThemeProvider } from './context/ThemeContext'
import type { CrmRole } from "./types/user";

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
                              path="/hrms/payroll/integration"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_payroll"
                                >
                                  <PayrollIntegration />
                                </AuthorizedRoute>
                              }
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


