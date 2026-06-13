import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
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
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SocketProvider } from "./components/layout/SocketProvider";
import { CallProvider } from "./context/CallContext";
import AppLayout from "./components/layout/AppLayout";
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
import UnitReleaseRequests from "./pages/manager/UnitReleaseRequests";
import ProfileSettings from "./pages/profile/ProfileSettings";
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
import CallerLivePage from "./pages/calls/CallerLive";
import Activities from "./pages/activities/Activities";
import PrivacyPolicy from "./pages/auth/PrivacyPolicy";
import TermsOfService from "./pages/auth/TermsOfService";
import Support from "./pages/auth/Support";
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
import BiometricIntegration from "./pages/hrms/BiometricIntegration";
import MyPerformance from "./pages/hrms/performance/MyPerformance";
import EmployeePerformancePage from "./pages/hrms/performance/EmployeePerformancePage";
import OrganizationAnalytics from "./pages/hrms/performance/OrganizationAnalytics";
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
import FeedbackList from "./pages/feedback/FeedbackList";
import CreateFeedback from "./pages/feedback/CreateFeedback";
import FeedbackDetail from "./pages/feedback/FeedbackDetail";
import PlanManagement from "./pages/subscriptions/PlanManagement";
import ClientSubscriptions from "./pages/subscriptions/ClientSubscriptions";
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
import { RoleBasedRedirect } from "./components/layout/RoleBasedRedirect";

import Departments from "./pages/hrms/department/Departments";

