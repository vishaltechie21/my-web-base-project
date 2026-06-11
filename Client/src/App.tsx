import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./components/layout/AuthProvider";
import { AuthorizationProvider } from "./components/layout/AuthorizationProvider";
import { PermissionProvider } from "./components/layout/PermissionProvider";
import { FeatureProvider } from "./components/layout/FeatureProvider";
import { ModuleProvider } from "./components/layout/ModuleProvider";
import { FormProvider } from "./components/layout/FormContext";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { RoleGuard } from "./components/layout/RoleGuard";
import { FeatureGuard } from "./components/layout/FeatureGuard";
import { PermissionGuard } from "./components/layout/PermissionGuard";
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
import MyTeam from "./pages/manager/MyTeam";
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
          <AuthorizationProvider>
          <SocketProvider>
            <CallProvider>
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
                              <RoleGuard
                                allowedRoles={[
                                  "administrator",
                                  "organization",
                                  "manager",
                                  "other",
                                ]}
                              >
                                <PermissionsPage />
                              </RoleGuard>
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
                              <RoleGuard
                                allowedRoles={[
                                  "organization",
                                  "manager",
                                  "agent",
                                ]}
                              >
                                <FeatureGuard feature="live_messages">
                                  <LiveMessages />
                                </FeatureGuard>
                              </RoleGuard>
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
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="deals">
                                  <AgentUnitReleaseRequests />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/hrms/performance"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/performance/employee/:employeeId"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                  ]}
                                >
                                  <EmployeePerformancePage />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/performance/analytics"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <OrganizationAnalytics />
                                </RoleGuard>
                              </FeatureGuard>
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
                              <RoleGuard
                                allowedRoles={[
                                  "administrator",
                                  "organization",
                                  "manager",
                                ]}
                              >
                                <CommunicationsTest />
                              </RoleGuard>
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
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="team_management">
                                  <MyOrganization />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/team/create"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="team_management">
                                  <CreateUser />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/lead-management"
                            element={
                              <RoleGuard
                                allowedRoles={[
                                  "organization",
                                  "other",
                                  "manager",
                                ]}
                              >
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/lead-management/create"
                            element={
                              <RoleGuard
                                allowedRoles={[
                                  "organization",
                                  "other",
                                  "manager",
                                ]}
                              >
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/lead-management/edit/:ruleId"
                            element={
                              <RoleGuard
                                allowedRoles={[
                                  "organization",
                                  "other",
                                  "manager",
                                ]}
                              >
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/leads/new"
                            element={<RoleBasedRedirect />}
                          />
                          <Route
                            path="/leads/create-leads"
                            element={
                              <RoleGuard
                                allowedRoles={[
                                  "organization",
                                  "manager",
                                  "agent",
                                  "other",
                                ]}
                              >
                                <FeatureGuard
                                  feature="leads"
                                  permissionBypass={["access_leads"]}
                                >
                                  <LeadForm />
                                </FeatureGuard>
                              </RoleGuard>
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
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <AdPlatforms />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/google-ads/callback"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <GoogleAdsCallback />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/meta-ads/callback"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <MetaAdsCallback />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/linkedin-ads/callback"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <LinkedInAdsCallback />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/x-ads/callback"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <XAdsCallback />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/tata-tele"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <TataTeleConfig />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/caller-desk"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <CallerDeskConfig />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/ivr-wale"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <IvrWaleConfig />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/meta-webhook-config"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <MetaWebhookConfig />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/integrations/setup/ad-platforms"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <AdPlatforms />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/meta-ads/manual"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <MetaManualLinkPage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/setup/calling"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <CallingPlatforms />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/setup/website"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WebsiteIntegrations />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/setup/webhook"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WebhookIntegrations />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/whatsapp/templates"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_whatsapp">
                                    <WhatsAppTemplates />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/whatsapp/conversations"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_whatsapp">
                                    <WhatsAppConversations />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/whatsapp/data"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_whatsapp">
                                    <WhatsAppHistory />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/whatsapp/workflow"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_whatsapp">
                                    <WhatsAppWorkflow />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/whatsapp/workflow/:id"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_whatsapp">
                                    <WhatsAppWorkflowBuilder />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/integrations/whatsapp/demo-chat"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_whatsapp">
                                    <WhatsAppDemoChat />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/google-ads/dashboard"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsDashboard />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/campaigns"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsCampaigns />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/campaigns/:campaignId"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsCampaignDetails />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/ad-groups"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsAdGroups />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/ad-groups/:adGroupId"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsAdGroupDetails />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/keywords"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsKeywords />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/keywords/:criterionId"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsKeywordDetails />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/ads"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsAds />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/ads/:adId"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsAdDetails />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/reports"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsReports />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/conversions"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsConversions />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/conversions/:conversionId"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsConversionDetails />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/audiences"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsAudiences />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/bidding"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsBiddingStrategies />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/optimization"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsOptimization />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/google-ads/search-terms"
                            element={
                              <RoleGuard allowedRoles={["organization", "manager", "agent"]}>
                                <FeatureGuard feature="integrations">
                                  <PermissionGuard permission="access_google_ads">
                                    <GoogleAdsSearchTerms />
                                  </PermissionGuard>
                                </FeatureGuard>
                              </RoleGuard>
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
                              <RoleGuard
                                allowedRoles={["organization", "administrator"]}
                              >
                                <FeatureGuard feature="calling">
                                  <CallerLivePage />
                                </FeatureGuard>
                              </RoleGuard>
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
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="team_management">
                                  <MyTeam />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/unit-release-requests"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="units">
                                  <UnitReleaseRequests />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/inventory/dashboard"
                            element={
                              <RoleGuard
                                allowedRoles={["administrator", "organization"]}
                              >
                                <FeatureGuard feature="units">
                                  <InventoryDashboard />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/inventory/details"
                            element={
                              <RoleGuard
                                allowedRoles={["administrator", "organization"]}
                              >
                                <FeatureGuard feature="units">
                                  <InventoryStatusDetails />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/projects"
                            element={
                              <RoleGuard
                                allowedRoles={[
                                  "administrator",
                                  "organization",
                                  "manager",
                                  "agent",
                                ]}
                              >
                                <FeatureGuard feature="units">
                                  <Projects />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/projects/new"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="units">
                                  <CreateProject />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/projects/:id"
                            element={
                              <RoleGuard
                                allowedRoles={[
                                  "administrator",
                                  "organization",
                                  "manager",
                                  "agent",
                                ]}
                              >
                                <FeatureGuard feature="units">
                                  <ProjectDetail />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/projects/:id/edit"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="units">
                                  <EditProject />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          {/* Subscription Management */}
                          <Route
                            path="/subscriptions/plans"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <PlanManagement />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/subscriptions/active"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <ClientSubscriptions />
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/manager/manage-inventory"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="units">
                                  <ManageInventory />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/profile"
                            element={<ProfileSettings />}
                          />
                          <Route
                            path="/hrms"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/employees"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                  ]}
                                >
                                  <Employees />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/employees/:id"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/attendance"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/attendance/manual"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["hr"]}>
                                  <ManualAttendance />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/shifts"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <WorkingShifts />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/attendance/employee/:employeeId"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <EmployeeAttendanceDetail />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/attendance/today"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <TodayAttendanceManagement />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/leaves"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/leaves/policy"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <LeavePolicy />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/leaves/approvals"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <LeaveApprovals />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/leaves/apply"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={["manager", "agent", "other"]}
                                >
                                  <LeaveApply />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/leaves/balance"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={["manager", "agent", "other"]}
                                >
                                  <LeaveBalance />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/performance-management"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/documents"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={["manager", "agent", "other"]}
                                >
                                  <Documents />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/ManageDocuments"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
                                >
                                  <ManageDocuments />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/tasks"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/appraisal"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <AppraisalDashboard />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/appraisal/:id"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <EmployeeAppraisalView />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/profile"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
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
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/onboarding"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
                                >
                                  <Onboarding />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/onboarding/create"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={["organization", "hr"]}
                                >
                                  <CreateOnboarding />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/onboarding/checklists"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <OnboardingChecklists />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/onboarding/:id"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
                                >
                                  <OnboardingDetail />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/offboarding"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                    "manager",
                                  ]}
                                >
                                  <Offboarding />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/offboarding/create"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <CreateOffboarding />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/offboarding/checklists"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <OffboardingChecklists />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/offboarding/:id"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "organization",
                                    "hr",
                                    "manager",
                                    "agent",
                                  ]}
                                >
                                  <OffboardingDetail />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/offboarding/my"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["agent", "other"]}>
                                  <MyOffboardingStatus />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route path="/hrms/job-applications" element={
                            <FeatureGuard feature="hrms">
                              <RoleGuard allowedRoles={['administrator', 'organization', 'hr']}>
                                <JobApplicationsDashboard />
                              </RoleGuard>
                            </FeatureGuard>
                          } />
                          <Route path="/hrms/job-applications/:id" element={
                            <FeatureGuard feature="hrms">
                              <RoleGuard allowedRoles={['administrator', 'organization', 'hr']}>
                                <JobApplicationDetail />
                              </RoleGuard>
                            </FeatureGuard>
                          } />
                          <Route path="/hrms/recruitment/create-application" element={
                            <FeatureGuard feature="hrms">
                              <RoleGuard allowedRoles={['administrator', 'organization', 'hr']}>
                                <CreateApplication />
                              </RoleGuard>
                            </FeatureGuard>
                          } />
                          <Route path="/hrms/recruitment" element={
                            <FeatureGuard feature="hrms">
                              <RoleGuard allowedRoles={['administrator', 'organization', 'hr']}>
                                <RecruitmentDashboard />
                              </RoleGuard>
                            </FeatureGuard>
                          } />
                          <Route path="/hrms/recruitment/:id" element={
                            <FeatureGuard feature="hrms">
                              <RoleGuard allowedRoles={['administrator', 'organization', 'hr']}>
                                <RecruitmentDetail />
                              </RoleGuard>
                            </FeatureGuard>
                          } />
                          <Route
                            path="/hrms/payroll"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                    "hr",
                                  ]}
                                >
                                  <NativePayrollDashboard />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/payroll/integration"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                  ]}
                                >
                                  <PayrollIntegration />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hrms/biometric"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "administrator",
                                    "organization",
                                  ]}
                                >
                                  <BiometricIntegration />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/org/hr/list"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["organization"]}>
                                  <OrganizationHrList />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/org/hr/create"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["organization"]}>
                                  <CreateHr />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/org/hr/assign"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["organization"]}>
                                  <AssignHr />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hr/employees"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["hr"]}>
                                  <HrEmployees />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hr/leaves"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["hr"]}>
                                  <HrLeaves />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hr/attendance"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard allowedRoles={["hr"]}>
                                  <Attendance />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hr/notices"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "hr",
                                    "organization",
                                    "administrator",
                                  ]}
                                >
                                  <ManageNotices />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />
                          <Route
                            path="/hr/notices/create"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "hr",
                                    "organization",
                                    "administrator",
                                  ]}
                                >
                                  <CreateNotice />
                                </RoleGuard>
                              </FeatureGuard>
                            }
                          />

                          <Route
                            path="/hrms/department"
                            element={
                              <FeatureGuard feature="hrms">
                                <RoleGuard
                                  allowedRoles={[
                                    "hr",
                                    "organization",
                                    "administrator",
                                  ]}
                                >
                                  <Departments />
                                </RoleGuard>
                              </FeatureGuard>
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
                              <RoleGuard allowedRoles={["agent"]}>
                                <Dashboard />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/leads"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="leads">
                                  <Leads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/leads/create"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="leads">
                                  <LeadForm />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/leads/import"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="leads">
                                  <ImportLeads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/leads/import/create-sample"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="leads">
                                  <CreateSampleFilePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/deals"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/deals/won"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/deals/lost"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/deals/reopen-requests"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/deals/unit-release-requests"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="deals">
                                  <AgentUnitReleaseRequests />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/inventory/overdue-units"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="units">
                                  <OverdueUnits />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/calls/history"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="calling">
                                  <IvrWalePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/calls/:callId"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="calling">
                                  <CallDetails />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/calls/completed"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="calling">
                                  <CompletedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/calls/missed"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="calling">
                                  <MissedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/tasks/open"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/agent/tasks/closed"
                            element={
                              <RoleGuard allowedRoles={["agent"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/dashboard"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <Dashboard />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/leads"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="leads">
                                  <Leads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/leads/create"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="leads">
                                  <LeadForm />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/deals"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/deals/won"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/deals/lost"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/deals/reopen-requests"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/deals/unit-release-requests"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="deals">
                                  <AgentUnitReleaseRequests />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/inventory/overdue-units"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="units">
                                  <OverdueUnits />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/calls/history"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="calling">
                                  <IvrWalePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/calls/completed"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="calling">
                                  <CompletedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/calls/missed"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="calling">
                                  <MissedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/tasks/open"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/channel-partner/tasks/closed"
                            element={
                              <RoleGuard allowedRoles={["channel_partner"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/manager/dashboard"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <Dashboard />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/other/dashboard"
                            element={
                              <RoleGuard allowedRoles={["other"]}>
                                <Dashboard />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/leads"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="leads">
                                  <Leads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/leads/create"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="leads">
                                  <LeadForm />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/leads/import"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="leads">
                                  <ImportLeads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/leads/import/create-sample"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="leads">
                                  <CreateSampleFilePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/deals"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/inventory/overdue-units"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="units">
                                  <OverdueUnits />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/deals/won"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/deals/lost"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/deals/reopen-requests"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/calls/history"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="calling">
                                  <IvrWalePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/calls/completed"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="calling">
                                  <CompletedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/calls/missed"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="calling">
                                  <MissedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/calls/:callId"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="calling">
                                  <CallDetails />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/tasks/open"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/tasks/closed"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/team"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="team_management">
                                  <MyTeam />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/projects"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="units">
                                  <Projects />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/inventory/unit-release-requests"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard feature="units">
                                  <UnitReleaseRequests />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/lead-management"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/lead-management/create"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/manager/lead-management/edit/:ruleId"
                            element={
                              <RoleGuard allowedRoles={["manager"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/other/lead-management"
                            element={
                              <RoleGuard allowedRoles={["other"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/other/lead-management/create"
                            element={
                              <RoleGuard allowedRoles={["other"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/other/lead-management/edit/:ruleId"
                            element={
                              <RoleGuard allowedRoles={["other"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/organization/dashboard"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <Dashboard />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/leads"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="leads">
                                  <Leads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/leads/create"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="leads">
                                  <LeadForm />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/leads/import"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="leads">
                                  <ImportLeads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/leads/import/create-sample"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="leads">
                                  <CreateSampleFilePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/deals"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/deals/won"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/deals/lost"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/deals/reopen"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/calls"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="calling">
                                  <IvrWalePage />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/calls/completed"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="calling">
                                  <CompletedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/calls/missed"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="calling">
                                  <MissedCalls />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/calls/:callId"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="calling">
                                  <CallDetails />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/tasks/open"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/tasks/closed"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="tasks">
                                  <Activities />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/ad-platforms"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <AdPlatforms />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/calling"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <CallingPlatforms />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/website"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WebsiteIntegrations />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/webhook"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WebhookIntegrations />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/whatsapp/templates"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WhatsAppTemplates />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/whatsapp/conversations"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WhatsAppConversations />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/whatsapp/workflow"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WhatsAppWorkflow />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/whatsapp/demo-chat"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WhatsAppDemoChat />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/integrations/whatsapp/data"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="integrations">
                                  <WhatsAppHistory />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/rules/lead"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <LeadManagement />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/rules/lead/create"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/rules/lead/edit/:ruleId"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard
                                  feature="assignment_rules"
                                  permissionBypass={["manage_assignment_rules"]}
                                >
                                  <CreateAssignmentRule />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/team"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="team_management">
                                  <MyOrganization />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/team/create"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="team_management">
                                  <CreateUser />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/projects"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="units">
                                  <Projects />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/inventory/overdue-units"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="units">
                                  <OverdueUnits />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/analytics"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="analytics">
                                  <OrganizationAnalyticsCRM />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/analytics/property/:id"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="analytics">
                                  <PropertyAnalyticsDetail />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/analytics/metric/:type"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <FeatureGuard feature="analytics">
                                  <AnalyticsMetricDetail />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/superadmin/dashboard"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <Dashboard />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/leads"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="leads">
                                  <Leads />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/deals"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/deals/won"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/deals/lost"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/deals/reopen"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="deals">
                                  <Deals />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/organizations"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <Organizations />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/organizations/alsdmlaiwwo4gdfogoenereo"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <AddOrganization />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/organizations/tokens"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <OrganizationTokens />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/users"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <UsersList />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/channel-partners"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <ManageChannelPartners />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/independent-team"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <ManageIndependentTeam />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/channel-partners"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <ManageChannelPartners />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/organization/independent-team"
                            element={
                              <RoleGuard allowedRoles={["organization"]}>
                                <ManageIndependentTeam />
                              </RoleGuard>
                            }
                          />
                          <Route
                            path="/superadmin/inventory/overdue-units"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="units">
                                  <OverdueUnits />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/superadmin/analytics"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="analytics">
                                  <OrganizationAnalyticsCRM />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route
                            path="/superadmin/inventory/dashboard"
                            element={
                              <RoleGuard allowedRoles={["administrator"]}>
                                <FeatureGuard feature="units">
                                  <InventoryDashboard />
                                </FeatureGuard>
                              </RoleGuard>
                            }
                          />

                          <Route path="/active-sessions" element={
                            <RoleGuard allowedRoles={['organization', 'administrator', 'super_admin']}>
                              <ActiveSessions />
                            </RoleGuard>
                          } />
                          <Route path="/performance-reports" element={
                            <RoleGuard allowedRoles={['organization', 'administrator', 'super_admin']}>
                              <ReportsPage />
                            </RoleGuard>
                          } />
                          <Route path="/activity-logs" element={
                            <RoleGuard allowedRoles={['organization', 'administrator', 'super_admin']}>
                              <ActivityLogs />
                            </RoleGuard>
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
              <Toaster
                position="top-right"
                richColors
                closeButton
                expand={false}
                offset={80}
              />
            </CallProvider>
          </SocketProvider>
          </AuthorizationProvider>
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