export default function App() {
  return (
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
                                <AppLayout />
                              </ProtectedRoute>
                            }
                          >
                            <Route
                              path="/dashboard"
                              element={<DashboardRoute />}
                            />
                            <Route
                              path="/permission"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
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
                                  allowedRoles={[
                                    "organization",
                                    "manager",
                                    "agent",
                                  ]}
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
                                  allowedRoles={["agent"]}
                                  feature="deals"
                                >
                                  <AgentUnitReleaseRequests />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/performance"
                              element={
                                <AuthorizedRoute
                                  feature="hrms"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
                                >
                                  <MyPerformance />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/performance/employee/:employeeId"
                              element={
                                <AuthorizedRoute
                                  feature="hrms"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                              path="/tools/notification"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
                                  ]}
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
                              path="/organizations/createAdmin"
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
                                  feature="team_management"
                                >
                                  <CreateUser />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/lead-management"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization", "other", "manager"]}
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
                                  allowedRoles={["organization", "other", "manager"]}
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
                                  allowedRoles={["organization", "other", "manager"]}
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
                                  allowedRoles={[
                                    "organization",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
                                  feature="leads"
                                  permissionBypass={["access_leads"]}
                                >
                                  <LeadForm />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/leads/import"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/leads/import/create-sample"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/integrations"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                  allowedRoles={["organization", "manager", "agent"]}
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
                                <AuthorizedRoute
                                  allowedRoles={["organization", "administrator"]}
                                  feature="calling"
                                >
                                  <CallerLivePage />
                                </AuthorizedRoute>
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
                              path="/manager/my-team"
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
                              path="/manager/unit-release-requests"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="units"
                                >
                                  <UnitReleaseRequests />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/inventory/dashboard"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator", "organization"]}
                                  feature="units"
                                >
                                  <InventoryDashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/inventory/details"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator", "organization"]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
                                    "agent",
                                  ]}
                                  feature="units"
                                >
                                  <Projects />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/projects/new"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
                                    "agent",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
                                    "agent",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
                                    "agent",
                                  ]}
                                  feature="units"
                                  permissions="can_add_projects"
                                >
                                  <EditProject />
                                </AuthorizedRoute>
                              }
                            />
                            {/* Subscription Management */}
                            <Route
                              path="/subscriptions/plans"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
                                >
                                  <PlanManagement />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/subscriptions/active"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
                                >
                                  <ClientSubscriptions />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/manager/manage-inventory"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="units"
                                >
                                  <ManageInventory />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/profile"
                              element={<ProfileSettings />}
                            />
                            <Route
                              path="/hrms"
                              element={
                                <AuthorizedRoute
                                  feature="hrms"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
                                >
                                  <HRMSDashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/employees"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_employees"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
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
                                  allowedRoles={["hr"]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "manager",
                                    "agent",
                                    "hr",
                                    "other",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={["manager", "agent", "other"]}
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
                                  allowedRoles={["manager", "agent", "other"]}
                                >
                                  <LeaveBalance />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/performance-management"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_performance"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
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
                                  allowedRoles={["manager", "agent", "other"]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
                                >
                                  <ManageDocuments />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/tasks"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_tasks"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                    "other",
                                  ]}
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
                                  allowedRoles={[
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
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
                                  allowedRoles={["organization", "hr"]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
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
                                  allowedRoles={[
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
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
                                  allowedRoles={["agent", "other"]}
                                >
                                  <MyOffboardingStatus />
                                </AuthorizedRoute>
                              }
                            />
                            <Route path="/hrms/job-applications" element={
                              <AuthorizedRoute
                                feature="hrms_recruitment"
                                allowedRoles={['administrator', 'organization', 'hr']}
                              >
                                <JobApplicationsDashboard />
                              </AuthorizedRoute>
                            } />
                            <Route path="/hrms/job-applications/:id" element={
                              <AuthorizedRoute
                                feature="hrms_recruitment"
                                allowedRoles={['administrator', 'organization', 'hr']}
                              >
                                <JobApplicationDetail />
                              </AuthorizedRoute>
                            } />
                            <Route path="/hrms/recruitment/create-application" element={
                              <AuthorizedRoute
                                feature="hrms_recruitment"
                                allowedRoles={['administrator', 'organization', 'hr']}
                              >
                                <CreateApplication />
                              </AuthorizedRoute>
                            } />
                            <Route path="/hrms/recruitment" element={
                              <AuthorizedRoute
                                feature="hrms_recruitment"
                                allowedRoles={['administrator', 'organization', 'hr']}
                              >
                                <RecruitmentDashboard />
                              </AuthorizedRoute>
                            } />
                            <Route path="/hrms/recruitment/:id" element={
                              <AuthorizedRoute
                                feature="hrms_recruitment"
                                allowedRoles={['administrator', 'organization', 'hr']}
                              >
                                <RecruitmentDetail />
                              </AuthorizedRoute>
                            } />
                            <Route
                              path="/hrms/payroll"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_payroll"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <NativePayrollDashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/hrms/payroll/integration"
                              element={
                                <AuthorizedRoute
                                  feature="hrms_payroll"
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                  ]}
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
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                  ]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["hr"]}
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
                                  allowedRoles={["hr"]}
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
                                  allowedRoles={["hr"]}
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
                                  allowedRoles={[
                                    "hr",
                                    "organization",
                                    "administrator",
                                  ]}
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
                                  allowedRoles={[
                                    "hr",
                                    "organization",
                                    "administrator",
                                  ]}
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
                                  allowedRoles={[
                                    "hr",
                                    "organization",
                                    "administrator",
                                  ]}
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
                              path="/agent/dashboard"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/leads"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="leads"
                                >
                                  <Leads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/leads/create"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="leads"
                                >
                                  <LeadForm />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/leads/import"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="leads"
                                >
                                  <ImportLeads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/leads/import/create-sample"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="leads"
                                >
                                  <CreateSampleFilePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/deals"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/deals/won"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/deals/lost"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/deals/reopen-requests"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/deals/unit-release-requests"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="deals"
                                >
                                  <AgentUnitReleaseRequests />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="units"
                                >
                                  <OverdueUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/inventory/overdue-price-units"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="units"
                                >
                                  <OverduePriceUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/calls/history"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="calling"
                                >
                                  <IvrWalePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/calls/:callId"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="calling"
                                >
                                  <CallDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/calls/completed"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="calling"
                                >
                                  <CompletedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/calls/missed"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="calling"
                                >
                                  <MissedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/tasks/open"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/tasks/closed"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/dashboard"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["channel_partner"]}
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/channel-partner/leads"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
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
                                  allowedRoles={["channel_partner"]}
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/manager/dashboard"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/other/dashboard"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["other"]}
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/leads"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="leads"
                                >
                                  <Leads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/leads/create"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="leads"
                                >
                                  <LeadForm />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/leads/import"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="leads"
                                >
                                  <ImportLeads />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/leads/import/create-sample"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="leads"
                                >
                                  <CreateSampleFilePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/deals"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="units"
                                >
                                  <OverdueUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/inventory/overdue-price-units"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="units"
                                >
                                  <OverduePriceUnits />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/deals/won"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/deals/lost"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/deals/reopen-requests"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="deals"
                                >
                                  <Deals />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/calls/history"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="calling"
                                >
                                  <IvrWalePage />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/calls/completed"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="calling"
                                >
                                  <CompletedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/calls/missed"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="calling"
                                >
                                  <MissedCalls />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/calls/:callId"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="calling"
                                >
                                  <CallDetails />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/tasks/open"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/tasks/closed"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="tasks"
                                >
                                  <Activities />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/team"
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
                            path="/manager/team/create"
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
                              path="/agent/team"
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
                            path="/agent/team/create"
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
                              path="/other/my-team"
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
                            path="/other/team/create"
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
                              path="/manager/projects"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="units"
                                >
                                  <Projects />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/agent/projects"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["agent"]}
                                  feature="units"
                                >
                                  <Projects />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/inventory/unit-release-requests"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="units"
                                >
                                  <UnitReleaseRequests />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/lead-management"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/lead-management/create"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/manager/lead-management/edit/:ruleId"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["manager"]}
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/other/lead-management"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["other"]}
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/other/lead-management/create"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["other"]}
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/other/lead-management/edit/:ruleId"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["other"]}
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </AuthorizedRoute>
                              }
                            />

                            <Route
                              path="/organization/dashboard"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/leads"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
                                  feature="team_management"
                                >
                                  <CreateUser />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/projects"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["organization"]}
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
                                  allowedRoles={["administrator"]}
                                >
                                  <Dashboard />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/leads"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator"]}
                                >
                                  <Organizations />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/organizations/alsdmlaiwwo4gdfogoenereo"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
                                >
                                  <AddOrganization />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/organizations/tokens"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
                                >
                                  <OrganizationTokens />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/users"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
                                >
                                  <UsersList />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/channel-partners"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
                                >
                                  <ManageChannelPartners />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/independent-team"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
                                >
                                  <ManageIndependentTeam />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/channel-partners"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
                                >
                                  <ManageChannelPartners />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/organization/independent-team"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["organization"]}
                                >
                                  <ManageIndependentTeam />
                                </AuthorizedRoute>
                              }
                            />
                            <Route
                              path="/superadmin/inventory/overdue-units"
                              element={
                                <AuthorizedRoute
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator", "organization", "manager", "agent"]}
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
                                  allowedRoles={["administrator"]}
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
                                  allowedRoles={["administrator"]}
                                  feature="units"
                                >
                                  <InventoryDashboard />
                                </AuthorizedRoute>
                              }
                            />

                            <Route path="/active-sessions" element={
                              <AuthorizedRoute
                                allowedRoles={['organization', 'administrator', 'super_admin']}
                              >
                                <ActiveSessions />
                              </AuthorizedRoute>
                            } />
                            <Route path="/performance-reports" element={
                              <AuthorizedRoute
                                allowedRoles={['organization', 'administrator', 'super_admin']}
                              >
                                <ReportsPage />
                              </AuthorizedRoute>
                            } />
                            <Route path="/activity-logs" element={
                              <AuthorizedRoute
                                allowedRoles={['organization', 'administrator', 'super_admin']}
                              >
                                <ActivityLogs />
                              </AuthorizedRoute>
                            } />


                            <Route
                              path="/dashboard"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/leads"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/leads/create-leads"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/calls"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/activities"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/activities/closed"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/my-organization"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/manager/my-team"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/projects"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/inventory/overdue-units"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/manager/unit-release-requests"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/integrations/ad-platforms"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/integrations/calling"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/integrations/website"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/integrations/webhook"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/lead-management"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/organizations"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/organizations/new"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/organizations/create"
                              element={<RoleBasedRedirect />}
                            />
                            <Route
                              path="/organizations/tokens"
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
  );
}

function RootRedirect() {
  const { data: profile, loading } = useProfile();
  const { hasPermission } = usePermissions();

  if (loading) {
    return null;
  }

  if (!profile) {
    return <Navigate to="/login" replace />;
  }

  if (profile.role === "hr") {
    return <Navigate to="/hrms" replace />;
  }

  const hasLeadsAccess =
    profile.role === "other" &&
    (hasPermission("access_leads") || hasPermission("access_leads_readonly"));

  if (profile.role === "other" && !hasLeadsAccess) {
    return <Navigate to="/hrms" replace />;
  }

  // Redirect to role-based dashboard
  const rolePrefix =
    profile?.role === "agent"
      ? "/agent"
      : profile?.role === "manager"
        ? "/manager"
        : profile?.role === "channel_partner"
          ? "/channel-partner"
          : profile?.role === "organization"
            ? "/organization"
            : profile?.role === "administrator"
              ? "/superadmin"
              : profile?.role === "other"
                ? "/other"
                : "/dashboard";
  return <Navigate to={`${rolePrefix}/dashboard`} replace />;
}

function DashboardRoute() {
  const { data: profile, loading } = useProfile();
  const { hasPermission } = usePermissions();

  if (loading) {
    return null;
  }

  if (profile?.role === "hr") {
    return <Navigate to="/hrms" replace />;
  }

  const hasLeadsAccess =
    profile?.role === "other" &&
    (hasPermission("access_leads") || hasPermission("access_leads_readonly"));

  if (profile?.role === "other" && !hasLeadsAccess) {
    return <Navigate to="/hrms" replace />;
  }

  // Redirect to role-based dashboard
  const rolePrefix =
    profile?.role === "agent"
      ? "/agent"
      : profile?.role === "manager"
        ? "/manager"
        : profile?.role === "channel_partner"
          ? "/channel-partner"
          : profile?.role === "organization"
            ? "/organization"
            : profile?.role === "administrator"
              ? "/superadmin"
              : profile?.role === "other"
                ? "/other"
                : "/dashboard";
  return <Navigate to={`${rolePrefix}/dashboard`} replace />;
}
